'use client'
import React,{memo,useDeferredValue,useMemo,useEffect,useRef,useState} from 'react'
import {Bookmark,CalendarDays,ChevronDown,Check,SlidersHorizontal,Star,Trash2,X} from 'lucide-react'
import {searchPredicate,country,norm,region,type Paper,regions} from '../lib/research'
import {registrationRange} from '../lib/archive'
import {duration,intervalSets,topic,topics,empty,type Filters} from '../lib/analytics'
export function pref<T>(key:string,fallback:T):T{
 if(typeof window==='undefined')return fallback
 try{return JSON.parse(localStorage.getItem('epicenters.'+key)??'null')??fallback}catch{return fallback}
}
export function save(key:string,value:unknown){try{localStorage.setItem('epicenters.'+key,JSON.stringify(value))}catch{}}
export function matcher(f:Filters,q:string,saved:Set<string>){
 const test=searchPredicate(q,f.exclude)
 const institution=norm(f.institution),author=norm(f.author),publisher=norm(f.publisher)
 return (p:Paper)=>{

 if(f.area&&region(p.place)!==f.area||f.country&&country(p.place[1])!==f.country||f.city&&p.place[0]!==f.city||f.journal&&p.journal!==f.journal||f.kind&&(p.kind||'Journal article')!==f.kind||f.match&&p.match!==f.match||f.onlySaved&&!saved.has(p.doi))return false
 if(f.from&&(!p.published||p.published<f.from)||f.to&&(!p.published||p.published>f.to))return false
 if(f.topics.length&&!f.topics.includes(topic(p)))return false
 if(institution&&!norm(p.affiliation).includes(institution)||author&&!norm(p.authors||p.author).includes(author)||publisher&&!norm(p.publisher||'').includes(publisher))return false
 return test(p)
 }
}
const Options=memo(function Options({options,value}:{options:string[],value:string}){
 const all=value&&!options.includes(value)?options.concat(value):options
 return <><option value="">All</option>{all.map(s=><option key={s}>{s}</option>)}</>
})
function Popup({close,children}:{close:()=>void,children:React.ReactNode}){
 const ref=useRef<HTMLDialogElement>(null)
 useEffect(()=>{ref.current?.showModal()},[])
 return <dialog ref={ref} className="settings" onClose={close} onClick={e=>{if(e.target===e.currentTarget)close()}}><article>{children}</article></dialog>
}
type SavedView={name:string,filters:Filters,q:string}
export function FilterDialog({filters,q,records,apply,close,saved}:{filters:Filters,q:string,records:Paper[],apply:(v:Filters,query:string)=>void,close:()=>void,saved:Set<string>}){
 const [f,set]=useState(filters),[query,edit]=useState(q),[name,rename]=useState('')
 const [views,store]=useState<SavedView[]>(()=>pref('views',[]))
 const update=(v:SavedView[])=>{save('views',v);store(v)}
 const choices=(fn:(p:Paper)=>string,data=records)=>[...new Set(data.map(fn))].filter(Boolean).sort((a,b)=>a.localeCompare(b))
 function change(k:keyof Filters,v:string){
   const next={...f,[k]:v}
   if(k==='area'){next.country='';next.city=''}
   if(k==='country')next.city=''
   set(next)
 }
 function input(k:keyof Filters,label:string,options?:string[],type='text'){
  const value=String(f[k])
  return <label key={k}>{label}{options?<select value={value} onChange={e=>change(k,e.target.value)}><Options options={options} value={value}/></select>:<input type={type} value={value} onChange={e=>change(k,e.target.value)}/>}</label>
 }
 const data=useMemo(()=>f.area?records.filter(p=>region(p.place)===f.area):records,[records,f.area])
 const countries=useMemo(()=>choices(p=>country(p.place[1]),data),[data])
 const cities=useMemo(()=>choices(p=>p.place[0],f.country?data.filter(p=>country(p.place[1])===f.country):data),[data,f.country])
 const journals=useMemo(()=>choices(p=>p.journal),[records])
 const matches=useMemo(()=>choices(p=>p.match),[records])
 const deferred=useDeferredValue(f),keywords=useDeferredValue(query)
 const count=useMemo(()=>records.filter(matcher(deferred,keywords,saved)).length,[records,deferred,keywords,saved])
 const bad=!!(f.from&&f.to&&f.from>f.to)
 return <Popup close={close}><header><SlidersHorizontal size={19}/>Research filters<button aria-label="Close filters" onClick={close}><X size={20}/></button></header>
   {views.length>0&&<div className="viewlist">{views.map(v=><span key={v.name}><button onClick={()=>{set(v.filters);edit(v.q);rename(v.name)}}>{v.name}</button><button aria-label={'Remove '+v.name} onClick={()=>update(views.filter(s=>s!==v))}><X size={13}/></button></span>)}</div>}
   <div className="topiclabel">Research topics <small>Estimated from title and venue</small></div>
   <div className="topiclist">{topics.map(t=><button key={t} aria-pressed={f.topics.includes(t)} onClick={()=>set({...f,topics:f.topics.includes(t)?f.topics.filter(x=>x!==t):[...f.topics,t]})}>{t}</button>)}</div>
   <div className="formgrid">
    <label>Keywords<input value={query} onChange={e=>edit(e.target.value)}/></label>
    {input('exclude','Exclude phrases (comma separated)')}
    {input('area','Region',regions)}{input('country','Country',countries)}
    {input('city','City',cities)}
    {input('institution','Institution contains')}
    {input('author','Author contains')}{input('kind','Publication type',['Journal article','Conference paper','Posted content'])}
    {input('journal','Journal or venue',journals)}{input('publisher','Publisher contains')}
    {input('from','Published from',undefined,'date')}{input('to','Published through',undefined,'date')}
    {input('match','Location match',matches)}
    <button className="savedfilter" aria-pressed={f.onlySaved} onClick={()=>set({...f,onlySaved:!f.onlySaved})}><Bookmark size={15}/>Saved papers only</button>
   </div>
   {bad&&<p className="gold">The end date must follow the start date.</p>}
   <div className="saveview"><input placeholder="Name this filter preset" aria-label="Preset name" value={name} onChange={e=>rename(e.target.value)}/><button disabled={bad||!name.trim()} onClick={()=>{update([...views.filter(v=>v.name!==name.trim()),{name:name.trim(),filters:f,q:query}]);rename('')}}><Star size={15}/>Save preset</button></div>
   <div className="actions"><button onClick={()=>{set(empty);edit('');rename('')}}><Trash2 size={15}/>Clear all</button><button className="primary" disabled={bad} onClick={()=>apply(f,query)}>Show {count.toLocaleString('en-US')} papers</button></div>
 </Popup>
}
export function Intervals({tick,change,label}:{tick:number,change:(n:number)=>void,label?:string}){
 const [open,toggle]=useState(false),[amount,setAmount]=useState('5'),[unit,setUnit]=useState(60000)
 const host=useRef<HTMLDivElement>(null)
 const choose=(n:number)=>{change(n);toggle(false)}
 useEffect(()=>{
  const away=(e:PointerEvent)=>{if(!host.current?.contains(e.target as Node))toggle(false)}
  const key=(e:KeyboardEvent)=>{if(open&&e.key==='Escape'){e.stopPropagation();toggle(false)}}
  document.addEventListener('pointerdown',away);document.addEventListener('keydown',key,true)
  return ()=>{document.removeEventListener('pointerdown',away);document.removeEventListener('keydown',key,true)}
 },[open])
 const value=Number(amount)*unit
 return <div ref={host} className="intervals">
   <button className="chooseinterval" aria-label={'Chart interval '+(label||duration(tick))} aria-expanded={open} onClick={()=>toggle(!open)}>{label||duration(tick)}<ChevronDown size={14}/></button>
   {open&&<div className="intervalmenu">
    <strong>Chart interval</strong>
    {[...intervalSets].reverse().map(g=><div key={g.label}><small>{g.label}</small>
     <div>{g.items.map(n=><button aria-pressed={tick===n*g.factor} key={n} onClick={()=>choose(n*g.factor)}>{duration(n*g.factor)}</button>)}</div></div>)}
    <form onSubmit={e=>{e.preventDefault();if(value>0&&value<=Number.MAX_SAFE_INTEGER/100)choose(value)}}>
      <input aria-label="Interval length" required type="number" min="1" value={amount} onChange={e=>setAmount(e.target.value)}/>
      <select aria-label="Interval unit" value={unit} onChange={e=>setUnit(+e.target.value)}>{intervalSets.map(g=><option key={g.label} value={g.factor}>{g.label}</option>)}</select>
      <button className="primary" aria-label="Apply custom interval" disabled={!Number.isSafeInteger(value)||value<1||value>Number.MAX_SAFE_INTEGER/100}><Check size={16}/>Set</button>
    </form>
    <p>Crossref usually reports whole seconds. Finer bars preserve the supplied timestamps.</p>
   </div>}
 </div>
}
export function HistoryDialog({close,load,show,first,last,count,busy}:{close:()=>void,show:(a:number,b:number)=>void,load:(a:number,b:number)=>void,first:number,last:number,count:number,busy:boolean}){
 const stamp=(n:number)=>new Date(n).toISOString().slice(0,16)
 const [initial]=useState(()=>registrationRange(last))
 const [from,start]=useState(initial.from),[until,end]=useState(initial.through)
 const utc=(s:string)=>Date.parse(s+':00Z')
 const a=utc(from),b=Math.min(Date.now(),utc(until)+59999)
 return <Popup close={close}><header><CalendarDays size={20}/>Registration history<button onClick={close} aria-label="Close history"><X/></button></header>
  <p>{count?<><strong>Latest loaded</strong> {stamp(last).replace('T',' ')} UTC<br/>
   Earliest loaded {stamp(first).replace('T',' ')} UTC<br/>
   {count.toLocaleString('en-US')} papers on this device. Coverage may have gaps.</>:'No registrations loaded yet. Choose a time range to retrieve papers from Crossref.'}</p>
  <div className="formgrid">
   <label>Through (UTC)<input type="datetime-local" value={until} max={stamp(Date.now())} onChange={e=>end(e.target.value)}/></label>
   <label>From (UTC)<input type="datetime-local" value={from} max={stamp(Date.now())} onChange={e=>start(e.target.value)}/></label>
  </div>
  <p>Both minutes are included. Show only registrations already on this device or retrieve the selected interval from Crossref. A long download can require many pages. Stop at any time to keep partial results.</p>
  <div className="actions"><button disabled={!(a>0&&b>=a)} onClick={()=>show(a,b+1)}>Show loaded</button><button className="primary" disabled={busy||!(a>0&&b>=a)} onClick={()=>load(a,b)}>{busy?'Sync in progress':'Load and show'}</button></div>
 </Popup>
}
