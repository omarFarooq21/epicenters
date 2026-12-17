import test from 'node:test'
import assert from 'node:assert/strict'
import {momentum,change,describe,dedupe,readEdition,directory,highlights,validWatch} from '../lib/signals.ts'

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

test('a lone spike, a missing source or a small base cannot trigger cross-source growth',()=>{
  const counts={papers:[12,15],articles:[0,1],repos:null}
  assert.equal(momentum(counts),'One source rising')
  assert.equal(momentum({...counts,articles:null}),'Limited data')
  assert.equal(momentum({...counts,repos:[0,6]}),'Accelerating')
  assert.equal(momentum({...counts,papers:[1,4]}),'Low volume')
  assert.equal(change([0,5]),'New')
  assert.equal(change(null),'Unavailable')
  assert.equal(change([50,30]),'-40%')
  assert.ok(!describe(counts).includes('repositories'))
})

test('cross-source results deduplicate linked publications without losing other paths',()=>{
  const entry={title:'Paper',url:'https://doi.org/10.123/test'}
  assert.equal(dedupe([entry,{...entry,url:entry.url+'/'},{...entry,url:entry.url+'2'},
    {...entry,url:'javascript:x'}]).length,2)
})
