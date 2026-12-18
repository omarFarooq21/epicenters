import type {Paper} from './research'
const second=1000,minute=60*second,hour=60*minute,day=24*hour
export const bases={registered:'DOI registered',published:'Published',discovered:'First seen here',updated:'Metadata deposited'}
export type Basis=keyof typeof bases
export type Span='1m'|'7d'|'30d'|'1Y'|'10Y'|'custom'|'loaded'|'bars'
export type Range={from:number,to:number} // to is exclusive
export function dated(source:Paper[],basis:Basis){
  if(basis==='registered')return source
  const rows:Paper[]=[]
  for(const p of source){
    const time=basis==='published'?exactDate(p.published):p[basis]
    if(time!==undefined && Number.isFinite(time))rows.push({...p,registered:p.time,time})
  }
  return rows.sort((a,b)=>b.time-a.time)
}
export function exactDate(s:string){
  if(!/^\d{4}-\d\d-\d\d$/.test(s))return undefined
  const t=Date.parse(s)
  if(Number.isFinite(t) && new Date(t).toISOString().slice(0,10)===s)return t
}
export function shiftYears(epoch:number,n:number){
  const d=new Date(epoch)
  const month=d.getUTCMonth()
  d.setUTCFullYear(d.getUTCFullYear()+n)
  if(d.getUTCMonth()!==month)d.setUTCDate(0)
  return d.getTime()
}
const alignedEnd=(t:number,u:number)=>(Math.floor(t/u)+1)*u
function grid(start:number,end:number,unit:number,limit:number){
  const steps=Math.round((end-start)/unit)
  if(steps<=0 || !Number.isSafeInteger(steps) || steps*unit!==end-start)throw Error('Invalid timeline bounds')
  const count=Math.min(limit,steps)
  const edges=Array.from({length:count+1},(_,i)=>start+Math.floor(i*steps/count)*unit)
  return {start,end,edges,tick:edges[1]-start,uniform:steps%count===0}
}
export function timeGrid(anchor:number,oldest:number,span:Span,interval:number,basis:Basis,range?:Range){
  const dateOnly=basis==='published'
  const unit=dateOnly?day:1
  if(span==='custom' && range){
    const {from,to}=range
    if(to<=from || (dateOnly && (from%day || to%day)))throw Error('Invalid range')
    const step=[day,hour,minute,second,1].find(n=>from%n===0 && to%n===0 && to-from>=n*72) || unit
    return grid(from,to,Math.max(unit,step),72)
  }
  if(span==='loaded'){
    const resolution=dateOnly?day:oldest%1000 || anchor%1000?1:second
    return grid(oldest,anchor+resolution,resolution,72)
  }
  if(span==='1Y'||span==='10Y'){
    const end=alignedEnd(anchor,day)
    return grid(shiftYears(end,span==='1Y'?-1:-10),end,day,72)
  }
  if(span==='30d' || span==='7d'){
    const length=span==='30d'?30:7
    const width=dateOnly?day:length===30?12*hour:3*hour
    const end=alignedEnd(anchor,width)
    return grid(end-length*day,end,width,72)
  }
  if(!dateOnly && span==='1m'){
    const end=alignedEnd(anchor,second)
    return grid(end-minute,end,second,60)
  }
  const width=Math.max(unit,interval)
  const end=alignedEnd(anchor,width)
  return grid(end-72*width,end,width,72)
}
export type Grid=ReturnType<typeof timeGrid>
export function binCounts(rows:Paper[],edges:number[]){
  const bins=new Array<number>(edges.length-1).fill(0)
  for(const {time} of rows){
    if(time<edges[0] || time>=edges[edges.length-1])continue
    let l=0,r=bins.length
    while(l+1<r){
      const m=(l+r)>>>1
      if(edges[m]<=time)l=m
      else r=m
    }
    bins[l]++
  }
  return bins
}
export function formatEdge(time:number,tick:number){
  return new Date(time).toISOString().slice(0,tick>=day && time%day===0?10:time%1000 || tick<second?23:19).replace('T',' ')
}
export function rangeLabel(a:number,b:number,tick:number){
  const from=formatEdge(a,tick)
  const end=formatEdge(b,tick)
  return from+' – '+(end.slice(0,10)===from.slice(0,10) && end.length>10?end.slice(11):end)+' UTC'
}
