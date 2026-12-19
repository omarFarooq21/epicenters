// Reviewed, dated fallback for the twelve specialist journals. Never run on a daily cron.
import {readFileSync,writeFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {setTimeout as delay} from 'node:timers/promises'
import {openAlexHeaders} from './openalex.mjs'
import {selection} from '../lib/venues.ts'
import {journalWindow,mapWorks,worksURL} from '../lib/journal-works.ts'
const sources=selection.journals.filter(j=>j.reason==='specialty')
const directory=JSON.parse(readFileSync('public/places.json'))
const range=journalWindow(Date.now()),rows=new Map()
let scanned=0,total=0
for(let page=1; ;page++){
  const url=worksURL(sources,range,page)
  const r=await fetch(url,{headers:openAlexHeaders(url),signal:AbortSignal.timeout(60000)})
  if(!r.ok)throw Error('OpenAlex HTTP '+r.status)
  const batch=mapWorks(await r.json(),directory,sources,range)
  for(const p of batch.rows)rows.set(p.doi,p)
  scanned+=batch.scanned
  total=batch.count
  console.log(page,scanned,total,rows.size)
  if(scanned>=total)break
  if(!batch.scanned)throw Error('Incomplete seed')
  await delay(350)
}
for(const j of sources)if(![...rows.values()].some(p=>p.sourceId===j.id))throw Error('No mapped work for '+j.name)
writeFileSync('public/specialty.bin',gzipSync(JSON.stringify({range,rows:[...rows.values()]}),{level:9}))
