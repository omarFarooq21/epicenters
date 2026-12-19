import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {readModel,similarity,searchIndex} from '../lib/semantic.ts'
const raw=readFileSync('public/potion8-v1.bin')
const encode=readModel(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.length))

test('match paraphrases with local weights and keep a keyword fallback',()=>{
  const base={kind:'Paper',detail:'',orgs:[],context:'',date:'2026-12-01'}
  const rows=['robotic logistics and inventory management','immune response to influenza','warehouse automation'].map(title=>({...base,title}))
  assert.deepEqual(searchIndex(rows,encode)('warehouse automation'),[rows[2],rows[0]])
  assert.deepEqual(searchIndex(rows)('warehouse automation'),[rows[2]])
  assert.deepEqual(searchIndex(rows,encode)('   '),[])
})

test('semantic matches survive changes of vocabulary',()=>{
  const q=encode('warehouse automation')
  assert.ok(Math.abs(similarity(q,q)-1)<0.00001)
  assert.ok(similarity(q,encode('robotic logistics and inventory management')) >
    similarity(q,encode('immune response to influenza')))
  assert.equal(similarity(q,encode('')),0)
  assert.throws(()=>readModel(new ArrayBuffer(16)))
})

test('short keyword matches require whole words',()=>{
  const rows=['brain health','chair design','AI-assisted design'].map(title=>({
    title,kind:'Paper',detail:'',orgs:[],context:'',date:'2026-12-01',
  }))
  assert.deepEqual(searchIndex(rows)('AI'),[rows[2]])
  assert.deepEqual(searchIndex(rows)('AI design'),[rows[2]])
})
