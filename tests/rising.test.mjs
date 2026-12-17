// tests/rising.test.mjs • run with node tests/rising.test.mjs
import {rank, cleanLink, fromHN} from "../lib/rising.mjs"
let passed = 0
function check(value, name) {
  if (!value) throw Error(name)
  passed++
}
const minute = 60000, day = 86400000
const now = Date.parse("2026-12-17T10:20:00.000Z")
const post = {
  title:"Robot grasping after a camera shift",
  url:"https://newlab.example/report?utm_source=x",
  published:now-1,
  text:"We evaluated 80 robots on shelf picking. We compared two camera positions across the same test scenes and released the raw data. We found a repeatable drop in accuracy under shadows. Limitations include the use of one gripper and one task."
}
const first = (rows, previous = {}, time = now, votes = {}) =>
  rank(rows,previous,time,votes).articles[0]
const a = first([post])
check(a?.basis === "Feed evidence" && a.points === 0, "no votes required")
check(a?.published === now-1 && a.discussed === null, "exact publication")
check(first([{...post,publisherRank:1}]).score === a.score, "rank cannot help")
check(!first([{...post,title:"Top 10 AI tools"}]), "listicle")
check(!first([{...post,title:"Weekly forecast",text:"A weather report."}]), "off topic")
check(!first([{...post,published:now+1}]), "future")
check(!first([{...post,published:now-day}]), "half-open recency boundary")
check(first([{...post,published:now-day+1}]), "one ms inside window")
check(cleanLink("https://www.newlab.example/report/#h").key === a.key, "fragment and slash")
check(cleanLink("https://newlab.example/report?a=1").key !== a.key, "meaningful parameter")
check(!cleanLink("javascript:alert(1)") && !cleanLink("https://bad.example@spoof.example/report"), "safe links")
const story = fromHN({objectID:"17",url:"https://newlab.example/report",
  title:"Robot grasping benchmark",points:2,num_comments:1,created_at_i:now/1000-1800})
const before = rank([story],{},now-12*minute)
check(!before.articles.length && before.history["17"], "track quiet entries")
const changed = {...story,points:13,comments:4}
const recent = first([changed],before.history)
check(recent?.change.dp === 11 && recent.change.dc === 3 && recent.change.elapsed === 12*minute, "actual deltas")
check(recent?.basis === "Discussion growing" && recent.published === null, "growth independent of publisher")
check(!first([changed],{},now), "no invented growth")
check(!first([changed],before.history,now+19*minute), "no stale baseline")
check(!first([{...changed,points:500,title:"AI is the future"}],before.history), "viral without substance")
const merged = rank([post,changed],{},now)
check(merged.articles.length === 1 && merged.articles[0].comments === 4, "merge sources")
check(first([post,{...changed,points:500}],{},now).change === null, "cold start")
const dayOnly = {...post,published:undefined,publishedDay:"2026-12-09"}
const old = first([dayOnly,{...story,points:60,comments:16}])
check(old?.label === "Resurfacing" && old.published === null && old.publishedDay === "2026-12-09", "calendar precision")
check(!first([dayOnly]), "old article without new discussion")
const essay = {...post,title:"The hidden costs of startup pricing",text:
 "We interviewed founders about pricing. In practice, procurement incentives explain the gap between stated and realized prices. A counterexample is the team that kept one price per seat and grew through self-service adoption."}
check(first([essay])?.topic === "Startups", "qualitative insight")
check(!first([post],{},now,{[a.key]:{topic:a.topic,vote:-1}}), "personal dismissal")
const many = [post,{...post,url:post.url.replace("report","r2")},{...post,url:post.url.replace("report","r3")},
  {...post,url:"https://other.example/new",published:now-2*minute}]
const list = rank(many,{},now).articles
check(list.length===4 && list[2].domain === "other.example","diversity without deleting results")
check(first([post],{},now+360*minute).score===a.score/2,"six hour half-life")
const seen = first([{...dayOnly,publishedDay:"2026-12-17",observed:now-60000}])
check(seen?.label === "First seen" && seen.published === null && seen.seen === now-60000,"no made-up midnight")
check(!first([{...dayOnly,observed:now}]),"older day first seen today")
check(!first([{...dayOnly,publishedDay:"2026-02-29",observed:now}]),"invalid calendar date")
const slowRun = first([{...changed,polledAt:now-10000}],before.history)
check(slowRun?.change.elapsed===12*minute-10000,"source read time excludes processing")
check(first([{...changed,points:1000,comments:35,title:"A sponsored AI research benchmark"}])===undefined,"advertising")
check(!first([{...post,url:"https://github.com/user/repo"}]),"exclude repository links")
check(!first([{...post,title:"Show HN: a new AI product"}]),"exclude launches")
const linked = {...essay,text:essay.text.replace("We interviewed","We spoke to") +
  ' <a href="https://first.example/pricing">Data</a> <a href="https://second.example/notes">Notes</a>'}
check(first([linked])?.basis === "Feed evidence","keep citations in HTML")
check(!first([{...linked,text:linked.text.replace("second.example","first.example")}]),"distinct sources required")
console.log(passed+" checks passed")
