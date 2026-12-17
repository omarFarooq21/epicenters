import {writeFile, rename} from 'node:fs/promises'
import {submissions} from './blog-sources.mjs'
import {cleanLink, diagnostics} from '../lib/rising.mjs'

const day = 86400
const until = Math.floor(Date.now()/1000)
const since = until - 90 * day
const unique = new Map()
const knownBlogs = new Set([
  'openai.com','anthropic.com','deepmind.google','simonwillison.net','lesswrong.com',
  'fast.ai','latent.space','spectrum.ieee.org','huggingface.co','martinfowler.com',
  'sebastianraschka.com','seangoedecke.com','dwarkesh.com','mistral.ai','eff.org',
  'vitalik.eth.limo','artificialanalysis.ai','machinelearning.apple.com','bair.berkeley.edu'
])
function isArticle({url,domain}, title, angle) {
  const path = new URL(url).pathname
  if (/^(status|lists|raw|docs|api|investor|careers|support)\./.test(domain) ||
      /\.(gov|gov\.uk)$/.test(domain) || /\.(pdf|txt|xml|json)$/i.test(path)) return false
  if (/^\/(login|pricing|products?|jobs|events|models|leaderboard|docs|incidents|api)(\/|$)/i.test(path)) return false
  if (/^(blogs?|research|newsletter)\./.test(domain) ||
      /\.(substack\.com|wordpress\.com|github\.io)$/.test(domain) ||
      /\/(blogs?|posts?|p|essays?|writing|insights|articles?|notes?|engineering|research|analysis)\//i.test(path)) return true
  if (knownBlogs.has(domain)) return true
  return angle || /^(how |why |what |my |we |i |lessons |on )/i.test(title)
}

// Keep only the strongest HN discussion of each distinct article.
for (let end = until; end > since; end -= 7 * day) {
  const batch = await submissions(Math.max(since, end - 7 * day), end, 10)
  for (const story of batch) {
    const link = cleanLink(story.url)
    if (!link || link.domain === 'hamzamawazkhan.github.io' || !story.title) continue
    const info = diagnostics(story.title, '')
    if (!info || !isArticle(link, story.title, info.angle)) continue
    const ageDays = (until - story.discussed / 1000) / day
    const attention = Math.log2(1 + story.points) + 0.6 * Math.log2(1 + story.comments)
    const impact = attention * 2 ** (-ageDays/45) * (info.angle ? 1.25 : 1)
    if ((unique.get(link.key)?.impact || 0) >= impact) continue
    unique.set(link.key, {
      domain:link.domain, title:story.title.slice(0,350), url:link.url, topic:info.topic,
      id:story.id, points:story.points, comments:story.comments, impact
    })
  }
}

// Reward repeated impact while limiting the advantage of volume.
const domains = new Map()
for (const item of [...unique.values()].sort((a,b)=>b.impact-a.impact)) {
  const row = domains.get(item.domain) || {...item, score:0, count:0}
  row.count++
  if (row.count <= 5) row.score += item.impact / row.count
  domains.set(item.domain, row)
}
const publishers = [...domains.values()].sort((a,b)=>b.score-a.score || a.domain.localeCompare(b.domain))
  .slice(0,250).map(({impact,score,...row}, index)=>({...row,rank:index+1}))
if (publishers.length < 250) throw Error('Insufficient publishers. Preserving previous ranking.')
const file = 'public/publishers.json'
await writeFile(file+'.tmp',JSON.stringify({generated:Date.now(),since:since*1000,until:until*1000,publishers}))
await rename(file+'.tmp',file)
console.log('Ranked', domains.size, 'publishers from',unique.size,'eligible articles.')
