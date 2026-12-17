import test from 'node:test'
import assert from 'node:assert/strict'
import {momentum,change,describe,dedupe} from '../lib/signals.ts'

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
