import {readFile,writeFile,rename} from 'node:fs/promises'
import {gzipSync,gunzipSync} from 'node:zlib'
import {series,asOf,collect,parallel} from './radar-source.mjs'
import {checkAtlas,ranking,backtest} from '../lib/radar.ts'
import {monitorRadar} from './radar-monitor.mjs'
import {normalizeSample,evidenceParams,discover,breadth} from '../lib/evidence.ts'
import {readModel} from '../lib/semantic.ts'

const path=process.env.RADAR_OUTPUT||'public/radar.bin'
const old=await readFile(path).then(bytes=>checkAtlas(JSON.parse(gunzipSync(bytes)))).catch(error=>{
  if(error.code!=='ENOENT')throw error // Don't silently discard the monitoring history.
  return null
})
if(old?.asOf>asOf)throw Error('Refusing to overwrite newer data')
const data=checkAtlas(await series(old))
const ranked=ranking(data.topics)
const model=await readFile('public/potion8-v1.bin')
const encode=readModel(model.buffer.slice(model.byteOffset,model.byteOffset+model.length))
const selected=new Set()
for(const t of ranked.filter(t=>t.reading.sustained).slice(0,40))selected.add(t.id)
for(const t of ranked.filter(t=>t.reading.flag).slice(0,20))selected.add(t.id)
for(const t of ranked.filter(t=>t.shortlist&&!t.reading.flag).slice(0,20))selected.add(t.id)
for(const field of new Set(ranked.map(t=>t.field))){
  const best=ranked.find(t=>t.field===field && t.reading.flag)
  if(best)selected.add(best.id)
}
for(const t of ranked.filter(t=>/quantum/i.test(t.name)).slice(0,5))selected.add(t.id)
const samples={}
async function sample(id,range){
  const metadata=await collect('works',evidenceParams(id,range))
  return normalizeSample(metadata,range)
}
await parallel([...selected].map(id=>async()=>{
  try{
    const prior=await sample(id,data.windows.at(-2))
    const recent=await sample(id,data.windows.at(-1))
    if(!prior.length || !recent.length)throw Error('Empty sample')
    const clusters=discover(prior,recent,encode)
    samples[id]={prior,recent,clusters}
    console.log(id,prior.length,recent.length,breadth(recent).label,clusters.map(c=>c.label).join(', '))
  }catch(e){console.warn('Skipped sample',id,e.message)}
}),6)
if(Object.keys(samples).length<Math.ceil(selected.size*.6))throw Error('Too few source samples')
const snapshot={...data,generated:new Date().toISOString(),samples,...monitorRadar(data,old)}
const payload=gzipSync(JSON.stringify(snapshot),{level:9})
console.log('Bytes',payload.length,'flagged',ranked.filter(t=>t.reading.flag).length,'samples',Object.keys(samples).length)
console.log('Historical comparisons',backtest(data.topics))
await writeFile(path+'.tmp',payload)
await rename(path+'.tmp',path)
