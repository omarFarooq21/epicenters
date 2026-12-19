import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {buildCatalogue} from '../scripts/journal-ranking.mjs'
import {selection} from '../lib/venues.ts'

test('the frozen review reproduces the catalogue, including coverage and editorial decisions',()=>{
  const input=JSON.parse(gunzipSync(readFileSync('data/journal-review.json.gz')))
  assert.deepEqual(buildCatalogue(input),selection)
  input.rows.reverse()
  assert.deepEqual(buildCatalogue(input),selection)
  delete input.rows.find(s=>s.reason==='specialty').linked
  assert.throws(()=>buildCatalogue(input),/invalid coverage/)
})
