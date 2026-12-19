'use client'
import {useEffect,useMemo,useState} from 'react'
import {scopeEdition} from '../lib/publication-scope'
import {arxiv} from '../lib/venues'
import {useScope} from './Scope'
import {validEntry,type Snapshot,type Ranking} from '../lib/blogs'
import {storagePrefix} from '../lib/browser'
import {readEdition,validWatch,type Edition,type Source,type Watch} from '../lib/signals'

const origin='https://raw.githubusercontent.com/omarFarooq21/epicenters/'
const cacheKey=storagePrefix+'intelligence.v1'
const watchesKey=storagePrefix+'watches.v1'
export const accountSync=false

export const blogCache=storagePrefix+'blogs.rising.json'
export const publisherCache=storagePrefix+'blogs.publishers.json'
function publisherLinks(data:Ranking):Source[]{
  if(!Number.isFinite(data?.generated)||!Array.isArray(data.publishers))throw Error('Missing publishers')
  return data.publishers.filter(p=>validEntry(p)&&/^\d+$/.test(p.id)&&Number.isInteger(p.rank)).map(p=>({
    kind:'Article',date:'',title:p.title,url:p.url,detail:p.domain+' · Publisher selection',
    orgs:[],context:'',discussion:'https://news.ycombinator.com/item?id='+p.id
  }))
}
function savedArticles(){
  const rows:Source[]=[]
  try{
    const edition=readEdition(JSON.parse(localStorage.getItem(cacheKey)||'null'))
    rows.push(...edition.signals.flatMap(s=>s.items.filter(row=>row.kind==='Article')))
  }catch{}
  try{rows.push(...publisherLinks(JSON.parse(localStorage.getItem(publisherCache)||'null')))}catch{}
  return rows
}
// A map search can be the first interaction on this device. Warm its reading
// suggestions from the same public lists, without sending the search or category.
export function useReadingLinks(active:boolean){
  const [rows,setRows]=useState(savedArticles)
  useEffect(()=>{
    if(!active)return
    const controller=new AbortController()
    const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(12000)])
    async function add(path:string,ranking:boolean){
      try{
        const res=await fetch(path,{signal,credentials:'omit',referrerPolicy:'no-referrer'})
        if(!res.ok)return
        const data=await res.json()
        if(signal.aborted)return
        const fresh=ranking?publisherLinks(data):readEdition(data).signals.flatMap(s=>s.items.filter(row=>row.kind==='Article'))
        setRows(previous=>[...previous,...fresh])
        if(ranking)try{localStorage.setItem(publisherCache,JSON.stringify(data))}catch{}
      }catch{}
    }
    if(!rows.some(row=>row.date))void add('./intelligence-seed.json',false)
    if(!rows.some(row=>!row.date))void add(origin+'rising-data/public/publishers.json',true)
    return ()=>controller.abort()
  },[active])
  return rows
}

export function useEdition(base='./'){
  const [edition,setEdition]=useState<Edition>()
  const [stories,setStories]=useState<Source[]>([])
  const [links,setLinks]=useState<Source[]>([])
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
    fetch(base+'intelligence-seed.json',{signal}).then(r=>r.json()).then(data=>{
      if(!signal.aborted)accept(readEdition(data as Edition))
    }).catch(()=>{})
    let newest=0,ranked=0
    function acceptStories(data:Snapshot){
      if(!Number.isFinite(data.generated)||!Array.isArray(data.articles))throw Error('Missing stories')
      if(data.generated<newest)return
      newest=data.generated
      setStories(data.articles.filter(a=>validEntry(a)&&Number.isFinite(a.activityTime)).map(a=>({
        kind:'Article',date:new Date(a.activityTime).toISOString().slice(0,10),title:a.title,
        url:a.url,detail:a.domain+' · '+a.topic,context:'',dateBasis:'Blog activity',
        discussion:a.discussion||undefined,orgs:[a.domain]
      })))
    }
    try{
      const cached=localStorage.getItem(blogCache)
      if(cached)acceptStories(JSON.parse(cached))
    }catch{}
    try{
      const cached=JSON.parse(localStorage.getItem(publisherCache)||'null')
      setLinks(publisherLinks(cached))
      ranked=cached.generated
    }catch{}
    function refresh(){
      if(document.hidden)return
      if(Date.now()-ranked>86400000)get<Ranking>('rising-data/public/publishers.json').then(data=>{
        if(signal.aborted||data.generated<ranked)return
        setLinks(publisherLinks(data))
        ranked=data.generated
        try{localStorage.setItem(publisherCache,JSON.stringify(data))}catch{}
      }).catch(()=>{})
      get<Edition>('intelligence-data/public/intelligence.json').then(data=>{
        if(signal.aborted)return
        const current=readEdition(data)
        accept(current)
        setUnavailable(false)
        try{localStorage.setItem(cacheKey,JSON.stringify(current))}catch{}
      }).catch(()=>{if(!signal.aborted)setUnavailable(true)})
      get<Snapshot>('rising-data/public/rising.json').then(data=>{
        if(signal.aborted)return
        acceptStories(data)
        if(data.generated===newest)try{localStorage.setItem(blogCache,JSON.stringify(data))}catch{}
        setBlogsOffline(false)
      }).catch(()=>{if(!signal.aborted)setBlogsOffline(true)})
    }
    refresh()
    const id=setInterval(refresh,30*60*1000)
    document.addEventListener('visibilitychange',refresh)
    return ()=>{clearInterval(id);controller.abort();document.removeEventListener('visibilitychange',refresh)}
  },[cycle,base])
  const scope=useScope()
  const visible=useMemo(()=>edition&&scopeEdition(edition,scope),[scope,edition])
  const articles=useMemo(()=>stories.concat(links).filter(s=>!scope.hideArxiv||!arxiv(s)),[scope,stories,links])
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
