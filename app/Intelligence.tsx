'use client'
import React,{useEffect,useMemo,useRef,useState} from 'react'
import {ArrowUpRight,BookOpen,Box,Building2,Check,ChevronRight,Code2,Newspaper,Plus,Radio,Star,TrendingUp,X} from 'lucide-react'
import type {Paper} from '../lib/research'
import {change,compareMomentum,dedupe,directory,highlights,type Kind,type Momentum,type Source,type Watch} from '../lib/signals'
import {useRadar} from './useRadar'
import {radarId,number,percent,periodLabel,signalLabel} from '../lib/radar'
import {useSearch} from './useDiscovery'
import {mixedResults,type Provider} from '../lib/discovery'
import {inferCategory} from '../lib/interests'
import {usePaperInterest} from './useInterests'
import {accountSync,useEdition,useWatches} from './useIntelligence'

const external={target:'_blank',rel:'noopener noreferrer'}
const kinds:Kind[]=['Paper','Article','Repository','Hugging Face']
const label={Paper:'Research',Repository:'GitHub',Article:'Blogs & articles','Hugging Face':'Hugging Face'}
const icon={Paper:BookOpen,Repository:Code2,Article:Newspaper,'Hugging Face':Box}
const basis={Paper:'Published',Repository:'Created',Article:'Submitted','Hugging Face':'Created'}
const waiting:Record<Kind,Provider[]>={Paper:['OpenAlex','Crossref'],Repository:['GitHub'],Article:['Hacker News'],'Hugging Face':['HF models','HF datasets','HF Spaces']}
const sections=['Daily brief','Trends','Organizations'] as const
const tabs=[Radio,TrendingUp,Building2]
type Section=typeof sections[number]
type Props={papers:Paper[],query:string,onQuery:(s:string)=>void,submitted:boolean,typed:boolean}
const dateLabel=(date:string)=>new Date(date+'T00:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'})
const watchID=(w:Watch)=>w.kind+'|'+w.value.toLowerCase()
const streams={papers:'Research',repos:'GitHub',articles:'HN links'}

function Measures({assessment}:{assessment:Momentum}){
  return <div className="i-measures">{assessment.sources.map(({source,counts:c,rising,reason,review})=>{
    return <div key={source} title={reason}><small>{streams[source]}</small>
      <span>{c?c[0].toLocaleString()+' → '+c[1].toLocaleString():'—'}</span>
      <em data-up={rising}>{change(c)}{review?' · Review':''}</em>
    </div>
  })}</div>
}

function Entry({row,open}:{row:Source,open:(w:Watch)=>void}){
  const Icon=icon[row.kind]
  return <article className="i-entry">
    <div className="i-meta"><Icon size={15}/><b>{label[row.kind]}</b>
      {row.resource?<span>{row.resource} · Topic match</span>:row.provider&&row.provider!==label[row.kind]&&<span>{row.provider}</span>}
      {row.date&&<span>{row.dateBasis||basis[row.kind]} {dateLabel(row.date)} {row.date.slice(0,4)}</span>}
      {row.discussion && /^https:\/\/news\.ycombinator\.com\/item\?id=\d+$/.test(row.discussion) && <a href={row.discussion} {...external}>Discussion ↗</a>}
    </div>
    <a className="i-title" href={row.url} {...external}>{row.title}<ArrowUpRight size={15}/></a>
    {row.context&&<p>{row.kind==='Paper'?'From the abstract · ':''}{row.context}</p>}
    <div className="i-detail">{row.detail.replace(/\b1 stars\b/,'1 star')}</div>
    {!!row.orgs.length && <div className="i-chips">{row.orgs.map(value=>
      <button key={value} onClick={()=>open({kind:'organization',value})}>{value}</button>
    )}</div>}
  </article>
}

function Results({rows,open,pending=[],mixed=false}:{rows:Source[],open:(w:Watch)=>void,pending?:Provider[],mixed?:boolean}){
  const [kind,pick]=useState<Kind|'All'>('All')
  const [limit,more]=useState(15)
  const shown=kind==='All'?(mixed?mixedResults(rows):rows):rows.filter(r=>r.kind===kind)
  const loading=(k:Kind|'All')=>k==='All'?pending.length>0:waiting[k].some(p=>pending.includes(p))
  const count=(k:Kind|'All')=>k==='All'?rows.length:rows.filter(r=>r.kind===k).length
  return <>
    <div className="i-chips i-filter">{(['All',...kinds] as const).map(k=>k==='Hugging Face'&&kind!==k&&!count(k)&&!loading(k)?null:<button key={k}
      aria-pressed={kind===k} onClick={()=>{pick(k);more(15)}}>{k==='All'?'All':label[k]} {count(k)||(loading(k)?'…':0)}</button>)}</div>
    {shown.slice(0,limit).map(r=><Entry key={r.url} row={r} open={open}/>)}
    {shown.length>limit&&<button className="i-action" onClick={()=>more(limit+15)}>Show more</button>}
    {!shown.length&&!loading(kind)&&<p className="i-muted">No matches in this selection. Try another term or source.</p>}
  </>
}

export default function Intelligence({papers,query,onQuery,submitted,typed}:Props){
  const {edition,stories,unavailable,blogsOffline,retry}=useEdition()
  const watches=useWatches()
  const resolveRadar=(w:Watch)=>w.kind==='topic'?radarId(w.value):undefined
  const [section,select]=useState<Section>('Daily brief')
  const [selected,setSelected]=useState<Watch>()
  const [filter,setFilter]=useState('')
  const [limit,more]=useState(36)
  const scroll=useRef<HTMLDivElement>(null)
  const q=query.trim()
  const focus:Watch|undefined=q?{kind:'search',value:q}:selected
  const samples=useMemo(()=>dedupe(edition?.signals.flatMap(s=>s.items)||[]),[edition])
  const profiles=useMemo(()=>directory(dedupe([...samples,...stories])),[samples,stories])
  const sorted=useMemo(()=>Array.from(profiles.keys()).sort((a,b)=>profiles.get(b)!.length-profiles.get(a)!.length||a.localeCompare(b)),[profiles])
  const names=sorted.filter(n=>n.toLowerCase().includes(filter.toLowerCase().trim()))
  const {index,mode,live,results}=useSearch(q,watches.watches.some(w=>w.kind==='search'),samples,stories,papers,submitted)
  const category=typed?inferCategory(q,results.filter(r=>r.kind==='Paper')):undefined
  usePaperInterest(q,category,submitted,results)
  // Wait for a matched OpenAlex topic before downloading and preparing the full Radar atlas.
  const {atlas}=useRadar(results.some(r=>r.topic)||watches.watches.some(resolveRadar))
  const radarTopic=(w:Watch)=>atlas?.rows.find(t=>t.id===resolveRadar(w))
  const watchLabel=(w:Watch)=>resolveRadar(w)?radarTopic(w)?.name||w.value:w.value
  const topics=useMemo(()=>{
    if(!atlas||!results.length)return []
    const counts=new Map<string,number>()
    for(const {topic} of results)if(topic)counts.set(topic.id,(counts.get(topic.id)||0)+1)
    return atlas.rows.filter(t=>counts.has(t.id)).sort((a,b)=>counts.get(b.id)!-counts.get(a.id)!).slice(0,3)
  },[results,atlas])
  const signals=useMemo(()=>(edition?.signals||[]).slice().sort(compareMomentum),[edition])
  const liveToggle=<label className="i-live-toggle" title="Search public services after you pause typing">
    <input type="checkbox" checked={live.enabled} onChange={live.toggle}/> Live search
  </label>
  const signalFor=(w:Watch)=>w.kind==='topic'?signals.find(s=>s.topic===w.value):undefined
  const current=focus && signalFor(focus)
  const brief:Watch[]=watches.watches.length?watches.watches:signals.slice(0,3).map(s=>({kind:'topic',value:s.topic}))
  const matches=(w:Watch):Source[]=>{
    if(w.kind==='search')return index?.(w.value)||[]
    const rows=w.kind==='organization'?profiles.get(w.value):signalFor(w)?.items
    return (rows||[]).slice().sort((a,b)=>b.date.localeCompare(a.date))
  }
  function open(w?:Watch){
    if(w && resolveRadar(w)){location.hash='radar/'+resolveRadar(w);return}
    if(w?.kind==='search')onQuery(w.value)
    else {onQuery('');setSelected(w)}
    scroll.current?.scrollTo(0,0)
    if(window.innerWidth<=800)window.scrollTo(0,0)
  }
  useEffect(()=>{scroll.current?.scrollTo(0,0)},[q])
  function follow(w:Watch){
    const saved=watches.watches.some(t=>watchID(t)===watchID(w))
    return <button className="i-action" aria-pressed={saved} disabled={watches.pending || w.value.length>180}
      aria-label={(saved?'Unfollow ':'Follow ')+w.value}
      onClick={()=>watches.toggle(w,!saved)}>{saved?<Check size={15}/>:<Plus size={15}/>}{saved?'Following':'Follow'}</button>
  }
  function related(w:Watch){
    const topics=signals.filter(s=>s.items.some(row=>row.orgs.includes(w.value)))
    return <div className="i-chips">{topics.map(s=>
      <button key={s.tag} onClick={()=>open({kind:'topic',value:s.topic})}>{s.topic} <ChevronRight size={13}/></button>
    )}</div>
  }
  const lastDay=edition?new Date(Date.parse(edition.middle)-86400000).toISOString().slice(0,10):''
  const range=edition && dateLabel(edition.start)+' – '+dateLabel(lastDay)+' vs '+dateLabel(edition.middle)+' – '+dateLabel(edition.end)+', '+edition.end.slice(0,4)+' UTC'
  return <div className={'i-shell'+(q?' i-searching':'')}>
    <aside className="i-side">
      <nav aria-label="Intelligence views">{sections.map((s,i)=>{
        const Icon=tabs[i]
        return <button key={s} aria-current={!focus&&section===s?'page':undefined} onClick={()=>{open();select(s)}}><Icon size={17}/>{s}</button>
      })}</nav>
      <div className="i-watches">
        <h2><Star size={15}/> Watchlist <span>{watches.watches.length}</span></h2>
        <div className="i-saved">{watches.watches.map(w=><div key={watchID(w)}>
          <button aria-pressed={!!focus&&watchID(w)===watchID(focus)} onClick={()=>open(w)}><small>{w.kind}</small>{watchLabel(w)}</button>
          <button disabled={watches.pending} aria-label={'Remove '+watchLabel(w)} onClick={()=>watches.toggle(w,false)}><X size={14}/></button>
        </div>)}</div>
        {!watches.watches.length&&!watches.failed&&<p>Follow a topic, organization or search to build your daily brief.</p>}
        {watches.failed?<p role="status">Couldn’t sync watches. <button onClick={watches.retry}>Retry</button></p>:
          <p>{accountSync?'Synced to your account':'Saved in this browser'}</p>}
      </div>
      <div className="i-topics"><h2>Tracked topics</h2><a href="#radar" className="r-link">Explore Breakout Radar</a>{edition?.signals.map(s=><button key={s.tag}
        aria-current={current===s?'page':undefined} onClick={()=>open({kind:'topic',value:s.topic})}>{s.topic}<ChevronRight size={14}/></button>)}</div>
    </aside>
    <div ref={scroll} className="i-scroll"><div className="i-content">
      <div className="i-kicker"><span>Epicenters / Intelligence</span>
        {!q&&liveToggle}
        {edition&&<time>Updated {edition.generated.slice(0,10)} · {edition.generated.slice(11,16)} UTC</time>}</div>
      {unavailable&&<p className="i-warning" role="status">{edition?'Showing a saved edition.':'Daily edition unavailable.'} <button onClick={retry}>Retry</button></p>}
      {edition && !unavailable && Date.now()-Date.parse(edition.generated)>48*3600000&&
        <p className="i-warning" role="status">This edition is over two days old. <button onClick={retry}>Check for updates</button></p>}
      {edition && !!edition.failures.length&&<p className="i-warning">Partial data · {edition.failures.length} source requests failed. Missing comparisons are marked unavailable.</p>}
      {!edition && !unavailable && <p className="i-muted">Loading the daily edition…</p>}
      {focus?<section>
        <button className="i-back" onClick={()=>open()}>← {section}</button>
        <div className="i-row"><h1>{focus.value}</h1>{follow(focus)}</div>
        {current&&<><p className="i-muted">{current.assessment.label} · {range}</p>
          <Measures assessment={current.assessment}/>
          <ul className="i-muted">{current.assessment.sources.map(s=>
            <li key={s.source}><b>{streams[s.source]}</b> · {s.reason}</li>)}</ul>
          <p className="i-muted">Counts cover all venues. Publication filters apply to the examples below. GitHub tag #{current.tag}.</p></>}
        {focus.kind==='organization'&&<><p className="i-muted">Sampled affiliations, repository owners or publishing domains · last 28 complete days and recent blog activity</p>{related(focus)}</>}
        {focus.kind==='search'&&<div className="i-discovery">
          <div className="i-row">
            <span>{mode}</span>
            {liveToggle}
          </div>
          {live.enabled&&live.active&&live.terms.length>1&&<div className="i-alias">Also searching for {live.terms.slice(1,4).map(s=>s==='mimo'?'MIMO':s).join(' · ')}</div>}
          <div role="status" className="i-live-status">{live.status}</div>
          {live.failed.length>0&&<div className="i-failure">{live.failed.join(', ')} unavailable. <button onClick={live.retry}>Retry</button></div>}
          {topics.length>0&&<details className="i-related"><summary>Related Radar topics ({topics.length})</summary>
            {topics.map(t=><a key={t.id} href={'#radar/'+t.id}>{t.name} →</a>)}
          </details>}
        </div>}
        {blogsOffline&&focus.kind!=='topic'&&<p className="i-warning">Rising now couldn’t refresh.</p>}
        <Results key={watchID(focus)} rows={focus.kind==='search'?results:matches(focus)} open={open} pending={live.pending} mixed={focus.kind==='search'}/>
        {focus.kind==='search'&&live.more&&<button className="i-action i-more-online" disabled={live.pending.includes(live.provider)} onClick={live.next}>
          Search more papers on {live.provider}
        </button>}
      </section>:section==='Organizations'?<section>
        <h1>Organizations</h1>
        <p className="i-muted">Explore research affiliations, GitHub organizations and publishing domains. Counts reflect distinct links in the sample.</p>
        <input className="i-find" placeholder="Find an institution, company or domain…" aria-label="Find an organization" value={filter} onChange={e=>{setFilter(e.target.value);more(36)}}/>
        <div className="i-directory">{names.slice(0,limit).map(value=><button key={value} onClick={()=>open({kind:'organization',value})}>
          <span>{value}</span><b>{profiles.get(value)!.length}</b><ChevronRight size={16}/>
        </button>)}</div>
        {!names.length && <p className="i-muted">No matching organizations in this sample.</p>}
        {names.length>limit&&<button className="i-action" onClick={()=>more(limit+36)}>Show more</button>}
      </section>:section==='Trends'?<section>
        <h1>Topic trends</h1>
        <p className="i-muted">{range}</p>
        <p className="i-muted">Green changes pass the growth and sample checks. Open a topic to see why each source qualified or fell short. Counts include all venues.</p>
        {signals.map(s=><button key={s.tag} className="i-trend" onClick={()=>open({kind:'topic',value:s.topic})}>
          <div><strong>{s.topic}</strong><small>{s.assessment.label}</small></div>
          <Measures assessment={s.assessment}/><ChevronRight size={17}/>
        </button>)}
      </section>:<section>
        <div className="i-row"><h1>{watches.watches.length?'Your daily brief':'Daily brief'}</h1>
          <button className="i-action" onClick={()=>select('Trends')}>All trends <ChevronRight size={15}/></button></div>
        <p className="i-muted">{watches.watches.length?'Your watchlist':'Highlights across '+signals.length+' topics'}{edition?' · '+range:''}</p>
        {brief.map(w=>{
          const id=resolveRadar(w),t=id?radarTopic(w):undefined
          if(id)return <div className="i-brief" key={watchID(w)}>
            <div className="i-row"><button className="i-open" onClick={()=>open(w)}>{watchLabel(w)}</button>{follow(w)}</div>
            {t&&atlas?<><p className="i-tag">Breakout Radar · {periodLabel(atlas.windows[11])}</p>
              <p className="i-muted">{number(t.reading.current)} works · {percent(t.reading.growth)} vs previous 90 days · {signalLabel(t.reading)}</p>
              <a className="r-link" href={'#radar/'+id}>Review history and affiliations</a></>:<a href={'#radar/'+id} className="r-link">Review topic in Radar</a>}
          </div>
          const s=signalFor(w)
          const rows=matches(w)
          const picks=w.kind==='search'?rows.slice(0,3):highlights(rows)
          return <div className="i-brief" key={watchID(w)}>
            <div className="i-row"><button className="i-open" onClick={()=>open(w)}>{w.value}<ChevronRight size={18}/></button>{follow(w)}</div>
            {s?<><p className="i-tag">{s.assessment.label} · All venues</p><Measures assessment={s.assessment}/></>:
              <p className="i-muted">{w.kind==='search'?mode:'Organization'} · {rows.length} sampled results</p>}
            {picks.map(row=><Entry key={row.url} row={row} open={open}/>)}
            {!picks.length && <p className="i-muted">No matches in this edition.</p>}
            {!!rows.length && <button className="i-back" onClick={()=>open(w)}>Explore {rows.length} results <ChevronRight size={14}/></button>}
          </div>
        })}
      </section>}
      <details className="i-method"><summary>About these numbers</summary>
        <p>Live search sends search terms to OpenAlex, GitHub, Hacker News via Algolia and Hugging Face when you press Enter or pause typing. Crossref is the backup for papers. Turn off Live search for local results only. Counts reflect the matches retrieved after filters.</p>
        <p>All shows one leading result per source type first. Blogs, code, models, datasets and Spaces match the topic. Check the original source for a link to a specific paper. Paper searches can personalize <a href="#blogs">Blogs</a> using broad categories saved in this browser. You can clear or disable them there.</p>
        <p>Saved searches in your daily brief use loaded records. Open one to run a live search. Search results and related Radar topics do not change trend totals.</p>
        <p>Every day the index compares two complete 14-day periods. OpenAlex counts title matches by publication date, including preprints and datasets. GitHub counts new non-fork repositories by topic tag. Hacker News counts distinct linked stories matching a topic with 10 or more points by submission date. Recent publications may take longer to appear.</p>
        <p>A rise requires at least 5 recent items, an increase of 25% and 3 items, and a gain of at least twice the square root of the two counts combined. This last check screens out small fluctuations. Two periods can show growth but cannot establish acceleration or predict what happens next.</p>
        <p>We check the recent sample before applying publication filters. At least five items and half the sample must identify a first author, repository owner or publishing domain. If one accounts for half or more of the identified items, we flag the increase for review. Samples favor relevant papers, starred repositories and popular stories. They can overrepresent one contributor.</p>
        <p>We need two available comparisons to label a trend. Topics with more qualifying rises appear first, with ties ranked by the weakest qualifying gain relative to count noise.</p>
        <p>Details are a sample. Research, code and discussions share a topic and may come from different teams. The map uses Crossref registration times and the first author affiliation we can locate. The optional <a {...external} href="./potion8-license.txt">Potion model</a> runs in this browser. Watchlist briefs update in the app.</p>
      </details>
    </div></div>
  </div>
}
