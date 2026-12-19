// Annual review only. Cache intermediate API results outside the published site.
import {mkdirSync,existsSync,readFileSync,writeFileSync,renameSync} from 'node:fs'
import {join} from 'node:path'
import {gzipSync,gunzipSync} from 'node:zlib'
import {setTimeout as delay} from 'node:timers/promises'
import {openAlexHeaders} from './openalex.mjs'

import {candidate,shortlist,byId} from './journal-ranking.mjs'
import {createHash} from 'node:crypto'
const year=Number(process.argv[3])
if(!Number.isInteger(year)||year<2025)throw Error('Pass the last complete year')
const cache=process.argv[2]
if(!cache)throw Error('Pass a fresh cache directory outside the site')
mkdirSync(cache,{recursive:true})
async function request(name,endpoint,params){
  const file=join(cache,name+'.json.gz')
  if(existsSync(file))return JSON.parse(gunzipSync(readFileSync(file)))
  const url=new URL('https://api.openalex.org/'+endpoint)
  url.search=new URLSearchParams({per_page:'100',...params})
  for(let n=0;n<6;n++){
    try{
      const response=await fetch(url,{headers:openAlexHeaders(url),signal:AbortSignal.timeout(60000)})
      if(!response.ok)throw Error('HTTP '+response.status+' for '+name)
      const json=await response.json()
      if(!json.meta||!(json.results||json.group_by))throw Error('Missing data for '+name)
      writeFileSync(file+'.tmp',gzipSync(JSON.stringify(json)))
      renameSync(file+'.tmp',file)
      return json
    }catch(error){
      if(n===5)throw error
      console.warn(name,error.message)
      await delay(2000*2**n)
    }
  }
}
async function pool(items,fn){
  const queue=items.slice()
  await Promise.all(Array.from({length:4},async()=>{
    while(queue.length)await fn(queue.shift())
  }))
}
const select='id,display_name,issn_l,issn,summary_stats,topics,counts_by_year,is_suspected_hijacked,works_count,cited_by_count'
const fields=(await request('fields','fields',{select:'id,display_name'})).results
if(fields.length!==26)throw Error('Review changed OpenAlex taxonomy')
const sources=[]
await pool(['101-300','301-500','501-750','751-1000','1001-1500','1501-2500','2501-5000','>5000'],async range=>{
  let total=0
  for(let page=1; ;page++){
    const {meta,results}=await request('paged-'+range.replace('>','gt')+'-'+page,'sources',{
      filter:'type:journal,has_issn:true,is_core:true,works_count:'+range,select,page,sort:'cited_by_count:desc'
    })
    total+=results.length
    sources.push(...results)
    if(page%10===0||total>=meta.count)console.log(range,total,meta.count)
    if(total>=meta.count)break
    if(!results.length)throw Error('Missing page '+page)
  }
})
console.log('Collected',sources.length)
const extra=await request('continuity','sources',{filter:'issn:0890-9369',select})
const unique=new Map([...sources,...extra.results].map(s=>[s.id,s]))
const rows=[...unique.values()].map(s=>candidate(s,year)).filter(Boolean).sort(byId)
const groups=shortlist(rows)
const finalists=groups.flatMap(g=>g.finalists).sort(byId)
console.log('Eligible',rows.length,'finalists',finalists.length,'baseline',finalists.filter(s=>s.reason==='baseline').length,'specialists',finalists.filter(s=>s.reason==='specialty').length)
const batches=[]
for(let i=0;i<finalists.length;i+=90)batches.push(finalists.slice(i,i+90))
await pool(batches,async batch=>{
  const ids=batch.map(s=>s.id).join('|')
  const base='primary_location.source.id:'+ids+',publication_year:'+year+',type:article|review,is_retracted:false'
  for(const [metric,addition] of [['papers',''],['linked',',has_doi:true,institutions.id:!null']]){
    const filter=base+addition
    const name=metric+'-'+createHash('sha256').update(filter).digest('hex').slice(0,20)
    const v=await request(name,'works',{filter,group_by:'primary_location.source.id'})
    const counts=new Map(v.group_by.map(g=>[g.key.split('/').pop(),g.count]))
    for(const s of batch)s[metric]=counts.get(s.id)||0
  }
})
const labels=Object.fromEntries(fields.map(s=>[s.id.split('/').pop(),s.display_name]))
for(const row of rows){delete row.score;delete row.consistency}
const input={year,fields:labels,unique:unique.size,rows}
writeFileSync(join(cache,'review.json.gz'),gzipSync(JSON.stringify(input),{level:9}))
console.log('Review input saved')
