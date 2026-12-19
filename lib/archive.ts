import type {Paper,Place} from './research'

export type Opening={anchor:number,rows:Paper[],cities:[Place,number][],bars:number[]}
export type Progress={scanned:number,total:number,matched:number,history:boolean}
export type RequestMessage=
 | {type:'init',root:string,staticSite:boolean,last:number}
 | {type:'load',from?:number,until?:number}
 | {type:'stop'|'expand'}
export type Update=
 | {type:'ready',rows:Paper[],older:number,last:number}
 | {type:'past',rows:Paper[]}
 | {type:'restored',rows:Paper[],older:number}
 | {type:'page',rows:Paper[],progress:Progress}
 | {type:'done',last:number,notice:string,failed:boolean,history:boolean}
 | {type:'warning',notice:string}

// Records are sorted newest first. Return the first index strictly older than time.
export function olderThan(rows:Paper[],time:number){
 let lo=0,hi=rows.length
 while(lo<hi){
   const mid=lo+Math.floor((hi-lo)/2)
   if(rows[mid].time>=time)lo=mid+1
   else hi=mid
 }
 return lo
}
const minute=60000
export function syncStart(now:number,lastSuccess:number,latestRecord:number){
 // Bound automatic catch-up to the live window. History can request any gap.
 // Crossref can be an hour or more behind the time of a successful check.
 const edge=lastSuccess&&latestRecord?Math.min(lastSuccess,latestRecord):latestRecord||lastSuccess
 return Math.max(now-360*minute,Math.min(edge,now)-10*minute)
}
export function delayUntilRefresh(now:number,last:number,rate:number){
 if(!rate)return null
 return Math.max(0,Math.min(rate,last+rate-now))
}

// Keep existing object identities when a poll repeats a DOI. That preserves the
// feed, marker layout and search cache on a refresh with no metadata changes.
export function reconcile(items:Paper[],changes:Paper[],index:Map<string,Paper>){
 const incoming=new Map<string,Paper>()
 const replaced=new Set<Paper>()
 for(const p of changes)incoming.set(p.doi.toLowerCase(),p)
 const fresh:Paper[]=[]
 for(const [key,p] of incoming){
   const old=index.get(key)
   if(old&&Object.keys(p).every(k=>k==='place'?
     p.place.every((v,i)=>old.place[i]===v):k==='issns'?old.issns?.join()===p.issns?.join():old[k as keyof Paper]===p[k as keyof Paper]))continue
   if(old)replaced.add(old)
   index.set(key,p)
   fresh.push(p)
 }
 if(!fresh.length)return items
 fresh.sort((a,b)=>b.time-a.time)
 if(!replaced.size&&(!items.length||fresh.at(-1)!.time>=items[0].time))return fresh.concat(items)
 if(!replaced.size&&items.at(-1)!.time>=fresh[0].time)return items.concat(fresh)
 const next:Paper[]=[]
 let i=0
 for(const old of items){
   if(replaced.has(old))continue
   while(i<fresh.length&&fresh[i].time>old.time)next.push(fresh[i++])
   next.push(old)
 }
 while(i<fresh.length)next.push(fresh[i++])
 return next
}

// The registration history picker works in inclusive UTC minutes.
export function registrationRange(latest:number,now=Date.now()){
 const through=Math.min(latest||now,now)
 const stamp=(n:number)=>new Date(n).toISOString().slice(0,16)
 return {through:stamp(through),from:stamp(through-360*minute)}
}
