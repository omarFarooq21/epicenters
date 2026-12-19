import test from 'node:test'
import assert from 'node:assert/strict'
import {intervals,partition} from '../scripts/radar-source.mjs'
import {checkAtlas,readSignal,ranking,backtest,delta} from '../lib/radar.ts'
import {summarize,breadth,discover,normalizeSample} from '../lib/evidence.ts'
import {readModel} from '../lib/semantic.ts'
import {readFileSync} from 'node:fs'

const topic=(id,counts)=>({id,name:'Sample',field:'Physics',sub:'Optics',terms:[],counts,annual:Array(10).fill(100)})
test('90-day bins are adjacent across leap years, with a 14-day indexing gap',()=>{
  const asOf='2024-03-16'
  const atlas=checkAtlas({asOf,...intervals(asOf),topics:[topic('T1',Array(12).fill(85))]})
  assert.deepEqual(atlas.windows.at(-1),['2023-12-03','2024-03-01'])
  assert.deepEqual(atlas.years.at(-1),['2023-01-01','2023-12-31'])
  atlas.windows[1][0]=atlas.windows[0][1]
  assert.throws(()=>checkAtlas(atlas))
})
test('subfields are disjoint, complete and below the group-by cap',()=>{
  const rows=Array.from({length:4516},(_,i)=>({code:String(i%71)}))
  const bins=partition(rows)
  assert.equal(new Set(bins.flatMap(b=>b.codes)).size,71)
  assert.equal(bins.reduce((n,b)=>n+b.n,0),rows.length)
  assert.ok(bins.every(b=>b.n<=200))
})
test('field-wide growth, small denominators and missing exposure do not create signals',()=>{
  const n=[50,50,50,50,150]
  assert.equal(readSignal(n,[1000,1000,1000,1000,3000]).flag,false)
  assert.equal(readSignal(n,[0,1000,1000,1000,1000]).flag,false)
  assert.equal(readSignal([2,4,0,1,50],n).flag,false)
  const result=readSignal(n,n.map(()=>1000))
  assert.equal(result.flag,true)
  assert.equal(result.changeAt,4)
  assert.equal(result.expected,50)
  assert.equal(delta(0,40),null)
})
test('the replay freezes each detector before scoring the future observation',()=>{
  const items=[topic('T1',[50,50,50,50,150,110,30]),topic('T2',Array(7).fill(2000))]
  const trials=backtest(items)
  assert.equal(trials[0].signals,1)
  assert.equal(trials[0].held,1)
  items[0].counts[5]=20
  assert.equal(backtest(items)[0].signals,1)
  assert.equal(backtest(items)[0].held,0)
  assert.equal(ranking(items).length,2)
})
test('sample statistics deduplicate works and affiliations, and distinguish one-day batches',()=>{
  const lab={id:'https://openalex.org/I5',display_name:'University',country_code:'DE'}
  const row={title:'Research',doi:'https://doi.org/10.1234/abc',publication_date:'2026-01-01',authorships:[{institutions:[lab,lab],author:{id:'https://openalex.org/A22'}}]}
  const rows=normalizeSample({results:[row,row,{...row,doi:'javascript:abc'},{...row,publication_date:'2024-03-04',doi:'https://doi.org/10.1234/def'}]},['2026-01-01','2026-01-03'])
  assert.equal(rows.length,1)
  const s=summarize(rows)
  assert.equal(s.labs.get('I5').count,1)
  assert.equal(s.countries.size,1)
  assert.equal(s.authors.size,1)
  assert.equal(breadth(Array(25).fill(rows[0])).label,'Date concentration')
})
test('unlisted emerging phrases require repeated support and multiple affiliations',()=>{
  const raw=readFileSync('public/potion8-v1.bin')
  const encode=readModel(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.length))
  const row=(title,i)=>({title,institutes:[['I'+i,'Lab','US']]})
  const prior=['copper','glass','lead','neon','helium','oxygen','nitrogen','iron','lithium','sodium'].map(row)
  const emerging=['molecular optical clocks in space','stabilizing optical clocks','portable optical clocks','optical clocks comparison'].map(row)
  assert.ok(discover(prior,[...prior,...emerging],encode).some(c=>c.label==='optical clocks'))
  assert.deepEqual(discover(prior,[...prior,...emerging.map(r=>row(r.title,1))],encode),[])
  assert.deepEqual(discover([...prior,...emerging],[...prior,...emerging],encode),[])
})

test('sustained growth needs two elevated shares even when the last spike is very large',()=>{
  const f=Array(5).fill(10000)
  const spike=readSignal([100,100,100,100,900],f)
  assert.ok(spike.flag && !spike.sustained)
  const trend=readSignal([100,100,100,130,220],f)
  assert.ok(trend.sustained)
  assert.ok(Math.abs(trend.previousLift-(130/107.5-1))<1e-10)
  assert.ok(!readSignal([100,100,100,130,220],[10000,10000,10000,13000,10000]).sustained)
  const ranked=ranking([topic('T1',[100,100,100,130,220]),topic('T2',[100,100,100,100,900]),
    topic('T3',[9800,9800,9800,9770,8880])])
  assert.equal(ranked[0].id,'T1')
})

test('replay compares equal shortlists without using outcomes for selection',async()=>{
  const {forecast,summarizeTrials}=await import('../lib/radar.ts')
  const rows=[topic('T1',[100,100,100,130,220,150]),topic('T2',[100,100,100,100,900,100]),
    topic('T3',[9800,9800,9800,9770,8880,9750])]
  const picks=forecast(rows,4)
  assert.deepEqual(picks.sustained,['T1'])
  assert.deepEqual(picks.raw,['T2'])
  assert.deepEqual(summarizeTrials(backtest(rows)),{
    shortlist:1,shortlistHeld:1,shortlistRawHeld:0,discovery:2,discoveryHeld:1,discoveryRawHeld:1,
    eligible:3,allHeld:1,signals:2,held:1,sustained:1,sustainedHeld:1,rawHeld:0,
  })
  rows[0].counts[5]=20
  rows[1].counts[5]=400
  assert.deepEqual(forecast(rows,4),picks)
  assert.equal(backtest(rows)[0].rawHeld,1)
  assert.equal(backtest(rows)[0].sustainedHeld,0)
})

test('search resolves topic IDs, acronyms and expanded terms without substring collisions',async()=>{
  const {searchTerms,topicQuery}=await import('../lib/radar.ts')
  const row=topic('T1234',[])
  const find=(q,name)=>topicQuery(q)(row.id,searchTerms({...row,name}))
  assert.equal(find('AI','Brain and pain'),false)
  assert.equal(find('AI','AI for health'),true)
  assert.equal(find('AI','Artificial intelligence in games'),true)
  assert.equal(find('ML','Machine learning for health'),true)
  assert.equal(find('t1234','ML'),true)
  assert.equal(find('T123','ML'),false)
})

test('repository counts stay separate from the date concentration check',()=>{
  const sample=['10.48550/arXiv.1234','10.5281/zenodo.123','10.8888/example'].map(id=>({
    doi:'https://doi.org/'+id,date:'2026-01-01',authors:[],institutes:[],
  }))
  const quality=breadth(sample)
  assert.equal(quality.repositoryCount,2)
  assert.equal(quality.size,3)
})

test('shortlist and discovery rank only eligible topics, use recent bins and never see future months',async()=>{
  const {forecast}=await import('../lib/radar.ts')
  const rows=Array.from({length:20},(_,i)=>({...topic('T'+(100+i),Array(6).fill(60)),bins:Array(18).fill(20)}))
  rows[5].bins.splice(12,3,10,10,40)
  rows.push(topic('T99',[0,0,1,1,250,100]))
  rows.at(-1).bins=Array(18).fill(0)
  const before=forecast(rows,4)
  assert.deepEqual(before.shortlist,['T105'])
  assert.equal(before.discovery.length,12)
  assert.ok(!before.discovery.includes('T99'))
  assert.deepEqual(forecast([...rows].reverse(),4),before)
  rows[9].counts[5]+=500
  rows[9].bins[15]+=500
  assert.deepEqual(forecast(rows,4),before)
})
test('30-day slices reconstruct each quarter, including leap days',async()=>{
  const {splitWindows}=await import('../scripts/radar-source.mjs')
  const asOf='2024-03-16',dates=intervals(asOf)
  const bins=splitWindows(dates.windows)
  assert.equal(bins.length,36)
  assert.deepEqual(bins.at(-1),['2024-02-01','2024-03-01'])
  const row={...topic('T1',Array(12).fill(60)),bins:Array(36).fill(20)}
  const data={asOf,...dates,topics:[row]}
  checkAtlas(data)
  row.bins[0]++
  assert.throws(()=>checkAtlas(data),/30-day/)
  row.bins[0]--
  data.topics.push(topic('T2',Array(12).fill(60)))
  assert.throws(()=>checkAtlas(data),/30-day/)
})
