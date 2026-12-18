import type {Scope,SourceInfo} from './venues'
import {accepts,arxiv} from './venues'
import {known} from './selected-dois'
import type {Evidence,Work} from './evidence'
import {assessMomentum,type Edition} from './signals'
export function applyVenue<T extends SourceInfo>(r:T):T&{journal?:string}{
  if(r.journal)return r
  let id=(r.doi||r.url||'').replace(/^https?:\/\/(?:dx\.)?doi\.org\//i,'').toLowerCase()
  try{id=decodeURIComponent(id)}catch{}
  const journal=Object.hasOwn(known,id)?known[id]:undefined
  return journal?{...r,journal}:r
}
export function scopeEdition(data:Edition,scope:Scope){
  const signals=data.signals.map(t=>({...t,assessment:assessMomentum(t,data.middle),
    items:t.items.map(applyVenue).filter(r=>r.kind==='Paper'?accepts(r,scope):!scope.hideArxiv||!arxiv(r))}))
  return {...data,signals}
}
export function scopeEvidence(s:Evidence,scope:Scope):Evidence{
  if(!scope.selected&&!scope.hideArxiv)return s
  function select(rows:Work[]){
    const list:Work[]=[]
    const ids=rows.map(r=>{
      const w=applyVenue(r)
      return accepts(w,scope)?list.push(w)-1:-1
    })
    return {list,map:(a:number[])=>a.map(x=>ids[x]).filter(x=>x>=0)}
  }
  const a=select(s.prior),b=select(s.recent)
  const clusters=s.clusters.flatMap(c=>{
    const prior=a.map(c.prior),recent=b.map(c.recent)
    const labs=new Set(recent.flatMap(i=>b.list[i].institutes.map(t=>t[0]))).size
    const base=prior.length*b.list.length/Math.max(1,a.list.length)
    return recent.length>=3&&labs>=2&&a.list.length>0&&recent.length>=2*base&&recent.length>=base+2?
      [{...c,prior,recent,labs}]:[]
  })
  return {prior:a.list,recent:b.list,clusters}
}
