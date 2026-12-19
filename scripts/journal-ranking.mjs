import baseline from '../data/journal-baseline.json' with {type:'json'}
import assert from 'node:assert/strict'

// Fixed specialty seats compensate for topics that straddle medicine and engineering.
const specialist=new Set(['0021-9290','0268-0033','1065-8483','1476-3141','0148-0731','1617-7940',
  '0021-8782','0897-3806','0930-1038','0940-9602','2093-3665','1136-4890'])
// The dominant topic of a generalist journal is often an editorial theme.
const assignments=new Map([
  [0,['Nature','Science','Science Advances','Nature Communications','Proceedings of the National Academy of Sciences']],
  [27,['The Lancet','BMJ']], [32,['Psychological Science','Psychological Review']],
  [25,['Advanced Materials','Nature Reviews Materials']], [24,['Nature Microbiology']],
  [21,['Joule','Nature Energy','Advanced Energy Materials','Energy & Environmental Science']],
  [17,['Nature Computational Science']]
].flatMap(([field,titles])=>titles.map(title=>[title,field])))
const key=s=>s.toLowerCase().replace(/&amp;|&/g,' and ').replace(/^the\s+/,'').replace(/[^\p{L}\p{N}]/gu,'')
export const byId=(a,b)=>a.id.localeCompare(b.id,'en')
export function candidate(s,year){
  const legacy=baseline[s.issn_l],name=legacy||s.display_name
  if(!name||!s.issn_l||s.is_suspected_hijacked||!s.topics?.length)return
  const topics=new Map()
  for(const t of s.topics){
    const id=Number(t.field.id.split('/').pop())
    topics.set(id,(topics.get(id)||0)+t.count)
  }
  const field=assignments.get(name)??[...topics].sort((a,b)=>b[1]-a[1]||a[0]-b[0])[0][0]
  const count=y=>s.counts_by_year.find(t=>t.year===y)
  const annual=[year-2,year-1,year].map(y=>count(y)?.works_count||0)
  if(!legacy&&(annual[2]<10||!(count(year+1)?.works_count>0)))return
  const issns=[...new Set([s.issn_l,...(s.issn||[])])]
  return {id:s.id.split('/').pop(),name,issns,field,impact:s.summary_stats?.['2yr_mean_citedness']||0,
    h:s.summary_stats?.h_index||0,citations:count(year)?.cited_by_count||0,annual,
    reason:legacy?'baseline':specialist.has(s.issn_l)?'specialty':'ranked'}
}
const criteria={impact:40,h:20,citations:20,consistency:10}
function percentiles(pool,metric){
  const sorted=pool.map(s=>s[metric]).sort((a,b)=>a-b)
  const ranks=new Map()
  for(let i=0;i<sorted.length;){
    let j=i+1
    while(j<sorted.length&&sorted[j]===sorted[i])j++
    ranks.set(sorted[i],(i+j-1)/2/Math.max(1,sorted.length-1))
    i=j
  }
  return ranks
}
const order=(a,b)=>b.score-a.score||byId(a,b)
export function shortlist(rows){
  const byField=Map.groupBy(rows,s=>s.field)
  assert.equal(byField.size,27)
  const output=[]
  for(const [field,pool] of byField){
    for(const s of pool){
      s.score=0
      s.consistency=Math.min(...s.annual)/Math.max(1,...s.annual)
    }
    for(const [metric,weight] of Object.entries(criteria)){
      const ranks=percentiles(pool,metric)
      for(const s of pool)s.score+=weight*ranks.get(s[metric])
    }
    pool.sort(order)
    const volume=pool.reduce((a,s)=>a+s.annual[2],0)
    output.push({field,volume,eligible:pool.length,finalists:pool.filter((s,i)=>i<180||s.reason!=='ranked')})
  }
  return output.sort((a,b)=>a.field-b.field)
}
export function rank(groups){
  assert.equal(groups.length,27)
  const names=new Set(),ids=new Set(),serials=new Set(),selected=[]
  const seats=new Map(groups.map(g=>[g,0]))
  function take(g,s){
    if(ids.has(s.id)||names.has(key(s.name))||s.issns.some(i=>serials.has(i)))return false
    ids.add(s.id);names.add(key(s.name))
    s.issns.forEach(i=>serials.add(i))
    seats.set(g,seats.get(g)+1)
    selected.push(s)
    return true
  }
  for(const g of groups){
    for(const s of g.finalists)if(s.reason!=='ranked')assert.ok(take(g,s),s.name+' conflicts with a reserved seat')
  }
  const queues=new Map(groups.map(g=>[g,g.finalists.filter(s=>s.reason==='ranked').sort(order)]))
  function next(g){
    const queue=queues.get(g)
    while(queue.length)if(take(g,queue.shift()))return true
    return false
  }
  for(const g of groups)while(g.field!==0&&seats.get(g)<20)assert.ok(next(g),'Insufficient coverage in field '+g.field)
  // Highest averages, with square-root volume to damp differences between fields.
  const priority=g=>Math.sqrt(g.volume)/(1+seats.get(g)-20)
  while(selected.length<1000){
    const available=groups.filter(g=>queues.get(g).length)
    const g=available.sort((a,b)=>priority(b)-priority(a)||a.field-b.field)[0]
    assert.ok(g,'Insufficient distinct journals')
    next(g)
  }
  assert.equal(selected.length,1000)
  assert.equal(selected.filter(s=>s.reason==='baseline').length,Object.keys(baseline).length)
  assert.equal(selected.filter(s=>s.reason==='specialty').length,specialist.size)
  return selected.sort((a,b)=>a.name.localeCompare(b.name,'en'))
}

export function buildCatalogue({year,fields,rows,unique}){
  const groups=shortlist(rows)
  for(const g of groups){
    assert.ok(!g.field||fields[g.field])
    for(const s of g.finalists){
      assert.ok(Number.isInteger(s.linked)&&s.linked>=0&&Number.isInteger(s.papers)&&s.papers>=s.linked,s.name+' has invalid coverage')
      s.score+=s.papers?10*s.linked/s.papers:0
    }
  }
  const selected=rank(groups)
  const linked=selected.reduce((sum,s)=>sum+s.linked,0)
  return {year,unique,eligible:rows.length,linked,fields:{0:'Multidisciplinary',...fields},
    journals:selected.map(({id,name,issns,field,reason})=>({id,name,issns,field,reason}))}
}
