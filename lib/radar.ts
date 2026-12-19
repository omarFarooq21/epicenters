export type Period=[string,string] // complete UTC dates, inclusive on both ends
export type Topic={
  id:string,name:string,field:string,sub:string,terms:string[],counts:number[],bins?:number[],annual:(number|null)[]
}
export type Monitor={
  pending:number,missed:number,scored:number,nextEnd:string|null,
  coverage?:{eligible:number,allHeld:number,shortlist:number,shortlistHeld:number,discovery:number,discoveryHeld:number},
  signals:number,held:number,sustained:number,sustainedHeld:number,raw:number,rawHeld:number
}
export type Atlas={asOf:string,windows:Period[],years:Period[],topics:Topic[],monitor?:Monitor}
export type Reading={
  previous:number,current:number,expected:number,growth:number|null,shareGrowth:number|null,
  level:number,changeAt:number,flag:boolean,eligible:boolean,previousLift:number|null,sustained:boolean
}
export type Ranked=Topic & {reading:Reading,totals:number[],rank:number|null,score:number|null,
  lastLift:number|null,seasonLift:number|null,shortlist:boolean,discovery:boolean}
export type Comparison={
  shortlist:number,shortlistHeld:number,discovery:number,discoveryHeld:number,shortlistRawHeld:number,discoveryRawHeld:number
  signals:number,held:number,eligible:number,allHeld:number,sustained:number,sustainedHeld:number,rawHeld:number
}
export type Trial=Comparison & {at:number}

const DAY=86400000
const isDate=(s:string)=>/^\d{4}-\d\d-\d\d$/.test(s) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s
const count=(n:number|null)=>n!==null && Number.isSafeInteger(n) && n>=0
export function checkAtlas(data:Atlas){
  if(!data || !isDate(data.asOf) || data.windows?.length!==12 || data.years?.length!==10 || !Array.isArray(data.topics) || !data.topics.length)
    throw Error('Missing radar data')
  const cutoff=Date.parse(data.asOf)-14*DAY
  data.windows.forEach(([a,b],i)=>{
    if(!isDate(a)||!isDate(b)||Date.parse(b)-Date.parse(a)!==89*DAY || Date.parse(a)!==cutoff-(12-i)*90*DAY)
      throw Error('Invalid 90-day range')
  })
  data.years.forEach(([a,b],i)=>{
    const y=Number(data.asOf.slice(0,4))-10+i
    if(a!==y+'-01-01' || b!==y+'-12-31')throw Error('Invalid calendar year')
  })
  const ids=new Set<string>()
  for(const t of data.topics){
    if(!/^T\d+$/.test(t.id) || ids.has(t.id) || ![t.name,t.field,t.sub,...t.terms].every(v=>typeof v==='string') ||
      t.counts.length!==12 || !t.counts.every(count) || t.annual.length!==10 || !t.annual.every(n=>n===null||count(n)))throw Error('Invalid topic')
    if((t.bins!==undefined)!==(data.topics[0].bins!==undefined) || t.bins!==undefined &&
      (!Array.isArray(t.bins)||t.bins.length!==36||!t.bins.every(count)||
       t.counts.some((n,i)=>n!==t.bins![3*i]+t.bins![3*i+1]+t.bins![3*i+2])))
      throw Error('Inconsistent 30-day bins')
    ids.add(t.id)
  }
  return data
}

const sum=(values:number[])=>values.reduce((a,b)=>a+b,0)
export const delta=(old:number,now:number)=>old>0?now/old-1:null
export function percent(ratio:number|null){
  if(ratio===null)return 'No base'
  const value=Math.round(100*ratio)
  return (value>0?'+':'')+value.toLocaleString('en-US')+'%'
}
export function fieldsFor(topics:Topic[]){
  const fields=new Map<string,number[]>()
  for(const t of topics){
    const row=fields.get(t.field)||t.counts.map(()=>0)
    t.counts.forEach((value,i)=>row[i]+=value)
    fields.set(t.field,row)
  }
  return fields
}

// Compare the latest field share with a fixed four-window history. The
// uncertainty floor is the Poisson variance. Excess historical variation
// raises the threshold. This is a ranking heuristic, not a significance test.
export function readSignal(values:number[],field:number[],at=values.length-1):Reading{
  if(at<4 || at>=values.length || values.length!==field.length)throw Error('Need four prior windows')
  const previous=values[at-1],current=values[at]
  const exposure=field.slice(at-4,at)
  const prior=values.slice(at-4,at)
  const total=sum(exposure)
  const base=total?sum(prior)/total:0
  const expected=base*field[at]
  const rates=prior.map((n,i)=>n/Math.max(1,exposure[i]))
  const variance=sum(rates.map(x=>(x-base)**2))/3
  const scale=Math.sqrt(Math.max(1,expected,variance*field[at]**2)*(1+field[at]/Math.max(total,1)))
  const level=(current-expected)/scale
  const growth=delta(previous,current)
  const shareGrowth=delta(expected,current)
  const eligible=prior.every(n=>n>=5) && exposure.every(n=>n>0) && field[at]>0 && previous>=10
  const flag=eligible && current>=30 && current-previous>=10 && (growth??0)>=.15-1e-10 &&
    (shareGrowth??0)>=.25 && level>=3
  // The preceding period must already have been elevated against the same
  // frozen field share. A single spike cannot establish sustained momentum.
  const previousLift=field[at-1]>0?delta(base,previous/field[at-1]):null
  const sustained=flag && previousLift!==null && previousLift>=.10-1e-10
  // Locate the most likely upward shift within the last five windows by
  // maximizing the two-rate vs one-rate Poisson log-likelihood improvement.
  let changeAt=at,best=-Infinity
  const n=values.slice(at-4,at+1),f=field.slice(at-4,at+1)
  const gain=(x:number,y:number)=>x>0 && y>0?x*Math.log(x/y):0
  for(let i=1;i<=4;i++){
    const a=sum(n.slice(0,i)),b=sum(n.slice(i)),fa=sum(f.slice(0,i)),fb=sum(f.slice(i))
    if(!fa || !fb || b/fb<=a/fa)continue
    const score=gain(a,fa)+gain(b,fb)-gain(a+b,fa+fb)
    if(score>best){best=score;changeAt=at-4+i}
  }
  return {current,previous,growth,expected,shareGrowth,level,flag,eligible,changeAt,previousLift,sustained}
}

// Rank by distance from the replay target in units of historical and count
// variation. The matching season for the NEXT quarter is at - 3 (360 days).
// Only use data available at the cutoff, including its final 30-day bin.
export const shortlistFraction=.05,discoveryFraction=.60
export function ranking(topics:Topic[],at=topics[0]?.counts.length-1,fields=fieldsFor(topics)):Ranked[]{
  const bin=3*at+2
  const month=new Map<string,number>()
  for(const t of topics)if(t.bins)month.set(t.field,(month.get(t.field)??0)+t.bins[bin])
  const rows:Ranked[]=topics.map(t=>{
    const totals=fields.get(t.field)!
    const reading=readSignal(t.counts,totals,at)
    const row:Ranked={...t,totals,reading,score:null,rank:null,seasonLift:null,lastLift:null,shortlist:false,discovery:false}
    if(!reading.eligible)return row
    const base=reading.expected/totals[at]
    const lift=(i:number)=>t.counts[i]/totals[i]/base-1
    const history=[1,2,3,4].map(d=>lift(at-d))
    const noise=Math.sqrt(1/reading.expected+sum(history.map(x=>x*x))/4)
    row.seasonLift=history[2]
    const volume=month.get(t.field)
    if(t.bins && volume)row.lastLift=t.bins[bin]/volume/base-1
    const current=reading.shareGrowth!
    const estimate=.6*current+.3*row.seasonLift+.1*(row.lastLift??current)
    row.score=(estimate-.2)/noise
    return row
  })
  rows.sort((a,b)=>Number(b.reading.sustained)-Number(a.reading.sustained) ||
    Number(b.reading.eligible)-Number(a.reading.eligible) || (b.score??0)-(a.score??0) ||
    a.id.localeCompare(b.id))
  const n=rows.filter(t=>t.reading.eligible).length
  rows.forEach((row,i)=>{
    if(!row.reading.eligible)return
    row.rank=i+1
    row.shortlist=row.reading.sustained||i<Math.ceil(n*shortlistFraction)
    row.discovery=row.reading.sustained||i<Math.ceil(n*discoveryFraction)
  })
  return rows
}

export function signalLabel(r:Reading){
  return r.sustained?'Sustained growth':r.flag?'Growth spike':r.eligible?'Below threshold':'Limited data'
}

// Make the selections before reading any outcomes. Match the size of the
// raw percentage-growth shortlist independently at every cutoff.
export function forecast(topics:Topic[],at=topics[0].counts.length-1,fields=fieldsFor(topics)){
  const cases=[]
  const signals:string[]=[],sustained:string[]=[]
  const shortlist:string[]=[],discovery:string[]=[]
  for(const t of ranking(topics,at,fields)){
    const r=t.reading
    if(t.shortlist)shortlist.push(t.id)
    if(t.discovery)discovery.push(t.id)
    if(!r.eligible)continue
    cases.push({id:t.id,growth:r.growth!,current:r.current,baseline:r.expected/fields.get(t.field)![at]})
    if(r.flag)signals.push(t.id)
    if(r.sustained)sustained.push(t.id)
  }
  cases.sort((a,b)=>b.growth-a.growth || b.current-a.current || a.id.localeCompare(b.id))
  const raw=cases.slice(0,sustained.length).map(t=>t.id)
  return {eligible:cases.length,signals,sustained,raw,cases,shortlist,discovery}
}

// Only the outcome uses the next 90-day period. Never rank with sample
// quality here, since historical paper samples are not available.
export function backtest(topics:Topic[]):Trial[]{
  const fields=fieldsFor(topics)
  const byId=new Map(topics.map(t=>[t.id,t]))
  const trials:Trial[]=[]
  for(let at=4;at<(topics[0]?.counts.length||0)-1;at++){
    const {cases,eligible,signals,sustained,raw,shortlist,discovery}=forecast(topics,at,fields)
    const hits=new Set<string>()
    let complete=true
    for(const {id,baseline} of cases){
      const t=byId.get(id)!
      const total=fields.get(t.field)![at+1]
      if(!total){complete=false;break}
      if(t.counts[at+1]/total>=1.2*baseline)hits.add(id)
    }
    if(!complete)continue
    const held=(ids:string[])=>ids.filter(id=>hits.has(id)).length
    const rawHits=(n:number)=>held(cases.slice(0,n).map(t=>t.id))
    trials.push({at,eligible,shortlist:shortlist.length,shortlistHeld:held(shortlist),shortlistRawHeld:rawHits(shortlist.length),
      discovery:discovery.length,discoveryHeld:held(discovery),discoveryRawHeld:rawHits(discovery.length),allHeld:hits.size,signals:signals.length,held:held(signals),
      sustained:sustained.length,sustainedHeld:held(sustained),rawHeld:held(raw)})
  }
  return trials
}

export function summarizeTrials(trials:Trial[]):Comparison{
  const sum=(key:keyof Comparison)=>trials.reduce((n,t)=>n+t[key],0)
  return {shortlist:sum('shortlist'),shortlistHeld:sum('shortlistHeld'),shortlistRawHeld:sum('shortlistRawHeld'),
    discovery:sum('discovery'),discoveryHeld:sum('discoveryHeld'),discoveryRawHeld:sum('discoveryRawHeld'),
    eligible:sum('eligible'),allHeld:sum('allHeld'),signals:sum('signals'),held:sum('held'),
    sustained:sum('sustained'),sustainedHeld:sum('sustainedHeld'),rawHeld:sum('rawHeld')}
}

const normalizeSearch=(s:string)=>s.toLowerCase().normalize('NFKD').replace(/\p{M}/gu,'')
  .replace(/[^\p{L}\p{N}]+/gu,' ').trim()

export function searchTerms(topic:Topic,clusters:string[]=[]){
  return ' '+normalizeSearch([topic.name,topic.sub,topic.field,...topic.terms,...clusters].join(' '))+' '
}

// Match short acronyms as words. A substring search for "AI" also finds
// topics such as pain management, air quality and railway engineering.
export function topicQuery(query:string){
  const words=normalizeSearch(query).split(' ').filter(Boolean)
  return (id:string,text:string)=>words.every(word=>{
    if(/^t\d+$/.test(word))return id.toLowerCase()===word
    if(word==='ai'&&text.includes(' artificial intelligence '))return true
    if(word==='ml'&&text.includes(' machine learning '))return true
    return word.length<=3?text.includes(' '+word+' '):text.includes(word)
  })
}

export const radarKey=(id:string)=>'OpenAlex '+id
export const radarId=(value:string)=>/^OpenAlex (T\d+)$/.exec(value)?.[1]
export const number=(n:number)=>n.toLocaleString('en-US')
const dateFormat=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})
export const shortDate=(s:string)=>dateFormat.format(Date.parse(s))
export const periodLabel=([a,b]:Period)=>shortDate(a)+' – '+shortDate(b)

// Used by both terminals, the Labs methods page and MCP. A rank is not a probability.
export const radarMethod={
  target:'A hit means the next 90-day share of a field is at least 20% above the topic’s baseline. The baseline is the topic’s total works divided by field works across the four preceding 90-day periods.',
  inputs:'OpenAlex articles and preprints with a DOI count once per record by publication date and primary topic. Known retractions are excluded. We leave 14 days for indexing. Eligibility requires five works per prior period and at least ten in the preceding one.',
  ranking:'Sustained signals come first. Other eligible topics are ranked by how close their estimated field share is to the target, adjusted for historical variation and count noise. We weight the current 90 days at 60%, the period 360 days before the forecast window at 30%, and the latest 30 days at 10%. Without monthly data the current quarter gets 70%.',
  screens:'Shortlist takes the top 5% of eligible topics and Discovery takes the top 60%. Both include every sustained signal. These are review lists. Membership alone does not establish growth.',
  sustained:'A spike needs 30 works, a rise of at least 10 works and 15%, a field share 25% above baseline and a rise of three estimated noise units. Sustained growth also requires the preceding period’s share to be at least 10% above baseline.',
  caveat:'The replay uses revised historical counts and repeated topics. A hit measures publication share. It cannot establish research quality or commercial demand.',
}
export type Screen='shortlist'|'discovery'|'sustained'|'signals'
export function includesTopic(row:Ranked,screen:Screen){
  return screen==='signals'?row.reading.flag:screen==='sustained'?row.reading.sustained:row[screen]
}
export function replayRows(t:Comparison){
  return [
    {screen:'sustained',label:'Sustained',picks:t.sustained,hits:t.sustainedHeld,rawHits:t.rawHeld},
    {screen:'shortlist',label:'Shortlist',picks:t.shortlist,hits:t.shortlistHeld,rawHits:t.shortlistRawHeld},
    {screen:'discovery',label:'Discovery',picks:t.discovery,hits:t.discoveryHeld,rawHits:t.discoveryRawHeld},
    {screen:'signals',label:'All spikes',picks:t.signals,hits:t.held,rawHits:null}
  ].map(row=>({...row,misses:t.allHeld-row.hits,falsePositives:row.picks-row.hits,
    precision:row.picks?row.hits/row.picks:null,recall:t.allHeld?row.hits/t.allHeld:null}))
}
