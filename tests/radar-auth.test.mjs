import test from 'node:test'
import assert from 'node:assert/strict'
import {openAlexHeaders} from '../scripts/openalex.mjs'
import {collect} from '../scripts/radar-source.mjs'

test('only the OpenAlex HTTPS endpoint can receive the collector credential',async t=>{
  const original=process.env.OPENALEX_API_KEY
  t.after(()=>{if(original===undefined)delete process.env.OPENALEX_API_KEY
    else process.env.OPENALEX_API_KEY=original})
  const address=new URL('https://api.openalex.org/works')
  process.env.OPENALEX_API_KEY=''
  assert.equal(openAlexHeaders(address).Authorization,undefined)
  process.env.OPENALEX_API_KEY='test-value'
  for(const url of ['http://api.openalex.org','https://api.openalex.org.example','https://api.github.com']){
    assert.throws(()=>openAlexHeaders(new URL(url)))
  }
  const fixture={meta:{count:1}}
  const mock=t.mock.method(globalThis,'fetch',async()=>Response.json(fixture))
  assert.deepEqual(await collect('works',{page:1}),fixture)
  const [url,options]=mock.mock.calls[0].arguments
  assert.equal(url.href,'https://api.openalex.org/works?page=1')
  assert.equal(options.headers.Authorization,'Bearer test-value')
  assert.equal(options.redirect,'error')
})
