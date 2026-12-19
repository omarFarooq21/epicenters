import test from 'node:test'
import assert from 'node:assert/strict'
import {favorites,learn,blogAffinity,inferCategory,readInterests,readingPicks} from '../lib/interests.ts'
import {searchIndex,searchTerms,prepareVectors} from '../lib/semantic.ts'
import {mixedResults,readPage,searchURL,sourceNames} from '../lib/discovery.ts'

const article=(title,id=title)=>({title,kind:'Article',date:'2026-01-02',url:'https://example.com/'+id,detail:'',orgs:[],context:''})
const paper=title=>({...article(title),kind:'Paper'})

test('Hub links use verified route shapes even when a provider returns arbitrary URLs',()=>{
  const input={id:'lab/model-1.0',private:false,likes:10,createdAt:'2026-03-07T10:12:30Z',url:'https://unrelated.example/'}
  for(const [provider,path,resource,route] of [
    ['HF models','models','Model',''],['HF datasets','datasets','Dataset','datasets/'],['HF Spaces','spaces','Space','spaces/']
  ]){
    const url=searchURL(provider,['robotics'])
    assert.equal(url.origin+url.pathname,'https://huggingface.co/api/'+path)
    assert.equal(url.searchParams.get('search'),'robotics')
    const {rows,more}=readPage(provider,[input,{...input,private:true},{...input,disabled:true},null,
      ...['','lab/../abc','https://foo','//bad','lab/name?q=1','%2F','example.com#/path','a/b/c','a/..','bad name'].map(id=>({id}))],1)
    assert.equal(rows.length,1)
    assert.equal(rows[0].url,'https://huggingface.co/'+route+input.id)
    assert.equal(rows[0].resource,resource)
    assert.equal(rows[0].date,'2026-03-07')
    assert.equal(more,false)
    assert.throws(()=>readPage(provider,{error:'limited'},1))
  }
  assert.deepEqual(sourceNames(['OpenAlex','HF models','HF Spaces']),['OpenAlex','Hugging Face'])
})

test('Hub resources require lexical or alias support and wireless context for multiple antennas',()=>{
  const terms=searchTerms('Multiple antenna')
  assert.equal(searchURL('HF datasets',terms).searchParams.get('search'),'mimo channel')
  const rows=readPage('HF models',['XiaomiMiMo/MiMo-V2','radio/semantic-mimo-ofdm','org/mimo','org/model','lab/LLM-inference'].map(id=>({id})),1).rows
  const index=searchIndex(rows,()=>new Float32Array([1]))
  assert.deepEqual(index('Multiple antenna'),[rows[1]])
  assert.deepEqual(index('large language model inference'),[rows[4]])
  assert.deepEqual(index('unrelated'),[])
})

test('each available kind has a visible hit without duplicates or losing within-kind rank',()=>{
  const papers=Array.from({length:28},(_,i)=>paper('robotics '+i))
  const blog=article('robotics news'),repo={...article('robotics code'),kind:'Repository'}
  const hub=readPage('HF datasets',[{id:'lab/robotics'}],1).rows[0]
  const input=[repo,...papers,blog,hub]
  const mixed=mixedResults(input)
  assert.deepEqual(mixed.slice(0,4),[papers[0],blog,repo,hub])
  assert.deepEqual(mixed.filter(x=>x.kind==='Paper'),papers)
  assert.equal(new Set(mixed).size,input.length)
})

test('semantic preparation is bounded and cancellable, late pages reuse local matches',async()=>{
  const rows=[paper('robotics'),paper('astronomy'),paper('space')]
  const ctrl=new AbortController()
  let calls=0
  const encode=()=>{calls++;return new Float32Array([0])}
  const vectors=await prepareVectors(rows,encode,2,ctrl.signal)
  assert.equal(vectors.size,2)
  const index=searchIndex(rows,encode,2,vectors)
  assert.equal(calls,2)
  const blog=article('robotics blog')
  assert.deepEqual(index('robotics'),[rows[0]])
  assert.equal(index('robotics',Infinity,[blog]).length,2)
  assert.deepEqual(index('robotics'),[rows[0]])
  assert.deepEqual(index('space'),[rows[2]])
  ctrl.abort()
  assert.equal(await prepareVectors(rows,encode,3,ctrl.signal),undefined)
})

test('interests require matching paper evidence and store a bounded category only',()=>{
  const q='multiple antenna propagation'
  assert.equal(inferCategory(q,[{title:'MIMO channels'}]),'Wireless & networks')
  assert.equal(inferCategory('gait biomechanics',[{title:'Human gait'}]),'Life sciences')
  assert.equal(inferCategory('LLM',[{title:'Learning',topic:{name:'Language models'}}]),'AI & ML')
  assert.equal(inferCategory('robotics',[]),undefined)
  assert.equal(inferCategory('robotics',[{title:'New York energy policy'}]),undefined)
  assert.equal(inferCategory('robotics@example.org',[{title:'Robot learning'}]),undefined)
  assert.equal(inferCategory('Cambridge',[{title:'Cambridge robotics'}]),undefined)
  let profile={}
  for(let n=0;n<20;n++)profile=learn(profile,'Wireless & networks',500)
  assert.deepEqual(profile,{'Wireless & networks':{score:5,day:500}})
  assert.equal(blogAffinity(profile,article('Antenna design'),507),2.5)
  assert.equal(blogAffinity(profile,article('Robotics'),507),0)
  assert.deepEqual(favorites(profile,530),[])
  const raw={...profile,query:q,Robotics:{score:1,day:900},Computing:{score:100,day:500}}
  assert.deepEqual(readInterests(raw,501),profile)
  assert.deepEqual(readInterests(raw,530),{})
})

test('related reading excludes unsafe, hidden and duplicate articles, and disappears on reset',()=>{
  const profile=learn({},'Robotics')
  const hit=article('New actuator'),hidden=article('Robot navigation'),suggestion=article('Robot learning')
  const blocked=new Set([hidden.url])
  const edition=[suggestion,hit,article('Oil'),hidden,paper('Robotics'),{...suggestion,url:'javascript:bad()'}]
  assert.deepEqual(readingPicks(profile,[hit],edition,blocked),[hit,suggestion])
  assert.deepEqual(readingPicks({},[hit],edition,blocked),[])
})
