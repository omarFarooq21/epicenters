'use client'
import React,{useEffect,useMemo,useRef,useState} from 'react'
import {Activity,BookOpen,CalendarDays,ChartNoAxesColumn,Check,ChevronDown,FlaskConical,Info,Layers,Plus,Radar as RadarIcon,Star,X} from 'lucide-react'
import {type Index,type Row,useEvidence,useRadar} from './useRadar'
import {useScope} from './Scope'
import {useEdition,useWatches} from './useIntelligence'
import {breadth,summarize,type Evidence,type Work} from '../lib/evidence'
import {delta,number,percent,periodLabel,radarId,radarKey,shortDate,signalLabel,summarizeTrials,searchTerms,topicQuery} from '../lib/radar'
import {change,dedupe,type Edition,type Source} from '../lib/signals'
import {country,norm} from '../lib/research'

const ext={target:'_blank',rel:'noreferrer noopener'}
const modes=['Signals','All topics','Clusters','Watching'] as const
type Mode=typeof modes[number]
function Mini({counts}:{counts:number[]}){
  const max=Math.max(...counts,1)
  const points=counts.map((v,i)=>[i*6+2,28-v/max*24])
  const coords=points.map(p=>p.join(',')).join(' ')
  return <svg className="r-mini" viewBox="0 0 70 32" width={70} height={32} aria-hidden="true">
    <polygon points={'2,31 '+coords+' 68,31'} fill="currentColor" opacity=".09"/>
    <polyline points={coords} fill="none" stroke="currentColor" strokeLinejoin="round"/>
    <circle cx="68" cy={points[11][1]} r="2" fill="currentColor"/>
  </svg>
}

function Method({atlas,close}:{atlas:Index,close:()=>void}){
  const ref=useRef<HTMLDialogElement>(null)
  useEffect(()=>{ref.current?.showModal()},[])
  const totals=summarizeTrials(atlas.trials),monitor=atlas.monitor
  const rate=(n:number,d:number)=>d?(n/d*100).toFixed(1)+'%':'—'
  return <dialog className="r-method" ref={ref} onClose={close} onClick={e=>{if(e.currentTarget===ref.current)close()}}>
    <article><header><FlaskConical size={21}/>How reliable are the signals?<button aria-label="Close methodology" onClick={close}><X size={20}/></button></header>
      <h3>Did growth persist for another 90 days?</h3>
      <p>At each of {atlas.trials.length} past cutoffs we used only the preceding four periods and the period being scored. A hit means the topic’s share of its field finished the following period at least 20% above that frozen baseline.</p>
      <div className="r-bench">
        <div><strong>{rate(totals.sustainedHeld,totals.sustained)}</strong>Sustained growth<br/>{number(totals.sustainedHeld)} of {number(totals.sustained)}</div>
        <div><strong>{rate(totals.rawHeld,totals.sustained)}</strong>Fastest growth<br/>{number(totals.rawHeld)} of {number(totals.sustained)}</div>
      </div>
      <p>Fastest growth takes the same number of eligible topics at each cutoff, ranked by percentage increase in works. The broader screen, including spikes, hit {number(totals.held)} of {number(totals.signals)} times ({rate(totals.held,totals.signals)}).</p>
      <p><b>What the stricter screen misses</b> · Of {number(totals.eligible)} eligible cases, {number(totals.allHeld)} reached the target. Sustained growth caught {number(totals.sustainedHeld)} of them ({rate(totals.sustainedHeld,totals.allHeld)}). It favors precision and can miss the first sign of a trend.</p>
      <table><thead><tr><th>Through</th><th>Picks</th><th>Hits</th><th>Fastest hits</th></tr></thead>
        <tbody>{atlas.trials.map(t=><tr key={t.at}><td>{shortDate(atlas.windows[t.at][1])}</td><td>{t.sustained}</td><td>{t.sustainedHeld}</td><td>{t.rawHeld}</td></tr>)}</tbody></table>
      <p>Topics can recur. This retrospective replay uses today’s revised index and labels. The rule was developed with this history. A hit measures persistence of publication share and cannot establish research quality, commercial demand or future returns.</p>
      <h3>Forward check</h3>
      <p>{monitor?.scored?`${monitor.scored} completed checks. Sustained growth hit ${monitor.sustainedHeld} of ${monitor.sustained}, compared with ${monitor.rawHeld} of ${monitor.raw} for fastest growth.`:'No completed forward checks yet.'} {monitor?.nextEnd&&'Next outcome period ends '+shortDate(monitor.nextEnd)+'. '}{monitor?.missed?monitor.missed+' checks lacked comparable data. ':''}Each check freezes the picks and targets, then waits for 90 full days after selection plus the indexing delay.</p>
      <h3>What triggers a signal?</h3>
      <p>We count DOI-bearing articles and preprints by OpenAlex publication date and primary topic. Known retractions are excluded. We omit the latest 14 days to reduce indexing lag. Some publication dates are approximate.</p>
      <p>Each of the four previous 90-day periods needs at least five works, including ten in the preceding period. The current count must reach 30, rise by at least 10 and 15%, and exceed the field-adjusted baseline by 25% or more.</p>
      <p>The baseline is the topic’s pooled share of its field over those four periods, multiplied by current field volume. The rise must also reach three times a noise estimate based on historical variance and counting noise. This is a screening rule. Sustained growth also requires the preceding period’s field share to exceed that same baseline by at least 10%. The estimated shift marks the best upward two-rate Poisson split across the five periods.</p>
      <h3>Checking for bulk uploads</h3>
      <p>Within each tier we prioritize signals with broad samples, then unreviewed signals, then concentrated samples. Within each group we rank by the size of the rise relative to noise. A broad sample needs 20 works, at least eight dates and three institutions, under 25% on one day and under 80% with the same DOI prefix. This check uses the full sample. It affects ordering only and is excluded from historical replay.</p>
      <h3>Automatic cluster discovery</h3>
      <p>For selected topics we sample up to 100 works per period. We look for phrases repeated in at least three recent titles and add related titles using centered Potion embeddings with cosine similarity of at least 0.58. A cluster needs two affiliated works, two institutions, at least twice the prior sample share and two additional matches after adjusting for sample size. Overlapping clusters are merged by retaining the strongest one.</p>
      <p>Cluster counts, names, affiliations and dates refer to samples. “First seen” means first in this sample. Article and repository matches use separate searches. <a href="https://openalex.org/" {...ext}>OpenAlex</a> · <a href="./potion8-license.txt" {...ext}>Model license</a></p>
    </article>
  </dialog>
}

function HistoryChart({atlas,row}:{atlas:Index,row:Row}){
  const [annual,toggle]=useState(false)
  const periods=annual?atlas.years:atlas.windows
  const values=annual?row.annual:row.counts
  const [point,setPoint]=useState<number>()
  const i=point??values.length-1
  const current=values[i],previous=i?values[i-1]:null
  const max=Math.max(...values.map(v=>v??0),1)
  const r=row.reading
  const metric=!annual && i===values.length-1
  const name=(index:number)=>annual?periods[index][0].slice(0,4):periodLabel(periods[index])
  const change=current===null||previous===null?'—':percent(delta(previous,current))
  return <section className="r-chart">
    <div className="r-between"><h3><ChartNoAxesColumn size={18}/>Publication history</h3>
      <div className="r-toggle">{['90 days','10 years'].map((s,k)=><button key={s} onClick={()=>{toggle(!!k);setPoint(undefined)}} aria-pressed={annual===!!k}>{s}</button>)}</div>
    </div>
    <div className="r-measures" aria-live="polite">
      <div><small>{annual?'Year':'90-day period'}</small><strong>{current===null?'—':number(current)}</strong><span>{name(i)}</span></div>
      <div><small>Previous</small><strong>{previous!==null?number(previous):'—'}</strong><span>{i?name(i-1):'Outside series'}</span></div>
      <div><small>Change</small><strong className={current!==null&&previous!==null&&current>previous?'r-green':''}>{change}</strong><span>{metric?'vs previous 90 days':annual?'year over year':'vs previous 90 days'}</span></div>
    </div>
    <div className="r-bars" role="group" aria-label="Compare a period with its predecessor">{values.map((value,k)=>{
      const label=name(k)+' · '+(value===null?'No data':number(value)+' works')
      return <button key={k} aria-label={label} title={label} aria-pressed={k===i} className={k===i-1?'prior':''} onClick={()=>setPoint(k)}>
        <span style={{height:(value?Math.max(1,value*100/max):0)+'%'}}/>
      </button>
    })}</div>
    <div className="r-between r-axis"><span>{annual?name(0):shortDate(periods[0][0])}</span><span>{annual?'Calendar years':'12 × 90 days'}</span><span>{annual?name(9):shortDate(periods[11][1])}</span></div>
    <div className="r-caption">{metric?<>{r.eligible?'Field-adjusted baseline '+number(Math.round(r.expected))+' works · '+percent(r.shareGrowth)+' vs baseline':'Limited history or low volume'}
      {r.flag&&' · Estimated shift in '+periodLabel(atlas.windows[r.changeAt])}</>:<button onClick={()=>{setPoint(undefined);toggle(false)}}>Return to latest signal</button>}</div>
  </section>
}

function EvidencePanel({sample,atlas,cluster,pick}:{sample:Evidence,atlas:Index,cluster:string,pick:(label:string)=>void}){
  const scope=useScope()
  const filtered=scope.selected || scope.hideArxiv
  const [side,setSide]=useState<'prior'|'recent'>('recent')
  const [lab,filter]=useState('')
  const [more,setMore]=useState(5)
  const [showAll,expand]=useState(false)
  const chosen=sample.clusters.find(c=>c.label===cluster)
  const prior=useMemo(()=>summarize(sample.prior),[sample])
  const recent=useMemo(()=>summarize(sample.recent),[sample])
  const newAuthors=[...recent.authors].filter(id=>!prior.authors.has(id)).length
  const check=breadth(sample.recent)
  const works=chosen?chosen[side].map(i=>sample[side][i]):sample[side]
  const labs=[...summarize(works).labs].sort((a,b)=>b[1].count-a[1].count||a[1].first.localeCompare(b[1].first))
  const list=works.filter(w=>!lab||w.institutes.some(([id])=>id===lab))
  function clear(){filter('');setMore(5);expand(false)}
  return <>
    <section className="r-section">
      <div className="r-between"><h3><Activity size={18}/>Visible paper sample</h3>
        <span className={check.label==='Broad sample'?'r-green':'r-warn'}>{check.label}</span></div>
      <p>{filtered?'After publication filters':'OpenAlex sample'} · {sample.prior.length} earlier and {sample.recent.length} recent works. {sample.recent.length>0?<>{check.peakDay} recent works share the busiest date. {recent.located} report institutional affiliations.</>:'No recent examples match this selection.'}</p>
      {check.label!=='Broad sample'&&<p className="r-warn">{filtered?'Publication filters narrow the examples shown here. Turn both filters off to review the full sample behind the signal.':'A single deposit, issue date or limited metadata could skew this signal. Review the papers before drawing conclusions.'}</p>}
      <div className="r-matrix">
        <span>Sample</span><span>Prior</span><span>Recent</span>
        {([['Institutions',prior.labs.size,recent.labs.size],['Countries and territories',prior.countries.size,recent.countries.size],['Author IDs',prior.authors.size,recent.authors.size]] as const).map(([label,a,b])=>
          <React.Fragment key={label}><span>{label}</span><b>{number(a)}</b><b>{number(b)}</b></React.Fragment>)}
      </div>
      <p>{number(newAuthors)} recent author IDs were absent from the previous sample. This does not establish that they are new to the field.</p>
    </section>
    {!!sample.clusters.length&&<section className="r-section"><h3><Layers size={18}/>Emerging title clusters</h3>
      <p>Automatically grouped titles. Select a phrase to inspect its evidence.</p>
      <div className="r-clusters">{sample.clusters.map(c=><button key={c.label} aria-pressed={cluster===c.label} onClick={()=>{clear();setSide('recent');pick(chosen===c?'':c.label)}}>
        <strong>{c.label}</strong><span>{c.prior.length} prior · {c.recent.length} recent · {c.labs} institutions</span></button>)}</div>
    </section>}
    <section className="r-section">
      <div className="r-between"><h3><BookOpen size={18}/>{chosen?chosen.label:'Sampled research'}</h3>
        <div className="r-toggle">{(['prior','recent'] as const).map(k=><button key={k} aria-pressed={side===k} onClick={()=>{clear();setSide(k)}}>{k==='prior'?'Previous':'Latest'}</button>)}</div>
      </div>
      <p>{periodLabel(atlas.windows[side==='prior'?10:11])} · {works.length} works {chosen&&<button className="r-link" onClick={()=>{clear();pick('')}}>Clear cluster</button>}</p>
      {!!labs.length&&<><h4>Affiliations · select to filter papers</h4>
        <div className="r-labs">{labs.slice(0,showAll?undefined:5).map(([id,l])=><button key={id} aria-pressed={lab===id} onClick={()=>{filter(lab===id?'':id);setMore(5)}}>
          <span>{l.name}{l.country?' · '+country(l.country):''}<small>First in sample {shortDate(l.first)}</small></span><b>{l.count}</b>
        </button>)}</div>
        {labs.length>5&&<button className="r-link" onClick={()=>expand(!showAll)}>{showAll?'Show fewer':'All '+labs.length+' affiliations'}</button>}</>}
      <h4>{list.length} source {list.length===1?'paper':'papers'} {lab&&<button className="r-link" onClick={()=>filter('')}>Clear filter</button>}</h4>
      {list.slice(0,more).map(w=><PaperLink w={w} key={w.doi}/>)}
      {more<list.length&&<button className="r-link" onClick={()=>setMore(more+10)}>Show more papers</button>}
    </section>
  </>
}

function PaperLink({w}:{w:Work}){
  return <div className="r-work"><a href={/^https:\/\/doi\.org\/10\.\d+\//i.test(w.doi)?w.doi:undefined} {...ext}>{w.title}</a>
    <small>{shortDate(w.date)} · {w.journal&&w.journal+' · '}{w.by||'Author unavailable'}{w.authors.length>1?' et al.':''}{w.institutes[0]?' · '+w.institutes[0][1]:''}</small></div>
}

function OtherSources({row,edition,stories,sample,cluster}:{row:Row,edition?:Edition,stories:Source[],sample?:Evidence,cluster:string}){
  if(!edition)return null
  const contains=(s:string,t:string)=>(' '+norm(s)+' ').includes(' '+norm(t)+' ')
  const names=[row.name,...row.terms]
  const matched=edition.signals.filter(s=>names.some(n=>contains(n,s.topic)) ||
    sample && sample.recent.filter(w=>contains(w.title,s.topic)).length>=3)
  const phrases=cluster?[cluster]:[...names.filter(n=>n.length>=8),...(sample?.clusters.map(c=>c.label)||[])]
  const links=dedupe([...edition.signals.flatMap(s=>s.items),...stories].filter(s=>s.kind!=='Paper' && phrases.some(p=>contains(s.title+' '+s.context,p))))
  const text=cluster||row.terms[0]||row.name
  return <section className="r-section">
    <h3><Layers size={18}/>Code and discussion</h3>
    {matched.length>0&&<><p>Related trackers · new GitHub repositories and Hacker News links in the 14 days through {shortDate(edition.end)} vs the prior 14 days.</p>
      {matched.slice(0,4).map(s=><div key={s.tag} className="r-related"><strong>{s.topic}</strong>{([['repos','GitHub'],['articles','HN']] as const).map(([field,label])=>{
        const counts=s.counts[field]
        return <span key={field}>{label} {counts?counts[1]+' ('+change(counts)+')':'Unavailable'}</span>
      })}</div>)}</>}
    {links.length>0?<><p>Recent title or description matches. A shared phrase alone does not establish a connection to a paper.</p>
      {links.slice(0,5).map(s=><div className="r-work" key={s.url}><a href={s.url} {...ext}>{s.title}</a><small>{s.kind} · {s.detail} · {s.date}</small></div>)}</>:
      <p>No direct phrase matches in the latest sampled repositories and technical links.</p>}
    <a className="r-link" href={'#intelligence?q='+encodeURIComponent(text)}>Search papers, blogs and code for “{text}”</a>
  </section>
}

function Inspect({atlas,row,watched,toggle,disabled,edition,stories,cluster,pick}:{atlas:Index,row:Row,watched:boolean,toggle:()=>void,disabled:boolean,edition?:Edition,stories:Source[],cluster:string,pick:(name:string)=>void}){
  const {saved,failed,retry}=useEvidence(atlas,row)
  return <>
    <div className="r-path">{row.field} / {row.sub}</div>
    <div className="r-between r-title"><h2>{row.name}</h2><button className="r-follow" onClick={toggle} disabled={disabled} aria-pressed={watched}>{watched?<Check size={16}/>:<Plus size={16}/>}{watched?'Watching':'Watch'}</button></div>
    <div className="r-status"><b className={row.reading.flag?'r-green':''}>{signalLabel(row.reading)}</b>
      <a href={'https://openalex.org/'+row.id} {...ext}>OpenAlex {row.id}</a></div>
    {row.reading.flag&&<div className="r-explain">
      <p>Share of field vs the four-period baseline · Previous <b>{percent(row.reading.previousLift)}</b> · Latest <b>{percent(row.reading.shareGrowth)}</b></p>
      {!row.reading.sustained&&<p>The earlier period fell short of the 10% lift required for sustained growth.</p>}
      <p className={row.group===0?'':'r-warn'}>{row.quality?`All venues · ${row.quality.label} · ${row.quality.dates} publication dates · ${row.quality.orgs} institutions`:'No sample in the daily edition'}. {row.group===2?'A batch of publications could exaggerate growth.':''}</p>
      {row.quality&&row.quality.repositoryCount*2>=row.quality.size&&row.quality.size>0&&<p className="r-warn">{row.quality.repositoryCount} of {row.quality.size} sampled works have arXiv or Zenodo DOIs. Publication counts include repository deposits.</p>}
    </div>}
    <HistoryChart atlas={atlas} row={row}/>
    {saved&&saved.prior.length+saved.recent.length===0?<p className="r-warn">No sampled papers match these publication filters. Turn off Selected journals only to broaden the sample.</p>:saved?<EvidencePanel key={row.id+cluster} sample={saved} cluster={cluster} pick={pick} atlas={atlas}/>:
      <p role="status">{failed?<>The paper sample is unavailable. <button className="r-link" onClick={retry}>Retry</button></>:'Checking affiliations and title clusters…'}</p>}
    <OtherSources row={row} edition={edition} stories={stories} sample={saved} cluster={cluster}/>
  </>
}

type Props={query:string,setQuery:(s:string)=>void,id:string}
export default function Radar(props:Props){
  const {atlas,offline,retry}=useRadar()
  if(!atlas)return <div className="r-empty" role="status">{offline?<>Radar unavailable. <button className="r-link" onClick={retry}>Retry</button></>:'Loading historical comparisons…'}</div>
  return <Explorer {...props} atlas={atlas} offline={offline} retry={retry}/>
}
function Explorer({atlas,offline,retry,query,setQuery,id}:Props&{atlas:Index,offline:boolean,retry:()=>void}){
  const watches=useWatches()
  const {edition,stories}=useEdition()
  const [field,setField]=useState('')
  const [mode,select]=useState<Mode>(id?'All topics':'Signals')
  const [method,explain]=useState(false)
  const sustained=atlas.rows.filter(t=>t.reading.sustained).length
  const [includeSpikes,showSpikes]=useState(!sustained)
  const [limit,more]=useState(40)
  const [cluster,pick]=useState('')
  const detail=useRef<HTMLDivElement>(null)
  const list=useRef<HTMLDivElement>(null)
  const saved=useMemo(()=>new Set(watches.watches.filter(w=>w.kind==='topic').map(w=>radarId(w.value)).filter(Boolean)),[watches.watches])
  const fields=useMemo(()=>[...new Set(atlas.rows.map(r=>r.field))].sort(),[atlas])
  const total=atlas.rows.filter(t=>t.reading.flag).length
  const q=norm(query)
  const active=q && mode==='Signals'?'All topics':mode
  const topics=useMemo(()=>atlas.rows.map(t=>({row:t,terms:searchTerms(t,atlas.samples[t.id]?.clusters.map(c=>c.label))})),[atlas])
  const rows=useMemo(()=>{
    const matches=topicQuery(q)
    const results=topics.filter(({row:t,terms})=>(!field||field===t.field) &&
      (active==='All topics'||(active==='Watching'?saved.has(t.id):active==='Clusters'?atlas.samples[t.id]?.clusters.length:(includeSpikes?t.reading.flag:t.reading.sustained))) &&
      (!q||matches(t.id,terms)))
    if(q)results.sort((a,b)=>Number(norm(b.row.name).includes(q))-Number(norm(a.row.name).includes(q)) ||
      Number(b.terms.includes(q))-Number(a.terms.includes(q)))
    return results.map(r=>r.row)
  },[active,atlas,topics,q,field,saved,includeSpikes])
  const row=rows.find(t=>t.id===id)??rows[0]
  useEffect(()=>{detail.current?.scrollTo(0,0)},[row?.id])
  useEffect(()=>{more(40);list.current?.scrollTo(0,0)},[q,field,mode,includeSpikes])
  function reset(v:Mode){
    setQuery('');select(v);setField('');pick('')
    if(id)location.hash='radar'
  }
  function choose(t:Row,label=''){
    if(t.id!==id)location.hash='radar/'+t.id
    pick(label)
    if(window.innerWidth<=800)detail.current?.scrollIntoView({block:'start'})
    else detail.current?.scrollTo(0,0)
  }
  const watched=row && saved.has(row.id)
  return <div className="r-body">
    <div className="r-head">
      <div className="r-heading"><RadarIcon size={28}/><h1>Breakout Radar</h1></div>
      <div className="r-summary"><b>{number(sustained)} sustained</b> · {number(total-sustained)} spikes · {number(atlas.rows.length)} topics</div>
      <span className="r-stamp">Through {shortDate(atlas.windows[11][1])} · 14-day indexing gap</span>
      <button onClick={()=>explain(true)} className="r-help"><Info size={15}/>Method &amp; replay</button>
    </div>
    {(offline||Date.now()-Date.parse(atlas.generated)>48*3600000)&&<div className="r-notice">Using saved Radar data from {shortDate(atlas.asOf)}. <button className="r-link" onClick={retry}>Check for updates</button></div>}
    {watches.failed&&<div className="r-notice">Unable to sync watchlist. <button className="r-link" onClick={watches.retry}>Retry</button></div>}
    <div className="r-layout">
      <aside className="r-side">
        <div className="r-filters">
          <div className="r-toggle r-modes">{modes.map(m=><button key={m} aria-pressed={active===m} onClick={()=>reset(m)}>{m}{m==='Watching'&&saved.size?' '+saved.size:''}</button>)}</div>
          <div className="r-field">
            <label className="time-select"><select aria-label="Scientific field" value={field} onChange={e=>{setField(e.target.value);if(id)location.hash='radar'}}>
              <option value="">All fields</option>{fields.map(f=><option key={f}>{f}</option>)}</select><ChevronDown size={16}/></label>
            <button aria-pressed={q==='quantum'} onClick={()=>{reset('All topics');setQuery(q==='quantum'?'':'quantum')}}>Quantum</button>
          </div>
          {active==='Signals'&&<label className="r-spikes"><input type="checkbox" checked={includeSpikes} onChange={e=>{showSpikes(e.target.checked);if(id)location.hash='radar'}}/>Include one-period spikes</label>}
          <div className="r-between r-sort"><span>{number(rows.length)} topics</span><span>{active==='Clusters'?'Sampled phrases':'90-day change'}</span></div>
        </div>
        <div ref={list} className="r-list">
          {rows.slice(0,limit).map(t=><div key={t.id} className={'r-item '+(row===t?'r-selected':'')}>
            <button aria-pressed={row===t} onClick={()=>choose(t)}>
              <div><small>{t.field}</small><strong>{saved.has(t.id)&&<Star size={14} fill="currentColor"/>}{t.name}</strong>
                <span>{number(t.reading.current)} works{t.reading.flag?' · '+signalLabel(t.reading):''}{t.group===2?' · '+t.quality?.label:''}</span></div>
              <div className={t.reading.current>t.reading.previous?'r-green':''}><Mini counts={t.counts}/><b>{percent(t.reading.growth)}</b></div>
            </button>
            {active==='Clusters'&&<div className="r-phrases">{atlas.samples[t.id].clusters.map(c=><button key={c.label} onClick={()=>choose(t,c.label)}>{c.label}</button>)}</div>}
          </div>)}
          {!rows.length&&<div className="r-empty">{active==='Watching'?'No matching watched topics. Open a topic and select Watch.':active==='Signals'&&!includeSpikes?'No sustained signals here. Include spikes to see more.':'No matches. Search a subfield or clear the filters.'}<button onClick={()=>reset('All topics')} className="r-link">Browse all topics</button></div>}
          {rows.length>limit&&<button className="r-more" onClick={()=>more(limit+40)}>Show more topics</button>}
        </div>
        <div className="r-source"><CalendarDays size={15}/>Updated {shortDate(atlas.asOf)} · OpenAlex</div>
      </aside>
      <div className="r-inspect" ref={detail}>
        <div className="r-inner">{row?<Inspect key={row.id} atlas={atlas} row={row} edition={edition} stories={stories}
          watched={!!watched} toggle={()=>watches.toggle({kind:'topic',value:radarKey(row.id)},!watched)}
          disabled={watches.pending} cluster={cluster} pick={pick}/>:<div className="r-empty">Select a research topic to view its history.</div>}</div>
      </div>
    </div>
    {method&&<Method atlas={atlas} close={()=>explain(false)}/>}
  </div>
}
