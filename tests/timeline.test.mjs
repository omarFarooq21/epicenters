import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {timeGrid,dated,binCounts,shiftYears,exactDate} from '../lib/timeline.ts'
import {toCSV,DAY} from '../lib/analytics.ts'

const t=Date.parse('2024-02-29T05:10:59.500Z')
test('one minute uses 60 adjacent seconds and each timestamp belongs to one bar',()=>{
  const {start,end,edges}=timeGrid(t,t,'1m',0,'registered')
  assert.equal(end-start,60000)
  assert.equal(end,t+500)
  const bins=binCounts([start-1,...edges,t,t,end+1].map(time=>({time})),edges)
  assert.deepEqual(bins,[...Array(59).fill(1),3])
})
test('calendar years handle leap days and date-only bins stay aligned',()=>{
  assert.equal(shiftYears(t,1),Date.parse('2025-02-28T05:10:59.500Z'))
  const {start,end,edges}=timeGrid(t,t,'10Y',0,'published')
  assert.equal(start,Date.parse('2014-03-01'))
  assert.equal(end,Date.parse('2024-03-01'))
  assert.ok(edges.every(n=>n%DAY===0))
  assert.throws(()=>timeGrid(t,t,'custom',0,'published',{from:t,to:t+DAY}))
})
test('custom periods preserve both exact edges and loaded can include a single instant',()=>{
  const g=timeGrid(t,t,'custom',0,'registered',{from:t,to:t+93101})
  assert.equal(g.edges.at(-1),t+93101)
  assert.equal(g.edges[0],t)
  assert.equal(binCounts(g.edges.map(time=>({time})),g.edges).reduce((a,b)=>a+b),72)
  assert.deepEqual(binCounts([{time:t}],timeGrid(t,t,'loaded',0,'discovered').edges),[1])
})
test('each basis omits missing or imprecise dates and the CSV preserves registration',()=>{
  const p={time:t,title:'Quantum',journal:'Science',place:['Munich','DE',48,11],published:'2024-02-28',updated:t+1000}
  const papers=[p,{time:t-1000,published:'2024-02'}]
  assert.equal(exactDate('2023-02-29'),undefined)
  assert.deepEqual(dated(papers,'published').map(r=>r.time),[Date.parse(p.published)])
  assert.deepEqual(dated(papers,'discovered'),[])
  const rows=dated(papers,'updated')
  assert.deepEqual(rows.map(r=>r.time),[t+1000])
  for(const time of [t,t+1000])assert.ok(toCSV(rows).includes(new Date(time).toISOString()))
})
test('refresh jobs require a public repository and use the standard Ubuntu runner',()=>{
  for(const file of readdirSync('.github/workflows').filter(name=>/\.ya?ml$/.test(name))){
    const yaml=readFileSync('.github/workflows/'+file,'utf8')
    assert.match(yaml,/^    if: .*github\.event\.repository\.visibility == 'public'$/m)
    assert.deepEqual(yaml.match(/runs-on:.*/g),['runs-on: ubuntu-latest'])
    assert.doesNotMatch(yaml,/uses: actions\/(?:upload-artifact|cache)@/)
    assert.match(yaml,/package-manager-cache: false/)
  }
})
