import {after, before, mock, test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import worker from '../src/index.ts'

const sources = {
  get_journals: 'lib/journals.json',
  get_cities: 'public/opening.json',
  get_places: 'public/places.json',
  get_intelligence: 'public/intelligence.json',
  run_radar: 'public/radar.bin',
  inspect_topic: 'public/radar.bin',
  backtest_radar: 'public/radar.bin',
  get_rising_feeds: 'data/rising-feeds.json',
  get_snapshot_meta: 'public/snapshot.json',
}
const base = 'https://raw.githubusercontent.com/omarFarooq21/epicenters/'
const fixtures = new Map([
  ['main/lib/journals.json','lib/journals.json'],
  ['radar-data/public/radar.bin','public/radar-seed.bin'],
  ['intelligence-data/public/intelligence.json','public/intelligence-seed.json'],
  ['main/public/opening.json','public/opening.json'],
  ['main/public/places.json','public/places.json'],
  ['main/public/snapshot.json','public/snapshot.json'],
  ['main/data/rising-feeds.json','data/rising-feeds.json'],
].map(([path,file])=>[base+path,file]))
const fixture = path => readFileSync(new URL('../../' + path, import.meta.url))
const client = new Client({name: 'epicenters-test', version: '1.0.0'})
const requests = []

before(async () => {
  // Keep the entire SDK handshake and each tool call on the real HTTP handler.
  // Only the upstream responses are substituted with repository files.
  mock.method(globalThis, 'fetch', async (input, init) => {
    const request = new Request(input, init)
    requests.push(request)
    const path = fixtures.get(request.url)
    if (!path || request.method !== 'GET') return new Response(null, {status: 403})
    return new Response(fixture(path), {headers: {'Content-Type': 'application/json'}})
  })
  await client.connect(new StreamableHTTPClientTransport(new URL('https://worker.example/mcp'), {
    fetch: (input, init) => worker.fetch(new Request(input, init)),
  }))
})

after(async () => {
  await client.close()
  mock.restoreAll()
  for (const request of requests) {
    assert.equal(request.method, 'GET')
    assert.ok(fixtures.has(request.url), request.url)
  }
})

async function call(name, args = {}) {
  const result = await client.callTool({name, arguments: args})
  assert.ok(!result.isError, result.content[0]?.text)
  const data = JSON.parse(result.content[0].text)
  assert.deepEqual(result.structuredContent, data)
  assert.equal(data.source, sources[name])
  assert.equal(new Date(data.fetchedAt).toISOString(), data.fetchedAt)
  return data
}

test('the client discovers only the nine read-only tools', async () => {
  const {tools} = await client.listTools()
  assert.deepEqual(tools.map(t => t.name).sort(), Object.keys(sources).sort())
  for (const tool of tools) assert.equal(tool.annotations?.readOnlyHint, true, tool.name)
})

test('invalid inputs and unknown tools cannot trigger upstream requests', async () => {
  const initial = requests.length
  for (const [name, args] of [
    ...[0, 101, 2.5, '5'].map(limit => ['get_places', {limit}]),
    ['get_journals', {query: ' '}],
    ['get_places', {offset: -1}],
    ['get_intelligence', {topic: '  '}],
    ['get_cities', {country: 'USA'}],
    ['get_rising_feeds', {url: 'https://example.com/'}],
    ['get_snapshot_meta', {path: '../private.json'}],
    ['write_snapshot', {}],
  ]) {
    const result = await client.callTool({name, arguments: args})
    assert.equal(result.isError, true, JSON.stringify({name, args}))
  }
  assert.equal(requests.length, initial)
})

test('opening counts are sorted and filtered by country before truncation', async () => {
  const {cities, anchor} = JSON.parse(fixture(sources.get_cities))
  const us = cities.filter(([place]) => place[1] === 'US').sort((a, b) => b[1] - a[1])
  const data = await call('get_cities', {country: 'us', limit: 2})
  assert.equal(data.anchorISO, new Date(anchor).toISOString())
  assert.equal(data.total, us.length)
  assert.equal(data.returned, 2)
  assert.deepEqual(data.cities, us.slice(0, 2).map(([[city, countryCode, lat, lng], publications]) =>
    ({city, countryCode, lat, lng, publications})))
})

test('places come from the directory locations and support default and maximum limits', async () => {
  const {locations} = JSON.parse(fixture(sources.get_places))
  const data = await call('get_places')
  assert.equal(data.total, locations.length)
  assert.equal(data.returned, 20)
  assert.deepEqual(data.places, locations.slice(0, 20).map(([city, countryCode, lat, lng]) =>
    ({city, countryCode, lat, lng})))
  const us = await call('get_places', {country: 'US', limit: 100})
  assert.equal(us.total, locations.filter(p => p[1] === 'US').length)
  assert.equal(us.places.length, 100)
  assert.ok(us.places.every(place => place.countryCode === 'US'))
})

test('intelligence keeps its coverage dates and counts without article payloads', async () => {
  const edition = JSON.parse(fixture('public/intelligence-seed.json'))
  const {topic, counts} = edition.signals[0]
  const data = await call('get_intelligence', {topic})
  for (const field of ['generated', 'start', 'middle', 'end']) assert.equal(data[field], edition[field])
  assert.equal(data.signals.length, 1)
  assert.equal(data.signals[0].topic, topic)
  assert.deepEqual(data.signals[0].counts, counts)
  assert.equal(data.fallback, false)
  assert.equal(data.signals[0].assessment.sources.length, 3)
  assert.ok(!('items' in data.signals[0]))
})

test('rising feeds paginate through the configured domain and feed pairs', async () => {
  const feeds = JSON.parse(fixture(sources.get_rising_feeds))
  const data = await call('get_rising_feeds', {limit: 1})
  assert.equal(data.total, feeds.length)
  assert.equal(data.returned, 1)
  assert.equal(data.nextOffset, 1)
  assert.deepEqual(data.feeds, feeds.slice(0, 1))
  const second = await call('get_rising_feeds', {limit: 1, offset: data.nextOffset})
  assert.equal(second.offset, 1)
  assert.deepEqual(second.feeds, feeds.slice(1, 2))
  const empty = await call('get_rising_feeds', {offset: feeds.length})
  assert.equal(empty.total, feeds.length)
  assert.equal(empty.returned, 0)
  assert.equal(empty.nextOffset, null)
  assert.deepEqual(empty.feeds, [])
})

test('snapshot metadata summarizes the record array without leaking raw papers', async () => {
  const papers = JSON.parse(fixture(sources.get_snapshot_meta))
  const times = papers.map(p => p.time)
  const data = await call('get_snapshot_meta')
  assert.equal(data.total, papers.length)
  assert.equal(data.oldestRegistrationISO, new Date(Math.min(...times)).toISOString())
  assert.equal(data.newestRegistrationISO, new Date(Math.max(...times)).toISOString())
  assert.ok(!JSON.stringify(data).includes(papers[0].doi))
  assert.ok(JSON.stringify(data).length < 2048)
})

test('the agent can screen, inspect and reproduce the historical benchmark from one edition', async () => {
  const atlas = JSON.parse(gunzipSync(fixture('public/radar-seed.bin')))
  const scan = await call('run_radar', {limit: 5})
  assert.equal(scan.screened, atlas.topics.length)
  assert.equal(scan.generated, atlas.generated)
  assert.equal(scan.topics.length, 5)
  assert.ok(scan.topics.every(t => t.status === 'Sustained growth' && t.previousLift >= 0.1))
  const all = await call('run_radar', {mode: 'signals'})
  const strict = await call('run_radar', {mode: 'sustained'})
  const discovery = await call('run_radar', {mode: 'discovery'})
  assert.equal(scan.mode, 'shortlist')
  assert.ok(all.total > strict.total && scan.total > strict.total && discovery.total > scan.total)
  assert.ok(scan.has30DayCounts && scan.topics.every(t=>t.shortlist && t.discovery))
  assert.equal(scan.topics[0].globalRank,1)
  const {id} = scan.topics[0]
  const detail = await call('inspect_topic', {id, limit: 2})
  assert.equal(scan.topics[0].url, 'https://preview.epicenterslabs.com/#radar/' + id)
  assert.equal(detail.url, scan.topics[0].url)
  assert.deepEqual(detail.history.map(p => p.works), atlas.topics.find(t => t.id === id).counts)
  assert.equal(detail.counts30Days.length,36)
  assert.equal(detail.papers.length, 2)
  assert.equal(detail.papers[0].doi, atlas.samples[id].recent[0].doi)
  const replay = await call('backtest_radar')
  assert.equal(replay.trials.length, 7)
  const wide = replay.screens.find(r=>r.screen==='discovery')
  assert.equal(wide.recall,replay.totals.discoveryHeld/replay.totals.allHeld)
  assert.equal(wide.precision,replay.totals.discoveryHeld/replay.totals.discovery)
  assert.equal(wide.hits+wide.falsePositives,wide.picks)
  assert.equal(wide.hits+wide.misses,replay.totals.allHeld)
  assert.equal(replay.sustainedPrecision, replay.totals.sustainedHeld / replay.totals.sustained)
  assert.equal(replay.sustainedRecall, replay.totals.sustainedHeld / replay.totals.allHeld)
  assert.equal(replay.rawGrowthPrecision, replay.totals.rawHeld / replay.totals.sustained)
  assert.equal(requests.filter(r => r.url.endsWith('radar.bin')).length, 1)
  const unknown = await client.callTool({name: 'inspect_topic', arguments: {id: 'T9999999'}})
  assert.equal(unknown.isError, true)
})

test('journal directory is filterable and returns reproducible public map links', async () => {
  const page = await call('get_journals',{limit:1})
  assert.equal(page.total,1000)
  assert.equal(page.nextOffset,1)
  const result = await call('get_journals',{query:'00219290'})
  assert.equal(result.total,1)
  assert.equal(result.journals[0].name,'Journal of Biomechanics')
  assert.equal(result.journals[0].map,'https://preview.epicenterslabs.com/#journals?q=S181675524')
  assert.equal((await call('get_journals',{query:'anatomy'})).total,6)
})
