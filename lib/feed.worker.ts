import {dataUrl,normalize,mergeLists,type Directory,type Paper,type RecordData} from './research'
import {HOUR} from './analytics'
import {syncStart,type RequestMessage,type Update} from './archive'

const send=(event:Update)=>self.postMessage(event)
let root='',staticSite=false,db:IDBDatabase|undefined,directory:Directory|undefined
let last=0,latestRecord=0,oldest=0,working=false
let request=new AbortController()
const assets=(filename:string)=>new URL(filename,root).href
type Data={message:{items:RecordData[],'next-cursor'?:string,'total-results':number}}

async function read<T>(url:string,signal:AbortSignal){
 const response=await fetch(url,{signal:AbortSignal.any([signal,AbortSignal.timeout(32000)])})
 if(!response.ok)throw Error('Feed unavailable')
 return response.json() as Promise<T>
}
async function asset<T>(name:string,signal:AbortSignal){
 if(typeof DecompressionStream!=='undefined'){
   try{
     const r=await fetch(assets(name+'.gzip.bin'),{signal:AbortSignal.any([signal,AbortSignal.timeout(18000)])})
     if(r.ok&&r.body)return await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).json() as T
   }catch{signal.throwIfAborted()}
 }
 return read<T>(assets(name+'.json'),signal)
}
// An older tab may keep the pre-index database open. Keep the feed usable
// during that upgrade, then restore recent rows and flush writes automatically.
const pending=new Map<string,Paper>()
const firstSeen=new Map<string,number>()
function rememberSightings(rows:Paper[]){
 for(const p of rows)if(p.discovered)firstSeen.set(p.doi.toLowerCase(),p.discovered)
}
async function stampObservations(rows:Paper[],history:boolean){
 const observed=Date.now()
 if(db&&history){
   try{
     const store=db.transaction('papers').objectStore('papers')
     const known=await Promise.all(rows.filter(p=>!firstSeen.has(p.doi.toLowerCase())).map(p=>result<Paper|undefined>(store.get(p.doi))))
     rememberSightings(known.filter((p):p is Paper=>!!p))
   }catch{localOnly()}
 }
 for(const p of rows){
   const key=p.doi.toLowerCase()
   p.discovered=firstSeen.get(key)??observed
   firstSeen.set(key,p.discovered)
 }
}
let upgrading=false
function database():Promise<IDBDatabase|undefined>{
 return new Promise((ok,fail)=>{
   const open=indexedDB.open('epicenters.archive',2)
   function defer(){
     upgrading=true
     send({type:'warning',notice:'Another tab is using the previous archive. Reload that tab to finish the upgrade.'})
     ok(undefined)
   }
   const timeout=setTimeout(defer,2500)
   open.onupgradeneeded=()=>{
     const store=open.result.objectStoreNames.contains('papers')?
       open.transaction!.objectStore('papers'):open.result.createObjectStore('papers',{keyPath:'doi'})
     if(!store.indexNames.contains('time'))store.createIndex('time','time')
     open.result.createObjectStore('meta')
   }
   open.onblocked=()=>{clearTimeout(timeout);defer()}
   open.onsuccess=()=>{
     clearTimeout(timeout)
     open.result.onversionchange=()=>open.result.close()
     if(upgrading)void resume(open.result)
     else ok(open.result)
   }
   open.onerror=()=>{
     clearTimeout(timeout)
     if(upgrading){upgrading=false;pending.clear();localOnly()}
     else fail(open.error)
   }
 })
}
function result<T>(r:IDBRequest<T>):Promise<T>{
 return new Promise((ok,fail)=>{
   r.onsuccess=()=>ok(r.result)
   r.onerror=()=>fail(r.error)
 })
}
function localOnly(){
 db?.close()
 db=undefined
 send({type:'warning',notice:'Device storage unavailable. New papers will stay in this tab only.'})
}
async function remember(rows:Paper[],key?:string,value?:number){
 if(!db){
   if(upgrading)for(const p of rows)pending.set(p.doi,p)
   return
 }
 try{
   const conn=db
   await new Promise<void>((ok,fail)=>{
     const tx=conn.transaction(['papers','meta'],'readwrite')
     tx.oncomplete=()=>ok()
     tx.onabort=()=>fail(tx.error)
     const store=tx.objectStore('papers')
     for(const p of rows)store.put(p)
     if(key)tx.objectStore('meta').put(value,key)
   })
 }catch{localOnly()}
}
const byTime=()=>db!.transaction('papers').objectStore('papers').index('time')
async function recentRows(){
 const cursor=await result(byTime().openKeyCursor(null,'prev'))
 if(!cursor)return {rows:[] as Paper[],older:0}
 const since=Number(cursor.key)-24*HOUR
 const [recent,prev]=await Promise.all([
   result(byTime().getAll(IDBKeyRange.lowerBound(since))),
   result(byTime().openKeyCursor(IDBKeyRange.upperBound(since,true),'prev'))
 ])
 return {rows:recent.reverse() as Paper[],older:Number(prev?.key)||0}
}
async function resume(conn:IDBDatabase){
 upgrading=false
 db=conn
 try{
   await remember(Array.from(pending.values()),last?'last':undefined,last)
   pending.clear()
   if(!db)return
   const {rows,older}=await recentRows()
   latestRecord=Math.max(latestRecord,rows[0]?.time||0)
   oldest=rows.at(-1)?.time||oldest
   rememberSightings(rows)
   send({type:'restored',rows,older})
 }catch{localOnly()}
}
async function init(config:Extract<RequestMessage,{type:'init'}>){
 root=config.root
 staticSite=config.staticSite
 let rows:Paper[]=[],older=0,seeded=false
 try{
   db=await database()
   if(db){
     const meta=db.transaction('meta').objectStore('meta')
     const [stamp,seed,recent]=await Promise.all([
       result(meta.get('last')),result(meta.get('seed')),recentRows()
     ])
     rows=recent.rows
     older=recent.older
     if(rows.length){
       last=Number(stamp??config.last)||0
       seeded=Boolean(seed)
     }
   }
 }catch{localOnly()}
 // Seed empty devices once. The structured archive serves subsequent opens.
 if(!seeded){
   const seed=await asset<Paper[]>('snapshot',request.signal).catch(()=>[])
   if(seed.length){
     const known=new Set(rows.map(p=>p.doi.toLowerCase()))
     const missing=seed.filter(p=>(!older||p.time>older)&&!known.has(p.doi.toLowerCase()))
     rows=rows.length?mergeLists(missing,rows):seed
     void remember(missing,'seed',seed[0].time)
   }
 }
 latestRecord=Math.max(latestRecord,rows[0]?.time||0)
 oldest=rows.at(-1)?.time||0
 rememberSightings(rows)
 send({type:'ready',rows,last,older})
}
async function expand(){
 try{
   const rows:Paper[]=db&&oldest?await result(byTime().getAll(IDBKeyRange.upperBound(oldest,true))):[]
   rememberSightings(rows)
   send({type:'past',rows:rows.reverse()})
 }catch{
   send({type:'warning',notice:'Could not read earlier records from this device.'})
   send({type:'past',rows:[]})
 }
}
async function page(start:number,end:number,cursor:string,signal:AbortSignal){
 if(!staticSite){
   const params=new URLSearchParams({from:String(start),until:String(end),cursor})
   try{return await read<Data>(assets('api/papers?'+params),signal)}
   catch{signal.throwIfAborted()}
 }
 return read<Data>(dataUrl(start,end,cursor),signal)
}
async function load(from?:number,until?:number){
 if(working)return
 working=true
 request=new AbortController()
 const signal=request.signal,history=from!==undefined,now=Date.now(),end=until??now
 const start=from??syncStart(now,last,latestRecord)
 let newestReceived=latestRecord
 let count=0,matches=0,cursor='*',prior='',notice='',failed=false
 try{
   do{
     signal.throwIfAborted()
     const data=await page(start,end,cursor,signal)
     const raw=data?.message?.items
     if(!Array.isArray(raw))throw Error('Unavailable')
     if(!raw.length)break
     const signature=raw[0]?.DOI+'|'+raw.at(-1)?.DOI+'|'+raw.length
     if(signature===prior)throw Error('Repeated page')
     prior=signature
     // Do not download the directory on cache hits, empty responses or outages.
     directory??=await asset<Directory>('places',signal)
     const rows:Paper[]=[]
     for(const entry of raw){
       try{
         const time=entry.created?.timestamp
         if(time&&time<=end)newestReceived=Math.max(newestReceived,time)
         const p=normalize(entry,directory)
         if(p&&p.time>=start&&p.time<=end)rows.push(p)
       }catch{/* Skip a malformed source record. */}
     }
     await stampObservations(rows,history)
     count+=raw.length
     matches+=rows.length
     signal.throwIfAborted()
     send({type:'page',rows,progress:{scanned:count,total:data.message['total-results'],matched:matches,history}})
     await remember(rows)
     cursor=data.message['next-cursor']||''
     if(raw.length<1000||count>=data.message['total-results']||!cursor)break
     await new Promise(resolve=>setTimeout(resolve,650))
   }while(true)
   signal.throwIfAborted()
   if(!history){
     latestRecord=newestReceived
     last=now
     await remember([],'last',last)
   }else notice=matches.toLocaleString('en-US')+' mapped records retrieved for the requested period.'
 }catch{
   failed=true
   notice=signal.aborted?'Loading stopped. Retrieved records were kept.':'Could not finish the Crossref update. Showing available records.'
 }finally{
   working=false
   send({type:'done',last,history,failed,notice})
 }
}
self.onmessage=(event:MessageEvent<RequestMessage>)=>{
 const job=event.data
 switch(job.type){
   case 'init':void init(job);break
   case 'expand':void expand();break
   case 'load':void load(job.from,job.until);break
   case 'stop':request.abort();break
 }
}
