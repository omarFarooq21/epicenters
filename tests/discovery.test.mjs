import {test} from 'node:test'
import assert from 'node:assert/strict'
import {searchTerms,searchIndex} from '../lib/semantic.ts'
import {searchURL,readPage,fetchPage} from '../lib/discovery.ts'
import {accepts,defaults} from '../lib/venues.ts'

const antenna='Multiple antenna'
const mockWork={type:'article',doi:'https://doi.org/10.1109/x.123',title:'MIMO-OFDM for wireless systems',
  publication_date:'1997-04-04',primary_topic:{id:'https://openalex.org/T10125',display_name:'MIMO-OFDM Transmission'},
  primary_location:{source:{type:'journal',display_name:'IEEE Trans. Wireless Commun.',issn:['1536-1276']}}}
const readWorks=results=>readPage('OpenAlex',{results,meta:{count:320}},1)

test('untracked searches preserve qualifying words, short boundaries and scientific context',()=>{
  assert.ok(searchTerms('Multi-antenna').includes('mimo'))
  assert.ok(searchTerms('Multiple antennas').includes('multiple input multiple output'))
  assert.ok(searchTerms('MIMO channel estimation').includes('multiple antenna channel estimation'))
  assert.ok(searchTerms('BCI classification').includes('brain computer interface classification'))
  assert.ok(!searchTerms('brain').includes('artificial intelligence'))
  const rows=['Massive MIMO systems','MIMO channel estimation','Mimotion','Xiaomi MiMo language model',
    'Multiple input multiple output support vector regression','Multi-antenna receivers'].map((title,i)=>({
    title,url:'https://example.com/'+i,orgs:[],kind:'Repository',detail:'',date:'2020-01-02',context:''}))
  assert.deepEqual(new Set(searchIndex(rows)(antenna)),new Set([rows[0],rows[1],rows[5]]))
  assert.deepEqual(searchIndex(rows)('multiple antenna channel estimation'),[rows[1]])
  assert.equal(searchIndex(rows)('MIMO')[0],rows[0])
})

test('historical articles require no map coordinates and journal filtering remains strict',()=>{
  const results=[mockWork,{...mockWork,is_retracted:true},{...mockWork,doi:'javascript:alert(0)'}]
  const {rows}=readWorks(results)
  assert.equal(rows.length,1)
  assert.equal(rows[0].date,'1997-04-04')
  assert.equal(rows[0].topic.id,'T10125')
  assert.ok(accepts(rows[0],defaults))
  const preprint=readWorks([{...mockWork,type:'preprint'}]).rows[0]
  assert.equal(accepts(preprint,defaults),false)
  assert.equal(accepts(preprint,{selected:false,hideArxiv:true}),true)
  const other=readWorks([{...mockWork,primary_location:{source:{display_name:'arXiv',type:'repository'}}}]).rows[0]
  assert.equal(accepts(other,{selected:false,hideArxiv:true}),false)
  assert.equal(accepts(other,{selected:false,hideArxiv:false}),true)
  assert.ok(readWorks(Array(100).fill(mockWork)).more)
})

test('remote and local papers deduplicate by DOI and the active search can exceed 120 results',()=>{
  const [remote]=readWorks([mockWork]).rows
  const local={...remote,url:'http://dx.doi.org/10.1109/X.123'}
  const index=searchIndex([local])
  assert.equal(index(antenna,Infinity,[remote]).length,1)
  const archive=Array.from({length:5101},(_,n)=>({...local,title:n<5000?'unrelated':'Antenna arrays',url:'https://doi.org/10.1234/'+n}))
  assert.equal(searchIndex(archive,undefined,5000)('antenna arrays',Infinity).length,101)
  assert.equal(searchIndex(archive)('unrelated',Infinity).length,5000)
})

test('search URLs remain on fixed public hosts and do not impose date or affiliation filters',async t=>{
  const q=searchTerms(antenna)
  const url=searchURL('OpenAlex',q,2)
  assert.equal(url.origin,'https://api.openalex.org')
  assert.match(url.searchParams.get('search'),/"mimo"/)
  assert.doesNotMatch(url.searchParams.get('filter'),/date|institutions/)
  assert.equal(url.searchParams.get('page'),'2')
  assert.equal(searchURL('Crossref',q,2).searchParams.get('offset'),'100')
  assert.throws(()=>searchURL('OpenAlex',q,101))
  assert.throws(()=>searchURL('GitHub',['filter:injected']))
  const mock=t.mock.method(globalThis,'fetch',async()=>Response.json({results:[mockWork],meta:{count:1}}))
  const page=await fetchPage('OpenAlex',q,1,new AbortController().signal)
  assert.equal(page.rows.length,1)
  const [target,options]=mock.mock.calls[0].arguments
  assert.ok(!target.href.includes('api_key'))
  assert.equal(options.credentials,'omit')
  assert.equal(options.redirect,'error')
  mock.mock.mockImplementation(async()=>new Response(null,{status:429}))
  await assert.rejects(fetchPage('OpenAlex',q,1,new AbortController().signal),/429/)
})

test('malformed provider responses and unsafe links do not enter the feed',()=>{
  assert.throws(()=>readPage('OpenAlex',{},1))
  assert.throws(()=>readPage('GitHub',{message:'rate limited'},1))
  const hits=['javascript:alert(1)','https://user@a.example/path','https://news.example/ok'].map(url=>({
    objectID:'123',url,title:'Wireless systems',created_at:'2023-02-01'}))
  assert.equal(readPage('Hacker News',{hits},1).rows.length,1)
  const items=[{full_name:'one/two',html_url:'javascript:alert(0)'},{full_name:'bad/name#'},{full_name:'a/b',fork:true}]
  assert.deepEqual(readPage('GitHub',{items},1).rows.map(r=>r.url),['https://github.com/one/two'])
  const paper=readPage('Crossref',{message:{items:[{type:'journal-article',title:['Antenna array'],
    DOI:'10.1109/mimo',ISSN:['1536-1276'],'container-title':['Alternate title'],published:{'date-parts':[[2000,2,29]]}}]}},1).rows[0]
  assert.ok(accepts(paper,defaults))
  assert.equal(paper.date,'2000-02-29')
})

import {registrationRange} from '../lib/archive.ts'
test('registration history starts with the latest loaded timestamp and uses UTC across dates',()=>{
  const now=Date.parse('2026-12-19T17:10:00Z')
  assert.deepEqual(registrationRange(Date.parse('2026-12-19T16:58:52Z'),now),
    {from:'2026-12-19T10:58',through:'2026-12-19T16:58'})
  assert.deepEqual(registrationRange(Date.parse('2026-12-19T01:15Z'),now),
    {from:'2026-12-18T19:15',through:'2026-12-19T01:15'})
  assert.equal(registrationRange(0,now).through,'2026-12-19T17:10')
  assert.equal(registrationRange(now+600000,now).through,'2026-12-19T17:10')
})
test('an antenna journal alone does not turn a multi-source paper into a multi-antenna match',()=>{
  const row={title:'New multi-source ocean temperature model',detail:'IEEE Transactions on Antennas and Propagation',
    orgs:[],context:'',kind:'Paper',date:'2026-01-02'}
  assert.equal(searchIndex([row])(antenna).length,0)
})
