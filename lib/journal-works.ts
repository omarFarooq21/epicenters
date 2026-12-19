import type {Directory,Paper} from './research'
import type {Journal} from './venues'

type Work={
  doi?:string,title?:string,publication_date?:string,is_retracted?:boolean,
  primary_location?:{source?:{id?:string}},
  authorships?:{author?:{display_name?:string},institutions?:{ror?:string,display_name?:string}[]}[]
}
export function journalWindow(asOf:number){
  const end=new Date(asOf)
  const start=new Date(Date.UTC(end.getUTCFullYear()-1,end.getUTCMonth(),end.getUTCDate()+1))
  if(end.getUTCMonth()===1&&end.getUTCDate()===29)start.setUTCDate(1)
  return {from:start.toISOString().slice(0,10),to:end.toISOString().slice(0,10)}
}
export type JournalWindow=ReturnType<typeof journalWindow>
export function worksURL(sources:Journal[],range:JournalWindow,page:number){
  if(!sources.length||sources.length>12||sources.some(j=>!/^S\d+$/.test(j.id))||
    !Number.isInteger(page)||page<1||page>100)throw Error('Invalid journal request')
  const url=new URL('https://api.openalex.org/works')
  url.search=new URLSearchParams({
    filter:['primary_location.source.id:'+sources.map(j=>j.id).join('|'),'type:article|review','has_doi:true',
      'is_retracted:false','institutions.id:!null','from_publication_date:'+range.from,'to_publication_date:'+range.to].join(','),
    sort:'publication_date:desc',per_page:'100',page:String(page),
    select:'title,authorships,doi,publication_date,primary_location,is_retracted'
  }).toString()
  return url
}
export function mapWorks(data:{results:Work[],meta:{count:number}},directory:Directory,sources:Journal[],range:JournalWindow){
  const count=data?.meta?.count
  if(!Array.isArray(data?.results)||!Number.isSafeInteger(count)||count<0)throw Error('Invalid OpenAlex page')
  const mapped=new Map<string,Paper>()
  for(const w of data.results){
    const j=sources.find(s=>w?.primary_location?.source?.id==='https://openalex.org/'+s.id)
    const published=w?.publication_date,doi=w?.doi?.replace(/^https?:\/\/(?:dx\.)?doi\.org\//i,'').trim().toLowerCase()
    if(!j||w.is_retracted||!doi||!/^10\.\d{4,9}\/\S+$/.test(doi)||!w.title?.trim()||!published||
      !/^\d{4}-\d\d-\d\d$/.test(published)||published<range.from||published>range.to||
      !Number.isFinite(Date.parse(published))||new Date(published).toISOString().slice(0,10)!==published)continue
    // Preserve author order and only pin institutions with a known ROR location.
    author: for(const a of w.authorships||[]){
      for(const org of a.institutions||[]){
        const id=org.ror?.match(/^https?:\/\/ror\.org\/([a-z0-9]+)$/i)?.[1]
        if(!id||!org.display_name||!Number.isInteger(directory.ror[id]))continue
        const place=directory.locations[directory.ror[id]]
        if(!place)continue
        mapped.set(doi,{sourceId:j.id,journal:j.name,kind:'Journal article',title:w.title.trim(),doi,
          time:Date.parse(published),published,place,author:a.author?.display_name||'',
          affiliation:org.display_name,match:'OpenAlex · Research Organization Registry ID'})
        break author
      }
    }
  }
  return {rows:[...mapped.values()],count,scanned:data.results.length}
}
