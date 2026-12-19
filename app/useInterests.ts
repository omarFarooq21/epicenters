import {useEffect,useRef,useState} from 'react'
import {favorites,learn,readInterests,type Category,type Interests} from '../lib/interests'
import type {Source} from '../lib/signals'
import {storagePrefix} from '../lib/browser'

const key=storagePrefix+'blogInterests.v1'
type Settings={enabled:boolean,profile:Interests}
let memory:Settings={enabled:true,profile:{}}
let recent:{category:Category,time:number,articles:Source[]}|undefined

function settings():Settings{
  try{
    const raw=localStorage.getItem(key)
    if(raw==='off')return {enabled:false,profile:{}}
    const profile=readInterests(JSON.parse(raw||'{}'))
    if(raw&&raw!==JSON.stringify(profile))localStorage.setItem(key,JSON.stringify(profile))
    return {enabled:true,profile}
  }catch{return memory}
}

function save(next:Settings){
  memory=next
  try{localStorage.setItem(key,next.enabled?JSON.stringify(next.profile):'off')}catch{}
  window.dispatchEvent(new Event(key))
}

export function useBlogInterests(){
  const [value,set]=useState(settings)
  useEffect(()=>{
    function refresh(){
      const next=settings()
      if(!next.enabled||!favorites(next.profile).length)recent=undefined
      set(next)
    }
    const sync=(e:StorageEvent)=>{if(!e.key||e.key===key)refresh()}
    window.addEventListener('storage',sync)
    window.addEventListener(key,refresh)
    return ()=>{window.removeEventListener('storage',sync);window.removeEventListener(key,refresh)}
  },[])
  const matched=recent&&value.profile[recent.category]&&Date.now()-recent.time<300000?recent.articles:[]
  return {...value,matched,clear:()=>save({enabled:value.enabled,profile:{}}),
    toggle:()=>save({enabled:!value.enabled,profile:{}})}
}

// Count once for a deliberate search. Late providers and filter changes can
// update the in-memory reading list without increasing the category weight.
export function usePaperInterest(query:string,category?:Category,submitted=false,rows?:Source[]){
  const recorded=useRef(false)
  const latest=useRef(rows)
  useEffect(()=>{recorded.current=false},[query])
  useEffect(()=>{
    latest.current=rows
    if(recorded.current&&recent&&rows&&category===recent.category){
      recent.articles=rows.filter(r=>r.kind==='Article').slice(0,8)
    }
  },[rows,category])
  useEffect(()=>{
    if(!query||!category||recorded.current||!settings().enabled)return
    function record(topic:Category){
      const current=settings()
      if(!current.enabled||recorded.current)return
      recorded.current=true
      recent={category:topic,time:Date.now(),articles:latest.current?.filter(r=>r.kind==='Article').slice(0,8)||[]}
      save({enabled:true,profile:learn(current.profile,topic)})
    }
    if(submitted){record(category);return}
    const timer=setTimeout(()=>record(category),1200)
    return ()=>clearTimeout(timer)
  },[query,category,submitted])
}
