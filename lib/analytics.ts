import type {Paper} from './research'
export const HOUR=3600000,DAY=24*HOUR, BARS=72
export const defaultInterval=300000
// Separate the polling cadence from the initial one-day display.
export const overviewTick=DAY/BARS
export const intervalSets=[
 {label:'Milliseconds',factor:1,items:[1,5,10,50,100,250,500]},
 {label:'Seconds',factor:1000,items:[1,5,10,15,30]},
 {label:'Minutes',factor:60000,items:[1,3,5,10,15,30,45]},
 {label:'Hours',factor:HOUR,items:[1,2,3,4,6,8,12]},
 {label:'Days',factor:DAY,items:[1,3,7,14,30]}
]
export function duration(ms:number){
 if(!ms)return 'Manual'
 for(const [unit,abbr] of [[DAY,'D'],[HOUR,'h'],[60000,'m'],[1000,'s'],[1,'ms']] as const)
   if(ms%unit===0)return ms/unit+abbr
 return ms+'ms'
}
export function clock(t:number,fine=false){
 return new Date(t).toISOString().slice(11,fine?23:19)
}
export function axisLabel(t:number,tick:number){
 const stamp=new Date(t).toISOString()
 if(tick>=DAY)return stamp.slice(0,10)
 if(tick>=HOUR)return stamp.slice(5,10)+' '+stamp.slice(11,16)
 if(tick>=60000)return stamp.slice(11,16)
 if(tick>=1000)return stamp.slice(11,19)
 return stamp.slice(11,23)
}
// Each bar is a half-open interval. A record exactly on an edge belongs to the newer bar.
export function windowFor(anchor:number,tick:number,count=BARS){
 const end=(Math.floor(anchor/tick)+1)*tick
 return {start:end-count*tick,end}
}
export function histogram(rows:Paper[],start:number,tick:number,count=BARS){
 const bars=new Array<number>(count).fill(0)
 for(const p of rows){
   const index=Math.floor((p.time-start)/tick)
   if(index>=0&&index<count)bars[index]++
 }
 return bars
}
export const fields=[
 ['Quantum science',/\b(quantum|qubits?|spintronics|entanglement|bosonic|rydberg)\b/i],
 ['Photonics & optical computing',/\b(photonic\w*|optical interconnect\w*|optical computing|integrated optics)\b/i],
 ['Emerging materials',/\b(altermagnet\w*|metamaterial\w*|superconduct\w*|perovskite\w*|solid.state batter\w*)\b/i],
 ['Space & aerospace',/\b(spacecraft|in.orbit|space.based|orbital mechanics|lunar|astronaut\w*|satellite\w*)\b/i],
 ['Neurotechnology',/\b(neuromorphic|brain.computer interface\w*|organoid computing|bioelectronics|spiking neural)\b/i],
 ['AI & machine learning',/\b(ai|artificial intelligence|machine learning|deep learning|deep neural|neural networks?|transformers?|reinforcement learning|llms?|large language models?|computer vision|generative models?|chatgpt|convolutional|natural language processing|federated learning|generative adversarial|diffusion model|multi.?agent)\b/i],
 ['Computing & robotics',/\b(computing|computer|software|algorithm|computational|programming|digital|cybersecurity|robot\w*|data science|informatics|blockchain|internet of things|autonomous|computer science)\b/i],
 ['Medicine & health',/\b(patients?|care|clin\w+|health\w*|medic\w+|surgery|surgical|cancer|disease|diagnosis|therapy|treatment|drug|heart|oncolog\w+|infec\w+|diabetes|disorder\w*|psychiatr\w*|dental|hospital|epidemiol\w+|cognitive|psycholog\w+)\b/i],
 ['Biology & life sciences',/\b(gene\w*|proteins?|species|biolog\w*|cell\w*|plant\w*|genom\w*|brain|neuro\w*|dna|rna|viral|microbi\w*|bacter\w*|enzyme\w*|evolutionary|seed\w*|animal\w*|immun\w+)\b/i],
 ['Physics & mathematics',/\b(math\w*|physics|physical review|astroph\w*|astronom\w*|quantum|cosmol\w*|galax\w*|equations?|algebra\w*|photon\w*|theorem\w*|topolog\w*|optics|gravit\w*|particles?|probability)\b/i],
 ['Chemistry & materials',/\b(chem\w+|materia\w+|polym\w*|cataly\w*|molecular|organic|crystal\w*|electrochemical|nano\w+|synthesis|semiconductor\w*|alloy\w*|carbon|oxide\w*)\b/i],
 ['Earth & environment',/\b(earth|environ\w+|climate|soil|water|agricultur\w*|ocean\w*|marine|ecolog\w*|geol\w*|temperature|forest\w*|flood\w*|sustainab\w+|atmospher\w*|crop\w*|pollut\w*)\b/i],
 ['Engineering & energy',/\b(engineer\w*|energ\w+|solar|power|batter\w+|control systems|manufactur\w+|electric\w*|mechanic\w+|automati\w+|transport\w*|grid|construction|sensor\w*|ieee|vehicle\w*)\b/i],
 ['Society & humanities',/\b(soci\w+|policy|education\w*|economic\w*|finance|marketing|politic\w*|law|history|management|literature|business|cultur\w*|students?|school\w*|language|philosoph\w*|community|public administration)\b/i]
] as const
export const topics=fields.map(f=>String(f[0])).concat('Other')
const categories=new WeakMap<Paper,string>()
export function topic(p:Paper){
 const old=categories.get(p)
 if(old)return old
 const label=fields.find(([,re])=>re.test(p.title))?.[0]||fields.find(([,re])=>re.test(p.journal))?.[0]||'Other'
 categories.set(p,label)
 return label
}
export type Filters={
 area:string,journal:string,country:string,city:string,kind:string,topics:string[],institution:string,author:string,
 publisher:string,exclude:string,from:string,to:string,match:string,onlySaved:boolean
}
export const empty:Filters={area:'',journal:'',country:'',city:'',kind:'',topics:[],institution:'',author:'',publisher:'',exclude:'',from:'',to:'',match:'',onlySaved:false}
export function toCSV(list:Paper[]){
 const cell=(x:string|number)=>{
   let s=String(x)
   if(typeof x==='string'&&/^[\s]*[=+@-]/.test(s))s="'"+s
   return '"'+s.replace(/"/g,'""')+'"'
 }
 const stamp=(n?:number)=>n===undefined?'':new Date(n).toISOString()
 const headers=['DOI','Title','Registered UTC','Published','First seen on device UTC','Last metadata deposit UTC','Type','Source','Publisher','Estimated topic','Mapped author','Affiliation','City','Country code','Latitude','Longitude','Location match']
 return '\ufeff'+[headers,...list.map(p=>[p.doi,p.title,stamp(p.registered??p.time),p.published,stamp(p.discovered),stamp(p.updated),p.kind||'Journal article',p.journal,p.publisher||'',topic(p),p.author,p.affiliation,...p.place,p.match])].map(row=>row.map(cell).join(',')).join('\r\n')
}
