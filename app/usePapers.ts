'use client'
import {useEffect,useRef,useState} from 'react'
import {dataUrl,normalize,mergeLists,type Directory,type Paper,type RecordData,cityKey} from '../lib/research'
import {HOUR,defaultInterval} from '../lib/analytics'
export {HOUR}
const frequencyKey='epicenters.refreshMs'
const historyKey='epicenters.sync'
async function get<T>(url:string,signal:AbortSignal){
 const res=await fetch(url,{signal:AbortSignal.any([signal,AbortSignal.timeout(32000)])})
 if(!res.ok)throw Error('Feed unavailable')
 return res.json() as Promise<T>
}
function database():Promise<IDBDatabase>{
 return new Promise((ok,fail)=>{
   const open=indexedDB.open('epicenters.archive',1)
   open.onupgradeneeded=()=>open.result.createObjectStore('papers',{keyPath:'doi'})
   open.onsuccess=()=>ok(open.result)
   open.onerror=()=>fail(open.error)
 })
}
function restore(db:IDBDatabase):Promise<Paper[]>{
 return new Promise((ok,fail)=>{
  const req=db.transaction('papers').objectStore('papers').getAll()
  req.onsuccess=()=>ok(req.result)
  req.onerror=()=>fail(req.error)
 })
}
async function remember(db:IDBDatabase,rows:Paper[]){
 return new Promise<void>((ok,fail)=>{
   const tx=db.transaction('papers','readwrite')
   tx.oncomplete=()=>ok()
   tx.onabort=()=>fail(tx.error)
   for(const p of rows)tx.objectStore('papers').put(p)
 })
}
type Data={message:{items:RecordData[],'next-cursor'?:string,'total-results':number}}
type Progress={scanned:number,total:number,matched:number,history:boolean}
export function usePapers(){
 const [papers,setPapers]=useState<Paper[]>([])
 const [mode,setMode]=useState<'syncing'|'live'|'snapshot'|'offline'>('syncing')
 const [last,setLast]=useState(0),[busy,setBusy]=useState(true)
 const [progress,setProgress]=useState<Progress|null>(null),[notice,setNotice]=useState('')
 const [pulse,setPulse]=useState<Set<string>>(new Set())
 const [frequency,change]=useState(defaultInterval)
 const refresh=useRef<(from?:number,until?:number)=>void>(()=>{})
 const stop=useRef(()=>{}),timer=useRef<ReturnType<typeof setInterval>|undefined>(undefined)
 useEffect(()=>{
   try{const s=localStorage.getItem(frequencyKey);if(s!==null&&[0,60000,300000,900000,1800000,3600000].includes(+s))change(+s)}catch{}
 },[])
 useEffect(()=>{
   clearInterval(timer.current)
   if(frequency)timer.current=setInterval(()=>refresh.current(),frequency)
   return ()=>clearInterval(timer.current)
 },[frequency])
 function setFrequency(value:number){change(value);try{localStorage.setItem(frequencyKey,String(value))}catch{}}
 useEffect(()=>{
   let active=true,db:IDBDatabase|undefined,directory:Directory|undefined,collection:Paper[]=[],working=false
   let request=new AbortController(),clear:ReturnType<typeof setTimeout>,lastSync=0
   function update(rows:Paper[]){
     if(!active)return
     collection=mergeLists(collection,rows)
     setPapers(collection)
   }
   function localOnly(){setNotice('Device storage unavailable. New papers will stay in this tab only.')}
   async function load(from?:number,until?:number){
    if(working||!active)return
    request=new AbortController();const signal=request.signal
    stop.current=()=>request.abort()
    working=true;setBusy(true);setNotice('');setProgress(null)
    const history=from!==undefined,now=Date.now(),end=until??now
    const start=from??(lastSync?Math.min(lastSync,collection[0]?.time||lastSync)-HOUR:now-6*HOUR)
    const known=new Set(collection.map(p=>p.doi.toLowerCase()))
    const cities=new Set<string>()
    let count=0,matches=0,cursor='*',prior='',failed=false
    try{
     if(!directory)directory=await get<Directory>('./places.json',signal)
     do{
      const params=new URLSearchParams({from:String(start),until:String(end),cursor})
      let data:Data
      try{
       if(document.querySelector('meta[name=epicenters-static]'))data=await get<Data>(dataUrl(start,end,cursor),signal)
       else data=await get<Data>('./api/papers?'+params,signal)
      }catch{
       if(signal.aborted)throw Error()
       data=await get<Data>(dataUrl(start,end,cursor),signal)
      }
      const raw=data?.message?.items
      if(!Array.isArray(raw))throw Error()
      if(!raw.length)break
      const signature=raw[0]?.DOI+'|'+raw.at(-1)?.DOI+'|'+raw.length
      if(signature===prior)throw Error('Repeated page')
      prior=signature
      const rows:Paper[]=[]
      for(const entry of raw){
       try{
         const p=normalize(entry,directory)
         if(!p||p.time<start||p.time>end)continue
         rows.push(p)
         if(!history&&lastSync&&!known.has(p.doi.toLowerCase()))cities.add(cityKey(p.place))
       }catch{}
      }
      count+=raw.length;matches+=rows.length
      if(!active||signal.aborted)throw Error()
      update(rows)
      if(cities.size){
       setPulse(new Set(cities));clearTimeout(clear);clear=setTimeout(()=>setPulse(new Set()),14000)
      }
      setProgress({scanned:count,total:data.message['total-results'],matched:matches,history})
      if(db)try{await remember(db,rows)}catch{db=undefined;localOnly()}
      cursor=data.message['next-cursor']||''
      if(!history)setMode(collection[0]&&now-collection[0].time<=6*HOUR?'live':'snapshot')
      if(raw.length<1000||count>=data.message['total-results']||!cursor)break
      await new Promise(resolve=>setTimeout(resolve,650))
     }while(active&&!signal.aborted)
     if(!active||signal.aborted)throw Error()
     if(!history){
      setLast(Date.now());lastSync=now
      setMode(collection[0]&&now-collection[0].time<=6*HOUR?'live':'snapshot')
      if(db)try{localStorage.setItem(historyKey,String(lastSync))}catch{}
     }else setNotice(matches.toLocaleString('en-US')+' mapped records retrieved for the requested period.')
    }catch{
     if(active){
      failed=true
      if(!history)setMode(collection.length?'snapshot':'offline')
      setNotice(signal.aborted?'Loading stopped. Retrieved records were kept.':'Could not finish the Crossref update. Showing available records.')
     }
    }finally{
     working=false
     if(active){setBusy(false);if(!failed)setProgress(null)}
    }
   }
   async function start(){
    const snapshot=get<Paper[]>('./snapshot.json',request.signal).catch(()=>[])
    try{
     db=await database()
     const old=await restore(db)
     if(old.length){
       update(old)
       lastSync=Number(localStorage.getItem(historyKey))||0
       if(lastSync)setLast(lastSync)
     }
    }catch{localOnly()}
    update(await snapshot)
    if(!active)return
    refresh.current=load
    void load()
   }
   void start()
   const online=()=>{if(!document.hidden)refresh.current()}
   window.addEventListener('online',online)
   return ()=>{active=false;request.abort();clearTimeout(clear);db?.close();window.removeEventListener('online',online)}
 },[])
 return {papers,last,mode,busy,pulse,refresh,frequency,setFrequency,stop,progress,notice,setNotice}
}
