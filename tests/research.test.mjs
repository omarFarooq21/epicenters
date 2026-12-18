import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {mergeLists,normalize,cityKey,dataUrl} from '../lib/research.ts'
const directory=JSON.parse(readFileSync('public/places.json'))
const rows=JSON.parse(readFileSync('public/snapshot.json'))
const now=Date.UTC(2026,11,17,0,1,1)
const record=(...names)=>({DOI:'10.1234/abc',title:['Test <b>paper</b>'],created:{timestamp:now},author:names.map(name=>({given:'A',family:'Watson',affiliation:[{name}]}))})
test('real snapshot contains unique papers sorted by DOI registration with geographic coordinates',()=>{
 assert.ok(rows.length>100)
 assert.equal(new Set(rows.map(p=>p.doi.toLowerCase())).size,rows.length)
 rows.forEach((p,i)=>{
   assert.ok(p.place[0]&&p.place[1]&&Math.abs(p.place[2])<=90&&Math.abs(p.place[3])<=180)
   assert.ok(!i||rows[i-1].time>=p.time)
   assert.ok(p.title&&p.doi&&p.affiliation&&p.match)
 })
})
test('select the first matchable affiliation, never use an unmatched author or publisher',()=>{
 const r=normalize(record('Independent author','Sapienza University of Rome','University of Oxford'),directory)
 assert.equal(r.place[0],'Rome')
 assert.equal(r.title,'Test paper')
 assert.equal(normalize(record('Unmatched Institution'),directory),null)
})
test('UK affiliations resolve to the same GB city across country names and abbreviations',()=>{
 for(const area of ['United Kingdom','U.K.','UK','GB','England']){
   const p=normalize(record('Department, Oxford, '+area),directory)
   assert.deepEqual(p?.place.slice(0,2),['Oxford','GB'])
 }
})
test('US city and state keep namesakes separate',()=>{
 const ohio=normalize(record('Department, Kent, OH 44242, USA'),directory)
 const washington=normalize(record('Department, Kent, WA, United States'),directory)
 assert.ok(ohio.place[3]>-85&&washington.place[3]<-120)
 assert.notEqual(cityKey(ohio.place),cityKey(washington.place))
})
test('resolve a ROR and explicit city-country pair',()=>{
 const oxford=record('Example')
 oxford.author[0].affiliation[0].id=[{id:'https://ror.org/052gg0110'}]
 assert.equal(normalize(oxford,directory)?.place[0],'Oxford')
 assert.equal(normalize(record('Department of Statistics, Berlin, Germany'),directory).place[0],'Berlin')
})
test("refresh deduplicates DOI and retains older registrations",()=>{
 const [p]=rows
 const next={...p,doi:'10.1234/NEW',time:p.time+1000}
 const expired={...p,doi:'10.2222/foo',time:p.time-21600000}
 assert.deepEqual(mergeLists([p,expired],[next,{...p,doi:p.doi.toUpperCase()}]).map(p=>p.time),[next.time,p.time,expired.time])
 assert.deepEqual(mergeLists([],[]),[])
 const url=new URL(dataUrl(now-3600000,now))
 assert.match(url.searchParams.get('filter'),/from-created-date:2026-12-16T23:01:01,until-created-date:2026-12-17T00:01:01/)
})
import {windowFor,histogram,topic,toCSV,defaultInterval} from '../lib/analytics.ts'
test('five-minute polling and millisecond boundaries do not invent subsecond events',()=>{
 assert.equal(defaultInterval,300000)
 const {start,end}=windowFor(now,1)
 assert.equal(end-start,72)
 const bars=histogram([{time:now},{time:now},{time:now-1},{time:now+1}],start,1)
 assert.deepEqual(bars.slice(-2),[1,2])
 assert.equal(bars.reduce((s,n)=>s+n),3)
})
test('keeps over 5000 records and all registration days',()=>{
 const data=Array.from({length:6000},(_,i)=>({time:i*60000,doi:'10.1234/'+i}))
 assert.equal(mergeLists([],data).length,6000)
})
test('topic estimates and CSV quote escaping',()=>{
 const p={...rows[0],title:'=SUM("deep learning", 1)'}
 assert.equal(topic(p),'AI & machine learning')
 assert.ok(toCSV([p]).includes("'=SUM("))
 assert.ok(toCSV([p]).includes('""deep learning""'))
})
