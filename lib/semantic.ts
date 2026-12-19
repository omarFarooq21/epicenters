// WordPiece vocabulary followed by per-token scales and int8 Model2Vec weights.
import type {Source} from './signals'
export function readModel(buffer:ArrayBuffer){
  const [size,rows,dim]=new Uint32Array(buffer,0,3)
  if(rows!==29528 || dim!==256 || 12+size+rows*(4+dim)!==buffer.byteLength)throw Error('Invalid model')
  const ids=new Map<string,number>()
  const tokens=new TextDecoder().decode(new Uint8Array(buffer,12,size)).split('\n')
  for(let i=0;i<rows;i++)ids.set(tokens[i],i)
  const scales=new Float32Array(buffer,12+size,rows)
  const weights=new Int8Array(buffer,12+size+4*rows)

  function pieces(word:string){
    const exact=ids.get(word)
    if(exact!==undefined)return [exact]
    if(word.length>100)return []
    const result:number[]=[]
    let start=0
    while(start<word.length){
      let end=word.length
      while(end>start){
        const id=ids.get((start?'##':'')+word.slice(start,end))
        if(id!==undefined){result.push(id);break}
        end--
      }
      if(start===end)return []
      start=end
    }
    return result
  }

  return function encode(value:string){
    const v=new Float32Array(dim)
    const words=value.normalize('NFD').toLowerCase().replace(/\p{M}/gu,'')
      .match(/[\p{L}\p{N}]+|[^\s\p{L}\p{N}]/gu)||[]
    for(const word of words){
      for(const id of pieces(word)){
        const offset=id*dim,scale=scales[id]
        for(let i=0;i<dim;i++)v[i]+=weights[offset+i]*scale
      }
    }
    let norm=0
    for(const x of v)norm+=x*x
    if(norm){
      const size=Math.sqrt(norm)
      for(let i=0;i<dim;i++)v[i]/=size
    }
    return v
  }
}

export function similarity(a:Float32Array,b:Float32Array){
  let score=0
  for(let i=0;i<a.length;i++)score+=a[i]*b[i]
  return score
}

let model:Promise<ReturnType<typeof readModel>>|undefined
export function loadModel(){
  if(!model){
    model=fetch('./potion8-v1.bin',{signal:AbortSignal.timeout(45000)})
      .then(async r=>{
        if(!r.ok)throw Error('Model unavailable')
        return readModel(await r.arrayBuffer())
      }).catch(e=>{model=undefined;throw e})
  }
  return model
}

type Encoder=ReturnType<typeof readModel>
const clean=(s:string)=>s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()

// Expand phrases in place, keeping extra terms such as "channel estimation".
// Only add reviewed equivalents. Neighboring concepts are suggestions, not aliases.
const families=[
  ['multiple antenna','multiple antennas','mimo','multiple input multiple output','multi antenna','multiantenna'],
  ['large language model','large language models','llm','llms'],
  ['machine learning','ml'],['artificial intelligence','ai'],
  ['natural language processing','nlp'],['brain computer interface','bci'],
  ['graph neural network','gnn'],['convolutional neural network','cnn'],
  ['unmanned aerial vehicle','uav'],['simultaneous localization and mapping','slam'],
  ['retrieval augmented generation','rag'],['reinforcement learning','rl'],
  ['orthogonal frequency division multiplexing','ofdm'],
  ['radio frequency identification','rfid']
]
export function searchTerms(input:string){
  const q=clean(input)
  if(!q)return []
  const terms=new Set([q])
  for(const family of families){
    const phrase=family.find(p=>(' '+q+' ').includes(' '+p+' '))
    if(!phrase)continue
    for(const alias of family){
      const expanded=(' '+q+' ').replace(' '+phrase+' ',' '+alias+' ').trim()
      if(expanded.length<=180)terms.add(expanded)
    }
  }
  return [...terms].slice(0,7)
}

const wireless=/\b(?:multiantennas?|antennas?|wireless|beamform\w*|channel\w*|ofdm|precod\w*|massive mimo|mimo radar|5g|6g|radio|wifi|wi fi|spatial multiplexing|telecom\w*|communications?)\b/
const keyFor=(s:Source)=>{
  const doi=s.url?.match(/^https?:\/\/(?:dx\.)?doi\.org\/(.+)/i)?.[1]
  if(doi){
    try{return 'doi:'+decodeURIComponent(doi).toLowerCase()}catch{return 'doi:'+doi.toLowerCase()}
  }
  if(s.kind==='Article'&&s.url){
    try{return new URL(s.url).hostname.replace(/^www\./,'')+'/'+clean(s.title)}catch{}
  }
  const url=s.url?.replace(/^https?:\/\/(?:www\.)?/i,'').replace(/\/$/,'')
  return url?.startsWith('github.com/')?url.toLowerCase():url
}

export function searchIndex(rows:Source[],encode?:Encoder,vectorLimit=Infinity){
  function prepare(row:Source,i:number){
    const text=clean([row.title,row.detail,...row.orgs,row.context].join(' '))
    const content=row.title+(row.kind==='Repository'?' '+row.context:'')
    return {row,text,subject:clean(content),vector:i<vectorLimit?encode?.(content):undefined}
  }
  const index=rows.map(prepare)
  return function search(input:string,limit=120,extra:Source[]=[]){
    const terms=searchTerms(input)
    if(!terms.length)return []
    const queries=terms.map(query=>({query,words:query.split(' ')}))
    const vector=encode?.(input)
    const antenna=terms[0].includes('antenna')&&terms.some(q=>q.split(' ').includes('mimo'))
    const mimo=terms[0]==='mimo'
    const hits=new Map<string|Source,{row:Source,rank:number}>()
    for(const {row,text,subject,vector:v} of [...extra.map(prepare),...index]){
      const padded=' '+text+' '
      if(antenna&&!wireless.test(subject)&&
        !(/\bmimo\b|multiple input multiple output/.test(subject)&&wireless.test(text)))continue
      const cosine=vector&&v?similarity(vector,v):0
      let rank=-1
      for(const [i,{query,words}] of queries.entries()){
        const match=(t:string)=>t.length<=3||t==='mimo'?padded.includes(' '+t+' '):text.includes(t)
        const exact=words.some(t=>t.length<=3||t==='mimo')?padded.includes(' '+query+' '):text.includes(query)
        const overlap=words.filter(match).length/words.length
        if(exact||overlap===1||(!i&&cosine>=.47)){
          rank=Math.max(rank,(exact?1:0)+0.4*overlap+cosine-(i ? .12 : 0))
        }
      }
      if(rank<0)continue
      // An acronym alone is ambiguous. Favor evidence of its engineering meaning.
      if(mimo&&(wireless.test(text)||text.includes('multiple input multiple output')))rank+=1
      const key=keyFor(row)||row
      if((hits.get(key)?.rank??-1)<rank)hits.set(key,{row,rank})
    }
    return [...hits.values()].sort((a,b)=>b.rank-a.rank||b.row.date.localeCompare(a.row.date))
      .slice(0,limit).map(r=>r.row)
  }
}
