// scripts/update-rising.mjs
import {rank, cleanLink} from "../lib/rising.mjs"
import {download, submissions} from "./blog-sources.mjs"
import Parser from "rss-parser"
import {readFile, writeFile, rename} from "node:fs/promises"

const parser = new Parser({customFields:{item:[["published","originalDate"],["dc:date","dcDate"]]}})
const output = "public/rising.json"
async function previousFile() {
  try { return JSON.parse(await readFile(output,"utf8")) }
  catch (e) { if (e.code !== "ENOENT") throw e; return {} }
}

async function feed(config) {
  const url = new URL(config.feed)
  if (url.protocol !== "https:" || url.username || url.password) throw Error("Feed must use HTTPS")
  const xml = await download(url)
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw Error("Unexpected XML declarations")
  const atom = /<(?:[a-z]+:)?feed[\s>]/i.test(xml)
  const data = await parser.parseString(xml)
  const rows = []
  for (const p of data.items) {
    const link = cleanLink(p.link)
    if (!link || link.domain !== config.domain || !p.title) continue
    // An Atom update timestamp can describe an edit. Require the original date.
    const raw = String(p.originalDate || (atom ? "" : p.pubDate || p.dcDate) || "").trim()
    const item = {title:p.title, url:p.link, text:p["content:encoded"] || p.content || p.summary || ""}
    // fast.ai's feed encodes midnight in the publisher's time zone.
    const localDate = config.domain === "fast.ai" && /\/posts\/(\d{4}-\d\d-\d\d)-/.exec(p.link)
    if (localDate) item.publishedDay = localDate[1]
    else if (/^\d{4}-\d\d-\d\d$/.test(raw)) item.publishedDay = raw
    else if (/(?:Z|UTC|GMT|[+-]\d\d:?\d\d)$/i.test(raw)) item.published = Date.parse(raw)
    else continue
    if (item.publishedDay || Number.isFinite(item.published)) rows.push(item)
  }
  return rows
}

async function main() {
  const old = await previousFile()
  const configs = JSON.parse(await readFile("data/rising-feeds.json","utf8"))
  const until = Math.floor(Date.now()/1000) + 1
  const queue = [{name:"Hacker News", run:()=>submissions(until-86401,until)},
    ...configs.map(c=>({name:c.domain,run:()=>feed(c)}))]
  const items = [], failed = []
  let ok = 0
  async function worker() {
    while (queue.length) {
      const job = queue.shift()
      try {
        const batch = await job.run()
        if (!batch.length) throw Error("Empty source")
        items.push(...batch)
        ok++
      } catch (e) {
        failed.push(job.name)
        console.warn(job.name,e.message)
      }
    }
  }
  await Promise.all(Array.from({length:5},worker))
  if (!ok) throw Error("All sources unavailable. Preserving previous snapshot.")
  const generated = Date.now()
  const observedDays = {}
  for (const item of items) {
    if (!item.publishedDay) continue
    const key = cleanLink(item.url).key + "|" + item.publishedDay
    const observed = old.observedDays?.[key] ?? generated
    if (new Date(observed).toISOString().slice(0,10) !== item.publishedDay) continue
    item.observed = observed
    observedDays[key] = observed
  }
  const next = rank(items,old.history,generated)
  const failedSet = new Set(failed)
  if (failedSet.has("Hacker News")) {
    for (const [id,samples] of Object.entries(old.history || {})) {
      if (!/^\d+$/.test(id)) continue
      const usable = samples.filter(([t])=>generated-t <= 1800000)
      if (usable.length) next.history[id] = usable
    }
  }
  const keys = new Set(next.articles.map(a=>a.key))
  const stale = (old.articles || []).filter(a=>!keys.has(a.key) &&
    generated - a.activityTime < 86400000 &&
    (failedSet.has(a.domain) || (a.discussed && failedSet.has("Hacker News"))))
    .map(a=>({...a,staleSince:a.staleSince || old.generated,change:null}))
  const result = {...next, generated, failed, observedDays, articles:[...next.articles,...stale]}
  await writeFile(output+".tmp",JSON.stringify(result))
  await rename(output+".tmp",output)
}

await main()
