'use client'
import React,{useCallback,useDeferredValue,useEffect,useMemo,useRef,useState} from 'react'
import {Bookmark,CalendarDays,ChevronRight,Ellipsis,Download,SlidersHorizontal,ArrowDownWideNarrow,BookOpen,ChartNoAxesColumn,Check,ChevronDown,ChevronLeft,CircleHelp,Copy,MapPin,Maximize2,Minimize2,Pause,Play,RefreshCw,Search,SearchX,Tag,X} from 'lucide-react'
import JournalMap from './JournalMap'
import ScopeBar,{ScopeContext} from './Scope'
import {accepts,defaults,journalMatches,type Scope} from '../lib/venues'
import MapMenu from './MapMenu'
import World,{cluster,type City} from './World'
import Blogs from './Blogs'
import {inferCategory} from '../lib/interests'
import {usePaperInterest} from './useInterests'
import Intelligence from './Intelligence'
import Radar from './Radar'
import {bases,dated,timeGrid,binCounts,formatEdge,rangeLabel,type Grid,type Range,type Basis,type Span} from '../lib/timeline'
import Feed,{day} from './Feed'
import {olderThan} from '../lib/archive'
import {usePapers} from './usePapers'
import {type Paper,country,cityKey,searchable} from '../lib/research'
import {HOUR,BARS,overviewTick,duration,clock,axisLabel,topic,empty,type Filters,toCSV} from '../lib/analytics'
import {pref,save,matcher,FilterDialog,HistoryDialog,Intervals} from './Tools'
const number=(n:number)=>n.toLocaleString('en-US')
const compactDay=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})
const spanLabels:Record<Exclude<Span,'bars'>,string>={
 'loaded':'All loaded','custom':'Date selection','1m':'1 minute','7d':'7 days','30d':'30 days','1Y':'1 year','10Y':'10 years'
}
function spanLabel(span:Span,interval:number){
 if(span!=='bars')return spanLabels[span]
 return (interval===overviewTick?'24h':duration(interval*BARS))+' window'
}
function visiblePeriod(start:number,end:number,basis:Basis,tick:number){
 if(basis==='published'){
   const from=compactDay.format(start),to=compactDay.format(end)
   return from===to?to:from+' – '+to
 }
 const stamp=tick>=60000?clock(end).slice(0,5):clock(end,tick<1000)
 return 'Through '+compactDay.format(end)+' · '+stamp+' UTC'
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
 const active=span!=='bars'?span:interval===50000?'1h':interval===300000?'6h':interval===overviewTick?'1d':'bars'
 const ranges=[['1m','1 min'],['1h','1 hour'],['6h','6 hours'],['1d','1 day'],['7d','7 days'],['30d','30 days'],['1Y','1 year'],['10Y','10 years'],['loaded','All loaded']]
 const edge=(t:number)=>dateOnly?new Date(t).toISOString().slice(0,10):formatEdge(t,tick)
 const outside=(i:number)=>edges[i+1]<=bounds[0]||edges[i]>bounds[1]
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
       {bars.map((v,i)=><div key={i} style={{width:78/count+'%',height:Math.max(v?6:1,Math.sqrt(v/peak)*100)+'%'}} className={(i<position?'lit ':'')+(hover===i?'bright':'')+(outside(i)?' outside':'')}/>)}
       <i style={{left:(position/count)*100+'%'}}/>
       {hover>=0&&hover<count&&<aside style={{left:'clamp(min(180px, 50%),'+(100*(hover+.5)/count)+'%,max(50%, calc(100% - 180px)))'}}>{describe(hover,hover+1)} · {bars[hover]?number(bars[hover])+(bars[hover]===1?' paper':' papers'):outside(hover)?'Outside loaded dates':'No matching records'}</aside>}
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
   <button onClick={close} className="back"><ChevronLeft size={17}/>Back to papers</button>
   <button className="pinpaper" onClick={bookmark}><Bookmark size={15} fill={marked?"currentColor":"none"}/>{marked?"Saved":"Save"}</button>
   <div className="location"><MapPin size={16}/>{paper.place[0]}, {country(paper.place[1])}</div>
   <h2>{paper.title}</h2><p>{paper.journal}</p>
   <dl>
    <dt>Type · Estimated topic</dt><dd>{paper.kind||"Journal article"} · {topic(paper)}</dd><dt>Affiliated author</dt><dd>{paper.author||'Name unavailable'}</dd>
    <dt>Affiliation</dt><dd>{paper.affiliation}</dd>
    <dt>Location source</dt><dd>{paper.match}</dd>
    <dt>Published</dt><dd>{paper.published||'Date unavailable'}</dd>
    <dt>DOI registered</dt><dd>{paper.sourceId?'Unavailable':stamp(paper.registered??paper.time)}</dd>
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
   <h3>How are papers mapped?</h3>
   <p>Each paper appears once, at the first author affiliation we can match to a city. This is an approximate institutional location. The research itself may have taken place elsewhere. Unmatched papers are omitted.</p>
   <h3>When does the map change?</h3>
    <p>By default the map spans one day of loaded DOI registrations. The date shows the latest loaded registration. The default window ends at the next 20-minute boundary. Use Timeline for exact UTC bounds, other intervals and replay. Coverage can have gaps. Registration is separate from publication.</p>
    <p>The map checks <a href="https://www.crossref.org/documentation/retrieve-metadata/rest-api/" target="_blank" rel="noreferrer">Crossref</a> every five minutes while visible. Choose Show updates to bring in a new batch, or Refresh to check now. Change the frequency in Map options. Snapshot means you are viewing saved data. Bookmarks and filters stay on this device.</p>
    <h3>Breakout Radar</h3><p>Radar compares publication counts in equal 90-day windows across disciplines, independently of this map’s loaded registrations. Use the ten-year view for annual totals and Method &amp; replay for the historical check.</p>
   <h3>Chart intervals</h3><p>Use the time basis selector to group records by registration, publication, first live or history fetch on this device, or most recent metadata deposit reported by Crossref. The bundled snapshot has no first-seen or deposit timestamps. Publication uses full dates only. Undated and imprecise records are left out. A range filters the records on your device. Choose History to request other registration dates. Timestamp ranges include the start and exclude the end. The interval menu sets the bar width down to one millisecond. Most source records have whole-second resolution, so narrower bars often remain empty. Use the chevrons to jump to neighboring activity.</p><h3>How to explore</h3>
   <p>Click a city to filter its papers. Drag or zoom to separate nearby markers. Open Timeline to play or scrub through registrations. A thin ring marks activity in the current replay interval. Playback begins at the first matching interval. Closing the timeline stops replay. Shaded bars fall outside the loaded dates. Press / to search, F to expand, and Space for playback when the timeline is open. Bar heights use a square-root scale to keep quiet periods visible.</p>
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
 const [journalTerm,openJournals]=useState<string|null>(null)
 const [radar,setRadar]=useState(false)
 const [topicId,setTopicId]=useState('')
 const [radarQuery,queryRadar]=useState('')
 const [intel,setIntel]=useState(false)
 const [intelQuery,setIntelQuery]=useState('')
 const [intent,setIntent]=useState<'link'|'typing'|'submit'>('link')
 function openSearch(term:string){setIntelQuery(term);setIntent('link')}
 const [blogs,setBlogs]=useState(false)
 const [blogQuery,setBlogQuery]=useState('')
 useEffect(()=>{
   function navigate(){
     const active=location.hash==='#blogs'
     const [hash,params]=location.hash.split('?')
     openJournals(hash==='#journals'?(new URLSearchParams(params).get('q')||'').trim().slice(0,180):null)
     const insights=hash==='#intelligence'
     const match=/^#radar(?:\/(T\d+))?$/.exec(hash)
     setRadar(!!match)
     setTopicId(match?.[1]||'')
     if(insights)openSearch((new URLSearchParams(params).get('q')||'').slice(0,180))
     if(!match)queryRadar('')
     setBlogs(active)
     setIntel(insights)
     if(active||insights||match||hash==='#journals')animate(false)
   }
   navigate()
   window.addEventListener('hashchange',navigate)
   return ()=>window.removeEventListener('hashchange',navigate)
 },[])
 const {papers,opening,older,expandArchive,last,mode,busy,automatic,updateReady,reveal,refresh,frequency,setFrequency,stop,progress,notice,setNotice}=usePapers()
 const [filters,setFilters]=useState<Filters>(empty),[query,search]=useState('')
 const [timeline,setTimeline]=useState(false)
 const [editing,edit]=useState(false),[history,openHistory]=useState(false),[reverse,sort]=useState(false)
 const [saved,bookmarks]=useState<Set<string>>(new Set())
 const [interval,intervalChange]=useState(overviewTick),[speed,setSpeed]=useState(1),[anchor,move]=useState(0)
 useEffect(()=>{
   bookmarks(new Set(pref<string[]>('bookmarks',[])))
   const stored=pref('interval',overviewTick)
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
 const newest=(basis==='registered'&&opening?.anchor)||source[0]?.time||0,oldest=source.at(-1)?.time||0
 const activeSpan=span==='bars'&&!interval?'loaded':span
 const totalFilters=Object.values(filters).filter(x=>Array.isArray(x)?x.length>0:!!x).length
 const grid=useMemo(()=>timeGrid(anchor||newest,oldest,activeSpan,interval,basis,custom),[anchor,newest,oldest,activeSpan,interval,basis,custom])
 const {start,end,tick,edges}=grid
 const COUNT=edges.length-1,position=Math.min(COUNT,step??COUNT)
 const before=edges[position]
 const preview=scope.selected&&opening&&activeSpan==='bars'&&basis==='registered'&&interval===overviewTick&&!totalFilters&&!deferredQuery&&!frozen&&position===COUNT?opening:null
 useEffect(()=>{
   if(older&&(basis!=='registered'||activeSpan!=='bars'||!interval||interval>overviewTick||anchor||history||filters.onlySaved))expandArchive()
 },[older,interval,basis,activeSpan,anchor,history,filters.onlySaved,expandArchive])
 const {windowed:unfiltered,previous,following}=useMemo(()=>{
   const lo=olderThan(source,end),hi=olderThan(source,start)
   return {windowed:lo===0&&hi===source.length?source:source.slice(lo,hi),previous:source[hi]?.time||older,following:source[lo-1]?.time}
 },[source,start,end,older])
 const windowed=useMemo(()=>scope.selected||scope.hideArxiv?unfiltered.filter(p=>accepts(p,scope)):unfiltered,[unfiltered,scope])
 const journalPapers=useMemo(()=>intel?papers.filter(p=>accepts(p,scope)):[],[papers,scope,intel])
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
 const mapSearch=!blogs&&!intel&&!radar&&journalTerm===null&&deferredQuery===query?query.trim():''
 usePaperInterest(query,mapSearch?inferCategory(mapSearch,shown):undefined)
 function page(next:number){clearSelection();freeze(null);animate(false);jump(null);move(next===newest?0:next)}
 function setTick(n:number){clearSelection();latest();changeSpan(n?'bars':'loaded');intervalChange(n);save('interval',n)}
 function setBasis(b:Basis){
   clearSelection();latest();changeBasis(b)
   if(b==='published')changeSpan('loaded')
   else if(basis==='published'||activeSpan==='custom')setTick(overviewTick)
 }
 function chooseSpan(value:string){
   if(value==='pick'){openHistory(true);return}
   if(value==='1h'||value==='6h'||value==='1d'){setTick(value==='1h'?50000:value==='6h'?300000:overviewTick);return}
   clearSelection();latest();changeSpan(value as Span)
 }
 function showHistory(from:number,to:number){
   openHistory(false);clearSelection();latest();sort(false);changeBasis('registered')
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
 const feedKey=useMemo(()=>JSON.stringify([city,deferredQuery,filters,interval,anchor,reverse,basis,activeSpan,custom,scope,newest]),[city,deferredQuery,filters,interval,anchor,reverse,basis,activeSpan,custom,scope,newest])
 const highlighted=detail?cityKey(detail.place):hot
 const bright=useMemo(()=>{
   if(position!==COUNT)return new Set(shown.filter(p=>p.time>=edges[position-1]).map(p=>cityKey(p.place)))
   return new Set<string>()
 },[position,shown,edges,COUNT])
 const reviewing=position!==COUNT||!!frozen||!!anchor||activeSpan==='custom'
 function toggleTimeline(){
   if(timeline){
     animate(false)
     jump(null)
     freeze(null)
   }
   setTimeline(!timeline)
 }
 function latest(){move(0);freeze(null);animate(false);jump(null);if(activeSpan==='custom')changeSpan('bars')}
 function clearSelection(){pick('');show(null);highlight('')}
 function resetAll(){
   search('');setFilters(empty);clearSelection();recenter(x=>x+1);latest()
 }
 const choose=useCallback((id:string)=>{
   pick(old=>id===old?'':id);show(null);highlight('')
   if(id){
     expand(false)
     if(window.innerWidth<=800)panel.current?.scrollIntoView({block:'start',behavior:'instant'})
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
   if(!end||!results.length||opening)return
   if(!frozen)freeze(papers)
   if(position===COUNT){
     // Skip empty leading bins on Play without changing the displayed UTC grid.
     const first=results[results.length-1].time
     jump(edges.findIndex(edge=>edge>first))
   }
   clearSelection();animate(true)
 }
 useEffect(()=>{
   if(!playing)return
   const timer=setTimeout(()=>{if(position>=COUNT-1)seek(COUNT);else jump(position+1)},480/speed)
   return ()=>clearTimeout(timer)
 },[position,playing,speed])
 useEffect(()=>{
   function shortcut(e:KeyboardEvent){
     if(blogs||intel||radar||journalTerm!==null)return
     if(document.querySelector('dialog[open]')||helps||editing||history||e.target instanceof HTMLSelectElement||e.ctrlKey||e.metaKey||e.altKey||e.repeat)return
     if(e.target instanceof HTMLInputElement){if(e.key==='Escape'){e.target.blur();if(e.target===input.current)search('')}return}
     if(e.key==='/'){e.preventDefault();input.current?.focus()}
     else if(e.key==='Escape'){if(detail)show(null);else if(city)pick('');else if(expanded)expand(false);else if(timeline)toggleTimeline();else resetAll()}
     else if(e.key===' '&&timeline&&results.length&&!opening&&COUNT>1&&!(e.target instanceof HTMLButtonElement)){e.preventDefault();play()}
     else if(e.key==='?')help(true)
     else if(e.key.toLowerCase()==='f')expand(!expanded)
   }
   window.addEventListener('keydown',shortcut);return ()=>window.removeEventListener('keydown',shortcut)
 })

 useEffect(()=>{if(city&&!selected&&!opening)pick('')},[city,selected,opening])
 const refreshText=last?'Last successful check '+day(last)+' '+clock(last)+' UTC':'No completed check yet'
 const sourceTitle=scope.selected?'Selected journals':scope.hideArxiv?'Excluding arXiv':'All sources'
 const label=spanLabel(activeSpan,interval)
 const period=visiblePeriod(start,basis==='published'?before-1:Math.min(newest,before-1),basis,tick)
 const coverage=basis==='published'?period:rangeLabel(start,before,tick)
 const snapshot=mode!=='live'||updateReady
 const surface=timeline?' research-timeline':''
 function update(){
   clearSelection()
   latest()
   if(updateReady)reveal.current()
   else refresh.current()
 }
 const related=useMemo(()=>{
   const term=deferredQuery.trim()
   if(term.length<3)return []
   const list=journalMatches(term)
   return list.length<=12?list:list.filter(j=>j.name.toLowerCase()===term.toLowerCase())
 },[deferredQuery])
 const destination=related.length?'#journals?q='+encodeURIComponent(related.length===1?related[0].id:deferredQuery.trim()):''
 if(journalTerm!==null)return <JournalMap key={journalTerm} term={journalTerm} saved={saved}
    detail={(p,close)=><PaperView paper={p} marked={saved.has(p.doi)} bookmark={()=>bookmark(p)} close={close}/>}/>
 return <ScopeContext.Provider value={scope}><main className={radar?'radar':intel?'intel':blogs?'blogs':'research'+surface+(expanded?' wide':'')}>
  <header className="top">
   <div className="brand"><img src="./favicon.svg" width="32" height="32" alt=""/>Epicenters</div>
   <nav className="sections" aria-label="Explore">
    <a href="#research" aria-current={!blogs&&!intel&&!radar?'page':undefined}>Map</a>
    <a href="#blogs" aria-current={blogs?'page':undefined}>Blogs</a>
    <a href="#radar" aria-current={radar?'page':undefined}>Radar</a>
    <a href="#intelligence" aria-current={intel?'page':undefined}>Intelligence</a>
   </nav>
   {radar ? <div className="search"><Search size={18}/><input aria-label="Search Radar" placeholder="Search topics, fields and emerging phrases…" value={radarQuery} onChange={e=>{queryRadar(e.target.value);if(topicId)location.hash='radar'}} onKeyDown={e=>{if(e.key==='Escape')queryRadar('')}}/>
     {radarQuery&&<button aria-label="Clear search" onClick={()=>queryRadar('')}><X size={17}/></button>}
   </div> : intel ? <div className="search"><Search size={18}/><input type="text" maxLength={180} aria-label="Semantic search" placeholder="Search by meaning across papers, blogs and code…" value={intelQuery} onChange={e=>{setIntelQuery(e.target.value);setIntent('typing')}} onKeyDown={e=>{
       if(e.key==='Escape')openSearch('')
       if(e.key==='Enter'&&!e.nativeEvent.isComposing){setIntent('submit');e.currentTarget.blur()}
     }}/>
     {intelQuery&&<button aria-label="Clear search" onClick={()=>setIntelQuery('')}><X size={17}/></button>}
   </div> : blogs ? <div className="search"><Search size={18}/><input aria-label="Search articles and publishers" placeholder="Search articles, publishers, cities…" value={blogQuery} onChange={e=>setBlogQuery(e.target.value)}/>
     {blogQuery&&<button aria-label="Clear search" onClick={()=>setBlogQuery('')}><X size={17}/></button>}
   </div> : <div className="search"><Search size={18}/><input ref={input} aria-label="Search papers, institutions, cities" placeholder="Search papers, institutions, cities…" value={query} onChange={e=>{search(e.target.value);clearSelection()}}/>
    {query?<button aria-label="Clear search" onClick={()=>search('')}><X size={17}/></button>:<kbd>/</kbd>}
   </div>}
   {!blogs&&!intel&&!radar&&<button className="map-help" aria-label="About Epicenters" title="About and shortcuts (?)" onClick={()=>help(true)}><CircleHelp size={20}/></button>}
   </header>
   {(intel||radar)&&<ScopeBar change={changeScope} aggregate/>}
   {radar ? <Radar query={radarQuery} setQuery={queryRadar} id={topicId}/> : intel ? <Intelligence papers={journalPapers} query={intelQuery} onQuery={openSearch} submitted={intent!=='typing'} typed={intent!=='link'}/> : blogs ? <Blogs query={blogQuery} clearQuery={()=>setBlogQuery('')}/> : <>
  <div className="workspace">
   <section className="mapcol">
    <div className="map-actions">
       <h1 className="sr-only">Research map</h1>
       <MapMenu label={sourceTitle} icon={<BookOpen size={16}/>}>
         <strong>Publication sources</strong>
         <ScopeBar change={changeScope} aggregate={false}/>
         <p>To include arXiv, turn both filters off.</p>
       </MapMenu>
       <button className={'map-trigger advanced'+(totalFilters?' active':'')} onClick={()=>edit(true)} aria-label={'Research filters'+(totalFilters?' ('+totalFilters+')':'')}>
         <SlidersHorizontal size={16}/>Filters{totalFilters>0&&<span>({totalFilters})</span>}
       </button>
       {totalFilters>0&&<button className="reset" title="Clear search and filters" aria-label="Clear search and filters" onClick={resetAll}><X size={15}/><span>Clear</span></button>}
       <button className="map-trigger timeline-toggle" aria-label="Timeline" aria-expanded={timeline} aria-controls="activity-panel" onClick={toggleTimeline}>
         <ChartNoAxesColumn size={17}/>Timeline
       </button>
       <MapMenu label="Map options" align="right" icon={<Ellipsis size={20}/>}>
        <button data-dismiss onClick={()=>toggleLabels(!labels)} aria-pressed={labels}><Tag size={16}/>City labels{labels&&<Check size={16}/>}</button>
        <button data-dismiss onClick={()=>expand(!expanded)}>{expanded?<Minimize2 size={16}/>:<Maximize2 size={16}/>}{expanded?'Show papers':'Expand map'}</button>
        <button data-dismiss onClick={exportData} disabled={!rows.length||!!opening||(!interval&&!!older)}><Download size={16}/>Export papers to CSV</button>
        <button data-dismiss onClick={()=>{setTimeline(true);openHistory(true)}}><CalendarDays size={16}/>Load history</button>
        <label className="map-refresh">Check for updates<select aria-label="Feed refresh rate" value={frequency} onChange={e=>setFrequency(+e.target.value)}>{[60000,300000,900000,1800000,3600000,0].map(t=><option key={t} value={t}>{duration(t)}</option>)}</select></label>
        <p>New batches wait until you choose to show them. {refreshText}.</p>
        {busy&&automatic&&<button data-dismiss onClick={()=>stop.current()}>Stop checking</button>}
       </MapMenu>
     </div>
     <div className="mapbox">
       <World groups={groups} labels={labels} reset={reset} hot={highlighted} selected={city} onChoose={choose} focus={detail?cityKey(detail.place):city} latest={bright} onHover={setHover}/>
       <div className="map-summary" aria-label="Results on the map">
         <strong>{number(total)} {total===1?'paper':'papers'}</strong>
         <span>{number(groups.length)} {groups.length===1?'city':'cities'} · {number(countries)} {countries===1?'country':'countries'}</span>
       </div>
       {!shown.length&&<div className="emptyMap">{!newest&&busy?'Loading research…':!newest&&loaded.length?'No '+bases[basis].toLowerCase()+' dates in loaded records':position!==COUNT?'No activity yet':'No matching epicenters'}
         {destination&&<a className="journal-suggestion" href={destination}>Explore a year of journal papers →</a>}</div>}
    </div>
    <div className="map-period">
       <button className="period-summary" title={bases[basis]+' · '+coverage+' · Loaded records only, gaps possible'} onClick={toggleTimeline} aria-expanded={timeline}>
         <span>{basis!=='registered'?bases[basis]:reviewing?'Viewing':snapshot?'Snapshot':bases[basis]} · {label}</span>
         <span>{period&&newest?period:'No dates available'}</span>
       </button>
       {reviewing?<button className="fetch-updates" onClick={latest}>Latest</button>:
       <button className={'fetch-updates'+(updateReady?' ready':'')} disabled={busy} onClick={update} title={refreshText}>
         <RefreshCw size={14}/>{updateReady?'Show updates':busy&&!automatic?'Checking…':'Refresh'}
       </button>}
     </div>
     <div id="activity-panel" hidden={!timeline}>
     {timeline&&(loaded.length ? <Timeline preview={preview?.bars} all={results} grid={grid} basis={basis} setBasis={setBasis} span={activeSpan} choose={chooseSpan} omitted={loaded.length-source.length} bounds={[oldest,newest]} interval={interval} setTick={setTick} position={position} seek={seek} playing={playing} toggle={play} live={latest} speed={speed} setSpeed={setSpeed} anchored={!!anchor||activeSpan==='custom'} history={()=>openHistory(true)}
      prev={previous&&activeSpan!=='custom'&&activeSpan!=='loaded'?()=>page(previous):undefined} next={following&&activeSpan!=='custom'&&activeSpan!=='loaded'?()=>page(Math.min(newest,following+end-start-tick)):undefined}/> :
      <div className="timeline"><div className="timehead"><ChartNoAxesColumn size={18}/><h3>Activity</h3>
        <button className="history" onClick={()=>openHistory(true)}><CalendarDays size={16}/>History</button>
      </div></div>)}
    </div>
   </section>
   <section className="feed" ref={panel}>
    <div className="feedhead">
     <h2>{selected?selected.place[0]:filters.onlySaved?'Saved papers':'Papers'}</h2>
      {selected&&<span className="city-count">{number(rows.length)}</span>}
     <div className="feedactions">
     <button aria-label="Show saved papers" title="Show saved papers across all loaded history" aria-pressed={filters.onlySaved} onClick={()=>{const on=!filters.onlySaved;setFilters({...filters,onlySaved:on});if(on)setTick(0);clearSelection()}}><Bookmark size={17} fill={filters.onlySaved?'currentColor':'none'}/></button>
     <button aria-label="Reverse feed order" title={reverse?'Oldest first':'Newest first'} aria-pressed={reverse} onClick={()=>sort(!reverse)}><ArrowDownWideNarrow size={17} style={{transform:reverse?'scaleY(-1)':''}}/></button>
     {selected&&<button onClick={()=>choose('')} aria-label="Clear selected city"><X size={18}/></button>}</div>
     </div>
     {destination&&<a className="journal-link" href={destination}>
       Map 12 months of papers from {related.length} {related.length===1?'journal':'journals'} →
     </a>}
     <Feed basis={basis} rows={rows} resetKey={feedKey} saved={saved} hover={hover} hidden={!!detail} fine={tick<1000} highlight={highlight} select={selectPaper}
      empty={<div className="empty"><SearchX/><h3>{opening?'Loading research…':newest?'No matching papers':busy?'Loading research…':'Feed unavailable'}</h3>
       {!opening&&(scope.selected&&!windowed.length&&unfiltered.length?<button onClick={()=>changeScope({...scope,selected:false})}>Include other venues</button>:<button onClick={newest?resetAll:()=>refresh.current()}>{newest?'Clear filters':'Try again'}</button>)}</div>}/>
    {detail&&<PaperView marked={saved.has(detail.doi)} bookmark={()=>bookmark(detail)} paper={detail} close={()=>{show(null);highlight('')}}/>}
   </section>
  </div>
  {(notice||busy&&progress)&&<div className="toast" role="status">{busy&&progress?'Syncing '+number(progress.scanned)+' / '+number(progress.total)+' · '+number(progress.matched)+' mapped':notice}<button onClick={()=>busy?stop.current():setNotice('')}>{busy?'Stop':'Dismiss'}</button></div>}
  {editing&&<FilterDialog filters={filters} q={query} records={windowed} saved={saved} apply={(f,q)=>{setFilters(f);search(q);clearSelection();edit(false);recenter(x=>x+1)}} close={()=>edit(false)}/>}
  {history&&!older&&!opening&&<HistoryDialog close={()=>openHistory(false)} show={showHistory} load={(a,b)=>{showHistory(a,b+1);refresh.current(a,b)}} first={papers.at(-1)?.time||0} last={papers[0]?.time||0} count={papers.length} busy={busy}/>}
  {helps&&<Help close={()=>help(false)}/>}
  </>}
 </main></ScopeContext.Provider>
}
