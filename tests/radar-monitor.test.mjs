import test from 'node:test'
import assert from 'node:assert/strict'
import {day,iso,intervals} from '../scripts/radar-source.mjs'
import {monitorRadar} from '../scripts/radar-monitor.mjs'
import {checkAtlas} from '../lib/radar.ts'

const date=n=>iso(Date.parse('2024-01-01')+n*day)
const forecast=()=>({signals:['T1','T2'],sustained:['T1'],raw:['T2']})
function edition(n,latest=[300,350,350]){
  const topics=[100,100,800].map((base,i)=>({
    id:'T'+(i+1),name:'Topic '+i,field:'Physics',sub:'Optics',terms:[],
    counts:[...Array(11).fill(base),latest[i]],annual:Array(10).fill(null)
  }))
  return checkAtlas({asOf:date(n),...intervals(date(n)),topics})
}
const first=()=>monitorRadar(edition(0),null,forecast)

test('checkpoints use future UTC dates only, with no overlapping outcomes',()=>{
  const old=first()
  const point=old.checkpoints[0]
  assert.equal(point.start,date(1))
  assert.equal(point.end,date(90))
  assert.equal(old.monitor.nextEnd,date(90))
  assert.equal(old.monitor.sustained,0)
  assert.equal(old.monitor.pending,1)
  const early=monitorRadar(edition(89),old,()=>assert.fail('unexpected new forecast'))
  assert.deepEqual(early,old)
  const next=monitorRadar(edition(90),old,forecast)
  assert.equal(next.monitor.pending,2)
  assert.equal(next.checkpoints[1].start,date(91))
  assert.equal(next.monitor.nextEnd,date(90))
  assert.deepEqual(monitorRadar(edition(90),next,forecast),next)
})

test('scores frozen shares and original IDs only when the exact window is indexed',()=>{
  const pending=monitorRadar(edition(104),first(),forecast)
  assert.equal(pending.monitor.scored,0)
  const data=edition(105,[120,119,761])
  // Later revisions of the baseline cannot move the 12% target.
  data.topics[0].counts[8]=5_000
  data.topics.reverse()
  const done=monitorRadar(data,pending,()=>assert.fail('unexpected new forecast'))
  assert.deepEqual(done.monitor,{pending:1,scored:1,missed:0,nextEnd:date(194),
    signals:2,held:1,sustained:1,sustainedHeld:1,raw:1,rawHeld:0})
  assert.deepEqual(monitorRadar(edition(106),done,forecast),done)
})

test('missed editions, changed taxonomy and empty fields never count as wins or losses',()=>{
  const changed=edition(105)
  changed.topics[2].field='Chemistry'
  for(const data of [edition(106),changed,edition(105,[0,0,0])]){
    const result=monitorRadar(data,first(),forecast)
    assert.equal(result.monitor.missed,1)
    assert.equal(result.monitor.scored,0)
    assert.equal(result.monitor.signals,0)
    assert.equal(monitorRadar(edition(195),result,forecast).checkpoints[0].status,'missed')
  }
})

test('rolling history is bounded and summaries contain no checkpoint payloads',()=>{
  let state=first()
  for(let i=1;i<=16;i++)state=monitorRadar(edition(i*90),state,forecast)
  assert.equal(state.checkpoints.length,12)
  assert.equal(state.checkpoints[0].issued,date(450))
  assert.equal(JSON.stringify(state.monitor).includes('T1'),false)
})

test('forward recall includes successful topics outside the selected list',()=>{
  const state=monitorRadar(edition(0,[100,100,800]),null)
  const point=state.checkpoints[0]
  assert.equal(point.targets.length,3)
  assert.equal(point.discovery.length,2)
  const result=monitorRadar(edition(105,[0,0,1000]),state)
  assert.deepEqual(result.monitor.coverage,{eligible:3,allHeld:1,shortlist:1,shortlistHeld:0,discovery:2,discoveryHeld:0})
})
