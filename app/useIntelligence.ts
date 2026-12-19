'use client'
import {useEffect,useMemo,useState} from 'react'
import {scopeEdition} from '../lib/publication-scope'
import {arxiv} from '../lib/venues'
import {useScope} from './Scope'
import {validEntry,type Snapshot} from '../lib/blogs'
import {readEdition,validWatch,type Edition,type Source,type Watch} from '../lib/signals'

const origin='https://raw.githubusercontent.com/omarFarooq21/epicenters/'
const cacheKey='epicenters.intelligence.v1'
const watchesKey='epicenters.watches.v1'
export const accountSync=false

export function useEdition(){
  const [edition,setEdition]=useState<Edition>()
  const [stories,setStories]=useState<Source[]>([])
  const [unavailable,setUnavailable]=useState(false)
  const [blogsOffline,setBlogsOffline]=useState(false)
  const [cycle,setCycle]=useState(0)
  useEffect(()=>{
    const controller=new AbortController()
    const {signal}=controller
    const accept=(edition:Edition)=>setEdition(prev=>prev && prev.generated>edition.generated?prev:edition)
    try{
      const cached=localStorage.getItem(cacheKey)
      if(cached)accept(readEdition(JSON.parse(cached)))
    }catch{}
    async function get<T>(path:string):Promise<T>{
      const res=await fetch(origin+path,{cache:'no-cache',signal:AbortSignal.any([signal,AbortSignal.timeout(18000)])})
      if(!res.ok)throw Error('Feed unavailable')
      return res.json() as Promise<T>
    }
    fetch('./intelligence-seed.json',{signal}).then(r=>r.json()).then(data=>{
      if(!signal.aborted)accept(readEdition(data as Edition))
    }).catch(()=>{})
    function refresh(){
      if(document.hidden)return
      get<Edition>('intelligence-data/public/intelligence.json').then(data=>{
        if(signal.aborted)return
        const current=readEdition(data)
        accept(current)
        setUnavailable(false)
        try{localStorage.setItem(cacheKey,JSON.stringify(current))}catch{}
      }).catch(()=>{if(!signal.aborted)setUnavailable(true)})
      get<Snapshot>('rising-data/public/rising.json').then(data=>{
        if(signal.aborted)return
        setStories(data.articles.filter(a=>validEntry(a) && Number.isFinite(a.activityTime)).map(a=>({
          kind:'Article',date:new Date(a.activityTime).toISOString().slice(0,10),title:a.title,
          url:a.url,detail:a.domain+' · '+a.topic,context:'',dateBasis:'Blog activity',
          discussion:a.discussion||undefined,orgs:[a.domain]
        })))
        setBlogsOffline(false)
      }).catch(()=>{if(!signal.aborted)setBlogsOffline(true)})
    }
    refresh()
    const id=setInterval(refresh,30*60*1000)
    document.addEventListener('visibilitychange',refresh)
    return ()=>{clearInterval(id);controller.abort();document.removeEventListener('visibilitychange',refresh)}
  },[cycle])
  const scope=useScope()
  const visible=useMemo(()=>edition&&scopeEdition(edition,scope),[scope,edition])
  const articles=useMemo(()=>scope.hideArxiv?stories.filter(s=>!arxiv(s)):stories,[scope,stories])
  return {edition:visible,stories:articles,unavailable,blogsOffline,retry:()=>setCycle(n=>n+1)}
}

function localList():Watch[]{
  const rows=JSON.parse(localStorage.getItem(watchesKey)||'[]')
  return Array.isArray(rows)?rows.filter(validWatch):[]
}

async function remoteList(change?:Watch&{follow:boolean}):Promise<Watch[]>{
  const res=await fetch('/api/watchlist',{cache:'no-store',...change?{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(change)
  }:{}})
  if(!res.ok)throw Error('Watchlist unavailable')
  const rows=(await res.json() as {watches:unknown}).watches
  if(!Array.isArray(rows))throw Error('Invalid watchlist')
  return rows.filter(validWatch)
}
export function useWatches(){
  const [watches,setWatches]=useState<Watch[]>([])
  const [pending,setPending]=useState(true)
  const [failed,setFailed]=useState(false)
  const [cycle,update]=useState(0)
  useEffect(()=>{
    let active=true
    async function read(){
      setPending(true)
      try{
        const list=accountSync?await remoteList():localList()
        if(active){setWatches(list);setFailed(false)}
      }catch{if(active)setFailed(true)}
      finally{if(active)setPending(false)}
    }
    const sync=(e:StorageEvent)=>{if(e.key===watchesKey || !e.key)void read()}
    void read()
    if(!accountSync)window.addEventListener('storage',sync)
    return ()=>{active=false;window.removeEventListener('storage',sync)}
  },[cycle])
  async function toggle(w:Watch,follow:boolean){
    if(pending || !validWatch(w))return
    setPending(true)
    try{
      if(accountSync)setWatches(await remoteList({...w,follow}))
      else {
        const updated=localList().filter(r=>r.kind!==w.kind || r.value.toLowerCase()!==w.value.toLowerCase())
        if(follow)updated.unshift(w)
        localStorage.setItem(watchesKey,JSON.stringify(updated))
        setWatches(updated)
      }
      setFailed(false)
    }catch{setFailed(true)}
    finally{setPending(false)}
  }
  return {watches,pending,failed,toggle,retry:()=>update(n=>n+1)}
}
