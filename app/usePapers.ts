'use client'
import {workerURL} from '../lib/worker-url'
import {startTransition,useCallback,useEffect,useRef,useState} from 'react'
import {cityKey,type Paper} from '../lib/research'
import {HOUR,defaultInterval} from '../lib/analytics'
import {delayUntilRefresh,reconcile,type Opening,type Progress,type Update,type RequestMessage} from '../lib/archive'

const frequencyKey='epicenters.refreshMs'
const historyKey='epicenters.sync'
function stored(key:string){
 try{return localStorage.getItem(key)}catch{return null}
}
function save(key:string,value:number){
 try{localStorage.setItem(key,String(value))}catch{}
}

export function usePapers(){
 const [papers,setPapers]=useState<Paper[]>([]),[opening,setOpening]=useState<Opening|null>(null)
 const [mode,setMode]=useState<'syncing'|'live'|'snapshot'|'offline'>('syncing')
 const [last,setLast]=useState(0),[busy,setBusy]=useState(true),[older,setOlder]=useState(0)
 const [progress,setProgress]=useState<Progress|null>(null),[notice,setNotice]=useState('')
 const [pulse,setPulse]=useState<Set<string>>(new Set())
 const [frequency,change]=useState(defaultInterval)
 const refresh=useRef<(from?:number,until?:number)=>void>(()=>{})
 const stop=useRef(()=>{}),expand=useRef(()=>{}),reschedule=useRef(()=>{})
 const rate=useRef(defaultInterval)
 function setFrequency(value:number){
   rate.current=value
   change(value)
   save(frequencyKey,value)
   reschedule.current()
 }
 const expandArchive=useCallback(()=>expand.current(),[])
 useEffect(()=>{
   const pref=stored(frequencyKey)
   if(pref!==null&&[0,60000,300000,900000,1800000,3600000].includes(+pref))change(rate.current=+pref)
   const prior=Number(stored(historyKey))||0
   let active=true,ready=false,working=false,expanding=false,archiveEdge=0,lastSync=0,lastAttempt=0
   let collection:Paper[]=[],worker:Worker,restored:Extract<Update,{type:'restored'}>|undefined
   const index=new Map<string,Paper>()
   const request=new AbortController()
   let timer:ReturnType<typeof setTimeout>,clear:ReturnType<typeof setTimeout>
   const send=(job:RequestMessage)=>worker.postMessage(job)
   function setStatus(failed=false){
     const latest=collection[0]?.time
     setMode(!latest?'offline':!failed&&lastSync&&Date.now()-latest<=6*HOUR?'live':'snapshot')
   }
   function schedule(){
     clearTimeout(timer)
     if(!ready||working||document.hidden)return
     const delay=delayUntilRefresh(Date.now(),Math.max(lastSync,lastAttempt),rate.current)
     if(delay!==null)timer=setTimeout(()=>{if(!document.hidden)refresh.current()},delay)
   }
   reschedule.current=schedule
   refresh.current=(from,until)=>{
     if(!ready||working)return
     working=true
     clearTimeout(timer)
     setBusy(true);setNotice('');setProgress(null)
     if(from===undefined)lastAttempt=Date.now()
     send({type:'load',from,until})
   }
   expand.current=()=>{
     if(archiveEdge&&!expanding){
       expanding=true
       send({type:'expand'})
     }
   }
   stop.current=()=>send({type:'stop'})
   if(!prior)fetch('./opening.json',{signal:request.signal}).then(r=>r.json() as Promise<Opening>).then(view=>{
     if(active&&!ready&&view.rows?.length)setOpening(view)
   }).catch(()=>{})
   function handle({data}:MessageEvent<Update>){
     if(!active)return
     switch(data.type){
       case 'ready':{
         ready=true
         collection=restored?reconcile(data.rows,restored.rows,new Map(data.rows.map(p=>[p.doi.toLowerCase(),p]))):data.rows
         for(const p of collection)index.set(p.doi.toLowerCase(),p)
         setOlder(archiveEdge=restored?.older??data.older)
         restored=undefined
         setOpening(null);setPapers(collection)
         setLast(lastSync=data.last);setBusy(false)
         setStatus()
         if(!collection.length&&rate.current&&!document.hidden)refresh.current()
         else schedule()
         break
       }
       case 'restored':{
         setNotice('')
         if(!ready){restored=data;break}
         collection=reconcile(collection,data.rows,index)
         setPapers(collection)
         setOlder(archiveEdge=data.older)
         break
       }
       case 'past':{
         const added=data.rows.filter(p=>!index.has(p.doi.toLowerCase()))
         collection=reconcile(collection,added,index)
         archiveEdge=0
         startTransition(()=>{setPapers(collection);setOlder(0)})
         break
       }
       case 'page':{
         if(lastSync&&!data.progress.history){
           const cities=new Set(data.rows.filter(p=>!index.has(p.doi.toLowerCase())).map(p=>cityKey(p.place)))
           if(cities.size){
             setPulse(cities);clearTimeout(clear);clear=setTimeout(()=>setPulse(new Set()),14000)
           }
         }
         collection=reconcile(collection,data.rows,index)
         startTransition(()=>setPapers(collection))
         setProgress(data.progress)
         break
       }
       case 'warning':setNotice(data.notice);break
       case 'done':
         working=false
         setBusy(false);setProgress(null)
         if(data.notice)setNotice(data.notice)
         if(!data.history){
           setLast(lastSync=data.last)
           if(lastSync)save(historyKey,lastSync)
           if(data.failed)lastAttempt=Date.now()
           setStatus(data.failed)
         }
         schedule()
     }
   }
   async function fallback(){
     if(!active)return
     ready=true
     clearTimeout(timer)
     worker?.terminate()
     refresh.current=()=>window.location.reload()
     reschedule.current=()=>{}
     if(!collection.length){
       try{collection=await fetch('./snapshot.json',{signal:request.signal}).then(r=>r.json())}catch{}
     }
     if(!active)return
     setPapers(collection);setOpening(null);setBusy(false);setStatus(true)
     setNotice('Background sync unavailable. Refresh to retry.')
   }
   try{
     worker=new Worker(workerURL)
     worker.onmessage=handle
     worker.onerror=e=>{console.warn('Feed worker unavailable',e.message);void fallback()}
     send({type:'init',root:new URL('./',document.baseURI).href,staticSite:!!document.querySelector('meta[name=epicenters-static]'),last:prior})
   }catch(e){console.warn('Unable to start feed worker',e);void fallback()}
   const online=()=>{lastAttempt=0;reschedule.current()}
   const visibility=()=>reschedule.current()
   window.addEventListener('online',online)
   document.addEventListener('visibilitychange',visibility)
   return ()=>{
     active=false;request.abort();worker?.terminate()
     clearTimeout(clear);clearTimeout(timer)
     window.removeEventListener('online',online)
     document.removeEventListener('visibilitychange',visibility)
   }
 },[])
 return {papers,opening,older,expandArchive,last,mode,busy,pulse,refresh,frequency,setFrequency,stop,progress,notice,setNotice}
}
