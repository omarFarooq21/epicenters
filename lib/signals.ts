export type Kind = 'Paper' | 'Article' | 'Repository'
export type Source = {
  journal?:string, title:string, url:string, kind:Kind, date:string, orgs:string[], detail:string,
  context:string, discussion?:string, stars?:number, points?:number, dateBasis?:string
}
export type Counts = [number,number] // previous fortnight, latest fortnight
export type Series = {papers:Counts|null, articles:Counts|null, repos:Counts|null}
export type Signal = {
  topic:string, tag:string, counts:Series, items:Source[], headline:string
}
export type Edition = {
  generated:string, start:string, middle:string, end:string, signals:Signal[], failures:string[]
}

export function change(counts:Counts|null){
  if(!counts)return 'Unavailable'
  const [before,after]=counts
  if(!before)return after?'New':'Flat'
  const pct=(after-before)/before*100
  return (pct>0?'+':'')+Math.round(pct)+'%'
}

export function momentum(counts:Series){
  const valid=Object.values(counts).filter((c):c is Counts=>c!==null)
  if(valid.length<2)return 'Limited data'
  const growing=valid.filter(([a,b])=>b>=5 && b-a>=3 && b>=a*1.25)
  if(growing.length>=2)return 'Accelerating'
  if(growing.length===1)return 'One source rising'
  if(valid.every(([a,b])=>a<5 && b<5))return 'Low volume'
  return 'Mixed or steady'
}

export function describe(counts:Series){
  const sources:[string,Counts|null][]=[
    ['paper titles',counts.papers],['new repositories',counts.repos],['discussion links',counts.articles]
  ]
  return sources.filter(([,v])=>v).map(([label,v])=>{
    const [a,b]=v!
    return b===a?label+' held at '+a:label+(b>a?' rose':' fell')+' from '+a+' to '+b
  }).join(' · ')
}

export function dedupe(items:Source[]) {
  const unique=new Map<string,Source>()
  for(const entry of items){
    if(!/^https?:\/\//i.test(entry.url) || !entry.title?.trim())continue
    const key=entry.url.replace(/^https?:\/\/(www\.)?/i,'').replace(/\/$/,'')
    if(!unique.has(key))unique.set(key,entry)
  }
  return [...unique.values()]
}

export type Watch={kind:'topic'|'organization'|'search',value:string}
export function validWatch(w:Watch){
  return w && ['topic','organization','search'].includes(w.kind) && typeof w.value==='string'
    && w.value.trim().length>0 && w.value.length<=180 && !/[\x00-\x1f]/.test(w.value)
}

export function readEdition(value:Edition){
  const date=(day:string)=>/^\d{4}-\d\d-\d\d$/.test(day) && Number.isFinite(Date.parse(day))
  if(!value || !Number.isFinite(Date.parse(value.generated)) ||
     ![value.start,value.middle,value.end].every(date) ||
     Date.parse(value.end)-Date.parse(value.start)!==27*86400000 ||
     Date.parse(value.middle)-Date.parse(value.start)!==14*86400000 ||
     !Array.isArray(value.signals) || !value.signals.length || !Array.isArray(value.failures))throw Error('Missing daily edition')
  for(const signal of value.signals){
    if(typeof signal.topic!=='string' || typeof signal.tag!=='string' || !Array.isArray(signal.items) ||
      ![signal.counts.papers,signal.counts.repos,signal.counts.articles].every(pair=>pair===null ||
        (Array.isArray(pair) && pair.length===2 && pair.every(n=>Number.isSafeInteger(n) && n>=0))))throw Error('Invalid comparison')
    signal.items=dedupe(signal.items.filter(row=>row && typeof row.title==='string' && typeof row.url==='string'
      && typeof row.detail==='string' && typeof row.context==='string' && Array.isArray(row.orgs)
      && row.orgs.every(n=>typeof n==='string') && ['Paper','Repository','Article'].includes(row.kind)
      && date(row.date) && row.date>=value.start && row.date<=value.end))
    signal.headline=describe(signal.counts)
  }
  return value
}

// Keep institute names, repository owners and domains explicit. A similar
// name alone is too weak to attribute research to a company.
export function directory(items:Source[]){
  const profiles=new Map<string,Source[]>()
  for(const item of items)for(const org of new Set(item.orgs)){
    if(!org || org.length>180)continue
    const records=profiles.get(org)
    if(records)records.push(item)
    else profiles.set(org,[item])
  }
  return profiles
}

export function highlights(items:Source[]){
  const newest=[...items].sort((a,b)=>b.date.localeCompare(a.date))
  const picks=new Map<Kind,Source>()
  for(const item of newest)if(!picks.has(item.kind))picks.set(item.kind,item)
  return [...picks.values(),...newest.filter(s=>picks.get(s.kind)!==s)].slice(0,3)
}
