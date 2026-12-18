import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {cityKey,searchPredicate,mergeLists} from '../lib/research.ts'
import {olderThan,reconcile,syncStart,delayUntilRefresh} from '../lib/archive.ts'
import {accepts,defaults} from '../lib/venues.ts'
import {windowFor,histogram,overviewTick,defaultInterval,HOUR} from '../lib/analytics.ts'
const raw=name=>readFileSync('public/'+name)
const rows=JSON.parse(raw('snapshot.json'))
const newest=rows[0].time
const {start,end}=windowFor(newest,overviewTick)
const windowRows=rows.filter(p=>p.time>=start&&p.time<end)
const visible=windowRows.filter(p=>accepts(p,defaults))
test('opening feed, map totals, city order and bars exactly match the selected journals in the archive',()=>{
 const view=JSON.parse(raw('opening.json'))
 assert.equal(end-start,24*HOUR)
 assert.equal(view.anchor,newest)
 assert.deepEqual(view.rows,visible.slice(0,18))
 assert.deepEqual(view.bars,histogram(visible,start,overviewTick))
 const counts=new Map()
 for(const p of visible){
   const key=cityKey(p.place)
   counts.set(key,(counts.get(key)||0)+1)
 }
 assert.deepEqual(view.cities.map(([place,n])=>[cityKey(place),n]),[...counts].sort((a,b)=>b[1]-a[1]))
 assert.ok(raw('opening.json').length+raw('world.bin').length<130000)
})
test('bundled background data are lossless and compressed',()=>{
 for(const n of ['snapshot','places']){
   const compressed=raw(n+'.gzip.bin'),original=raw(n+'.json')
   assert.ok(compressed.length<original.length/2)
   assert.ok(gunzipSync(compressed).equals(original))
 }
})
test('archive navigation and replay use exact time boundaries including ties',()=>{
 const list=[12,10,10,10,8,7].map(time=>({time}))
 assert.equal(olderThan([],10),0)
 for(let t=0;t<=13;t++)assert.equal(olderThan(list,t),list.filter(p=>p.time>=t).length)
 assert.deepEqual(rows.slice(olderThan(rows,end),olderThan(rows,start)),windowRows)
})
test('polling respects a fresh cache, manual mode and the recent coverage window',()=>{
 const t=newest
 assert.equal(delayUntilRefresh(t,t-3000,defaultInterval),297000)
 assert.equal(delayUntilRefresh(t,t-HOUR,defaultInterval),0)
 assert.equal(delayUntilRefresh(t,0,0),null)
 assert.equal(syncStart(t,0,t-HOUR),t-HOUR-600000)
 assert.equal(syncStart(t,t-defaultInterval,0),t-900000)
 assert.equal(syncStart(t,0,t-24*HOUR),t-6*HOUR)
 assert.equal(syncStart(t,t-defaultInterval,t-HOUR),t-HOUR-600000)
})
test('a repeated update preserves identities and changed metadata merges in time order',()=>{
 const base=rows.slice(0,50)
 const index=new Map(base.map(p=>[p.doi.toLowerCase(),p]))
 assert.equal(reconcile(base,structuredClone(base),index),base)
 const changes=[{...base[3],title:'New version',doi:base[3].doi.toUpperCase()},rows[51],{...rows[52],time:newest+1}]
 const merged=reconcile(base,changes,index)
 assert.deepEqual(merged,mergeLists(base,changes))
 assert.equal(reconcile(merged,structuredClone(changes),index),merged)
 assert.equal(index.size,52)
})
test('search uses the same normalized fields, handles accents and excludes phrases',()=>{
 const sample={...rows[0],title:'São Paulo research',author:'John Doe'}
 assert.ok(searchPredicate('sao paulo doe','')(sample))
 assert.equal(searchPredicate('sao','news, JOHN DOE')(sample),false)
 assert.ok(searchPredicate(sample.doi,'')(sample))
})

import {runInNewContext} from 'node:vm'
import {workerURL} from '../lib/worker-url.ts'
test('a legacy tab holding the database open does not block the map and queued writes resume',async()=>{
 const events=[],stored=new Map(),open={}
 function request(value){
   const req={result:value}
   queueMicrotask(()=>req.onsuccess())
   return req
 }
 const byTime={
   openKeyCursor:range=>request(range?undefined:{key:newest}),
   getAll:()=>request([...stored.values()].reverse())
 }
 open.result={
   transaction(_,mode){
     const tx={objectStore:()=>({put:p=>stored.set(p.doi,p),index:()=>byTime})}
     if(mode==='readwrite')queueMicrotask(()=>tx.oncomplete())
     return tx
   }
 }
 const worker={postMessage:event=>events.push(event)}
 const wait=()=>new Promise(resolve=>setImmediate(resolve))
 const ctx={self:worker,URL,URLSearchParams,AbortController,AbortSignal,setTimeout,clearTimeout,
   indexedDB:{open:()=>open},IDBKeyRange:{lowerBound:x=>x,upperBound:x=>x},
   fetch:async()=>({ok:true,json:async()=>rows.slice(0,12)})}
 runInNewContext(raw(workerURL).toString(),ctx)
 worker.onmessage({data:{type:'init',root:'https://example.org/epicenters/',staticSite:true,last:0}})
 open.onblocked()
 await wait()
 assert.equal(events.at(-1).type,'ready')
 assert.equal(events.at(-1).rows.length,12)
 assert.equal(stored.size,0)
 open.onsuccess()
 await wait()
 assert.equal(stored.size,12)
 assert.equal(events.at(-1).type,'restored')
 assert.equal(events.at(-1).rows.length,12)
})
