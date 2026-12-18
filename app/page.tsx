'use client'
import React,{useCallback,useDeferredValue,useEffect,useMemo,useRef,useState} from 'react'
import {Bookmark,CalendarDays,ChevronRight,Download,SlidersHorizontal,ArrowDownWideNarrow,BookOpen,ChartNoAxesColumn,Check,ChevronDown,ChevronLeft,CircleHelp,Copy,Globe2,MapPin,Maximize2,Minimize2,Pause,Play,Radio,RefreshCw,Search,SearchX,Tag,X} from 'lucide-react'
import ScopeBar,{ScopeContext} from './Scope'
import {accepts,defaults,type Scope} from '../lib/venues'
import World,{cluster,type City} from './World'
import Blogs from './Blogs'
import Intelligence from './Intelligence'
import Radar from './Radar'
import {bases,dated,timeGrid,binCounts,formatEdge,rangeLabel,type Grid,type Range,type Basis,type Span} from '../lib/timeline'
import Feed,{day} from './Feed'
import {olderThan} from '../lib/archive'
import {usePapers} from './usePapers'
import {type Paper,country,cityKey,norm,regions,searchable} from '../lib/research'
import {HOUR,defaultInterval,duration,clock,axisLabel,topic,empty,type Filters,toCSV} from '../lib/analytics'
import {pref,save,matcher,FilterDialog,HistoryDialog,Intervals} from './Tools'
const number=(n:number)=>n.toLocaleString('en-US')
function Clock(){
 const [now,setNow]=useState(0)
 useEffect(()=>{setNow(Date.now());const t=setInterval(()=>setNow(Date.now()),1000);return ()=>clearInterval(t)},[])
 return <div className="clock"><span>{now?day(now):''}</span><b>{now?clock(now):'--:--:--'}</b> UTC</div>
}
function Choice({value,placeholder,items,choose,icon}:{value:string,placeholder:string,items:string[],choose:(x:string)=>void,icon:React.ReactNode}){
 const [open,toggle]=useState(false),[filter,setFilter]=useState('')
 const target=useRef<HTMLDivElement>(null)
 useEffect(()=>{
   function away(e:PointerEvent){if(!target.current?.contains(e.target as Node))toggle(false)}
   function key(e:KeyboardEvent){if(e.key==='Escape')toggle(false)}
   document.addEventListener('pointerdown',away);document.addEventListener('keydown',key)
   return ()=>{document.removeEventListener('pointerdown',away);document.removeEventListener('keydown',key)}
 },[])
 const [limit,more]=useState(40)
 const list=useMemo(()=>{
   if(!open||!filter)return items
   const keyword=norm(filter)
   return items.filter(x=>norm(x).includes(keyword))
 },[items,filter,open])
 return <div className="choice" ref={target}>
  <button aria-expanded={open} className={'trigger '+(value?'filtered':'')} onClick={()=>{toggle(!open);setFilter('');more(40)}}>{icon}<span>{value||placeholder}</span><ChevronDown size={14}/></button>
  {open&&<div className="menu" onScroll={e=>{const el=e.currentTarget;if(el.scrollTop+el.clientHeight>el.scrollHeight-160&&limit<list.length)more(n=>n+40)}}>
   {items.length>10&&<input placeholder="Filter venues" autoFocus aria-label="Filter venues" value={filter} onChange={e=>{setFilter(e.target.value);more(40)}}/>}
   {['',...list.slice(0,limit)].map(x=><button key={x} className={x===value?'picked':''} onClick={()=>{choose(x);toggle(false)}}><span>{x||placeholder}</span>{x===value&&<Check size={15}/>}</button>)}
   {limit<list.length&&<button onClick={()=>more(n=>n+40)}>More venues</button>}{!list.length&&<p>No results</p>}
  </div>}
 </div>
}
function Timeline({preview,all,grid,interval,setTick,position,seek,playing,toggle,live,prev,next,history,speed,setSpeed,anchored,basis,setBasis,span,choose,omitted,bounds}:{
 preview?:number[],all:Paper[],grid:Grid,interval:number,setTick:(t:number)=>void,position:number,seek:(v:number)=>void,playing:boolean,toggle:()=>void,live:()=>void,prev?:()=>void,next?:()=>void,history:()=>void,speed:number,setSpeed:(n:number)=>void,anchored:boolean,basis:Basis,setBasis:(b:Basis)=>void,span:Span,choose:(v:string)=>void,omitted:number,bounds:[number,number]
}){
 const [hover,setHover]=useState(-1)
 const {start,end,tick,edges}=grid
 const bars=useMemo(()=>preview??binCounts(all,edges),[preview,all,edges])
 const count=bars.length,peak=Math.max(1,...bars)
 const full=position===count,dateOnly=basis==='published'
 const indexAt=(e:React.PointerEvent)=>{
   const b=e.currentTarget.getBoundingClientRect()
   return Math.min(count-1,Math.max(0,Math.floor((e.clientX-b.left)/b.width*count)))
 }
 const active=span!=='bars'?span:interval===50000?'1h':interval===300000?'6h':interval===1200000?'1d':'bars'
 const ranges=[['1m','1 min'],['1h','1 hour'],['6h','6 hours'],['1d','1 day'],['7d','7 days'],['30d','30 days'],['1Y','1 year'],['10Y','10 years'],['loaded','All loaded']]
 const edge=(t:number)=>dateOnly?new Date(t).toISOString().slice(0,10):formatEdge(t,tick)
 const describe=(i:number,j:number)=>dateOnly?edge(edges[i])+' – '+edge(edges[j]-1):rangeLabel(edges[i],edges[j],tick)
 const sparse=tick<1000&&all.length>0&&all.every(p=>p.time%1000===0)
 return <div className="timeline precise">
   <div className="timehead">
     <ChartNoAxesColumn size={18}/><h3>Activity</h3>
     <label className="time-select"><select aria-label="Time basis" value={basis} onChange={e=>setBasis(e.target.value as Basis)}>
      {Object.entries(bases).map(([v,label])=><option key={v} value={v}>{label}</option>)}
     </select><ChevronDown size={14}/></label>
     {!dateOnly&&<Intervals tick={tick} label={!grid.uniform?'Auto':undefined} change={setTick}/>}
     <div className="pages">
       <button aria-label="Earlier activity" title="Earlier activity" disabled={!prev} onClick={prev}><ChevronLeft size={17}/></button>
       <button aria-label="Later activity" title="Later activity" disabled={!next} onClick={next}><ChevronRight size={17}/></button>
     </div>
     {(!full||anchored)&&<button className="return" onClick={live}>Latest</button>}
     <button className="history" aria-label="Load registration history" title="Load registration history" onClick={history}><CalendarDays size={16}/> <span>History</span></button>
     <label className="time-select span-select"><select aria-label="Time range" value={active} onChange={e=>choose(e.target.value)}>
       {active==='bars'&&<option value="bars">72 bars</option>}
       {ranges.filter(([v])=>!dateOnly||!['1m','1h','6h','1d'].includes(v)).map(([v,label])=><option key={v} value={v}>{label}</option>)}
       {active==='custom'&&<option value="custom">Custom</option>}
       <option value="pick">Choose dates…</option>
     </select><ChevronDown size={14}/></label>
   </div>
   <div className="timecoverage">
     <span title="UTC start inclusive, end exclusive for timestamps. Publication dates include both days.">{bounds[1]?describe(0,position):'No dates available'}</span>
     <span>{sparse?'Whole-second source · ':''}{omitted?number(omitted)+' undated or imprecise · ':''}{span==='loaded'?'All loaded records':'Loaded records only'} · gaps possible</span>
   </div>
   <div className="timebody">
    <div className="playgroup"><button className="replayButton" disabled={!all.length||!!preview||count<2} onClick={toggle} aria-label={playing?'Pause replay':'Play activity replay'} title="Replay activity">{playing?<Pause fill="currentColor"/>:<Play fill="currentColor"/>}</button>
    <button className="speed" title="Change playback speed" onClick={()=>setSpeed(speed===4?.5:speed*2)}>{speed}×</button></div>
    <div className="plotwrap">
     <div className="plot" role="slider" aria-label="Research replay time" aria-valuenow={position} aria-valuetext={describe(0,position)} aria-valuemin={1} aria-valuemax={count} tabIndex={0}
       onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);seek(indexAt(e)+1)}}
       onPointerMove={e=>{const i=indexAt(e);setHover(i);if(e.currentTarget.hasPointerCapture(e.pointerId))seek(i+1)}}
       onPointerLeave={()=>setHover(-1)}
       onKeyDown={e=>{if(e.key==='ArrowRight')seek(Math.min(count,position+1));if(e.key==='ArrowLeft')seek(Math.max(1,position-1));if(e.key==='End')seek(count);if(e.key==='Home')seek(1)}}>
       {bars.map((v,i)=><div key={i} style={{width:78/count+'%',height:Math.max(v?6:1,Math.sqrt(v/peak)*100)+'%'}} className={(i<position?'lit ':'')+(hover===i?'bright':'')+(edges[i+1]<=bounds[0]||edges[i]>bounds[1]?' outside':'')}/>)}
       <i style={{left:(position/count)*100+'%'}}/>
       {hover>=0&&hover<count&&<aside style={{left:'clamp(min(180px, 50%),'+(100*(hover+.5)/count)+'%,max(50%, calc(100% - 180px)))'}}>{describe(hover,hover+1)} · {bars[hover]?number(bars[hover])+(bars[hover]===1?' paper':' papers'):'No loaded records'}</aside>}
     </div>
     <div className={'axis '+(tick<1000||tick>=HOUR?'long':'')}>{Array.from({length:Math.min(count,6)+1},(_,i)=><span key={i}>{axisLabel(edges[Math.round(i*count/Math.min(count,6))],tick)}</span>)}</div>
    </div>
   </div>
 </div>
}
function PaperView({paper,close,marked,bookmark}:{paper:Paper,close:()=>void,marked:boolean,bookmark:()=>void}){
 const [copied,mark]=useState(false)
 const stamp=(n?:number)=>n===undefined?'Unavailable':day(n)+' · '+clock(n,n%1000!==0)+' UTC'
 const url='https://doi.org/'+paper.doi.split('/').map(encodeURIComponent).join('/')
 const copy=async()=>{
  try{await navigator.clipboard.writeText(paper.doi);mark(true);setTimeout(()=>mark(false),1900)}
  catch{window.prompt('Copy DOI',paper.doi)}
 }
 return <div className="detail">
   <button onClick={close} className="back"><ChevronLeft size={17}/>Back to feed</button>
   <button className="pinpaper" onClick={bookmark}><Bookmark size={15} fill={marked?"currentColor":"none"}/>{marked?"Saved":"Save"}</button>
   <div className="location"><MapPin size={16}/>{paper.place[0]}, {country(paper.place[1])}</div>
   <h2>{paper.title}</h2><p>{paper.journal}</p>
   <dl>
    <dt>Type · Estimated topic</dt><dd>{paper.kind||"Journal article"} · {topic(paper)}</dd><dt>Affiliated author</dt><dd>{paper.author||'Name unavailable'}</dd>
    <dt>Affiliation</dt><dd>{paper.affiliation}</dd>
    <dt>Location source</dt><dd>{paper.match}</dd>
    <dt>Published</dt><dd>{paper.published||'Date unavailable'}</dd>
    <dt>DOI registered</dt><dd>{stamp(paper.registered??paper.time)}</dd>
    <dt>First seen here</dt><dd>{stamp(paper.discovered)}</dd>
    <dt>Metadata deposited</dt><dd>{stamp(paper.updated)}</dd>
    <dt>DOI</dt><dd className="doi">{paper.doi}<button aria-label="Copy DOI" title="Copy DOI" onClick={copy}>{copied?<Check size={16}/>:<Copy size={16}/>}</button></dd>
   </dl>
   <a className="visit" href={url} target="_blank" rel="noopener noreferrer"><BookOpen size={17}/>Open publication</a>
 </div>
}
function Help({close}:{close:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null)
 useEffect(()=>{dialog.current?.showModal()},[])
 return <dialog ref={dialog} onClose={close} onClick={e=>{if(e.currentTarget===e.target)close()}}>
   <article><header><img src="./favicon.svg" width="25" alt=""/>About Epicenters<button onClick={close} aria-label="Close information"><X/></button></header>
   <h3>What lights up?</h3>
   <p>Each paper appears once, at the first author affiliation we can match to a city. This is an approximate institutional location. The research itself may have taken place elsewhere. Unmatched papers are omitted.</p>
   <h3>What does live mean?</h3>
   <p>While open, the terminal checks <a href="https://www.crossref.org/documentation/retrieve-metadata/rest-api/" target="_blank" rel="noreferrer">Crossref</a> every five minutes by default. Change the refresh rate in the footer. The feed includes journal articles, conference papers and posted content with author affiliations. Times reflect initial DOI registration in UTC. Registration and indexing can lag publication. Open a paper for its publication date.</p>
   <p>The current six-hour window opens first. A background update checks for new registrations while the tab is visible. History fetches other dates, and All shows all records loaded on this device. Source delays, missing locations, API outages and local storage limits can leave gaps. Topics are estimated with keywords. Bookmarks and presets stay in this browser. Snapshot mode shows saved records when the source is stale or unreachable. A live connection does not imply instant publication coverage.</p>
   <h3>Breakout Radar</h3><p>Radar compares publication counts in equal 90-day windows across disciplines, independently of this map’s loaded registrations. Use the ten-year view for annual totals and Method &amp; replay for the historical check.</p>
   <h3>Chart intervals</h3><p>Use the time basis selector to group records by registration, publication, first live or history fetch on this device, or most recent metadata deposit reported by Crossref. The bundled snapshot has no first-seen or deposit timestamps. Publication uses full dates only. Undated and imprecise records are left out. A range filters the records on your device. Choose History to request other registration dates. Timestamp ranges include the start and exclude the end. The interval menu sets the bar width down to one millisecond. Most source records have whole-second resolution, so narrower bars often remain empty. Use the chevrons to jump to neighboring activity.</p><h3>How to explore</h3>
   <p>Click a city to filter its papers. Drag or zoom to separate nearby markers. Rings highlight active cities. White flashes signal new arrivals. Play or scrub the activity bars to replay registrations. Bar heights use a square-root scale to keep quiet periods visible.</p>
   <p className="credits">Locations from <a href="https://openalex.org/" target="_blank" rel="noreferrer">OpenAlex</a>, ROR IDs and adapted <a href="https://www.geonames.org/" target="_blank" rel="noreferrer">GeoNames</a> data (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>). Map from <a href="https://www.naturalearthdata.com/" target="_blank" rel="noreferrer">Natural Earth</a>.</p>
   </article>
 </dialog>
}
export default function Terminal(){
 const [scope,setScope]=useState<Scope>(defaults)
 useEffect(()=>{
   const stored=pref<Scope>('publication-scope.v1',defaults)
   if(typeof stored?.selected==='boolean'&&typeof stored?.hideArxiv==='boolean')setScope(stored)
 },[])
 function changeScope(next:Scope){
   setScope(next);save('publication-scope.v1',next)
   setFilters(f=>({...f,journal:'',kind:next.selected?'':f.kind}));clearSelection();jump(null);animate(false)
 }
 const [radar,setRadar]=useState(false)
 const [topicId,setTopicId]=useState('')
 const [radarQuery,queryRadar]=useState('')
 const [intel,setIntel]=useState(false)
 const [intelQuery,setIntelQuery]=useState('')
 const [blogs,setBlogs]=useState(false)
 const [blogQuery,setBlogQuery]=useState('')
 useEffect(()=>{
   function navigate(){
     const active=location.hash==='#blogs'
     const [hash,params]=location.hash.split('?')
     const insights=hash==='#intelligence'
     const match=/^#radar(?:\/(T\d+))?$/.exec(hash)
     setRadar(!!match)
     setTopicId(match?.[1]||'')
     if(insights)setIntelQuery((new URLSearchParams(params).get('q')||'').slice(0,180))
     if(!match)queryRadar('')
     setBlogs(active)
     setIntel(insights)
     if(active||insights||match)animate(false)
   }
   navigate()
   window.addEventListener('hashchange',navigate)
   return ()=>window.removeEventListener('hashchange',navigate)
 },[])
 const {papers,opening,older,expandArchive,last,mode,busy,pulse,refresh,frequency,setFrequency,stop,progress,notice,setNotice}=usePapers()
 const [filters,setFilters]=useState<Filters>(empty),[query,search]=useState('')
 const {area,journal}=filters
 const [editing,edit]=useState(false),[history,openHistory]=useState(false),[reverse,sort]=useState(false)
 const [saved,bookmarks]=useState<Set<string>>(new Set())
 const [interval,intervalChange]=useState(defaultInterval),[speed,setSpeed]=useState(1),[anchor,move]=useState(0)
 useEffect(()=>{
   bookmarks(new Set(pref<string[]>('bookmarks',[])))
   const stored=pref('interval',defaultInterval)
   if(Number.isSafeInteger(stored)&&stored>=0&&stored<Number.MAX_SAFE_INTEGER/100)intervalChange(stored)
 },[])
 function bookmark(p:Paper){
   const next=new Set(saved)
   if(next.has(p.doi))next.delete(p.doi);else next.add(p.doi)
   bookmarks(next);save('bookmarks',Array.from(next))
 }
 const [detail,show]=useState<Paper|null>(null),[city,pick]=useState(''),[hot,highlight]=useState(''),[hover,setHover]=useState('')
 const [expanded,expand]=useState(false),[labels,toggleLabels]=useState(true),[helps,help]=useState(false)
 const [reset,recenter]=useState(0)
 const [frozen,freeze]=useState<Paper[]|null>(null),[step,jump]=useState<number|null>(null),[playing,animate]=useState(false)
 const [basis,changeBasis]=useState<Basis>('registered')
 const [span,changeSpan]=useState<Span>('bars')
 const [custom,setCustom]=useState<Range>()
 const input=useRef<HTMLInputElement>(null),panel=useRef<HTMLDivElement>(null)
 const deferredQuery=useDeferredValue(query)
 const loaded=frozen||opening?.rows||papers
 const source=useMemo(()=>dated(loaded,basis),[loaded,basis])
 const newest=source[0]?.time||0,oldest=source.at(-1)?.time||0
 const activeSpan=span==='bars'&&!interval?'loaded':span
 const totalFilters=Object.values(filters).filter(x=>Array.isArray(x)?x.length>0:!!x).length
 const grid=useMemo(()=>timeGrid(anchor||newest,oldest,activeSpan,interval,basis,custom),[anchor,newest,oldest,activeSpan,interval,basis,custom])
 const {start,end,tick,edges}=grid
 const COUNT=edges.length-1,position=Math.min(COUNT,step??COUNT)
 const before=edges[position]
 const preview=!scope.selected&&!scope.hideArxiv&&opening&&activeSpan==='bars'&&basis==='registered'&&interval===defaultInterval&&!totalFilters&&!deferredQuery&&!frozen&&position===COUNT?opening:null
 useEffect(()=>{
   if(older&&(basis!=='registered'||activeSpan!=='bars'||!interval||interval>defaultInterval||anchor||history||filters.onlySaved))expandArchive()
 },[older,interval,basis,activeSpan,anchor,history,filters.onlySaved,expandArchive])
 const {windowed:unfiltered,previous,following}=useMemo(()=>{
   const lo=olderThan(source,end),hi=olderThan(source,start)
   return {windowed:lo===0&&hi===source.length?source:source.slice(lo,hi),previous:source[hi]?.time||older,following:source[lo-1]?.time}
 },[source,start,end,older])
 const windowed=useMemo(()=>scope.selected||scope.hideArxiv?unfiltered.filter(p=>accepts(p,scope)):unfiltered,[unfiltered,scope])
 const journalPapers=useMemo(()=>intel?papers.filter(p=>accepts(p,scope)):[],[papers,scope,intel])
 const journals=useMemo(()=>Array.from(new Set(windowed.map(p=>p.journal))).sort((a,b)=>a.localeCompare(b)),[windowed])
 // Warm only the current screen in small idle slices. A search can run before
 // this finishes and reuses the same weakly-held, normalized text.
 useEffect(()=>{
   if(opening||!window.requestIdleCallback||windowed.length>15000)return
   let i=0,id=0
   function warm(deadline:IdleDeadline){
     const until=performance.now()+3
     while(i<windowed.length&&deadline.timeRemaining()>1&&performance.now()<until)searchable(windowed[i++])
     if(i<windowed.length)id=requestIdleCallback(warm)
   }
   id=requestIdleCallback(warm)
   return ()=>cancelIdleCallback(id)
 },[windowed,opening])
 const results=useMemo(()=>!totalFilters&&!deferredQuery?windowed:windowed.filter(matcher(filters,deferredQuery,saved)),[windowed,deferredQuery,filters,saved,totalFilters])
 const shown=useMemo(()=>before>=end?results:results.slice(olderThan(results,before)),[results,before,end])
 function page(next:number){clearSelection();freeze(null);animate(false);jump(null);move(next===newest?0:next)}
 function setTick(n:number){clearSelection();latest();changeSpan(n?'bars':'loaded');intervalChange(n);save('interval',n)}
 function setBasis(b:Basis){
   clearSelection();latest();changeBasis(b)
   if(b==='published')changeSpan('loaded')
   else if(basis==='published'||activeSpan==='custom')setTick(defaultInterval)
 }
 function chooseSpan(value:string){
   if(value==='pick'){openHistory(true);return}
   if(value==='1h'||value==='6h'||value==='1d'){setTick(value==='1h'?50000:value==='6h'?300000:1200000);return}
   clearSelection();latest();changeSpan(value as Span)
 }
 function showHistory(from:number,to:number){
   openHistory(false);clearSelection();latest();changeBasis('registered')
   setCustom({from,to});changeSpan('custom')
 }
 function exportData(){
   const link=document.createElement('a')
   link.href=URL.createObjectURL(new Blob([toCSV(rows)],{type:'text/csv;charset=utf-8'}))
   link.download='epicenters-'+new Date().toISOString().slice(0,10)+'.csv';link.click()
   setTimeout(()=>URL.revokeObjectURL(link.href),2000)
 }
 const groups=useMemo<City[]>(()=>preview?preview.cities.map(([place,total])=>({place,id:cityKey(place),total,papers:[]})):cluster(shown),[shown,preview])
 const total=preview?preview.bars.reduce((sum,n)=>sum+n,0):shown.length
 const selected=groups.find(c=>c.id===city)
 const visible=selected?.papers||shown
 const rows=useMemo(()=>reverse?[...visible].reverse():visible,[visible,reverse])
 const countries=useMemo(()=>new Set(groups.map(g=>g.place[1])).size,[groups])
 const selectPaper=useCallback((p:Paper)=>{show(p);highlight('')},[])
 const feedKey=useMemo(()=>JSON.stringify([city,deferredQuery,filters,interval,anchor,reverse,basis,activeSpan,custom,scope]),[city,deferredQuery,filters,interval,anchor,reverse,basis,activeSpan,custom,scope])
 const highlighted=detail?cityKey(detail.place):hot
 const bright=useMemo(()=>{
   if(position!==COUNT)return new Set(shown.filter(p=>p.time>=edges[position-1]).map(p=>cityKey(p.place)))
   return frozen?new Set<string>():pulse
 },[position,shown,edges,COUNT,frozen,pulse])
 const state=position!==COUNT?'replay':frozen?'paused':anchor||activeSpan==='custom'?'history':mode
 function latest(){move(0);freeze(null);animate(false);jump(null);if(activeSpan==='custom')changeSpan('bars')}
 function pause(){if(frozen)latest();else if(papers.length)freeze(papers)}
 function clearSelection(){pick('');show(null);highlight('')}
 function resetAll(){
   search('');setFilters(empty);clearSelection();recenter(x=>x+1);latest()
 }
 const choose=useCallback((id:string)=>{
   pick(old=>id===old?'':id);show(null);highlight('')
   if(id){
     expand(false)
     if(window.innerWidth<=800)setTimeout(()=>panel.current?.scrollIntoView({behavior:'smooth'}),30)
   }
 },[])
 function seek(n:number){
   if(opening)return
   if(n===COUNT){jump(null);freeze(null);animate(false);return}
   if(!frozen)freeze(papers)
   clearSelection();animate(false);jump(n)
 }
 function play(){
   if(playing){animate(false);return}
   if(!end)return
   if(!frozen)freeze(papers)
   if(position===COUNT)jump(1)
   clearSelection();animate(true)
 }
 useEffect(()=>{
   if(!playing)return
   const timer=setTimeout(()=>{if(position>=COUNT-1)seek(COUNT);else jump(position+1)},480/speed)
   return ()=>clearTimeout(timer)
 },[position,playing,speed])
 useEffect(()=>{
   function shortcut(e:KeyboardEvent){
     if(blogs||intel||radar)return
     if(helps||editing||history||e.target instanceof HTMLSelectElement||e.ctrlKey||e.metaKey||e.altKey||e.repeat)return
     if(e.target instanceof HTMLInputElement){if(e.key==='Escape'){e.target.blur();if(e.target===input.current)search('')}return}
     if(e.key==='/'){e.preventDefault();input.current?.focus()}
     else if(e.key==='Escape'){if(detail)show(null);else if(city)pick('');else if(expanded)expand(false);else resetAll()}
     else if(e.key===' '&&!(e.target instanceof HTMLButtonElement)){e.preventDefault();if(playing)animate(false);else pause()}
     else if(e.key==='?')help(true)
     else if(e.key.toLowerCase()==='f')expand(!expanded)
   }
   window.addEventListener('keydown',shortcut);return ()=>window.removeEventListener('keydown',shortcut)
 })

 useEffect(()=>{if(city&&!selected&&!opening)pick('')},[city,selected,opening])
 const refreshText=last?'Last check '+clock(last)+' UTC':mode==='snapshot'?'Saved records':mode==='offline'?'Feed offline':'Connecting'
 return <ScopeContext.Provider value={scope}><main className={radar?'radar':intel?'intel':blogs?'blogs':expanded?'wide':''}>
  <header className="top">
   <div className="brand"><img src="./favicon.svg" width="32" height="32" alt=""/>EPICENTERS</div>
   <nav className="sections" aria-label="Explore">
    <a href="#research" aria-current={!blogs&&!intel&&!radar?'page':undefined}>Research</a>
    <a href="#blogs" aria-current={blogs?'page':undefined}>Blogs</a>
    <a href="#radar" aria-current={radar?'page':undefined}>Radar</a>
    <a href="#intelligence" aria-current={intel?'page':undefined}>Intelligence</a>
   </nav>
   {radar ? <div className="search"><Search size={18}/><input aria-label="Search Radar" placeholder="Search topics, fields and emerging phrases…" value={radarQuery} onChange={e=>{queryRadar(e.target.value);if(topicId)location.hash='radar'}} onKeyDown={e=>{if(e.key==='Escape')queryRadar('')}}/>
     {radarQuery&&<button aria-label="Clear search" onClick={()=>queryRadar('')}><X size={17}/></button>}
   </div> : intel ? <div className="search"><Search size={18}/><input type="text" maxLength={180} aria-label="Semantic search" placeholder="Search by meaning across papers, blogs and code…" value={intelQuery} onChange={e=>setIntelQuery(e.target.value)} onKeyDown={e=>{if(e.key==='Escape')setIntelQuery('')}}/>
     {intelQuery&&<button aria-label="Clear search" onClick={()=>setIntelQuery('')}><X size={17}/></button>}
   </div> : blogs ? <div className="search"><Search size={18}/><input aria-label="Search articles and publishers" placeholder="Search articles, publishers, cities…" value={blogQuery} onChange={e=>setBlogQuery(e.target.value)}/>
     {blogQuery&&<button aria-label="Clear search" onClick={()=>setBlogQuery('')}><X size={17}/></button>}
   </div> : <div className="search"><Search size={18}/><input ref={input} aria-label="Search papers, institutions, cities" placeholder="Search papers, institutions, cities…" value={query} onChange={e=>{search(e.target.value);clearSelection()}}/>
    {query?<button aria-label="Clear search" onClick={()=>search('')}><X size={17}/></button>:<kbd>/</kbd>}
   </div>}
   {blogs||intel||radar ? <div className="right"><Clock/></div> : <div className="right"><button className={'status '+state} onClick={()=>frozen||anchor||activeSpan==='custom'?latest():mode==='live'?pause():refresh.current()} title={frozen||anchor||activeSpan==='custom'?'Return to latest':mode==='live'?'Pause live display':'Refresh Crossref'}><i/>{state}</button><Clock/>
    <button aria-label="About Epicenters" title="About and shortcuts (?)" onClick={()=>help(true)}><CircleHelp size={20}/></button>
   </div>}
  </header>
  {!blogs&&<ScopeBar change={changeScope} aggregate={intel||radar}/>}
  {radar ? <Radar query={radarQuery} setQuery={queryRadar} id={topicId}/> : intel ? <Intelligence papers={journalPapers} query={intelQuery} onQuery={setIntelQuery}/> : blogs ? <Blogs query={blogQuery} clearQuery={()=>setBlogQuery('')}/> : <>
  <div className="workspace">
   <section className="mapcol">
    <div className="toolbar">
      <h1><Globe2 size={20}/>World Map</h1>
      <div className="options">
       <Choice icon={<MapPin size={15}/>} placeholder="All regions" items={regions} value={area} choose={x=>{setFilters({...filters,area:x,country:"",city:""});clearSelection();recenter(r=>r+1)}}/>
       <Choice icon={<BookOpen size={15}/>} placeholder="All venues" items={journals} value={journal} choose={x=>{setFilters({...filters,journal:x});clearSelection()}}/>
       <button className={'trigger filtertrigger '+(totalFilters?'filtered':'')} onClick={()=>edit(true)} aria-label="Research filters"><SlidersHorizontal size={15}/>Filters{totalFilters?' ('+totalFilters+')':''}</button>
       {(query||totalFilters>0)&&<button className="reset" title="Reset filters" onClick={resetAll}>Reset</button>}
      </div>
      <div className="viewbuttons">
       <button aria-label="Export filtered papers to CSV" title="Export filtered papers to CSV" onClick={exportData} disabled={!rows.length||!!opening||(!interval&&!!older)}><Download size={17}/></button>
       <button className={labels?'active':''} aria-label="Toggle city labels" title="Toggle city labels" aria-pressed={labels} onClick={()=>toggleLabels(!labels)}><Tag size={17}/></button>
       <button title={expanded?'Show feed (F)':'Expand map (F)'} aria-label={expanded?'Show feed':'Expand map'} onClick={()=>expand(!expanded)}>{expanded?<Minimize2 size={18}/>:<Maximize2 size={18}/>}</button>
      </div>
    </div>
    <div className="mapbox">
      <World groups={groups} labels={labels} reset={reset} hot={highlighted} selected={city} onChoose={choose} focus={highlighted||city} latest={bright} onHover={setHover}/>
      <div className="stats">
       <div><small>Papers</small><strong>{number(total)}</strong></div>
       <div><small>Epicenters</small><strong>{number(groups.length)}</strong></div>
       <div><small>Countries</small><strong>{number(countries)}</strong></div>
      </div>
      {!shown.length&&<div className="emptyMap">{!newest&&busy?'Loading research…':!newest&&loaded.length?'No '+bases[basis].toLowerCase()+' dates in loaded records':position!==COUNT?'No activity yet':'No matching epicenters'}</div>}
    </div>
    {loaded.length ? <Timeline preview={preview?.bars} all={results} grid={grid} basis={basis} setBasis={setBasis} span={activeSpan} choose={chooseSpan} omitted={loaded.length-source.length} bounds={[oldest,newest]} interval={interval} setTick={setTick} position={position} seek={seek} playing={playing} toggle={play} live={latest} speed={speed} setSpeed={setSpeed} anchored={!!anchor||activeSpan==='custom'} history={()=>openHistory(true)}
      prev={previous&&activeSpan!=='custom'&&activeSpan!=='loaded'?()=>page(previous):undefined} next={following&&activeSpan!=='custom'&&activeSpan!=='loaded'?()=>page(Math.min(newest,following+end-start-tick)):undefined}/> :
      <div className="timeline"><div className="timehead"><ChartNoAxesColumn size={18}/><h3>Activity</h3>
        <button className="history" onClick={()=>openHistory(true)}><CalendarDays size={16}/>History</button>
      </div></div>}
   </section>
   <section className="feed" ref={panel}>
    <div className="feedhead">
     <h2><Radio size={20}/>{selected?selected.place[0]:'Research Feed'}</h2>
     <div className="feedactions">
     <button aria-label="Show saved papers" title="Show saved papers across all loaded history" aria-pressed={filters.onlySaved} onClick={()=>{const on=!filters.onlySaved;setFilters({...filters,onlySaved:on});if(on)setTick(0);clearSelection()}}><Bookmark size={17} fill={filters.onlySaved?'currentColor':'none'}/></button>
     <button aria-label="Reverse feed order" title={reverse?'Oldest first':'Newest first'} aria-pressed={reverse} onClick={()=>sort(!reverse)}><ArrowDownWideNarrow size={17} style={{transform:reverse?'scaleY(-1)':''}}/></button>
     {selected?<button onClick={()=>choose('')} aria-label="Clear selected city"><X size={18}/></button>:<button className="pauser" title={frozen?'Resume live display':'Pause live display'} onClick={pause}>{frozen?<Play size={14} fill="currentColor"/>:<Pause size={14} fill="currentColor"/>}{frozen?'Resume':'Pause'}</button>}</div>
    </div>
    <Feed basis={basis} rows={rows} resetKey={feedKey} saved={saved} hover={hover} hidden={!!detail} fine={tick<1000} highlight={highlight} select={selectPaper}
      empty={<div className="empty"><SearchX/><h3>{opening?'Loading research…':newest?'No matching papers':busy?'Loading research…':'Feed unavailable'}</h3>
       {!opening&&(scope.selected&&!windowed.length&&unfiltered.length?<button onClick={()=>changeScope({...scope,selected:false})}>Include other venues</button>:<button onClick={newest?resetAll:()=>refresh.current()}>{newest?'Clear filters':'Try again'}</button>)}</div>}/>
    {detail&&<PaperView marked={saved.has(detail.doi)} bookmark={()=>bookmark(detail)} paper={detail} close={()=>{show(null);highlight('')}}/>}
   </section>
  </div>
  {(notice||busy&&progress)&&<div className="toast" role="status">{busy&&progress?'Syncing '+number(progress.scanned)+' / '+number(progress.total)+' · '+number(progress.matched)+' mapped':notice}<button onClick={()=>busy?stop.current():setNotice('')}>{busy?'Stop':'Dismiss'}</button></div>}
  <footer>
    <label className="freq">Refresh <select aria-label="Feed refresh rate" value={frequency} onChange={e=>setFrequency(+e.target.value)}>{[60000,300000,900000,1800000,3600000,0].map(t=><option key={t} value={t}>{duration(t)}</option>)}</select></label>
    <button className="sync" onClick={()=>refresh.current()} disabled={busy} title="Check Crossref now"><RefreshCw size={13} className={busy?'spin':''}/><b>Crossref</b><span>{refreshText}</span></button>
    <span className="asof">{loaded.length?'Registered through '+day(loaded[0].time)+' '+clock(loaded[0].time)+' UTC':''}</span>
    <div className="keys"><kbd>Space</kbd>{frozen?'Resume':'Pause'}<kbd>F</kbd>{expanded?'Restore':'Expand'}<kbd>?</kbd>Help</div>
  </footer>
  {editing&&<FilterDialog filters={filters} q={query} records={windowed} saved={saved} apply={(f,q)=>{setFilters(f);search(q);clearSelection();edit(false);recenter(x=>x+1)}} close={()=>edit(false)}/>}
  {history&&!older&&!opening&&<HistoryDialog close={()=>openHistory(false)} show={showHistory} load={(a,b)=>{showHistory(a,b+1);refresh.current(a,b)}} first={papers.at(-1)?.time||0} last={papers[0]?.time||0} count={papers.length} busy={busy}/>}
  {helps&&<Help close={()=>help(false)}/>}
  </>}
 </main></ScopeContext.Provider>
}
