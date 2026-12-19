import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {journalMatches,selection,selectedVenue,accepts,defaults} from '../lib/venues.ts'
import {mapWorks,worksURL,journalWindow} from '../lib/journal-works.ts'
import {dataUrl,normalize} from '../lib/research.ts'

const rows=selection.journals
test('journal selection has distinct identifiers and covers all fields',()=>{
  assert.equal(rows.length,1000)
  assert.equal(new Set(rows.map(s=>s.id)).size,rows.length)
  const serials=rows.flatMap(s=>s.issns)
  assert.equal(new Set(serials).size,serials.length)
  assert.equal(Object.keys(selection.fields).length,27)
  for(const id of Object.keys(selection.fields)){
    const list=journalMatches('',id)
    assert.ok(list.length>=(id==='0'?5:20))
    assert.ok(list.every(j=>String(j.field)===id))
  }
  for(const j of rows){
    assert.match(j.id,/^S\d+$/)
    assert.ok(j.issns.length)
    for(const i of j.issns){
      assert.match(i,/^\d{4}-\d{3}[0-9X]$/)
      assert.equal(selectedVenue('Other spelling',[i]),j.name)
    }
  }
  assert.equal(rows.filter(j=>j.reason==='baseline').length,138)
  assert.equal(rows.filter(j=>j.reason==='ranked').length,850)
  assert.equal(rows.filter(j=>j.reason==='specialty').length,12)
  assert.equal(journalMatches('anatomy').length,6)
  assert.equal(journalMatches('Biomechanics').length,6)
  assert.equal(journalMatches('00219290')[0].name,'Journal of Biomechanics')
})
test('new Crossref records prefer exact serials over conflicting titles',()=>{
  assert.ok(new URL(dataUrl(1,2)).searchParams.get('select').split(',').includes('ISSN'))
  const directory=JSON.parse(readFileSync('public/places.json'))
  const p=normalize({title:['Study'],DOI:'10.1234/abc',author:[{affiliation:[{name:'University of Oxford'}]}],
    created:{timestamp:10},ISSN:['0021-9290'],'container-title':['Alternate title']},directory)
  assert.ok(accepts(p,defaults))
  assert.ok(!accepts({...p,journal:'Nature',issns:['0000-0000']},defaults))
  assert.ok(!accepts({...p,kind:'Posted content'},defaults))
  assert.equal(selectedVenue('Journal of Anatomy'), 'Journal of Anatomy')
  assert.equal(selectedVenue('Journal of Anatomy Reports'),undefined)
})
test('12-month lookups use only selected source IDs, published dates and exact institution locations',()=>{
  const range=journalWindow(Date.UTC(2024,1,29))
  assert.deepEqual(range,{from:'2023-03-01',to:'2024-02-29'})
  assert.deepEqual(journalWindow(Date.UTC(2026,11,31)),{from:'2026-01-01',to:'2026-12-31'})
  const journals=journalMatches('0021-9290')
  const url=worksURL(journals,range,2)
  assert.equal(url.origin,'https://api.openalex.org')
  assert.match(url.searchParams.get('filter'),/primary_location.source.id:S181675524,.*has_doi:true,is_retracted:false/)
  assert.equal(url.searchParams.get('page'),'2')
  assert.throws(()=>worksURL([],range,1))
  assert.throws(()=>worksURL([{id:'S1,filter:bad'}],range,1))
  const work={title:'One study',publication_date:range.to,doi:'https://doi.org/10.1000/aB',
    primary_location:{source:{id:'https://openalex.org/'+journals[0].id}},
    authorships:[{author:{display_name:'Unmatched'},institutions:[]},
      {author:{display_name:'Second'},institutions:[{ror:'https://ror.org/abc',display_name:'Known place'}]}]}
  const results=[work,{...work,doi:'10.1000/ab'},...[
    {is_retracted:true},{primary_location:{}},{publication_date:'2023-02-28'},{authorships:[]}
  ].map((v,i)=>({...work,doi:'10.1000/x'+i,...v}))]
  const page=mapWorks({meta:{count:6},results},{ror:{abc:0},locations:[['Oxford','GB',51,-1]]},journals,range)
  assert.equal(page.rows.length,1)
  assert.equal(page.rows[0].author,'Second')
  assert.equal(page.rows[0].doi,'10.1000/ab')
  assert.equal(page.rows[0].time,Date.parse(range.to))
  assert.equal(page.rows[0].registered,undefined)
  assert.throws(()=>mapWorks({results}, {},journals,range))
})
test('dated specialist sample has mapped DOI evidence for every reserved title',()=>{
  const {range,rows:works}=JSON.parse(gunzipSync(readFileSync('public/specialty.bin')))
  assert.deepEqual(range,journalWindow(Date.parse(range.to)))
  assert.equal(new Set(works.map(p=>p.doi)).size,works.length)
  const sources=new Map(rows.filter(j=>j.reason==='specialty').map(j=>[j.id,j.name]))
  assert.deepEqual(new Set(works.map(p=>p.sourceId)),new Set(sources.keys()))
  for(const p of works){
    assert.equal(sources.get(p.sourceId),p.journal)
    assert.ok(p.published>=range.from&&p.published<=range.to)
    assert.ok(p.place[0]&&p.author&&p.affiliation&&p.doi)
  }
})
