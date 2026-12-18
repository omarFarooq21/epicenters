import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {accepts,arxiv,defaults,journals,selectedVenue} from '../lib/venues.ts'
test('the initial filter admits only curated journal articles, with no brand or keyword matching',()=>{
  assert.deepEqual(defaults,{selected:true,hideArxiv:true})
  for(const journal of journals)assert.ok(accepts({kind:'Journal article',journal},defaults),journal)
  for(const journal of ['Science & Society','Nature Reports','Nature Communications Editorial','Predatory Nature','Science News',''])assert.ok(!accepts({journal},defaults))
  assert.ok(!accepts({journal:'Nature',kind:'Conference paper'},defaults))
  assert.ok(!accepts({journal:'Science',kind:'Posted content'},defaults))
  assert.equal(selectedVenue('energy &amp; environmental science'),'Energy & Environmental Science')
  assert.equal(selectedVenue('Proceedings of the National Academy of Sciences of the United States of America'),'Proceedings of the National Academy of Sciences')
})
test('arXiv controls work independently and a reference in the title is not a preprint',()=>{
  for(const id of ['10.48550/arXiv.1234.12345','https://doi.org/10.48550/ARXIV.2304.13705','https://arxiv.org/abs/hep-th/9901001','https://arxiv.org/pdf/2512.00001.pdf','arXiv:2612.11111']){
    const r={url:id,journal:'arXiv'}
    assert.ok(arxiv({url:id}))
    assert.equal(accepts(r,{selected:false,hideArxiv:true}),false)
    assert.equal(accepts(r,{selected:false,hideArxiv:false}),true)
    assert.equal(accepts(r,{selected:true,hideArxiv:false}),false)
  }
  assert.ok(accepts({journal:'Science',title:'A study of arXiv usage'},defaults))
  assert.ok(!arxiv({url:'https://example.org/arxiv.org/abs/101'}))
})
test('the opening archive has a strict nonempty journal subset',()=>{
  const all=JSON.parse(readFileSync('public/snapshot.json'))
  const filtered=all.filter(p=>accepts(p,defaults))
  assert.ok(filtered.length>0&&filtered.length<all.length)
  assert.ok(filtered.every(p=>!arxiv(p)&&!!selectedVenue(p.journal)))
})
