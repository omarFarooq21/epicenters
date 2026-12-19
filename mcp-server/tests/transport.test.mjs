import {test} from 'node:test'
import assert from 'node:assert/strict'
import worker from '../src/index.ts'

const request = (path, init) => worker.fetch(new Request('https://worker.example' + path, init))
const ping = JSON.stringify({jsonrpc: '2.0', id: 1, method: 'ping'})
const post = (body, headers = {}) => request('/mcp', {
  method: 'POST', body,
  headers: {Accept: 'application/json, text/event-stream', 'Content-Type': 'application/json', ...headers},
})

test('the root describes the server and only POST carries MCP messages', async () => {
  const response = await request('/')
  assert.equal(response.status, 200)
  const info = await response.json()
  assert.equal(info.name, 'epicenters-mcp')
  assert.equal(info.transport, 'streamable-http')
  assert.equal(info.endpoint, '/mcp')
  assert.equal((await request('/missing')).status, 404)
  for (const method of ['GET', 'DELETE', 'PUT']) {
    const unsupported = await request('/mcp', {method})
    assert.equal(unsupported.status, 405)
    assert.equal(unsupported.headers.get('Allow'), 'POST, OPTIONS')
  }
})

test('browser preflight and POST are restricted to permitted origins', async () => {
  const origin = 'https://preview.epicenterslabs.com'
  const preflight = await request('/mcp', {method: 'OPTIONS', headers: {origin}})
  assert.equal(preflight.status, 204)
  assert.equal(preflight.headers.get('Access-Control-Allow-Origin'), origin)
  assert.match(preflight.headers.get('Access-Control-Allow-Methods'), /POST/)
  assert.match(preflight.headers.get('Access-Control-Allow-Headers'), /MCP-Protocol-Version/i)
  const response = await post(ping, {origin})
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), origin)
  assert.deepEqual(await response.json(), {jsonrpc: '2.0', id: 1, result: {}})
  for (const blocked of ['https://epicenterslabs.com', 'https://preview.epicenterslabs.com.example', 'http://preview.epicenterslabs.com']) {
    const headers = {origin: blocked}
    for (const denied of [await request('/mcp', {method: 'OPTIONS', headers}), await post(ping, headers)]) {
      assert.equal(denied.status, 403)
      assert.ok(!denied.headers.has('Access-Control-Allow-Origin'))
    }
  }
})

test('the transport reports malformed JSON, unsupported media and the 16 KiB body limit', async () => {
  const bad = await post('{')
  assert.equal(bad.status, 400)
  assert.equal((await bad.json()).error.code, -32700)
  assert.equal((await post(ping, {Accept: 'application/json'})).status, 406)
  assert.equal((await post(ping, {'Content-Type': 'text/plain'})).status, 415)
  const full = ping.padEnd(16 * 1024)
  assert.equal((await post(full)).status, 200)
  assert.equal((await post(full + ' ')).status, 413)
})

async function call(name) {
  const response = await post(JSON.stringify({jsonrpc: '2.0', method: 'tools/call', id: 2, params: {name}}))
  assert.equal(response.status, 200)
  const {result} = await response.json()
  return result
}

// Start with an expired cache even when test files share a Worker isolate.
function freshClock(t) {
  const clock = {now: Date.now() + 300_001}
  t.mock.method(Date, 'now', () => clock.now)
  return clock
}

test('bad responses, invalid JSON and malformed data return sanitized, uncached tool errors', async t => {
  freshClock(t)
  const replies = [
    new Response('private upstream details', {status: 503}),
    new Response('private upstream details'),
    Response.json({locations: [['private upstream details', 'DE', 91, 13]]}),
    Response.json({locations: [['Berlin', 'DE', 52.52, 13.405]]}),
  ]
  t.mock.method(console, 'warn', () => {})
  t.mock.method(globalThis, 'fetch', async () => replies.shift())
  for (let i = 0; i < 3; i++) {
    const error = await call('get_places')
    assert.equal(error.isError, true)
    assert.match(error.content[0].text, /public\/places\.json/)
    assert.doesNotMatch(JSON.stringify(error), /private upstream details|ZodError|SyntaxError|stack/i)
  }
  const recovered = await call('get_places')
  assert.equal(recovered.structuredContent.places[0].city, 'Berlin')
})

test('a successful result retains its fetch timestamp and expires after five minutes', async t => {
  const clock = freshClock(t)
  const upstream = t.mock.method(globalThis, 'fetch', async () => Response.json([{time: clock.now}]))
  const first = (await call('get_snapshot_meta')).structuredContent
  assert.equal(first.fetchedAt, new Date(clock.now).toISOString())
  clock.now += 299_999
  assert.deepEqual((await call('get_snapshot_meta')).structuredContent, first)
  assert.equal(upstream.mock.callCount(), 1)
  clock.now += 1
  const fresh = (await call('get_snapshot_meta')).structuredContent
  assert.equal(upstream.mock.callCount(), 2)
  assert.equal(fresh.fetchedAt, new Date(clock.now).toISOString())
  assert.equal(fresh.newestRegistrationISO, fresh.fetchedAt)
})

test('a failed live refresh labels the seed fallback with the original edition date', async t => {
  freshClock(t)
  const {readFileSync} = await import('node:fs')
  const seed = readFileSync(new URL('../../public/intelligence-seed.json', import.meta.url))
  const urls = []
  t.mock.method(console, 'warn', () => {})
  t.mock.method(globalThis, 'fetch', async url => {
    urls.push(url)
    return urls.length === 1 ? new Response(null, {status: 503}) : new Response(seed)
  })
  const {structuredContent: data} = await call('get_intelligence')
  assert.equal(urls.length, 2)
  assert.equal(data.fallback, true)
  assert.equal(data.source, 'public/intelligence-seed.json')
  assert.equal(data.generated, JSON.parse(seed).generated)
})
