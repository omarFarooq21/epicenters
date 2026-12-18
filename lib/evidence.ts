import type {Period,Ranked} from './radar'
export type Work={
  journal?:string,title:string,doi:string,date:string,by:string,authors:string[],institutes:[string,string,string][]
}
export type Cluster={label:string,prior:number[],recent:number[],labs:number}
export type Evidence={prior:Work[],recent:Work[],clusters:Cluster[]}
export type Batch={dates:number,peakDay:number,share:number,largest:number,label:string,orgs:number,size:number,repositoryCount:number}
export function breadth(works:Work[]):Batch{
  const {labs}=summarize(works)
  const byDay=new Map<string,number>(),prefix=new Map<string,number>()
  for(const w of works){
    byDay.set(w.date,(byDay.get(w.date)||0)+1)
    const publisher=w.doi.split('/')[3]
    prefix.set(publisher,(prefix.get(publisher)||0)+1)
  }
  const peakDay=Math.max(0,...byDay.values()),share=peakDay/Math.max(1,works.length)
  const largest=Math.max(0,...prefix.values())/Math.max(1,works.length)
  const label=works.length<20?'Small sample':share>=.25 || byDay.size<8?'Date concentration':
    labs.size<3?'Few affiliations':largest>=.8?'One DOI prefix dominates':'Broad sample'
  // These prefixes identify two common repositories, not all preprints.
  const repositoryCount=(prefix.get('10.48550')||0)+(prefix.get('10.5281')||0)
  return {dates:byDay.size,peakDay,share,largest,label,orgs:labs.size,size:works.length,repositoryCount}
}
// Publication filters only affect the paper list. Rank using the same full
// samples in the terminal and MCP so subset selection cannot manufacture a signal.
export function prioritize(ranked:Ranked[],samples:Record<string,Evidence>){
  return ranked.map(t=>{
    const sample=samples[t.id]
    const quality=sample?breadth(sample.recent):undefined
    const group=quality?.label==='Broad sample'?0:quality?2:1
    return {...t,quality,group}
  }).sort((a,b)=>Number(b.reading.sustained)-Number(a.reading.sustained) ||
    Number(b.reading.flag)-Number(a.reading.flag) || (a.reading.flag?a.group-b.group:0))
}

type Raw={title:string,doi:string,publication_date:string,primary_location?:{source?:{display_name?:string,type?:string}},authorships:{
  author?:{id:string,display_name:string},institutions?:{id:string,display_name:string,country_code?:string}[]
}[]}

export function evidenceParams(id:string,[from,to]:Period){
  if(!/^T\d+$/.test(id))throw Error('Invalid topic')
  return {
    filter:'type:article|preprint,is_retracted:false,has_doi:true,primary_topic.id:'+id+',from_publication_date:'+from+',to_publication_date:'+to,
    select:'title,doi,publication_date,authorships,primary_location',sample:100,seed:31,per_page:100
  }
}
export function normalizeSample(data:{results:Raw[]},[from,to]:Period){
  const articles=new Map<string,Work>()
  for(const w of data.results){
    if(!/^https:\/\/doi\.org\/10\.\d{4,9}\//i.test(w.doi) || !w.title || w.publication_date<from ||
        w.publication_date>to || !/^\d{4}-\d\d-\d\d$/.test(w.publication_date))continue
    const authors=new Set<string>()
    const institutions=new Map<string,[string,string,string]>()
    for(const a of w.authorships||[]){
      const aid=a.author?.id?.split('/').pop()
      if(aid && /^A\d+$/.test(aid))authors.add(aid)
      for(const lab of a.institutions||[]){
        const id=lab.id?.split('/').pop()
        if(!lab.display_name || !id || !/^I\d+$/.test(id))continue
        institutions.set(id,[id,lab.display_name,lab.country_code||''])
      }
    }
    const doi=w.doi.toLowerCase()
    const source=w.primary_location?.source
    articles.set(doi,{journal:source?.type==='journal'?source.display_name:undefined,title:w.title.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim().slice(0,400),doi:w.doi,
      date:w.publication_date,by:w.authorships?.[0]?.author?.display_name||'',
      authors:[...authors],institutes:[...institutions.values()]})
  }
  return [...articles.values()].sort((a,b)=>a.date.localeCompare(b.date)||a.doi.localeCompare(b.doi))
}

export function summarize(works:Work[]){
  const authors=new Set<string>(),countries=new Set<string>()
  const labs=new Map<string,{name:string,first:string,country:string,count:number}>()
  let located=0
  for(const w of works){
    w.authors.forEach(a=>authors.add(a))
    if(w.institutes.length)located++
    for(const [id,name,country] of w.institutes){
      if(country)countries.add(country)
      const lab=labs.get(id)
      if(!lab)labs.set(id,{name,first:w.date,country,count:1})
      else {lab.count++;if(w.date<lab.first)lab.first=w.date}
    }
  }
  return {labs,authors,countries,located}
}

const excluded=new Set(('a an the their this and or as from of for in to via into based using with on by under at is are its '+
  'new toward towards analysis study studies approach model method models methods novel effect effects case report review results '+
  'role high low research applications application investigation different impact experimental systematic comprehensive patients '+
  'during between evidence evaluation comparison across through without type data performance').split(' '))
function phrases(title:string){
  const words=title.toLowerCase().replace(/[-–—]/g,' ').match(/[\p{L}\d]+/gu)||[]
  const keys=new Set<string>()
  for(let n=2;n<=4;n++)for(let i=0;i+n<=words.length;i++){
    const parts=words.slice(i,i+n)
    if(parts.some(w=>excluded.has(w)||w.length<2||/^\d+$/.test(w)))continue
    keys.add(parts.join(' '))
  }
  return keys
}

// Mine recurring title phrases in each time slice. Their mean title vectors
// determine which neighboring papers belong to the same semantic cluster.
// Use the identical center and cutoff on both periods, then remove near duplicates.
export function discover(prior:Work[],recent:Work[],encode:(s:string)=>Float32Array):Cluster[]{
  if(prior.length<10 || recent.length<10)return []
  const all=prior.concat(recent)
  const titles=all.map(w=>encode(w.title))
  const dim=titles[0].length,mean=new Float32Array(dim)
  for(const v of titles)for(let j=0;j<dim;j++)mean[j]+=v[j]/titles.length
  function unit(v:Float32Array){
    let norm=0
    for(const x of v)norm+=x*x
    if(norm)for(let j=0;j<dim;j++)v[j]/=Math.sqrt(norm)
    return v
  }
  const vectors=titles.map(v=>unit(v.map((x,j)=>x-mean[j])))
  const keys=all.map(w=>phrases(w.title))
  const seeds=new Map<string,number[]>()
  for(let i=prior.length;i<keys.length;i++)for(const p of keys[i]){
    if(!seeds.has(p))seeds.set(p,[])
    seeds.get(p)!.push(i)
  }
  const candidates:Cluster[]=[]
  for(const [label,indices] of seeds){
    if(indices.length<3 || indices.length>recent.length*.6)continue
    const center=new Float32Array(dim)
    for(const i of indices)for(let j=0;j<dim;j++)center[j]+=vectors[i][j]
    unit(center)
    const cluster:Cluster={label,prior:[],recent:[],labs:0}
    const labs=new Set<string>()
    let affiliated=0
    for(let i=0;i<all.length;i++){
      let cosine=0
      for(let j=0;j<dim;j++)cosine+=vectors[i][j]*center[j]
      if(!keys[i].has(label) && cosine<.58)continue
      if(i<prior.length)cluster.prior.push(i)
      else {
        cluster.recent.push(i-prior.length)
        if(all[i].institutes.length)affiliated++
        all[i].institutes.forEach(([id])=>labs.add(id))
      }
    }
    cluster.labs=labs.size
    const gain=cluster.recent.length-cluster.prior.length*recent.length/prior.length
    if(affiliated>=2 && labs.size>=2 && gain>=2 && cluster.recent.length/recent.length>=2*cluster.prior.length/prior.length)
      candidates.push(cluster)
  }
  const score=(c:Cluster)=>c.recent.length-c.prior.length*recent.length/prior.length
  candidates.sort((a,b)=>score(b)-score(a)||b.label.length-a.label.length||a.label.localeCompare(b.label))
  const picked:Cluster[]=[]
  for(const c of candidates){
    if(picked.every(other=>c.recent.filter(i=>other.recent.includes(i)).length<.6*Math.min(other.recent.length,c.recent.length)))picked.push(c)
    if(picked.length>=4)break
  }
  return picked
}
