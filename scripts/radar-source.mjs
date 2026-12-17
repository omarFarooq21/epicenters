// Public metadata only. The optional local cache is for resuming a collection.
import {mkdir,readFile,writeFile,rename} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {setTimeout as wait} from 'node:timers/promises'

const cache=process.env.RADAR_CACHE
const epoch=Date.now()
export const day=86400000
export const iso=t=>new Date(t).toISOString().slice(0,10)
export const asOf=iso(epoch)
const baseFilter='type:article|preprint,is_retracted:false,has_doi:true'
const slash=id=>id?.split('/').pop()
export function intervals(date=asOf){
  const cutoff=Date.parse(date)-14*day
  const year=Number(date.slice(0,4))
  const windows=Array.from({length:12},(_,i)=>[iso(cutoff-(12-i)*90*day),iso(cutoff-((11-i)*90+1)*day)])
  const years=Array.from({length:10},(_,i)=>[year-10+i+'-01-01',year-10+i+'-12-31'])
  return {windows,years}
}
export const periodFilter=([a,b])=>baseFilter+',from_publication_date:'+a+',to_publication_date:'+b

let next=0
export async function collect(api,params){
  const url=new URL('https://api.openalex.org/'+api)
  url.search=new URLSearchParams(params)
  const file=cache && cache+'/'+createHash('sha256').update(url.href).digest('hex')+'.json'
  if(file){
    try{return JSON.parse(await readFile(file,'utf8'))}catch{}
    await mkdir(cache,{recursive:true})
  }
  for(let i=0;i<4;i++){
    const start=Math.max(Date.now(),next)
    next=start+280
    await wait(Math.max(0,start-Date.now()))
    try{
      const response=await fetch(url,{headers:{'User-Agent':'Epicenters/3.0 (+https://github.com/omarFarooq21/epicenters)'},signal:AbortSignal.timeout(35000)})
      if(response.status===429 && Number(response.headers.get('x-ratelimit-remaining'))<=0)throw Error('OpenAlex budget depleted')
      if(!response.ok)throw Error('OpenAlex HTTP '+response.status)
      const data=await response.json()
      if(!data.meta || !Number.isSafeInteger(data.meta.count))throw Error('Missing counts')
      if(file){
        await writeFile(file+'.tmp',JSON.stringify(data))
        await rename(file+'.tmp',file)
      }
      return data
    }catch(error){
      if(i===3 || /budget|HTTP 40[01]/.test(error.message))throw error
      await wait(1200*2**i)
    }
  }
}

export async function parallel(jobs,limit){
  const result=[]
  let index=0,stopped=false
  async function run(){
    while(index<jobs.length && !stopped){
      const offset=index++
      try{result[offset]=await jobs[offset]()}catch(e){stopped=true;throw e}
    }
  }
  await Promise.all(Array.from({length:Math.min(limit,jobs.length)},run))
  return result
}

// Group-by is capped at 200. Pack whole subfields into disjoint requests,
// then require the bucket sum to equal the source total for every request.
export function partition(topics){
  const counts=new Map()
  for(const t of topics)counts.set(t.code,(counts.get(t.code)||0)+1)
  const batches=[]
  for(const [code,n] of [...counts].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))){
    if(n>200 || !/^\d+$/.test(code))throw Error('Invalid subfield')
    let b=batches.find(b=>b.n+n<=199 && b.codes.length<85)
    if(!b){b={n:0,codes:[]};batches.push(b)}
    b.n+=n
    b.codes.push(code)
  }
  return batches
}

async function scan(range,batches){
  const out={}
  for(const {codes} of batches){
    const filter=periodFilter(range)+',primary_topic.subfield.id:'+codes.join('|')
    const data=await collect('works',{filter,group_by:'primary_topic.id',per_page:200})
    if(!Array.isArray(data.group_by) || data.group_by.reduce((s,x)=>s+x.count,0)!==data.meta.count)
      throw Error('Incomplete topic groups '+range+' '+codes)
    for(const row of data.group_by){
      const id=slash(row.key)
      if(!/^T\d+$/.test(id) || id in out || !Number.isSafeInteger(row.count) || row.count<0)throw Error('Invalid topic bucket '+id)
      out[id]=row.count
    }
  }
  if(Object.keys(out).length<3000)throw Error('Incomplete period '+range)
  console.log(range.join(' to '),Object.keys(out).length,'topics')
  return out
}

async function taxonomy(){
  const items=[]
  for(let page=1;page<40;page++){
    const data=await collect('topics',{per_page:200,select:'id,display_name,field,subfield,keywords',sort:'id:asc',page})
    for(const t of data.results){
      items.push({id:slash(t.id),name:t.display_name,field:t.field.display_name,sub:t.subfield.display_name,code:slash(t.subfield.id),
        terms:t.keywords.slice(0,8).map(k=>k.display_name).filter(Boolean)})
    }
    if(items.length>=data.meta.count || !data.results.length){
      if(new Set(items.map(t=>t.id)).size!==data.meta.count || items.length!==data.meta.count)throw Error('Incomplete taxonomy')
      console.log(items.length,'topic labels')
      return items
    }
  }
  throw Error('Incomplete topic list')
}

export async function series(previous){
  const {windows,years}=intervals()
  const reuse=previous?.asOf?.slice(0,7)===asOf.slice(0,7) && previous.years?.length===years.length
  const topics=await taxonomy()
  const batches=partition(topics)
  console.log(batches.length,'subfield groups')
  const totals=await parallel([...windows,...reuse?[]:years].map(range=>()=>scan(range,batches)),9)
  const past=new Map(previous?.topics?.map(t=>[t.id,t.annual]))
  const rows=topics.map(t=>({...t,counts:totals.slice(0,windows.length).map(x=>x[t.id]??0),
    annual:reuse?past.get(t.id)??years.map(()=>null):totals.slice(windows.length).map(x=>x[t.id]??0)}))
  return {asOf,windows,years,topics:rows}
}

if(import.meta.main){
  const result=await series()
  await writeFile(process.argv[2],JSON.stringify(result))
}
