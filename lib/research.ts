export type Place=[string,string,number,number]
export type Directory={
  locations:Place[],usa:Record<string,number>,institutions:Record<string,number>,ror:Record<string,number>,
  cities:Record<string,Record<string,number>>
}
export type Paper={
  issns?:string[], sourceId?:string,
  discovered?:number, updated?:number, registered?:number,
  doi:string, title:string, time:number, published:string, journal:string,
  affiliation:string, author:string, place:Place, match:string, kind?:string, publisher?:string, authors?:string
}
type Affiliation={name?:string,id?:{id?:string}[],place?:string[]}
type Author={family?:string,given?:string,name?:string,affiliation?:Affiliation[]}
type DatePart={'date-parts'?:number[][]}
export type RecordData={
  ISSN?:string[],
  deposited?:{timestamp?:number},
  type?:string,publisher?:string,DOI?:string, title?:string[], 'container-title'?:string[], author?:Author[],created?:{timestamp?:number},
  'published-online'?:DatePart,published?:DatePart
}
const regionCodes:Record<string,string>={
  'North America':'US CA MX CR CU JM TT BS BB HT DO GT NI HN SV PA BZ PR GD GL MQ GP KY BM VI DM LC VC AW CW AG KN',
  'South America':'BR AR CL PE CO EC BO UY GY SR GF PY VE FK',
  'Europe':'AL AD AT BY BE BA BG HR CY CZ DK EE FO FI FR DE GI GR HU IS IE IT LV LI LT LU MT MD MC ME NL MK NO PL PT RO RU SM RS SK SI ES SE CH UA GB VA XK IM JE GG AX',
  'Oceania':'AU NZ NC PG FJ GU PW FM WS TO PF VU SB KI AS NR MH',
  'Africa':'AO DZ BF BI BJ BW CF CD CG CM CI CV DJ EG ER ET EH GA GH GM GN GQ GW KE KM LR LY LS MA ML MG MR MU MW MZ NA NE NG RE RW SC SD SL SN SO SS ST SZ TD TG TN TZ UG ZA ZM ZW YT',
  'Asia':'AF AM AZ BH BD BT BN KH CN GE HK IN ID IR IQ IL JP JO KZ KW KG LA LB MO MY MV MN MM NP KP OM PK PS PH QA SA SG KR LK SY TW TJ TH TL TR TM AE UZ VN YE'
}
export const regions=Object.keys(regionCodes)
const byCountry=new Map<string,string>()
const names=new Intl.DisplayNames(['en'],{type:'region'})
const countryNames=new Map<string,string>()
export const country=(cc:string)=>{
  if(!countryNames.has(cc))countryNames.set(cc,names.of(cc)||cc)
  return countryNames.get(cc)!
}
export const norm=(s:string)=>s.toLowerCase().normalize('NFKD').replace(/\p{M}/gu,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim()
const aliases:Record<string,string>={usa:'US','u s a':'US','united states of america':'US','u s':'US',us:'US',gb:'GB',uk:'GB','u k':'GB',england:'GB',scotland:'GB',wales:'GB','northern ireland':'GB',korea:'KR','republic of korea':'KR','people s republic of china':'CN','pr china':'CN','p r china':'CN',turkey:'TR',vietnam:'VN',brasil:'BR',deutschland:'DE',españa:'ES',espana:'ES',italia:'IT',russia:'RU',iran:'IR',uae:'AE',taiwan:'TW'}
for(const [area,codes] of Object.entries(regionCodes)){
  for(const cc of codes.split(' ')){byCountry.set(cc,area);aliases[norm(country(cc))]=cc}
}
export const region=(place:Place)=>byCountry.get(place[1])||'Other'
const keys=new WeakMap<Place,string>()
export function cityKey(p:Place){
  let key=keys.get(p)
  if(!key){
    key=[p[0],p[1],p[2].toFixed(1),p[3].toFixed(1)].join(':')
    keys.set(p,key)
  }
  return key
}
const clean=(s:string)=>s.replace(/<[^>]+>/g,'').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&#39;|&apos;/g,"'").replace(/\s+/g,' ').trim()
const states='al ak az ar ca co ct de fl ga hi id il in ia ks ky la me md ma mi mn ms mo mt ne nv nh nj nm ny nc nd oh ok or pa ri sc sd tn tx ut vt va wa wv wi wy dc'.split(' ')
const stateNames='alabama|alaska|arizona|arkansas|california|colorado|connecticut|delaware|florida|georgia|hawaii|idaho|illinois|indiana|iowa|kansas|kentucky|louisiana|maine|maryland|massachusetts|michigan|minnesota|mississippi|missouri|montana|nebraska|nevada|new hampshire|new jersey|new mexico|new york|north carolina|north dakota|ohio|oklahoma|oregon|pennsylvania|rhode island|south carolina|south dakota|tennessee|texas|utah|vermont|virginia|washington|west virginia|wisconsin|wyoming|district of columbia'.split('|')
function resolve(a:Affiliation,d:Directory){
  const ror=a.id?.map(x=>x.id?.split('/').pop()).find(id=>id&&Number.isInteger(d.ror[id]))
  if(ror)return {place:d.locations[d.ror[ror]],match:'Research Organization Registry ID'}
  const parts=[...(a.name?[a.name]:[]),...(Array.isArray(a.place)?a.place:[])].join(', ').split(/[,;|\n]/).map(s=>norm(s).replace(/^\d+ | \d+$/g,'')).filter(Boolean)
  const code=parts.slice(-3).reverse().map(v=>aliases[v]).find(v=>typeof v==='string')
  if(code==='US'){
    for(let i=parts.length-1;i>0;i--){
      const suffix=parts[i].replace(/ \d+.*$/,'')
      const state=states.includes(suffix)?suffix:states[stateNames.indexOf(suffix)]
      if(!state)continue
      const idx=d.usa[parts[i-1]+' '+state]
      if(Number.isInteger(idx))return {place:d.locations[idx],match:'US city and state in affiliation'}
    }
  }
  // Prefer an explicitly supplied city and country over the headquarters of a multi-site university.
  for(const part of [...parts].reverse()){
    if(code==='US'&&(states.includes(part)||stateNames.includes(part)||part==='usa'))continue
    const candidates=d.cities[part]
    if(code&&Number.isInteger(candidates?.[code]))return {place:d.locations[candidates[code]],match:'City and country in affiliation'}
  }
  for(const part of parts){
    const idx=d.institutions[part]
    if(Number.isInteger(idx)&&(!code||d.locations[idx][1]===code))return {place:d.locations[idx],match:'OpenAlex institution name'}
  }
  if(code==='US'&&parts.includes('new york')&&Number.isInteger(d.usa['new york ny'])){
    return {place:d.locations[d.usa['new york ny']],match:'City and country in affiliation'}
  }
}
function iso(v:DatePart|undefined){
  return v?.['date-parts']?.[0]?.map(t=>String(t).padStart(2,'0')).join('-')||''
}
export function normalize(item:RecordData,d:Directory):Paper|null{
  const time=item.created?.timestamp
  const title=clean(item.title?.[0]||'')
  if(!title||!time||!item.DOI||!/^10\.\d{4,9}\//.test(item.DOI)||!Array.isArray(item.author))return null
  for(const author of item.author){
    for(const a of author.affiliation||[]){
      const location=resolve(a,d)
      if(!location)continue
      const kind=item.type==='proceedings-article'?'Conference paper':item.type==='posted-content'?'Posted content':'Journal article'
      const updated=item.deposited?.timestamp
      return {title,doi:item.DOI,time,kind,issns:item.ISSN?.filter(i=>typeof i==='string'),updated:Number.isSafeInteger(updated)?updated:undefined,publisher:clean(item.publisher||''),
        authors:item.author.map(a=>clean(a.name||[a.given,a.family].filter(Boolean).join(' '))).filter(Boolean).join(', '),
        journal:clean(item['container-title']?.[0]||item.publisher||kind),
        published:iso(item['published-online'])||iso(item.published),
        author:clean(author.name||[author.given,author.family].filter(Boolean).join(' ')),
        affiliation:clean(a.name||a.place?.join(', ')||'Registered organization'),...location}
    }
  }
  return null
}
export function dataUrl(from:number,until:number,cursor='*',size=1000){
  const stamp=(n:number)=>new Date(n).toISOString().slice(0,19)
  const filter='type:journal-article,type:proceedings-article,type:posted-content,has-affiliation:true,from-created-date:'+stamp(from)+',until-created-date:'+stamp(until)
  return 'https://api.crossref.org/works?sort=created&order=desc&filter='+filter+'&select=title,author,created,deposited,DOI,ISSN,container-title,published,published-online,type,publisher&rows='+size+'&cursor='+encodeURIComponent(cursor)
}
export function mergeLists(before:Paper[],fresh:Paper[]){
  const seen=new Map<string,Paper>()
  for(const item of before)seen.set(item.doi.toLowerCase(),item)
  for(const item of fresh)seen.set(item.doi.toLowerCase(),item)
  return Array.from(seen.values()).sort((a,b)=>b.time-a.time)
}

const searchIndex=new WeakMap<Paper,string>()
export function searchable(p:Paper){
 let text=searchIndex.get(p)
 if(text===undefined){
   text=norm([p.title,p.doi,p.journal,p.author,p.authors,p.affiliation,p.publisher,p.place[0],p.place[1],country(p.place[1])].join(' '))
   searchIndex.set(p,text)
 }
 return text
}
export function searchPredicate(q:string,exclude:string){
 const included=norm(q).split(' ').filter(Boolean)
 const excluded=exclude.split(',').map(norm).filter(Boolean)
 return (p:Paper)=>{
   if(!included.length&&!excluded.length)return true
   const text=searchable(p)
   return included.every(w=>text.includes(w))&&!excluded.some(w=>text.includes(w))
 }
}
