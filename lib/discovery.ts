import type {Source} from './signals'

export type Provider=NonNullable<Source['provider']>
export type Page={rows:Source[],more:boolean}
const size=100
const hub={
  'HF models':{path:'models',kind:'Model'},
  'HF datasets':{path:'datasets',kind:'Dataset'},
  'HF Spaces':{path:'spaces',kind:'Space'}
} as const
export const providers:Provider[]=['OpenAlex','GitHub','Hacker News','HF models','HF datasets','HF Spaces']
export function sourceNames(list:Provider[]){
  return [...new Set(list.map(p=>p.startsWith('HF ')?'Hugging Face':p))]
}
// Hub search is against repository names. Prefer the compact equivalent for
// multi-word research terms, preserving qualifiers and checking relevance locally.
function hubQuery(provider:keyof typeof hub,terms:string[]){
  if(terms.includes('mimo')&&terms[0].includes('antenna')){
    return provider==='HF datasets'?'mimo channel':provider==='HF models'?'mimo ofdm':'antenna'
  }
  return terms.find(t=>/\b(llms?|nlp|gnn|cnn|ofdm|uav|rfid|bci|mimo)\b/.test(t))||terms[0]
}
export function searchURL(provider:Provider,terms:string[],page=1){
  if(!terms.length||!terms[0]||terms.some(q=>q.length>180||/[^\p{L}\p{N} ]/u.test(q))||
    !Number.isInteger(page)||page<1||page>100)throw Error('Invalid search')
  const phrase=(q:string)=>'"'+q+'"'
  if(provider==='OpenAlex'){
    const url=new URL('https://api.openalex.org/works')
    url.search=new URLSearchParams({
      search:terms.length===1?terms[0]:terms.map(phrase).join(' OR '),
      filter:'is_retracted:false,has_doi:true',
      select:'doi,title,publication_date,primary_location,primary_topic,type,is_retracted',
      per_page:String(size),page:String(page)
    }).toString()
    return url
  }
  if(provider==='Crossref'){
    const url=new URL('https://api.crossref.org/works')
    url.search=new URLSearchParams({'query.title':terms[0],filter:'type:journal-article',
      select:'DOI,ISSN,title,container-title,published,type',rows:String(size),offset:String((page-1)*size)}).toString()
    return url
  }
  if(provider==='GitHub'){
    const url=new URL('https://api.github.com/search/repositories')
    const q=terms.length===1?terms[0]:terms.slice(0,5).map(phrase).join(' OR ')
    url.search=new URLSearchParams({q:(q.length>240?terms[0]:q)+' fork:false',per_page:'30'}).toString()
    return url
  }
  if(provider==='HF models'||provider==='HF datasets'||provider==='HF Spaces'){
    const url=new URL('https://huggingface.co/api/'+hub[provider].path)
    url.search=new URLSearchParams({search:hubQuery(provider,terms),limit:'12',sort:'likes',direction:'-1'}).toString()
    return url
  }
  if(provider!=='Hacker News')throw Error('Unknown source')
  const url=new URL('https://hn.algolia.com/api/v1/search')
  url.search=new URLSearchParams({query:terms[0],tags:'story',hitsPerPage:'30'}).toString()
  return url
}

type Row=Record<string,unknown>
const object=(x:unknown):Row=>x&&typeof x==='object'?x as Row:{}
const text=(x:unknown,n=320)=>typeof x==='string'?x.replace(/<[^>]*>/g,'').trim().slice(0,n):''
const list=(x:unknown):unknown[]=>Array.isArray(x)?x:[]
const date=(v:unknown)=>{
  const d=text(v,10)
  return /^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d?d:''
}
function paper(provider:'OpenAlex'|'Crossref',item:Row):Source|undefined{
  const open=provider==='OpenAlex'
  if(item.is_retracted===true)return
  const serial=object(object(item.primary_location).source)
  const doi=text(open?item.doi:item.DOI).replace(/^https?:\/\/(?:dx\.)?doi\.org\//i,'')
  const title=text(open?item.title:list(item.title)[0])
  if(!title||!/^10\.\d{4,9}\/\S+$/i.test(doi))return
  const parts=list(list(object(item.published)['date-parts'])[0])
  const published=date(open?item.publication_date:parts.map(n=>String(n).padStart(2,'0')).join('-'))
  const journal=text(open?serial.display_name:list(item['container-title'])[0])
  const journalArticle=open?serial.type==='journal'&&['article','review'].includes(String(item.type)):item.type==='journal-article'
  const ids=list(open?serial.issn:item.ISSN).filter((v):v is string=>typeof v==='string')
  const topic=object(item.primary_topic),id=text(topic.id).split('/').pop(),name=text(topic.display_name)
  return {provider,kind:'Paper',title,date:published,url:'https://doi.org/'+doi.split('/').map(encodeURIComponent).join('/'),
    journal,issns:ids,orgs:[],context:'',detail:journal||text(item.type),
    publicationType:journalArticle?'journal':'other',
    topic:id&&/^T\d+$/.test(id)&&name?{id,name}:undefined}
}
function repository(item:Row):Source|undefined{
  const title=text(item.full_name)
  if(!/^[a-zA-Z0-9-]+\/[a-zA-Z0-9_.-]+$/.test(title)||item.fork||item.private)return
  const stars=Number(item.stargazers_count)||0
  return {provider:'GitHub',kind:'Repository',title,date:date(item.created_at),url:'https://github.com/'+title,
    orgs:[],context:text(item.description),stars,detail:[text(item.language),stars+' stars'].filter(Boolean).join(' · ')}
}
function article(item:Row):Source|undefined{
  const title=text(item.title),id=text(item.objectID)
  if(!title||!/^\d+$/.test(id))return
  let url:URL
  try{url=new URL(String(item.url))}catch{return}
  if(!['http:','https:'].includes(url.protocol)||url.username||url.password)return
  return {provider:'Hacker News',kind:'Article',title,date:date(item.created_at),url:url.href,orgs:[],
    context:'',detail:url.hostname,discussion:'https://news.ycombinator.com/item?id='+id}
}
function resource(provider:keyof typeof hub,item:Row):Source|undefined{
  const id=item.id
  if(item.private||item.disabled||typeof id!=='string'||id.length>200||
    !/^[a-zA-Z0-9_][a-zA-Z0-9._-]*(?:\/[a-zA-Z0-9_][a-zA-Z0-9._-]*)?$/.test(id)||
    id.includes('..')||id.includes('--')||id.endsWith('.'))return
  const {kind,path}=hub[provider]
  const url='https://huggingface.co/'+(kind==='Model'?'':path+'/')+id
  const task=text(item.pipeline_tag||item.sdk||item.library_name,60).replaceAll('-',' ')
  const likes=Number(item.likes)
  const detail=[task,Number.isSafeInteger(likes)&&likes>=0?likes+(likes===1?' like':' likes'):'',item.gated?'Access request required':'']
  return {kind:'Hugging Face',resource:kind,provider,url,title:id,date:date(item.createdAt),
    detail:detail.filter(Boolean).join(' · '),orgs:[],context:''}
}
export function readPage(provider:Provider,payload:unknown,page:number):Page{
  const data=object(payload),message=object(data.message)
  if(provider==='HF models'||provider==='HF datasets'||provider==='HF Spaces'){
    if(!Array.isArray(payload))throw Error('Missing Hub results')
    return {rows:payload.slice(0,12).flatMap(item=>resource(provider,object(item))||[]),more:false}
  }
  const items=provider==='OpenAlex'?data.results:provider==='Crossref'?message.items:provider==='GitHub'?data.items:data.hits
  if(!Array.isArray(items))throw Error('Missing search results')
  const rows:Source[]=[]
  for(const entry of items.slice(0,size)){
    const row=object(entry)
    const result=provider==='GitHub'?repository(row):provider==='Hacker News'?article(row):paper(provider,row)
    if(result)rows.push(result)
  }
  const total=Number(provider==='OpenAlex'?object(data.meta).count:message['total-results'])
  return {rows,more:items.length===size&&page<100&&page*size<total}
}

// Keep the first hit from each source in view without reordering filtered lists.
export function mixedResults(rows:Source[]){
  const featured=new Map<Source['kind'],Source>()
  for(const row of rows)if(!featured.has(row.kind))featured.set(row.kind,row)
  const order:Source['kind'][]=['Paper','Article','Repository','Hugging Face']
  const first=order.flatMap(kind=>featured.get(kind)||[])
  return [...first,...rows.filter(row=>featured.get(row.kind)!==row)]
}

// Only an open search may make a request. No watchlists, secrets, or browser credentials.
export async function fetchPage(provider:Provider,terms:string[],page:number,signal:AbortSignal){
  const res=await fetch(searchURL(provider,terms,page),{
    credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(14000)])
  })
  if(!res.ok)throw Error('Search failed: '+res.status)
  return readPage(provider,await res.json(),page)
}
