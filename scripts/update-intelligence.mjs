import {openAlexHeaders} from './openalex.mjs'
import {writeFile,rename,readFile} from 'node:fs/promises'
import {setTimeout as pause} from 'node:timers/promises'
import {submissions} from './blog-sources.mjs'
import {cleanLink} from '../lib/rising.mjs'
import {describe} from '../lib/signals.ts'

const topics=[
  ['Quantum sensing','quantum-sensing',/\bquantum (sens\w+|metrology|magnetomet\w+)\b/i],
  ['Quantum error correction','quantum-error-correction',/\b(quantum error correction|surface codes?|logical qubits?)\b/i],
  ['Quantum computing','quantum-computing',/\b(quantum comput\w+|qubits?|quantum processors?)\b/i],
  ['Quantum communication','quantum-communication',/\bquantum (networks?|communication|internet|repeaters?)\b/i],
  ['Photonic computing','photonic-computing',/\b(photonic|optical) comput\w*\b/i],
  ['Neuromorphic computing','neuromorphic-computing',/\b(neuromorphic|spiking neural networks?)\b/i],
  ['Reversible computing','reversible-computing',/\breversible (logic|comput\w+)\b/i],
  ['Optical interconnects','optical-interconnects',/\b(optical interconnects?|co.packaged optics)\b/i],
  ['Nuclear fusion','nuclear-fusion',/\b(nuclear fusion|fusion (energy|power|reactor\w*)|tokamaks?|stellarators?)\b/i],
  ['Solid-state batteries','solid-state-batteries',/\bsolid.state batter\w+\b/i],
  ['Artificial photosynthesis','artificial-photosynthesis',/\bartificial photosynthesis\b/i],
  ['Perovskite solar cells','perovskite',/\bperovskite\w*\b/i],
  ['Metamaterials','metamaterials',/\bmetamaterials?\b/i],
  ['Room-temperature superconductivity','superconductivity',/\broom.temperature superconduct\w+\b/i],
  ['Altermagnetism','altermagnetism',/\baltermagnet\w*\b/i],
  ['Organoid computing','organoid-computing',/\b(organoid (comput\w+|intelligence)|biocomputing)\b/i],
  ['Bioelectronics','bioelectronics',/\bbioelectronic\w*\b/i],
  ['In-orbit manufacturing','space-manufacturing',/\b(in.orbit|in.space|orbital) manufactur\w*\b/i],
  ['Space-based solar power','space-based-solar-power',/\b(space.based solar|orbital solar)\b/i],
  ['Automated theorem proving','theorem-proving',/\b(theorem prov\w+|proof assistants?)\b/i],
  ['Scientific machine learning','scientific-machine-learning',/\b(scientific machine learning|sciml|physics.informed neural)\b/i],
  ['Soft robotics','soft-robotics',/\bsoft robot\w*\b/i],
  ['Swarm intelligence','swarm-intelligence',/\b(swarm (robot\w+|intelligence)|robot swarms?)\b/i],
  ['Warehouse robotics','warehouse-automation',/\b(warehouse (automation|robot\w*)|automated storage|autostore|goods.to.person|warehouse picking)\b/i],
  ['Reinforcement learning','reinforcement-learning',/\b(reinforcement learning|rlhf|rlvr|deep rl)\b/i],
  ['Embodied AI','embodied-ai',/\b(embodied (intelligence|ai)|physical ai|vision.language.action|vla)\b/i],
  ['Humanoid robots','humanoid-robot',/\b(humanoid\w*|bipedal robots?)\b/i],
  ['Robot learning','robot-learning',/\b(robot learning|robot policy|robot training|robotic manipulation|sim.to.real)\b/i],
  ['World models','world-model',/\bworld models?\b/i],
  ['AI agents','ai-agents',/\b(ai agents?|agentic|coding agents?|llm agents?)\b/i],
  ['Vision language models','vision-language-model',/\b(vision.language models?|vlms?|multimodal models?)\b/i],
  ['AI safety','ai-safety',/\b(ai safety|ai alignment|alignment research|model alignment|llm safety|ai risks?)\b/i],
  ['LLM inference','llm-inference',/\b(llm inference|inference engine|kv cache|speculative decoding|vllm)\b/i],
  ['Digital twins','digital-twin',/\bdigital twins?\b/i],
  ['Federated learning','federated-learning',/\bfederated learning\b/i]
]
const day=86400000
const today=Math.floor(Date.now()/day)*day
const date=t=>new Date(t).toISOString().slice(0,10)
const start=date(today-28*day),middle=date(today-14*day),end=date(today-day)
const intervals=[[start,date(today-15*day)],[middle,end]]
const output=process.env.INTELLIGENCE_OUTPUT||'public/intelligence.json'
const prior=await readFile(output,'utf8').then(JSON.parse).catch(()=>null)
if(prior?.end>end)throw Error('Refusing to overwrite a newer edition')
const recent=(topic,kind)=>{
  const cached=prior?.end===end && prior?.signals?.find(s=>s.topic===topic)
  const key=kind==='Paper'?'papers':'repos'
  if(cached && cached.counts[key])return {counts:cached.counts[key],rows:cached.items.filter(item=>item.kind===kind)}
}
const failures=[]
const text=(value,n=240)=>String(value||'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim().slice(0,n)
const names=values=>[...new Set(values.filter(Boolean))].slice(0,12)

async function json(url) {
  const headers=url.origin==='https://api.openalex.org'?openAlexHeaders(url):{'User-Agent':'Epicenters/1.0 (+https://github.com/omarFarooq21/epicenters)'}
  const github=url.hostname==='api.github.com'
  if(github && process.env.GITHUB_TOKEN)headers.Authorization='Bearer '+process.env.GITHUB_TOKEN
  for(let attempt=0;attempt<3;attempt++){
    const response=await fetch(url,{headers,signal:AbortSignal.timeout(22000),redirect:'error'}).catch(error=>{
      if(attempt===2)throw error
    })
    if(!response){await pause(2000);continue}
    if(response.ok)return response.json()
    if(attempt===2 || (response.status<500 && ![403,429].includes(response.status)))throw Error('HTTP '+response.status)
    await pause(response.status===403 || response.status===429 ? 15000 : 1500)
  }
}

async function papers(topic,from,to) {
  const url=new URL('https://api.openalex.org/works')
  url.search=new URLSearchParams({
    filter:'title.search:"'+topic+'",from_publication_date:'+from+',to_publication_date:'+to,
    select:'title,doi,id,publication_date,authorships,abstract_inverted_index,primary_location',
    per_page:'28',sort:'relevance_score:desc'
  })
  const data=await json(url)
  const rows=[]
  for(const p of data.results){
    if(!p.title || p.publication_date<from || p.publication_date>to)continue
    const authors=p.authorships||[]
    const orgs=names(authors.flatMap(a=>a.institutions||[]).map(i=>text(i.display_name,140)))
    const words=[]
    for(const [word,positions] of Object.entries(p.abstract_inverted_index||{})){
      for(const i of positions)if(i>=0 && i<300)words[i]=word
    }
    const abstract=text(words.join(' '),2000)
    const result=abstract.split(/(?<=[.!?])\s+/).find(s=>s.length>=50 && s.length<=280 &&
      /\b(we find|we found|results (show|suggest|indicate)|we show|we demonstrate|outperform\w*|limitations?|improv\w+ by)\b/i.test(s) && /[.!?]$/.test(s))
    const author=text(authors[0]?.author?.display_name,80)
    rows.push({kind:'Paper',firstAuthorId:authors[0]?.author?.id,journal:p.primary_location?.source?.type==='journal'?p.primary_location.source.display_name:undefined,title:text(p.title,380),url:p.doi||p.id,date:p.publication_date,orgs,
      detail:[author+(author && authors.length>1?' et al.':''),orgs[0]].filter(Boolean).join(' · ')||'OpenAlex',
      context:result||''})
  }
  return {count:data.meta.count,rows}
}

async function repos(tag,from,to) {
  const url=new URL('https://api.github.com/search/repositories')
  url.search=new URLSearchParams({q:'topic:'+tag+' fork:false created:'+from+'..'+to,
    sort:'stars',order:'desc',per_page:'12'})
  const data=await json(url)
  if(data.incomplete_results)throw Error('incomplete search')
  const rows=data.items.map(r=>({kind:'Repository',title:r.full_name,url:r.html_url,
    date:r.created_at.slice(0,10),orgs:r.owner.type==='Organization'?[r.owner.login]:[],
    detail:[r.language,r.stargazers_count+' stars',r.license?.spdx_id].filter(v=>v && v!=='NOASSERTION').join(' · '),
    context:text(r.description),stars:r.stargazers_count}))
  return {count:data.total_count,rows}
}

async function pair(label,get,pace) {
  const results=[]
  for(const [from,to] of intervals){
    try{
      const data=await get(from,to)
      if(!Number.isInteger(data.count))throw Error('missing total')
      results.push(data)
    }catch(error){
      console.warn(label,from,error.message)
      failures.push(label+' '+from)
      results.push(null)
    }
    await pause(pace)
  }
  const [before,after]=results
  return {counts:before && after?[before.count,after.count]:null,rows:results.flatMap(b=>b?.rows||[])}
}

async function discussionLinks(){
  const links=new Map()
  for(let d=0;d<28;d+=4){
    const hits=await submissions((today-(d+4)*day)/1000,(today-d*day)/1000,10)
    for(const story of hits){
      const link=cleanLink(story.url)
      if(!link || !story.title || /^(Ask|Launch|Show) HN:/i.test(story.title))continue
      // Reposts within a fortnight count once. A more popular resubmission
      // in the second fortnight must not erase the first period's activity.
      const submitted=date(story.discussed)
      const key=(submitted<middle?'earlier:':'later:')+link.key
      if((links.get(key)?.points||0)>=story.points)continue
      links.set(key,{kind:'Article',date:submitted,title:text(story.title,340),url:link.url,
        orgs:[link.domain],detail:link.domain+' · '+story.points+' HN points',context:'',
        points:story.points,discussion:'https://news.ycombinator.com/item?id='+story.id})
    }
  }
  return [...links.values()].sort((a,b)=>b.points-a.points)
}

const [paperData,repoData,links]=await Promise.all([
  (async()=>{
    const result=[]
    for(const [topic] of topics)result.push(recent(topic,'Paper')||await pair(topic+' papers',(a,b)=>papers(topic,a,b),500))
    return result
  })(),
  (async()=>{
    const result=[]
    for(const [topic,tag] of topics)result.push(recent(topic,'Repository')||await pair(tag+' repos',(a,b)=>repos(tag,a,b),process.env.GITHUB_TOKEN?2600:6400))
    return result
  })(),
  discussionLinks().catch(e=>{console.warn(e.message);failures.push('Hacker News');return null})
])
const signals=topics.map(([topic,tag,match],i)=>{
  const relevant=links?.filter(link=>match.test(link.title))||[]
  const earlier=relevant.filter(row=>row.date<middle)
  const later=relevant.filter(row=>row.date>=middle)
  const counts={papers:paperData[i].counts,repos:repoData[i].counts,articles:links?[earlier.length,later.length]:null}
  const items=[...paperData[i].rows,...repoData[i].rows,...later.slice(0,16),...earlier.slice(0,12)]
  return {topic,tag,counts,items,headline:describe(counts)}
})
console.log(signals.map(s=>[s.topic,s.headline,s.items.length]))
for(const key of ['papers','repos','articles']){
  const available=signals.filter(t=>t.counts[key]).length
  if(available<topics.length/2)throw Error('Missing '+key+', retaining last snapshot')
}
if(signals.every(t=>!t.counts.papers || !t.counts.repos))throw Error('Incomplete collection')
const edition={generated:new Date().toISOString(),start,middle,end,signals,failures}
await writeFile(output+'.tmp',JSON.stringify(edition))
await rename(output+'.tmp',output)
