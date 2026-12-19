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

export function searchIndex(rows:Source[],encode?:Encoder){
  const index=rows.map(row=>{
    const text=clean([row.title,row.detail,...row.orgs,row.context].join(' '))
    const content=row.title+(row.kind==='Repository'?' '+row.context:'')
    return {row,text,vector:encode?.(content)}
  })
  return function search(input:string,limit=120){
    const query=clean(input)
    if(!query)return []
    const terms=query.split(' ')
    const vector=encode?.(input)
    return index.map(({row,text,vector:v})=>{
      // Short terms such as AI and ML must be words, not fragments of "brain".
      const padded=' '+text+' '
      const match=(term:string)=>term.length<=3?padded.includes(' '+term+' '):text.includes(term)
      const exact=terms.some(t=>t.length<=3)?padded.includes(' '+query+' '):text.includes(query)
      const overlap=terms.filter(match).length/terms.length
      const cosine=vector && v?similarity(vector,v):0
      const rank=(exact?1:0)+0.4*overlap+cosine
      return {row,rank,relevant:exact || overlap===1 || cosine>=.47}
    }).filter(r=>r.relevant).sort((a,b)=>b.rank-a.rank || b.row.date.localeCompare(a.row.date))
      .slice(0,limit).map(r=>r.row)
  }
}
