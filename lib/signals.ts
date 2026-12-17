export type Kind = 'Paper' | 'Article' | 'Repository'
export type Source = {
  title:string, url:string, kind:Kind, date:string, orgs:string[], detail:string,
  context:string, discussion?:string, stars?:number, points?:number
}
export type Counts = [number,number] // previous fortnight, latest fortnight
export type Series = {papers:Counts|null, articles:Counts|null, repos:Counts|null}
export type Signal = {
  topic:string, tag:string, counts:Series, items:Source[], headline:string
}
export type Edition = {
  generated:string, start:string, middle:string, end:string, signals:Signal[], failures:string[]
}

export function change(counts:Counts|null){
  if(!counts)return 'Unavailable'
  const [before,after]=counts
  if(!before)return after?'New':'Flat'
  const pct=(after-before)/before*100
  return (pct>0?'+':'')+Math.round(pct)+'%'
}

export function momentum(counts:Series){
  const valid=Object.values(counts).filter((c):c is Counts=>c!==null)
  if(valid.length<2)return 'Limited data'
  const growing=valid.filter(([a,b])=>b>=5 && b-a>=3 && b>=a*1.25)
  if(growing.length>=2)return 'Accelerating'
  if(growing.length===1)return 'One source rising'
  if(valid.every(([a,b])=>a<5 && b<5))return 'Low volume'
  return 'Mixed or steady'
}

export function describe(counts:Series){
  const sources:[string,Counts|null][]=[
    ['paper titles',counts.papers],['new repositories',counts.repos],['discussion links',counts.articles]
  ]
  return sources.filter(([,v])=>v).map(([label,v])=>{
    const [a,b]=v!
    return b===a?label+' held at '+a:label+(b>a?' rose':' fell')+' from '+a+' to '+b
  }).join(' · ')
}

export function dedupe(items:Source[]) {
  const unique=new Map<string,Source>()
  for(const entry of items){
    if(!/^https?:\/\//i.test(entry.url) || !entry.title?.trim())continue
    const key=entry.url.replace(/^https?:\/\/(www\.)?/i,'').replace(/\/$/,'')
    if(!unique.has(key))unique.set(key,entry)
  }
  return [...unique.values()]
}
