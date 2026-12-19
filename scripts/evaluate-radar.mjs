// Run from the repository root with Node 24. Accepts an existing compressed
// public Radar edition, never re-fetches or revises the historical inputs.
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {backtest,checkAtlas,summarizeTrials} from '../lib/radar.ts'

const raw=JSON.parse(gunzipSync(readFileSync(process.argv[2]||'public/radar-seed.bin')))
const {topics,windows,asOf}=checkAtlas(raw)
const trials=backtest(topics)
const t=summarizeTrials(trials)
const rate=(a,b)=>b?(100*a/b).toFixed(1)+'%':'—'
console.log('OpenAlex edition',asOf,'·',topics.length,'topics')
console.table(trials.map(({at,...stats})=>({through:windows[at][1],...stats})))
console.table([
  ['Sustained growth',t.sustainedHeld,t.sustained],
  ['Shortlist',t.shortlistHeld,t.shortlist],
  ['Raw at shortlist size',t.shortlistRawHeld,t.shortlist],
  ['Discovery',t.discoveryHeld,t.discovery],
  ['Raw at discovery size',t.discoveryRawHeld,t.discovery],
  ['Fastest percentage growth',t.rawHeld,t.sustained],
  ['All signals including spikes',t.held,t.signals],
  ['All eligible cases',t.allHeld,t.eligible],
].map(([screen,hits,picks])=>({screen,hits,picks,precision:rate(hits,picks),recall:rate(hits,t.allHeld)})))
console.log('Revised historical counts. A hit means field share stayed at least 20% above the frozen baseline in the following 90 days.')
console.log('Forward checks',raw.monitor??'No checkpoints in this edition.')
