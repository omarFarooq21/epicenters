export type Period=[string,string] // complete UTC dates, inclusive on both ends
export type Topic={
  id:string,name:string,field:string,sub:string,terms:string[],counts:number[],annual:(number|null)[]
}
export type Atlas={asOf:string,windows:Period[],years:Period[],topics:Topic[]}
export type Reading={
  previous:number,current:number,expected:number,growth:number|null,shareGrowth:number|null,
  level:number,changeAt:number,flag:boolean,eligible:boolean
}
export type Ranked=Topic & {reading:Reading,totals:number[]}
export type Trial={at:number,signals:number,held:number,eligible:number,allHeld:number}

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
  return {current,previous,growth,expected,shareGrowth,level,flag,eligible,changeAt}
}

export function ranking(topics:Topic[]):Ranked[]{
  const fields=fieldsFor(topics)
  return topics.map(t=>{
    const totals=fields.get(t.field)!
    return {...t,totals,reading:readSignal(t.counts,totals)}
  }).sort((a,b)=>Number(b.reading.flag)-Number(a.reading.flag) ||
    Number(b.reading.eligible)-Number(a.reading.eligible) || b.reading.level-a.reading.level ||
    b.reading.current-a.reading.current || a.id.localeCompare(b.id))
}

// Freeze the baseline before each candidate period. No subsequent counts
// enter the detector. Only the outcome uses the next 90-day period.
export function backtest(topics:Topic[]):Trial[]{
  const fields=fieldsFor(topics)
  return Array.from({length:Math.max(0,(topics[0]?.counts.length||0)-5)},(_,offset)=>{
    const at=offset+4
    let signals=0,held=0,eligible=0,allHeld=0
    for(const t of topics){
      const f=fields.get(t.field)!
      const r=readSignal(t.counts,f,at)
      if(!r.eligible || !f[at+1])continue
      const hit=t.counts[at+1]/f[at+1]>=1.2*r.expected/f[at]
      eligible++
      if(hit)allHeld++
      if(!r.flag)continue
      signals++
      if(hit)held++
    }
    return {at,signals,held,eligible,allHeld}
  })
}
export const radarKey=(id:string)=>'OpenAlex '+id
export const radarId=(value:string)=>/^OpenAlex (T\d+)$/.exec(value)?.[1]
export const number=(n:number)=>n.toLocaleString('en-US')
const dateFormat=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})
export const shortDate=(s:string)=>dateFormat.format(Date.parse(s))
export const periodLabel=([a,b]:Period)=>shortDate(a)+' – '+shortDate(b)
