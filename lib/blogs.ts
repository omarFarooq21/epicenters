import {cityKey, norm} from './research'
import {locations} from './publishers'
import {blogAffinity,type Interests} from './interests'
import {storagePrefix} from './browser'
import type {City} from '../app/World'

export type Entry = {
  title:string, url:string, domain:string, topic:string, points:number, comments:number
}
export type Article = Entry & {
  key:string, basis:string, label:string, published:number|null, publishedDay:string|null,
  seen:number|null, discussed:number|null, discussion:string|null, evidence:string[],
  activityTime:number, score:number, staleSince?:number, evidenceBased:boolean,
  change:null|{elapsed:number, dp:number, dc:number}
}
export type Publisher = Entry & {rank:number, count:number, id:string}
export type Snapshot = {generated:number, failed:string[], articles:Article[]}
export type Ranking = {generated:number, publishers:Publisher[]}
export type Votes = Record<string,{topic:string, vote:number}>

export function readVotes():Votes {
  try {
    const saved=JSON.parse(localStorage.getItem(storagePrefix+'reading.v1') || '{}')
    return Object.fromEntries(Object.entries(saved as Votes).filter(([,v])=>
      typeof v?.topic==='string' && (v.vote===1 || v.vote===-1)))
  } catch {return {}}
}

export function personalize(data:Article[], votes:Votes, onlyEvidence:boolean, now:number, profile:Interests={}) {
  const weights=new Map<string,number>()
  for(const {topic,vote} of Object.values(votes)) weights.set(topic,(weights.get(topic)||0)+vote)
  const score=(a:Article)=>{
    const vote=Math.max(-4,Math.min(4,weights.get(a.topic)||0))
    const lift=vote<0?0:Math.min(.08,.02*blogAffinity(profile,a,Math.floor(now/86400000)))
    return a.score*(1+.025*vote+lift)
  }
  const items=data.filter(a=>votes[a.key]?.vote!==-1 && (!onlyEvidence || a.evidenceBased) &&
    a.activityTime<=now && now-a.activityTime<86400000)
  // Reapply the publisher limit after dismissals and personalization.
  items.sort((a,b)=>Number(!!a.staleSince)-Number(!!b.staleSince) || score(b)-score(a))
  const counts=new Map<string,number>()
  const tiers:Article[][]=[[],[],[],[]]
  for(const a of items){
    const count=counts.get(a.domain)||0
    counts.set(a.domain,count+1)
    tiers[(a.staleSince?2:0)+(count>=2?1:0)].push(a)
  }
  return tiers.flat()
}

export function cityOf(domain:string) {
  const address=locations[domain]
  return address ? cityKey(address.place) : ''
}

export function matches(row:Entry,query:string,topic:string) {
  if(topic && row.topic!==topic)return false
  if(!query)return true
  const place=locations[row.domain]?.place
  return norm([row.title,row.domain,row.topic,place?.[0],place?.[1]].join(' ')).includes(norm(query))
}

export function groupCities(items:Entry[]) {
  const cities=new Map<string,City>()
  let mapped=0
  for(const row of items){
    const id=cityOf(row.domain)
    if(!id)continue
    const city=cities.get(id) || {id,place:locations[row.domain].place,papers:[],total:0}
    city.total=(city.total || 0)+1
    cities.set(id,city)
    mapped++
  }
  const groups=[...cities.values()].sort((a,b)=>(b.total || 0)-(a.total || 0))
  return {mapped,groups}
}

export function validEntry(row:Entry) {
  try {
    const url=new URL(row.url)
    return ['http:','https:'].includes(url.protocol) && !url.username && !url.password &&
      row.domain===url.hostname.replace(/^www\./,'') && typeof row.title==='string' &&
      typeof row.topic==='string' && Number.isFinite(row.points) && Number.isFinite(row.comments)
  } catch {return false}
}

export const timestamp=(value:number)=>new Date(value).toISOString().replace('T',' ').replace('.000Z','Z')
export const signed=(value:number)=>(value>0?'+':'')+value
export function elapsed(ms:number) {
  const fraction=ms%1000
  return Math.floor(ms/60000)+'m '+Math.floor(ms/1000)%60+'s'+(fraction?' '+fraction+'ms':'')
}
