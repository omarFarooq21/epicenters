export type Kind = 'Paper' | 'Article' | 'Repository' | 'Hugging Face'
export type Source = {
  publicationType?:'journal'|'other',provider?:'OpenAlex'|'Crossref'|'GitHub'|'Hacker News'|'HF models'|'HF datasets'|'HF Spaces',issns?:string[],topic?:{id:string,name:string},
  resource?:'Model'|'Dataset'|'Space',
  journal?:string, title:string, url:string, kind:Kind, date:string, orgs:string[], detail:string,
  context:string, discussion?:string, stars?:number, points?:number, dateBasis?:string, firstAuthorId?:string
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
  if(pct && Math.abs(pct)<0.5)return pct>0?'Up <1%':'Down <1%'
  return (pct>0?'+':pct<0?'-':'')+Math.round(Math.abs(pct))+'%'
}

const streams=[
  ['papers','Paper','first author'], ['repos','Repository','owner'], ['articles','Article','domain']
] as const

function contributor(item:Source){
  if(item.kind==='Paper'){
    if(typeof item.firstAuthorId==='string' && item.firstAuthorId)return item.firstAuthorId
    // Older editions stored the first author only as a display name.
    const name=item.detail.split(' · ')[0].replace(/ et al\.$/,'').trim()
    return name==='OpenAlex' || item.orgs.includes(name)?'':name.toLowerCase()
  }
  try{
    const url=new URL(item.url)
    if(item.kind==='Repository')return url.pathname.split('/')[1]?.toLowerCase()
    return url.hostname.replace(/^www\./,'')
  }catch{return ''}
}

// Equal-duration counts have approximate difference variance before + after
// under independent Poisson arrivals. This is a noise screen, not a significance test.
export function assessMomentum(signal:Pick<Signal,'counts'|'items'>,middle:string){
  const recent=dedupe(signal.items.filter(item=>item.date>=middle))
  const sources=streams.map(([source,kind,identity])=>{
    const counts=signal.counts[source]
    const sample=recent.filter(row=>row.kind===kind)
    const contributors=new Map<string,number>()
    let attributed=0,largest=0
    for(const item of sample){
      const key=contributor(item)
      if(!key)continue
      const n=(contributors.get(key)||0)+1
      contributors.set(key,n)
      largest=Math.max(largest,n)
      attributed++
    }
    const evidence={source,counts,sampled:sample.length,attributed,largest}
    if(!counts)return {...evidence,noiseUnits:null,rising:false,review:false,reason:'Comparison unavailable'}
    const [a,b]=counts
    const noiseUnits=(b-a)/Math.sqrt(Math.max(1,a+b))
    const candidate=b>=5 && b-a>=3 && b>=a*1.25 && noiseUnits>=2
    const sparse=attributed<5 || attributed*2<sample.length
    const concentrated=attributed>0 && largest*2>=attributed
    const review=candidate && (sparse || concentrated)
    const reason=b<=a?'No increase':b<5 || b-a<3?'Small count increase':
      b<a*1.25?'Increase below 25%':noiseUnits<2?'Within the count noise threshold':
      !sample.length?'No recent examples available to check':
      sparse?`Identifiable ${identity} for ${attributed} of ${sample.length} items. More examples needed`:
      concentrated?`${largest} of ${attributed} attributed samples share one ${identity}`:
      `Rise observed · ${contributors.size} distinct ${identity}s in the sample`
    return {...evidence,noiseUnits,rising:candidate&&!review,review,reason}
  })
  const available=sources.filter(s=>s.counts).length
  const rising=sources.filter(s=>s.rising).length
  const label=available<2?'Limited data':rising>=2?'Multiple sources rising':rising===1?'One source rising':
    sources.some(s=>s.review)?'Needs review':
    sources.every(s=>!s.counts || Math.max(...s.counts)<5)?'Low volume':'Mixed or steady'
  return {label,rising,available,sources}
}
export type Momentum=ReturnType<typeof assessMomentum>

// Rank corroboration ahead of the largest individual jump. Within each
// group compare the weakest qualifying rise, then coverage and topic name.
export function compareMomentum(a:{topic:string,assessment:Momentum},b:{topic:string,assessment:Momentum}){
  const x=a.assessment,y=b.assessment
  const strength=(m:Momentum)=>m.rising?Math.min(...m.sources.filter(s=>s.rising).map(s=>s.noiseUnits!)):0
  const rank=['Multiple sources rising','One source rising','Needs review','Mixed or steady','Low volume','Limited data']
  return rank.indexOf(x.label)-rank.indexOf(y.label) || y.rising-x.rising ||
    strength(y)-strength(x) || y.available-x.available || a.topic.localeCompare(b.topic)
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
