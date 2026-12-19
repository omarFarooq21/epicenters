import React,{useEffect,useMemo,useRef,useState} from 'react'
import {Search,X} from 'lucide-react'
import {journalMatches,type Journal} from '../lib/venues'
import {journalWindow,mapWorks,worksURL,type JournalWindow} from '../lib/journal-works'
import {mergeLists,cityKey,searchPredicate,type Paper,type Directory} from '../lib/research'
import {JournalList} from './Scope'
import World,{cluster} from './World'
import Feed from './Feed'

const empty=new Set<string>()
const fmt=(n:number)=>n.toLocaleString('en-US')
type Sample={range:JournalWindow,rows:Paper[]}
type Batch=Sample&{page:number,scanned:number,total:number}
async function read(url:string|URL,signal:AbortSignal,gzip=false){
  const res=await fetch(url,{signal:AbortSignal.any([signal,AbortSignal.timeout(30000)])})
  if(!res.ok||!res.body)throw Error('Unavailable')
  return gzip?new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).json():res.json()
}
function useJournalWorks(sources:Journal[]){
 const [batch,setBatch]=useState<Batch|null>(null),[busy,wait]=useState(false),[error,fail]=useState(false)
 const directory=useRef<Directory|null>(null),job=useRef<AbortController|null>(null)
 async function load(previous:Batch|null,seed=false){
   job.current?.abort()
   const request=new AbortController()
   job.current=request
   const signal=request.signal
   fail(false);wait(true)
   try{
     if(seed&&sources.every(j=>j.reason==='specialty')&&typeof DecompressionStream!=='undefined'){
       try{
         const sample:Sample=await read('./specialty.bin',signal,true)
         const rows=sample.rows.filter(p=>sources.some(j=>p.sourceId===j.id))
         if(rows.length&&!signal.aborted){
           setBatch({rows,range:sample.range,page:0,scanned:0,total:0})
           return
         }
       }catch{signal.throwIfAborted()}
     }
     const range=previous?.range||journalWindow(Date.now()),page=(previous?.page||0)+1
     const [places,data]=await Promise.all([
       directory.current||read('./places.json',signal),
       read(worksURL(sources,range,page),signal)
     ])
     signal.throwIfAborted()
     directory.current=places
     const result=mapWorks(data,places,sources,range)
     setBatch({range,page,rows:mergeLists(previous?.rows||[],result.rows),
       scanned:(previous?.scanned||0)+result.scanned,total:result.scanned?result.count:0})
   }catch{if(!signal.aborted)fail(true)}
   finally{if(!signal.aborted)wait(false)}
 }
 useEffect(()=>{
   if(sources.length&&sources.length<=12)void load(null,true)
   return ()=>job.current?.abort()
 },[sources])
 return {batch,busy,error,load}
}
type Props={term:string,saved:Set<string>,detail:(p:Paper,close:()=>void)=>React.ReactNode}
export default function JournalMap({term,saved,detail}:Props){
 const sources=useMemo(()=>journalMatches(term),[term])
 const {batch,busy,error,load}=useJournalWorks(sources)
 const [query,search]=useState(''),[city,pick]=useState(''),[paper,show]=useState<Paper|null>(null)
 const [hot,highlight]=useState(''),[hover,onHover]=useState('')
 const panel=useRef<HTMLElement>(null)
 const rows=useMemo(()=>batch?.rows.filter(searchPredicate(query,''))||[],[batch,query])
 const groups=useMemo(()=>cluster(rows),[rows])
 const selected=groups.find(g=>g.id===city)
 const title=sources.length===1?sources[0].name:term.charAt(0).toUpperCase()+term.slice(1)+' · '+sources.length+' journals'
 const valid=!!sources.length&&sources.length<=12
 const more=batch&&batch.page>0&&batch.scanned<batch.total
 function choose(id:string){
   pick(id===city?'':id);show(null);highlight('')
   if(id&&window.innerWidth<=800)panel.current?.scrollIntoView({block:'start'})
 }
 const retry=()=>{choose('');void load(more?batch:null)}
 const message=!valid?'Choose one journal from the list.':busy?'Loading OpenAlex papers…':error?'OpenAlex unavailable. Try again shortly.':
   !batch?.rows.length?'No papers with a known institution location on this page.':'No matches in loaded papers.'
 return <main className="research journal-map">
   <header className="journal-header">
    <a href="#research">← Research map</a><JournalList/>
    <div className="search"><Search size={18}/><input aria-label="Search mapped journal papers" placeholder="Search mapped papers and institutions" value={query} onChange={e=>{search(e.target.value);choose('')}}/></div>
   </header>
   <div className="workspace">
    <section className="mapcol">
     <div className="map-actions"><h1 title={title}>{valid?title:'Journal explorer'}</h1>
       {sources.length===1&&<a href={'https://openalex.org/'+sources[0].id} target="_blank" rel="noreferrer">OpenAlex ↗</a>}
     </div>
     <div className="mapbox">
       <World groups={groups} labels reset={0} hot={paper?cityKey(paper.place):hot} selected={city} onChoose={choose} focus={paper?cityKey(paper.place):city} latest={empty} onHover={onHover}/>
       <div className="map-summary" aria-label="Results on the map">
        <strong>{fmt(rows.length)} papers</strong><span>{fmt(groups.length)} cities · {new Set(groups.map(g=>g.place[1])).size} countries</span>
       </div>
       {!rows.length&&<div className="emptyMap">{message}</div>}
     </div>
     <div className="map-period">
       {batch&&<span>Published {batch.range.from} – {batch.range.to}</span>}
       {valid&&<details><summary>Coverage</summary>
        <p>Articles and reviews with a DOI. Each paper appears once at the first institution we can locate by ROR ID. Unmatched papers are omitted. OpenAlex may have indexing gaps.</p>
        <ul>{sources.map(j=><li key={j.id}><a href={'#journals?q='+j.id}>{j.name}</a></li>)}</ul>
       </details>}
     </div>
    </section>
    <section ref={panel} className="feed">
     <div className="feedhead"><h2>{selected?selected.place[0]:'Journal papers'}</h2>
      {selected&&<button aria-label="Clear selected city" onClick={()=>choose('')}><X size={18}/></button>}
     </div>
     {valid&&<div className="journal-progress" role="status">
       {batch?.page===0?'OpenAlex · dated sample':batch?'OpenAlex · '+fmt(batch.scanned)+' of '+fmt(batch.total)+' records checked':''}
       {busy?' Loading…':error?<><span> Could not reach OpenAlex.</span><button onClick={retry}>Retry</button></>:
         more?batch.page<100?<button onClick={retry}>Load more</button>:' · Page limit reached':
         <button onClick={retry}>{batch?.page===0?'Check latest papers':'Refresh'}</button>}
     </div>}
     <Feed basis="published" rows={selected?.papers||rows} resetKey={JSON.stringify([query,city,batch?.range])} saved={saved} hover={hover} hidden={!!paper} fine={false} highlight={highlight} select={show}
       empty={<div className="empty">{message}</div>}/>
     {paper&&detail(paper,()=>show(null))}
    </section>
   </div>
 </main>
}
