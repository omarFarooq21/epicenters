import type {Source} from './signals'

// Only broad editorial categories can be saved. Both the query and a returned
// paper must support the category. Never infer a diagnosis or a personal trait.
const rules=[
  ['Robotics',/\b(robot\w*|embodied ai|autonomous vehicles?|humanoids?|sim to real|locomotion|warehouse automation|drones?|uavs?|unmanned aerial vehicles?)\b/],
  ['Wireless & networks',/\b(antennas?|multiantennas?|beamforming|wireless|telecom\w*|ofdm|5g|6g|wifi|wi fi|mimo channels?|massive mimo|radio frequenc\w*)\b/],
  ['Startups',/\b(startups?|founders?|saas|venture capital|product market fit|entrepreneurship)\b/],
  ['Technology & society',/\b(privacy|surveillance|disinformation|technology policy|digital rights|algorithmic bias|copyright|antitrust|automation)\b/],
  ['AI & ML',/\b(ai|ml|llms?|language models?|machine learning|deep learning|reinforcement learning|artificial intelligence|neural net\w*|diffusion models?|natural language processing|nlp|computer vision|retrieval augmented generation|transformer models?|generative models?|gpt|openai|deepmind|hugging face)\b/],
  ['Physics & optics',/\b(quantum|photonics?|lasers?|optics|optical|particle physics|superconduct\w*|metamaterials?)\b/],
  ['Energy & climate',/\b(renewable\w*|photovoltaic\w*|solar|perovskites?|batter\w*|nuclear fusion|climate|carbon capture|wind power|energy storage)\b/],
  ['Life sciences',/\b(biomechanic\w*|anatom\w*|gait|prosthe\w*|kinematic\w*|biolog\w*|genom\w*|bioengineering|bioinformatics|neuroscience|proteins?|bioelectronics)\b/],
  ['Computing',/\b(software|compilers?|semiconductors?|hardware|databases?|computing|algorithms?|programming|digital twins?|distributed systems?|operating systems?)\b/],
  ['Space',/\b(spacecraft|satellites?|space exploration|astronom\w*|astrophysics|in orbit)\b/]
] as const
export type Category=typeof rules[number][0]
export type Interests=Partial<Record<Category,{score:number,day:number}>>
export const today=()=>Math.floor(Date.now()/86400000)

export function inferCategory(query:string,papers:{title:string,topic?:{name:string}}[]){
  if(!papers.length||query.length>180||/[@:/]/.test(query))return
  const clean=(s:string)=>s.toLowerCase().replace(/[-_]/g,' ')
  const q=clean(query)
  return rules.find(([,pattern])=>pattern.test(q)&&papers.slice(0,8).some(p=>
    pattern.test(clean(p.title+' '+(p.topic?.name||'')))))?.[0]
}

export function readInterests(value:unknown,day=today()):Interests{
  const valid:Interests={}
  if(!value||typeof value!=='object')return valid
  for(const [name] of rules){
    const row=(value as Interests)[name]
    if(row&&Number.isInteger(row.day)&&row.day<=day&&day-row.day<30&&Number.isFinite(row.score)&&row.score>0&&row.score<=5){
      valid[name]={score:row.score,day:row.day}
    }
  }
  return valid
}

function weight(profile:Interests,category:Category,day:number){
  const row=profile[category]
  return row&&day-row.day<30&&day>=row.day?row.score*2**((row.day-day)/7):0
}
export function learn(profile:Interests,category:Category,day=today()):Interests{
  return {...readInterests(profile,day),[category]:{score:Math.min(5,1+weight(profile,category,day)),day}}
}
export function favorites(profile:Interests,day=today()){
  return rules.map(([c])=>c).filter(c=>weight(profile,c,day)>0)
    .sort((a,b)=>weight(profile,b,day)-weight(profile,a,day))
}
export function blogAffinity(profile:Interests,article:{title:string,topic?:string},day=today()){
  let best=0
  for(const [name,pattern] of rules){
    if(!profile[name])continue
    if(article.topic===name||pattern.test(article.title.toLowerCase().replace(/[-_]/g,' '))){
      best=Math.max(best,weight(profile,name,day))
    }
  }
  return best
}

// Search links have no Rising score and never enter the 24-hour ranking.
export function readingPicks(profile:Interests,matched:Source[],edition:Source[],exclude:Set<string>,day=today()){
  const byURL=new Map<string,{row:Source,score:number}>()
  if(!favorites(profile,day).length)return []
  for(const row of [...matched,...edition]){
    if(row.kind!=='Article'||byURL.has(row.url)||exclude.has(row.url))continue
    let url:URL
    try{url=new URL(row.url)}catch{continue}
    if(!['https:','http:'].includes(url.protocol)||url.username||url.password)continue
    const score=matched.includes(row)?6:blogAffinity(profile,{title:row.title},day)
    if(score>0)byURL.set(row.url,{row,score})
  }
  return [...byURL.values()].sort((a,b)=>b.score-a.score||b.row.date.localeCompare(a.row.date))
    .slice(0,3).map(p=>p.row)
}
