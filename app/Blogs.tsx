'use client'
import React,{useEffect,useMemo,useRef,useState} from 'react'
import {ArrowUpRight,Bookmark,Check,Globe2,MapPin,Pin,RefreshCw,Tag,TrendingUp,X} from 'lucide-react'
import World from './World'
import {useBlogInterests} from './useInterests'
import {blogCache,publisherCache,useReadingLinks} from './useIntelligence'
import {storagePrefix} from '../lib/browser'
import {favorites,readingPicks} from '../lib/interests'
import {useScope} from './Scope'
import {arxiv} from '../lib/venues'
import {cityOf,elapsed,groupCities,matches,personalize,readVotes,signed,timestamp,validEntry,
  type Article,type Publisher,type Ranking,type Snapshot,type Votes} from '../lib/blogs'
import {locations} from '../lib/publishers'

const origin='https://raw.githubusercontent.com/omarFarooq21/epicenters/rising-data/public/'
const topics=['AI & ML','Robotics','Startups','Technology & society']
const empty=new Set<string>()
const external={target:'_blank', rel:'noopener noreferrer'}

function useBlogData(rising:boolean) {
  const [feed,setFeed]=useState<Snapshot>()
  const [daily,setDaily]=useState<Ranking>()
  const [error,setError]=useState(false)
  const [loading,setLoading]=useState(false)
  const [now,setNow]=useState(Date.now)
  const [attempt,retry]=useState(0)
  useEffect(()=>{
    const file=rising?'rising.json':'publishers.json'
    const controller=new AbortController()
    let busy=false
    function accept(raw:unknown) {
      if(!raw || typeof raw!=='object')throw Error('Missing snapshot')
      const value=raw as Snapshot | Ranking
      if(!Number.isFinite(value.generated) || value.generated<=0)throw Error('Missing generation time')
      if(rising){
        if(!('articles' in value) || !Array.isArray(value.articles) || !Array.isArray(value.failed))throw Error('Missing articles')
        const articles=value.articles.filter(a=>validEntry(a) && Array.isArray(a.evidence) &&
          typeof a.key==='string' && Number.isFinite(a.activityTime) && Number.isFinite(a.score))
        setFeed(prev=>prev && prev.generated>value.generated ? prev :
          {generated:value.generated,failed:value.failed.filter(x=>typeof x==='string'),articles})
      }else{
        if(!('publishers' in value) || !Array.isArray(value.publishers))throw Error('Missing publishers')
        const publishers=value.publishers.filter(p=>validEntry(p) && /^\d+$/.test(p.id) && Number.isInteger(p.rank))
        setDaily(prev=>prev && prev.generated>value.generated ? prev : {generated:value.generated,publishers})
      }
    }
    const key=rising?blogCache:publisherCache
    try {const saved=localStorage.getItem(key); if(saved)accept(JSON.parse(saved))} catch {}
    async function refresh(){
      if(document.hidden || busy || controller.signal.aborted)return
      busy=true
      setLoading(true)
      setNow(Date.now())
      try {
        const response=await fetch(origin+file,{cache:'no-cache',
          signal:AbortSignal.any([controller.signal,AbortSignal.timeout(12000)])})
        if(!response.ok)throw Error('Snapshot unavailable')
        const value=await response.json()
        if(controller.signal.aborted)return
        accept(value)
        setError(false)
        try {localStorage.setItem(key,JSON.stringify(value))} catch {}
      }catch{
        if(!controller.signal.aborted)setError(true)
      }finally{
        busy=false
        if(!controller.signal.aborted){setNow(Date.now());setLoading(false)}
      }
    }
    setError(false)
    void refresh()
    const timer=setInterval(refresh,rising?60000:900000)
    document.addEventListener('visibilitychange',refresh)
    return ()=>{
      controller.abort()
      clearInterval(timer)
      document.removeEventListener('visibilitychange',refresh)
    }
  },[rising,attempt])
  return {feed,daily,error,loading,now,refresh:()=>retry(n=>n+1)}
}

function Location({domain}:{domain:string}){
  const office=locations[domain]
  return office?<a className="locationLink" href={office.source} {...external} title="Publisher location source">
    <MapPin size={14}/>{office.place[0]}, {office.place[1]}
  </a>:null
}

function ArticleCard({a,saved,mark}:{a:Article,saved:boolean,mark:(a:Article,vote:number)=>void}){
  const discussion=a.discussion && /^https:\/\/news\.ycombinator\.com\/item\?id=\d+$/.test(a.discussion)
  return <>
    <div className="byline"><span>{a.topic}</span>{a.domain}{a.staleSince?' · cached':''}</div>
    <h3><a href={a.url} {...external}>{a.title}</a></h3>
    <div className="readingReason">{[a.basis,...a.evidence].join(' · ')}</div>
    <div className="articleTimes">
      {a.label==='Resurfacing' && <strong>Resurfacing</strong>}
      {(a.published || a.publishedDay) && <div>Published {a.published?timestamp(a.published):a.publishedDay}</div>}
      {a.seen && <div>First seen {timestamp(a.seen)}</div>}
      {a.discussed && <div>Submitted {timestamp(a.discussed)}</div>}
      {a.change && <div>{signed(a.change.dp)} points · {signed(a.change.dc)} comments in {elapsed(a.change.elapsed)}</div>}
    </div>
    <div className="links">
      {discussion && <a href={a.discussion!} {...external}>HN · {a.points} points · {a.comments} comments</a>}
      <Location domain={a.domain}/>
    </div>
    <div className="voting">
      <button aria-pressed={saved} onClick={()=>mark(a,1)}>{saved?<Check size={15}/>:<Bookmark size={15}/>}Worth reading</button>
      <button onClick={()=>mark(a,-1)}><X size={15}/>Hide</button>
    </div>
  </>
}

function PublisherCard({p}:{p:Publisher}){
  return <>
    <div className="byline"><span>#{p.rank}</span>{p.topic} · {p.count} {p.count===1?'article':'articles'}</div>
    <h3><a href={new URL(p.url).origin} {...external}>{p.domain}</a></h3>
    <a className="bestPost" href={p.url} {...external}>{p.title}</a>
    <div className="links">
      <a href={'https://news.ycombinator.com/item?id='+p.id} {...external}>HN · {p.points} points · {p.comments} comments</a>
      <Location domain={p.domain}/>
    </div>
  </>
}

export default function Blogs({query,clearQuery}:{query:string,clearQuery:()=>void}){
  const [rising,setRising]=useState(true)
  const {feed,daily,error,loading,now,refresh}=useBlogData(rising)
  const [onlyEvidence,evidence]=useState(false)
  const [votes,saveVotes]=useState<Votes>(readVotes)
  const preferences=useBlogInterests()
  const {profile,matched}=preferences
  const topicsOfInterest=favorites(profile)
  const edition=useReadingLinks(topicsOfInterest.length>0)
  const {hideArxiv}=useScope()
  const [topic,filter]=useState('')
  const [city,pick]=useState('')
  const [hot,highlight]=useState('')
  const [hover,setHover]=useState('')
  const [labels,setLabels]=useState(true)
  const panel=useRef<HTMLDivElement>(null)
  const generated=rising?feed?.generated:daily?.generated
  const delayed=!!generated && (error || now-generated>(rising?15*60000:26*3600000))
  const items=useMemo(()=>{
    const source=rising?personalize(feed?.articles || [],votes,onlyEvidence,now,profile):daily?.publishers || []
    return source.filter(row=>matches(row,query,topic))
  },[rising,feed,daily,query,topic,votes,onlyEvidence,now,profile])
  const {mapped,groups}=useMemo(()=>groupCities(items),[items])
  const selected=groups.find(g=>g.id===city)
  const rows=selected?items.filter(row=>cityOf(row.domain)===city):items
  useEffect(()=>{
    if(!selected)pick('')
  },[selected])
  useEffect(()=>{
    panel.current?.scrollTo(0,0)
    highlight('')
    setHover('')
  },[rising,topic,query,onlyEvidence,city])
  function choose(id:string) {
    pick(id===city?'':id)
    if(id && window.innerWidth<=800)panel.current?.scrollIntoView({behavior:'smooth'})
  }
  function remember(next:Votes){
    saveVotes(next)
    try {localStorage.setItem(storagePrefix+'reading.v1',JSON.stringify(next))} catch {}
  }
  function mark(a:Article,vote:number){
    const next={...votes}
    if(next[a.key]?.vote===vote)delete next[a.key]
    else next[a.key]={topic:a.topic,vote}
    remember(next)
  }
  const hasFilters=query || topic || selected || (rising && onlyEvidence)
  const blocked=new Set(feed?.articles.map(row=>row.url))
  const allowed=(row:{url:string})=>{
    if(hideArxiv&&arxiv(row))return false
    try{
      const url=new URL(row.url)
      const key=url.hostname.replace(/^www\./,'')+url.pathname.replace(/\/$/,'')+url.search
      return votes[key]?.vote!==-1
    }catch{return false}
  }
  const picks=rising&&!hasFilters&&preferences.enabled?
    readingPicks(profile,matched.filter(allowed),edition.filter(allowed),blocked):[]
  function clear(){clearQuery();filter('');pick('');evidence(false)}
  return <>
    <div className={'workspace'+(picks.length?' with-reading':'')}>
      <section className="mapcol" aria-label="Blog map">
        <div className="toolbar">
          <h1><Globe2 size={20}/>Blog map</h1>
          <select aria-label="Filter by topic" value={topic} onChange={e=>{filter(e.target.value);pick('')}}>
            <option value="">All topics</option>
            {topics.map(t=><option key={t}>{t}</option>)}
          </select>
          {hasFilters && <button className="reset" onClick={clear}>Reset</button>}
          <div className="viewbuttons">
            <button aria-label="Toggle city labels" className={labels?'active':''} aria-pressed={labels} onClick={()=>setLabels(!labels)}><Tag size={17}/></button>
          </div>
        </div>
        <div className="mapbox">
          <World groups={groups} labels={labels} reset={Number(rising)} hot={hot} selected={selected?.id||''}
            onChoose={choose} focus={hot||city} latest={empty} onHover={setHover} unit={rising?'article':'publisher'}/>
          <div className="stats">
            <div><small>{rising?'Articles':'Publishers'}</small><strong>{items.length}</strong></div>
            <div><small>Mapped</small><strong>{mapped}</strong></div>
            <div><small>Epicenters</small><strong>{groups.length}</strong></div>
          </div>
          {!!generated && !mapped && <div className="emptyMap">{items.length?'No verified locations for these results':'No matching locations'}</div>}
        </div>
        <div className="mapNotes">
          <h2>{rising?'Last 24 hours':'Publisher rankings'}</h2>
          <p>{rising?'Articles can qualify through evidence in the text, growing discussion or sustained interest on Hacker News. Publishers of any rank can appear.':
            'Daily ranking by points and comments on relevant Hacker News links over 90 days. Recent articles and repeat impact carry more weight. Each publisher shows its strongest link.'}</p>
          <p>Markers show documented publisher offices. Select a city to filter the list. Location links open the source.</p>
        </div>
      </section>
      <section className="feed" aria-label="Blog feed">
        <div className="feedhead">
          <button aria-pressed={rising} onClick={()=>{setRising(true);pick('')}}><TrendingUp size={18}/>Rising now</button>
          <button aria-pressed={!rising} onClick={()=>{setRising(false);pick('')}}>Top 250</button>
          <button className="refreshPosts" title="Check for updates" aria-label="Check for updates" disabled={loading} onClick={refresh}>
            <RefreshCw size={17} className={loading?'spin':''}/>
          </button>
        </div>
        <div className="feedInfo">
          <div role="status">{generated?'Updated '+timestamp(generated)+(delayed?' · delayed':''):error?'Feed unavailable':'Checking sources…'}</div>
          {rising && !!feed?.failed.length && <div>Unavailable sources · {feed.failed.join(', ')}</div>}
          {rising && <div className="postFilters">
            <label><input type="checkbox" checked={onlyEvidence} onChange={e=>evidence(e.target.checked)}/>Text evidence only</label>
            {!!Object.keys(votes).length && <button onClick={()=>remember({})}>Reset votes</button>}
          </div>}
          {rising&&<details className="readingInterests">
            <summary>{!preferences.enabled?'Paper search preferences off':topicsOfInterest.length?'Your interests · '+topicsOfInterest.slice(0,2).join(' · '):'Personalize blogs from paper searches'}</summary>
            <div className="postFilters">
              <label><input type="checkbox" checked={preferences.enabled} onChange={preferences.toggle}/>Use paper searches</label>
              {!!topicsOfInterest.length&&<button onClick={preferences.clear}>Clear interests</button>}
            </div>
            {topicsOfInterest.length>2&&<p>{topicsOfInterest.join(' · ')}</p>}
            <p>Matching papers help suggest articles and move related posts up the list. This browser keeps broad categories for up to 30 days. Switching this off clears them. Your votes stay separate.</p>
          </details>}
          {selected && <button className="clearPlace" onClick={()=>pick('')}>{selected.place[0]} · {rows.length}<X size={14}/></button>}
        </div>
        <div className="blogList" ref={panel}>
          {!!picks.length&&<section aria-label="Related reading" className="readingPicks">
            <h2>From your paper searches</h2>
            {picks.map(row=><a key={row.url} href={row.url} {...external}>
              <small>{new URL(row.url).hostname.replace(/^www\./,'')} · {row.date||'Article'}</small>{row.title} <ArrowUpRight size={14}/>
            </a>)}
          </section>}
          {!rising && !hasFilters && <a className="pinned" href="https://hamzamawazkhan.github.io/" {...external}>
            <Pin size={16}/>Hamza Mawaz Khan<span>Pinned</span>
          </a>}
          {rows.map(row=>{
            const id=cityOf(row.domain)
            return <article className={id && id===hover?'linked':''} key={'key' in row?row.key:row.domain}
              onMouseEnter={()=>highlight(id)} onMouseLeave={()=>highlight('')}
              onFocus={()=>highlight(id)} onBlur={()=>highlight('')}>
              {'key' in row?<ArticleCard a={row} saved={votes[row.key]?.vote===1} mark={mark}/>:<PublisherCard p={row}/>}
            </article>
          })}
          {!!generated && !rows.length && <div className="emptyPosts">
            {rising?'No matching articles in the last 24 hours.':'No matching publishers.'}
            {hasFilters && <button onClick={clear}>Clear filters</button>}
          </div>}
          {error && !generated && <div className="emptyPosts"><button onClick={refresh}>Try again</button></div>}
        </div>
      </section>
    </div>
    <footer><span>{rising?'Sources · RSS, Atom and Hacker News':'Source · Hacker News via Algolia'}</span>
      <span>{rising?'Collection target 5 min · Feed check 1 min':'Updated daily'} · UTC</span>
    </footer>
  </>
}
