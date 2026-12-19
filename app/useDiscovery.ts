import {useEffect,useMemo,useRef,useState} from 'react'
import {useScope} from './Scope'
import {accepts,arxiv} from '../lib/venues'
import {dedupe,type Source} from '../lib/signals'
import {loadModel,searchIndex,searchTerms,type readModel} from '../lib/semantic'
import {fetchPage,type Provider,type Page} from '../lib/discovery'
import type {Paper} from '../lib/research'

const preference='epicenters.liveSearch'
const providers:Provider[]=['OpenAlex','GitHub','Hacker News']
type State={key:string,pending:Provider[],failed:Provider[],rows:Source[],page:number,more:boolean,provider:Provider}
const initial=(key:string):State=>({key,pending:key?[...providers]:[],failed:[],rows:[],page:0,more:false,provider:'OpenAlex'})

// Cache successful first pages only in this tab. Changing filters never repeats a request.
const cache=new Map<string,{time:number,page:Page}>()
async function first(provider:Provider,terms:string[],signal:AbortSignal){
  const key=provider+'|'+terms[0]
  const found=cache.get(key)
  if(found&&Date.now()-found.time<300000)return found.page
  const page=await fetchPage(provider,terms,1,signal)
  signal.throwIfAborted()
  if(cache.size>=36)cache.delete(cache.keys().next().value!)
  cache.set(key,{time:Date.now(),page})
  return page
}

function useLive(query:string){
  const [enabled,setEnabled]=useState(()=>{try{return localStorage.getItem(preference)!=='off'}catch{return true}})
  const [cycle,retry]=useState(0)
  const terms=useMemo(()=>searchTerms(query),[query])
  const active=!!terms.length&&terms[0].length>=2&&terms[0].length<=180
  const key=enabled&&active?terms[0]:''
  const [state,set]=useState(()=>initial(''))
  const controller=useRef<AbortController|null>(null)
  function toggle(){
    try{localStorage.setItem(preference,enabled?'off':'on')}catch{}
    setEnabled(!enabled)
    if(enabled)cache.clear()
  }
  useEffect(()=>{
    set(initial(key))
    if(!key)return
    const request=new AbortController()
    controller.current=request
    const signal=request.signal
    async function run(provider:Provider){
      try{
        const page=await first(provider,terms,signal)
        if(signal.aborted)return
        const paper=provider==='OpenAlex'||provider==='Crossref'
        set(prev=>({...prev,rows:prev.rows.concat(page.rows),pending:prev.pending.filter(p=>p!==provider),
          ...(paper?{page:1,more:page.more,provider}:{})}))
      }catch{
        if(signal.aborted)return
        set(prev=>({...prev,failed:[...prev.failed,provider],
          pending:prev.pending.filter(p=>p!==provider).concat(provider==='OpenAlex'?['Crossref']:[])}))
        if(provider==='OpenAlex')void run('Crossref')
      }
    }
    const timer=setTimeout(()=>providers.forEach(p=>void run(p)),750)
    return ()=>{clearTimeout(timer);request.abort()}
  },[key,terms,cycle])
  const current=state.key===key?state:initial(key)
  async function next(){
    const {more,page,provider,pending}=current
    const signal=controller.current?.signal
    if(!more||!signal||signal.aborted||pending.includes(provider))return
    set(prev=>({...prev,pending:[...prev.pending,provider],failed:prev.failed.filter(p=>p!==provider)}))
    try{
      const data=await fetchPage(provider,terms,page+1,signal)
      if(!signal.aborted)set(prev=>({...prev,rows:prev.rows.concat(data.rows),page:page+1,more:data.more}))
    }catch{
      if(!signal.aborted)set(prev=>({...prev,failed:[...prev.failed,provider]}))
    }finally{
      if(!signal.aborted)set(prev=>({...prev,pending:prev.pending.filter(p=>p!==provider)}))
    }
  }
  const services:Provider[]=[current.provider,'GitHub','Hacker News']
  const available=services.filter(p=>!current.failed.includes(p)&&!current.pending.includes(p))
  return {...current,available,active,terms,enabled,toggle,next,retry:()=>retry(n=>n+1)}
}

export function useSearch(query:string,watched:boolean,samples:Source[],stories:Source[],papers:Paper[]){
  const active=!!query||watched
  const [encode,setEncode]=useState<ReturnType<typeof readModel>>()
  const [offline,setOffline]=useState(false)
  const scope=useScope()
  const live=useLive(query)
  useEffect(()=>{
    if(!active||encode)return
    let present=true
    loadModel().then(fn=>{if(present){setEncode(()=>fn);setOffline(false)}})
      .catch(()=>{if(present)setOffline(true)})
    return ()=>{present=false}
  },[active,encode])
  const index=useMemo(()=>{
    if(!active)return
    const registrations=papers.map((paper):Source=>({
      kind:'Paper',title:paper.title,date:new Date(paper.time).toISOString().slice(0,10),dateBasis:'Registered',
      detail:[paper.author,paper.affiliation,paper.journal].filter(Boolean).join(' · '),
      url:'https://doi.org/'+paper.doi,orgs:[],context:''
    }))
    // Bound embedding memory on phones. Older loaded records retain keyword and alias matches.
    return searchIndex(dedupe([...samples,...stories,...registrations]),encode,samples.length+stories.length+5000)
  },[active,samples,stories,papers,encode])
  const results=useMemo(()=>{
    if(!query||!index)return []
    const remote=live.rows.filter(row=>row.kind==='Paper'?accepts(row,scope):!scope.hideArxiv||!arxiv(row))
    return index(query,Infinity,remote)
  },[index,query,live.rows,scope])
  return {index,live,results,mode:encode?'Semantic + keyword':offline?'Keyword only · model unavailable':'Keyword · loading semantic model…'}
}
