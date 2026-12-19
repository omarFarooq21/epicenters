import {useEffect,useMemo,useRef,useState} from 'react'
import {useScope} from './Scope'
import {accepts,arxiv} from '../lib/venues'
import {dedupe,type Source} from '../lib/signals'
import {clean,loadModel,prepareVectors,searchIndex,searchTerms,type readModel} from '../lib/semantic'
import {fetchPage,providers,sourceNames,type Provider,type Page} from '../lib/discovery'
import type {Paper} from '../lib/research'

const preference='epicenters.liveSearch'
type State={key:string,pending:Provider[],failed:Provider[],rows:Source[],page:number,more:boolean,provider:Provider}
const cache=new Map<string,{time:number,page:Page}>()
const cacheKey=(p:Provider,q:string)=>p+'|'+q
function cached(provider:Provider,key:string){
  const found=cache.get(cacheKey(provider,key))
  return found&&Date.now()-found.time<300000?found.page:undefined
}

// Revisit a query without first rendering empty counters or waiting for the debounce.
function initial(key:string):State{
  const state:State={key,pending:[],failed:[],rows:[],page:0,more:false,provider:'OpenAlex'}
  if(key)for(const p of providers){
    const data=cached(p,key)
    if(!data){state.pending.push(p);continue}
    state.rows.push(...data.rows)
    if(p==='OpenAlex'){state.more=data.more;state.page=1}
  }
  return state
}

function useLive(query:string,submitted:boolean){
  const [enabled,setEnabled]=useState(()=>{try{return localStorage.getItem(preference)!=='off'}catch{return true}})
  const [cycle,retry]=useState(0)
  const normalized=clean(query)
  const terms=useMemo(()=>searchTerms(normalized),[normalized])
  const active=normalized.length>=2&&normalized.length<=180
  const key=enabled&&active?normalized:''
  const seed=useMemo(()=>initial(key),[key,cycle])
  const [state,set]=useState(seed)
  const controller=useRef<AbortController|null>(null)
  const flush=useRef<(()=>void)|null>(null)
  function toggle(){
    try{localStorage.setItem(preference,enabled?'off':'on')}catch{}
    setEnabled(!enabled)
    if(enabled){controller.current?.abort();cache.clear()}
  }
  useEffect(()=>{
    set(seed)
    if(!key)return
    const request=new AbortController()
    controller.current=request
    const signal=request.signal
    async function run(provider:Provider){
      try{
        const page=cached(provider,key)??await fetchPage(provider,terms,1,signal)
        if(signal.aborted)return
        const id=cacheKey(provider,key)
        if(!cached(provider,key)){
          if(cache.size>=72)cache.delete(cache.keys().next().value!)
          cache.set(id,{time:Date.now(),page})
        }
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
    const start=()=>{
      if(flush.current!==start||signal.aborted)return
      flush.current=null
      clearTimeout(timer)
      seed.pending.forEach(p=>void run(p))
    }
    flush.current=start
    const timer=setTimeout(start,350)
    return ()=>{clearTimeout(timer);request.abort();flush.current=null}
  },[key,terms,seed])
  // Enter, a saved search or an explicit link bypasses the typing delay.
  useEffect(()=>{if(submitted)flush.current?.()},[submitted,seed])
  const current=state.key===key?state:seed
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
  const available=[current.provider,...providers.slice(1)].filter(p=>!current.failed.includes(p)&&!current.pending.includes(p))
  const status=!enabled?'On this device only':!active?'Enter 2 to 180 letters or digits for live results.':
    current.pending.length?'Searching '+sourceNames(current.pending).join(', ')+'…':
    !available.length?'Showing local results only.':'Local results and '+sourceNames(available).join(' · ')
  return {...current,status,active,terms,enabled,toggle,next,retry:()=>retry(n=>n+1)}
}

type Encoder=ReturnType<typeof readModel>
type Prepared={rows:Source[],encode:Encoder,vectors:Map<Source,Float32Array>}
export function useSearch(query:string,watched:boolean,samples:Source[],stories:Source[],papers:Paper[],submitted=false,base='./'){
  const active=!!query||watched
  const [prepared,setPrepared]=useState<Prepared>()
  const [offline,setOffline]=useState(false)
  const scope=useScope()
  const live=useLive(query,submitted)
  const rows=useMemo(()=>{
    const registrations=papers.map((paper):Source=>({
      kind:'Paper',title:paper.title,date:new Date(paper.time).toISOString().slice(0,10),dateBasis:'Registered',
      detail:[paper.author,paper.affiliation,paper.journal].filter(Boolean).join(' · '),
      url:'https://doi.org/'+paper.doi,orgs:[],context:''
    }))
    return dedupe([...samples,...stories,...registrations])
  },[samples,stories,papers])
  const limit=samples.length+stories.length+5000
  useEffect(()=>{
    if(!active||prepared?.rows===rows)return
    const controller=new AbortController()
    loadModel(base).then(async encode=>{
      if(controller.signal.aborted)return
      const vectors=await prepareVectors(rows,encode,limit,controller.signal)
      if(vectors&&!controller.signal.aborted){setPrepared({rows,encode,vectors});setOffline(false)}
    }).catch(()=>{if(!controller.signal.aborted)setOffline(true)})
    return ()=>controller.abort()
  },[active,base,rows,limit,prepared])
  const ready=prepared?.rows===rows?prepared:undefined
  const index=useMemo(()=>searchIndex(rows,ready?.encode,limit,ready?.vectors),[rows,limit,ready])
  const results=useMemo(()=>{
    if(!query)return []
    const remote=live.rows.filter(row=>row.kind==='Paper'?accepts(row,scope):!scope.hideArxiv||!arxiv(row))
    return index(query,Infinity,remote)
  },[index,query,live.rows,scope])
  return {index,live,results,mode:ready?'Semantic + keyword':offline?'Keyword only · model unavailable':'Keyword · loading semantic model…'}
}
