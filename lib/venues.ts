// An editorial selection. Only exact, normalized publication names qualify.
// A DOI referring to a separate published version is evaluated on its own venue.
export const journals=[
'Nature','Science','Cell','Proceedings of the National Academy of Sciences','Science Advances','Nature Communications',
'Nature Physics','Nature Photonics','Nature Electronics','Nature Energy','Nature Materials','Nature Nanotechnology',
'Nature Chemistry','Nature Catalysis','Nature Synthesis','Nature Climate Change','Nature Geoscience','Nature Sustainability',
'Nature Computational Science','Nature Machine Intelligence','Nature Biomedical Engineering','Nature Biotechnology',
'Nature Medicine','Nature Genetics','Nature Methods','Nature Neuroscience','Nature Human Behaviour','Nature Cancer',
'Nature Immunology','Nature Microbiology','Nature Ecology & Evolution','Nature Structural & Molecular Biology',
'Nature Reviews Physics','Nature Reviews Materials','Nature Reviews Chemistry','Nature Reviews Neuroscience',
'Nature Reviews Genetics','Nature Reviews Cancer','Nature Reviews Molecular Cell Biology','Nature Reviews Drug Discovery',
'Science Robotics','Science Translational Medicine','Science Immunology','Cell Metabolism','Cancer Cell','Neuron',
'Molecular Cell','Current Biology','Immunity','Developmental Cell','The EMBO Journal','Genes & Development',
'New England Journal of Medicine','The Lancet','JAMA','BMJ','The Lancet Oncology','The Lancet Digital Health',
'JAMA Oncology','JAMA Neurology','Circulation','European Heart Journal','Journal of Clinical Oncology','Annals of Internal Medicine',
'Physical Review Letters','Physical Review X','PRX Quantum','Reviews of Modern Physics','Physical Review A','Physical Review B',
'Physical Review Applied','Quantum','npj Quantum Information','Optica','Light: Science & Applications','Advanced Photonics',
'Journal of the American Chemical Society','Angewandte Chemie International Edition','Chemical Reviews','Chemical Society Reviews',
'ACS Nano','Nano Letters','Advanced Materials','Advanced Energy Materials','Energy & Environmental Science','Joule','Chem',
'Journal of Machine Learning Research','Journal of Artificial Intelligence Research','Artificial Intelligence',
'IEEE Transactions on Pattern Analysis and Machine Intelligence','International Journal of Computer Vision',
'IEEE Transactions on Neural Networks and Learning Systems','IEEE Transactions on Medical Imaging','Medical Image Analysis',
'IEEE Transactions on Robotics','The International Journal of Robotics Research','IEEE Transactions on Automation Science and Engineering',
'IEEE Transactions on Automatic Control','Automatica','Operations Research','Management Science','Manufacturing & Service Operations Management',
'IEEE Transactions on Information Theory','IEEE Transactions on Signal Processing','IEEE Transactions on Knowledge and Data Engineering',
'IEEE Transactions on Industrial Informatics','IEEE Transactions on Industrial Electronics','IEEE Transactions on Power Electronics',
'Proceedings of the IEEE','Communications of the ACM','Journal of the ACM','ACM Computing Surveys','ACM Transactions on Graphics',
'Annals of Mathematics','Inventiones mathematicae','Journal of the American Mathematical Society','Acta Mathematica',
'The Annals of Statistics','Journal of the Royal Statistical Society Series B: Statistical Methodology','Journal of the American Statistical Association',
'The Astrophysical Journal Letters','Astronomy & Astrophysics','Monthly Notices of the Royal Astronomical Society',
'Nature Astronomy','Annual Review of Astronomy and Astrophysics','Geophysical Research Letters','Earth and Planetary Science Letters',
'The Quarterly Journal of Economics','American Economic Review','Econometrica','Journal of Political Economy','The Review of Economic Studies',
'American Sociological Review','American Journal of Sociology','American Political Science Review','Psychological Review','Psychological Science'
].sort((a,b)=>a.localeCompare(b,'en'))
const normal=(s:string)=>s.toLowerCase().replace(/&amp;|&/g,' and ').replace(/^the\s+/,'').replace(/[^a-z0-9]/g,'')
const allow=new Map(journals.map(name=>[normal(name),name]))
for(const [v,target] of [
  ['Proceedings of the National Academy of Sciences of the United States of America','Proceedings of the National Academy of Sciences'],
  ['PNAS','Proceedings of the National Academy of Sciences'],['BMJ (Clinical research ed.)','BMJ'],
  ['Lancet (London, England)','The Lancet'],['Science (New York, N.Y.)','Science'],
  ['Angewandte Chemie (International ed. in English)','Angewandte Chemie International Edition'],
  ['Circulation: Journal of the American Heart Association','Circulation'],
  ['Journal of Clinical Oncology: Official Journal of the American Society of Clinical Oncology','Journal of Clinical Oncology']
])allow.set(normal(v),target)
export function selectedVenue(name?:string){return name?allow.get(normal(name)):undefined}
export type Scope={selected:boolean,hideArxiv:boolean}
export const defaults:Scope={selected:true,hideArxiv:true}
export type SourceInfo={doi?:string,url?:string,journal?:string,publisher?:string,kind?:string,venue?:string}
export function arxiv(p:SourceInfo){
  const id=p.doi||p.url||''
  return /^(?:(?:https?:\/\/)?(?:(?:dx\.)?doi\.org\/|(?:www\.|export\.)?arxiv\.org\/(?:abs|pdf|html)\/))?(?:10\.48550\/arxiv\.|arxiv:|\d{4}\.\d{4,5}(?:v\d+)?(?:\.pdf)?$)/i.test(id.trim())||
    /^(?:https?:\/\/)?(?:[a-z0-9-]+\.)*arxiv\.org(?:\/|$)/i.test(id.trim())||
    [p.journal,p.venue,p.publisher].some(s=>s&&/^arxiv(?:\b|:)/i.test(s.trim()))
}
export function accepts(p:SourceInfo,scope:Scope){
  if(scope.hideArxiv&&arxiv(p))return false
  if(!scope.selected)return true
  return (!p.kind||p.kind==='Paper'||p.kind==='Journal article')&&!arxiv(p)&&!!selectedVenue(p.journal||p.venue)
}
