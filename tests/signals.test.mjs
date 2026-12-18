import test from 'node:test'
import assert from 'node:assert/strict'
import {assessMomentum,compareMomentum,change,describe,dedupe,readEdition,directory,highlights,validWatch} from '../lib/signals.ts'

test('daily data preserves each source type and only explicit organization matches',()=>{
  const row={title:'Robots',url:'https://example.com/p',date:'2026-12-01',orgs:['University A','University A'],kind:'Paper',context:'',detail:''}
  const rows=[row,{...row,kind:'Repository',url:'https://example.com/r',orgs:[]},
    {...row,kind:'Article',url:'https://example.com/a',orgs:['example.com']},{...row,url:'data:invalid'}]
  const signal={topic:'Robotics',tag:'robots',counts:{papers:[1,3],repos:[2,3],articles:[0,1]},items:rows}
  const raw={start:'2026-11-19',middle:'2026-12-03',end:'2026-12-16',generated:'2026-12-17T00:00:00Z',signals:[signal],failures:[]}
  const items=readEdition(raw).signals[0].items
  assert.equal(items.length,3)
  assert.deepEqual(highlights(items).map(i=>i.kind),['Paper','Repository','Article'])
  assert.deepEqual(directory(items).get('University A'),[row])
  assert.equal(directory(items).size,2)
  assert.throws(()=>readEdition({...raw,end:'2026-12-17'}))
  assert.ok(validWatch({kind:'topic',value:'Robotics'}))
  assert.ok(!validWatch({kind:'topic',value:'    '}))
  assert.ok(!validWatch({kind:'other',value:'Robotics'}))
})

const middle='2026-12-03'
const examples=Array.from({length:6},(_,i)=>[
  {kind:'Paper',url:'https://doi.org/10.000/p'+i,detail:'Author '+i+' et al. · University A'},
  {kind:'Repository',url:'https://github.com/company'+i+'/project'+i},
  {kind:'Article',url:'https://publisher'+i+'.com/articles/'+i},
]).flat().map(r=>({orgs:[],title:'Robots',date:middle,...r}))
const assess=(papers,repos=null,articles=[0,1],items=examples)=>assessMomentum({counts:{papers,articles,repos},items},middle)

test('screen low volumes, small effects and count noise before counting rising sources',()=>{
  assert.equal(assess([1,4]).label,'Low volume')
  assert.equal(assess([9,13]).label,'Mixed or steady')
  assert.equal(assess([1000,1200]).label,'Mixed or steady')
  assert.equal(assess([4,11]).rising,0)
  const exact=assess([4,12])
  assert.equal(exact.sources[0].noiseUnits,2)
  assert.equal(exact.label,'One source rising')
  assert.equal(assess([4,12],null,null).label,'Limited data')
  assert.equal(assess([4,12],[0,6],null).label,'Multiple sources rising')
  assert.equal(change([0,5]),'New')
  assert.equal(change(null),'Unavailable')
  assert.equal(change([50,30]),'-40%')
  assert.equal(change([200,199]),'-1%')
  assert.equal(change([649,651]),'Up <1%')
  assert.ok(!describe({papers:[4,12],repos:null,articles:[0,1]}).includes('repositories'))
})

test('one batch, missing attribution and old or duplicate examples cannot confirm a jump',()=>{
  const recent=examples.filter(row=>row.kind==='Paper')
  const copies=recent.map((row,i)=>i<3?{...row,firstAuthorId:'A1'}:row)
  const result=assess([27,83],null,[0,0],copies)
  assert.equal(result.label,'Needs review')
  assert.equal(result.sources[0].largest,3)
  assert.equal(result.sources[0].review,true)
  assert.deepEqual(result.sources[0].counts,[27,83])
  const repeats=recent.map(row=>({...row,detail:'One name et al. · University A'}))
  assert.equal(assess([27,83],null,[0,0],repeats).rising,0)
  const missing=recent.map(row=>({...row,detail:'OpenAlex'}))
  assert.equal(assess([27,83],null,[0,0],missing).sources[0].attributed,0)
  assert.equal(assess([27,83],null,[0,0],[]).label,'Needs review')
  const old=recent.map(row=>({...row,date:'2026-12-02'}))
  const mixed=assess([27,83],null,[0,0],[...old,...recent.slice(0,4),...recent.slice(0,4)])
  assert.equal(mixed.sources[0].sampled,4)
  assert.equal(mixed.rising,0)
})

test('concentrated publishers and repository owners count only as review candidates',()=>{
  const items=examples.map(row=>({...row,url:row.url.replace(/company\d/,'same').replace(/publisher\d/,'same')}))
  const result=assess([4,12],[0,6],[1,10],items)
  assert.equal(result.label,'One source rising')
  assert.deepEqual(result.sources.map(s=>s.review),[false,true,true])
})

test('daily highlights prefer corroboration, then strength, independently of editorial order',()=>{
  const entries=[
    {topic:'A',assessment:assess([0,6])},
    {topic:'C',assessment:assess([10,60])},
    {topic:'B',assessment:assess([10,60])},
    {topic:'Z',assessment:assess([4,12],[0,6])},
  ]
  for(const list of [entries,[...entries].reverse()]){
    assert.deepEqual(list.sort(compareMomentum).map(x=>x.topic),['Z','B','C','A'])
  }
})

test('cross-source results deduplicate linked publications without losing other paths',()=>{
  const entry={title:'Paper',url:'https://doi.org/10.123/test'}
  assert.equal(dedupe([entry,{...entry,url:entry.url+'/'},{...entry,url:entry.url+'2'},
    {...entry,url:'javascript:x'}]).length,2)
})
