import catalog from './journals.json' with {type:'json'}
export const selection=catalog
export type Journal=typeof selection.journals[number]
export const journals=selection.journals.map(j=>j.name)
const normal=(s:string)=>s.toLowerCase().replace(/&amp;|&/g,' and ').replace(/^the\s+/,'').replace(/[^\p{L}\p{N}]/gu,'')
const bySerial=new Map(selection.journals.flatMap(j=>j.issns.map(id=>[id.replace('-',''),j.name] as const)))
export function journalMatches(q:string,field=''){
  const term=normal(q.trim()).replace(/^biomechanics$/,'biomechanic')
  return selection.journals.filter(j=>(!field||String(j.field)===field)&&(!q.trim()||!!term&&(
    normal(j.name).includes(term)||j.issns.some(i=>normal(i).includes(term))||j.id.toLowerCase()===term
  )))
}
const allow=new Map(journals.map(name=>[normal(name),name]))
for(const [v,target] of [
  ['Proceedings of the National Academy of Sciences of the United States of America','Proceedings of the National Academy of Sciences'],
  ['PNAS','Proceedings of the National Academy of Sciences'],['BMJ (Clinical research ed.)','BMJ'],
  ['Lancet (London, England)','The Lancet'],['Science (New York, N.Y.)','Science'],
  ['Angewandte Chemie (International ed. in English)','Angewandte Chemie International Edition'],
  ['Circulation: Journal of the American Heart Association','Circulation'],
  ['Journal of Clinical Oncology: Official Journal of the American Society of Clinical Oncology','Journal of Clinical Oncology']
])allow.set(normal(v),target)
export function selectedVenue(name?:string,issns?:string[]){
  const serials=issns?.map(v=>v.trim().toUpperCase().replace('-','')).filter(v=>/^\d{7}[0-9X]$/.test(v))
  if(serials?.length)return serials.map(i=>bySerial.get(i)).find(Boolean)
  return name?allow.get(normal(name)):undefined
}
export type Scope={selected:boolean,hideArxiv:boolean}
export const defaults:Scope={selected:true,hideArxiv:true}
export type SourceInfo={publicationType?:'journal'|'other',issns?:string[],doi?:string,url?:string,journal?:string,publisher?:string,kind?:string,venue?:string}
export function arxiv(p:SourceInfo){
  const id=p.doi||p.url||''
  return /^(?:(?:https?:\/\/)?(?:(?:dx\.)?doi\.org\/|(?:www\.|export\.)?arxiv\.org\/(?:abs|pdf|html)\/))?(?:10\.48550\/arxiv\.|arxiv:|\d{4}\.\d{4,5}(?:v\d+)?(?:\.pdf)?$)/i.test(id.trim())||
    /^(?:https?:\/\/)?(?:[a-z0-9-]+\.)*arxiv\.org(?:\/|$)/i.test(id.trim())||
    [p.journal,p.venue,p.publisher].some(s=>s&&/^arxiv(?:\b|:)/i.test(s.trim()))
}
export function accepts(p:SourceInfo,scope:Scope){
  if(scope.hideArxiv&&arxiv(p))return false
  if(!scope.selected)return true
  return p.publicationType!=='other'&&(!p.kind||p.kind==='Paper'||p.kind==='Journal article')&&!arxiv(p)&&!!selectedVenue(p.journal||p.venue,p.issns)
}
