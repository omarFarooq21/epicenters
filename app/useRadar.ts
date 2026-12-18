'use client'
import {useScope} from './Scope'
import {scopeEvidence} from '../lib/publication-scope'
import {useEffect,useMemo,useState} from 'react'
import {backtest,checkAtlas,ranking,type Atlas,type Period} from '../lib/radar'
import {breadth,discover,evidenceParams,normalizeSample,type Evidence} from '../lib/evidence'
import {loadModel} from '../lib/semantic'

const remote='https://raw.githubusercontent.com/omarFarooq21/epicenters/radar-data/public/radar.bin'
type Snapshot=Atlas & {generated:string,samples:Record<string,Evidence>}
export function prepare(data:Snapshot){
  checkAtlas(data)
  if(!Number.isFinite(Date.parse(data.generated)) || !data.samples)throw Error('Missing issue')
  const rows=ranking(data.topics).map(t=>{
    const sample=data.samples[t.id]
    const quality=sample?breadth(sample.recent):undefined
    const group=quality?.label==='Broad sample'?0:quality?2:1
    return {...t,quality,group}
  })
  rows.sort((a,b)=>Number(b.reading.flag)-Number(a.reading.flag) || (a.reading.flag?a.group-b.group:0))
  const trials=backtest(data.topics)
  return {...data,rows,trials}
}
export type Index=ReturnType<typeof prepare>
export type Row=Index['rows'][number]
let latest:Index|undefined
let checked=0
let offline=false
let flight:Promise<void>|undefined
const subscribers=new Set<()=>void>()
async function receive(url:string){
  const res=await fetch(url,{cache:'no-cache',signal:AbortSignal.timeout(28000)})
  if(!res.ok || !res.body)throw Error('Missing file')
  const decoded=new Response(res.body.pipeThrough(new DecompressionStream('gzip')))
  const data=await decoded.json() as Snapshot
  if(!latest || data.generated>latest.generated)latest=prepare(data)
}
async function refresh(force=false){
  if(flight)return flight
  if(!force && Date.now()-checked<(offline?300000:1800000))return
  flight=(async()=>{
    checked=Date.now()
    const emit=()=>subscribers.forEach(fn=>fn())
    const seed=latest?Promise.resolve():receive('./radar-seed.bin').then(emit).catch(()=>{})
    try{await receive(remote);offline=false}catch{offline=true}
    await seed
    flight=undefined
    emit()
  })()
  return flight
}

export function useRadar(active=true){
  const [,bump]=useState(0)
  useEffect(()=>{
    if(!active)return
    const render=()=>bump(n=>n+1)
    subscribers.add(render)
    const check=()=>{if(!document.hidden)void refresh()}
    check()
    const timer=setInterval(check,15*60000)
    document.addEventListener('visibilitychange',check)
    return ()=>{subscribers.delete(render);clearInterval(timer);document.removeEventListener('visibilitychange',check)}
  },[active])
  const scope=useScope(),current=latest
  const atlas=useMemo(()=>{
    if(!current)return
    const samples=Object.fromEntries(Object.entries(current.samples).map(([id,s])=>[id,scopeEvidence(s,scope)]))
    const rows=current.rows.map(row=>({...row,quality:samples[row.id]?breadth(samples[row.id].recent):undefined}))
    return {...current,samples,rows}
  },[current,scope])
  return {atlas,offline,retry:()=>refresh(true)}
}

const cache=new Map<string,Evidence>()
async function sample(id:string,period:Period,signal:AbortSignal){
  const url=new URL('https://api.openalex.org/works')
  for(const [k,v] of Object.entries(evidenceParams(id,period)))url.searchParams.set(k,String(v))
  const res=await fetch(url,{signal:AbortSignal.any([signal,AbortSignal.timeout(20000)])})
  if(!res.ok)throw Error('Sample unavailable')
  const data=await res.json() as Parameters<typeof normalizeSample>[0]
  return normalizeSample(data,period)
}
export function useEvidence(atlas:Index,row:Row){
  const id=row.id
  const key=atlas.generated+id
  const scope=useScope(),raw=cache.get(key)
  const saved=useMemo(()=>atlas.samples[id]||(raw&&scopeEvidence(raw,scope)),[raw,scope,atlas,id])
  const [attempt,retry]=useState(0)
  const [failed,fail]=useState('')
  const [,redraw]=useState(0)
  useEffect(()=>{
    if(saved)return
    const controller=new AbortController()
    const signal=controller.signal
    async function read(){
      const [prior,recent]=await Promise.all(atlas.windows.slice(-2).map(period=>sample(id,period,signal)))
      if(signal.aborted)return
      const model=await loadModel().catch(()=>undefined)
      if(signal.aborted)return
      if(cache.size>=20)cache.delete(cache.keys().next().value!)
      cache.set(key,{prior,recent,clusters:model?discover(prior,recent,model):[]})
      redraw(n=>n+1)
    }
    const timer=setTimeout(()=>read().catch(()=>{if(!signal.aborted)fail(key)}),260)
    return ()=>{clearTimeout(timer);controller.abort()}
  },[atlas,id,key,saved,attempt])
  return {saved,failed:failed===key,retry:()=>{fail('');retry(n=>n+1)}}
}
