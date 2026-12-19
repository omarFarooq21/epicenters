import {createHash} from 'node:crypto'
import {fieldsFor,forecast as defaultForecast} from '../lib/radar.ts'
import {day,iso} from './radar-source.mjs'

// Keep three years of non-overlapping forecasts on the existing data branch.
// Freeze every eligible target so missed hits count towards the recall denominator.
// The taxonomy fingerprint protects the field denominators from relabeling.
const historyLimit=12
const prior=counts=>counts.slice(-5,-1).reduce((a,b)=>a+b,0)
const after=(date,days)=>iso(Date.parse(date)+days*day)

function freeze(data,forecast,fields,taxonomy){
  const {signals,sustained,raw,cases,shortlist,discovery}=forecast(data.topics)
  const selected=new Set(cases?cases.map(t=>t.id):[...signals,...raw])
  const targets=[]
  for(const t of data.topics){
    if(!selected.has(t.id))continue
    // Store the exact 120% share target as a fraction, before any revisions.
    targets.push([t.id,t.field,6*prior(t.counts),5*prior(fields.get(t.field))])
  }
  // The replay's next window starts inside the indexing gap. A prospective
  // test starts tomorrow instead, so no outcome day has already elapsed.
  return {issued:data.asOf,start:after(data.asOf,1),end:after(data.asOf,90),
    status:'pending',taxonomy,signals,sustained,raw,targets,...(cases?{shortlist,discovery}:{})}
}

function evaluate(point,data,fields,taxonomy){
  const [start,end]=data.windows.at(-1)
  if(point.status!=='pending'||end<point.end)return point
  const missed={...point,status:'missed'}
  // Never substitute a later, overlapping window or backfill revised counts.
  if(start!==point.start||end!==point.end||taxonomy!==point.taxonomy)return missed
  const counts=new Map(data.topics.map(t=>[t.id,t.counts.at(-1)]))
  const hits=new Set()
  for(const [id,field,n,d] of point.targets){
    const total=fields.get(field)?.at(-1)
    if(!total||!counts.has(id))return missed
    if(BigInt(counts.get(id))*BigInt(d)>=BigInt(total)*BigInt(n))hits.add(id)
  }
  const held=ids=>ids.filter(id=>hits.has(id)).length
  const coverage=point.discovery?{eligible:point.targets.length,allHeld:hits.size,shortlist:point.shortlist.length,
    shortlistHeld:held(point.shortlist),discovery:point.discovery.length,discoveryHeld:held(point.discovery)}:undefined
  return {...point,status:'scored',...(coverage?{coverage}:{}),held:held(point.signals),
    sustainedHeld:held(point.sustained),rawHeld:held(point.raw)}
}

export function monitorRadar(data,old,forecast=defaultForecast){
  const fields=fieldsFor(data.topics)
  const labels=data.topics.map(t=>[t.id,t.field,t.sub,t.name]).sort(([a],[b])=>a.localeCompare(b))
  const taxonomy=createHash('sha256').update(JSON.stringify(labels)).digest('base64url')
  const checkpoints=(old?.checkpoints??[]).slice(-historyLimit).map(point=>evaluate(point,data,fields,taxonomy))
  if(!checkpoints.length||data.asOf>=checkpoints.at(-1).end){
    checkpoints.push(freeze(data,forecast,fields,taxonomy))
    if(checkpoints.length>historyLimit)checkpoints.shift()
  }
  const monitor={pending:0,missed:0,scored:0,nextEnd:null,signals:0,held:0,
    sustained:0,sustainedHeld:0,raw:0,rawHeld:0}
  for(const point of checkpoints){
    monitor[point.status]++
    if(point.status==='pending')monitor.nextEnd??=point.end
    if(point.status!=='scored')continue
    if(point.coverage){
      monitor.coverage??={}
      for(const [key,n] of Object.entries(point.coverage))monitor.coverage[key]=(monitor.coverage[key]??0)+n
    }
    for(const key of ['signals','sustained','raw'])monitor[key]+=point[key].length
    for(const key of ['held','sustainedHeld','rawHeld'])monitor[key]+=point[key]
  }
  return {monitor,checkpoints}
}
