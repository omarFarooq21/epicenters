// lib/rising.mjs
const minute = 60_000
const day = 1440 * minute
const topics = [
  ["Robotics", /\b(robot\w*|embodied ai|autonomous vehicles?|manipulation polic\w*|sim.to.real|locomotion|physical ai|humanoids?)\b/i],
  ["Startups", /\b(startups?|founders?|bootstrapp\w*|saas|venture capital|product.market fit|customer acquisition|unit economics|seed round)\b/i],
  ["Technology & society", /\b(privacy|surveillance|disinformation|regulation|technolog\w* policy|labor market|labour market|copyright|antitrust|automation|platform power|algorithmic bias|digital rights)\b/i],
  ["AI & ML", /\b(ai|artificial intelligence|machine learning|deep learning|ml|llms?|vla|vlms?|transformers?|reinforcement learning|foundation models?|generative models?|neural net\w*|inference|agentic|diffusion models?|gpus?|openai|deepmind|anthropic|claude|gpt|gemini|model training|coding agents?)\b/i]
]
const method = /\b(measured|tested|benchmarked|audited|trained|compared|interviewed|replicated|evaluated|analy[sz]ed|surveyed|reproduced|experiment\w*|case stud\w*|postmortem|field stud\w*|ablation\w*|controlled trial|data from)\b/i
const metric = /(?:\d(?:[.,]\d+)?\s*(?:%|×|ms\b|tokens?\b|hours?\b)|\b\d[\d,.]*\s+(?:runs?|models?|tasks?|accounts?|trials?|robots?|firms?|teams?|people|patients?|workers?|companies|interviews?|deployments?|samples?|founders?|users?|papers?|customers?|endpoints?|participants?|episodes?|registries)\b)/i
const caveat = /\b(limitations?|confound\w*|failed|failure modes?|counterexamples?|trade.offs?|caveats?|bias|counterargument|uncertainty|contrary|limitations of|did not|could not)\b/i
const analysis = /\b(because|evidence suggests|mechanism|in practice|our findings|we found|incentives|implications|our results|we argue|caused by|explains why|we observed)\b/i
const artifact = /\b(source code|replication files|raw data|methodology|reproducible|dataset|evaluation harness|training scripts?|open weights|supplementary material)\b/i
const hype = /\b(sponsored|affiliate links?|promo code|discount code|sign up now|you won.t believe|will blow your mind|best ai tools|top \d+ (?:ai )?tools|limited.time offer|buy now|press release)\b/i

export function cleanLink(value) {
  // Conservative ASCII/punycode host and normal HTTP(S) article paths.
  const raw = String(value || "").trim()
  if (raw.length > 3000 || /[\s\\<>"\x00-\x1f]/.test(raw)) return
  const match = /^(https?):\/\/((?:[a-z0-9][a-z0-9-]*\.)+[a-z]{2,63})(\/[^?#]*)?(?:\?([^#]*))?(?:#.*)?$/i.exec(raw)
  if (!match) return
  const [,scheme,host,path = "/",query = ""] = match
  const domain = host.toLowerCase().replace(/^www\./, "")
  if (/(^|\.)(github\.com|gitlab\.com|arxiv\.org|bsky\.app|vimeo\.com|wikipedia\.org|docs\.google\.com|drive\.google\.com|producthunt\.com|apps\.apple\.com|play\.google\.com|archive\.org|archive\.is|news\.google\.com)$/.test(domain)) return
  if (domain === "huggingface.co" && !path.includes("/blog/")) return
  if (/\.(?:zip|tar|gz|png|jpg|gif|mp4|mp3)$/i.test(path)) return
  if (/(^|\.)(twitter\.com|x\.com|facebook\.com|instagram\.com|linkedin\.com|reddit\.com|youtube\.com|youtu\.be|t\.co|bit\.ly|news\.ycombinator\.com)$/.test(domain)) return
  const params = query.split("&").filter(x => x && !/^(?:utm_[^=]+|gclid|fbclid|mc_cid|mc_eid)=/i.test(x))
  const suffix = params.length ? "?" + params.join("&") : ""
  if (path === "/" && !suffix) return
  const key = domain + path.replace(/\/$/, "") + suffix
  const url = scheme.toLowerCase() + "://" + host + path + suffix
  return {domain, key, url}
}

export function fromHN(hit) {
  return {
    id: String(hit.objectID), title: hit.title, url: hit.url, text: hit.story_text || "",
    discussed: hit.created_at_i * 1000, points: hit.points, comments: hit.num_comments
  }
}

export function diagnostics(title, body, citations = 0) {
  if (/^(?:Show|Ask|Launch|Tell) HN:/i.test(title)) return
  const full = (title + " " + body).replace(/https?:\/\/\S+/g," ")
  const topic = topics.find(([,pattern]) => pattern.test(title))
    ?? topics.find(([,pattern]) => pattern.test(body.slice(0,800)))
  if (!topic || hype.test(full.slice(0, 800))) return
  const flags = [
    [method.test(full), "Method"],
    [metric.test(full), "Measurements"],
    [artifact.test(body), "Supporting material"],
    [caveat.test(body), "Limitations"],
    [analysis.test(body), "Analysis"]
  ]
  const [m, q, a, c, r] = flags.map(([yes]) => yes)
  const evidence = flags.filter(([yes]) => yes).map(([,label]) => label)
  const detailed = body.length >= 180
  const measured = m && q && (c || a || r)
  const essay = r && c && (m || citations >= 2)
  const early = detailed && (measured || essay)
  const angle = m || (c && r) || /\b(benchmark\w*|research|study|audit|lessons|findings|what went wrong|problem solving|deep dive|why\b.+\b(?:fail\w*|works?)|retrospective|from scratch)\b/i.test(title)
  return { topic: topic[0], evidence, early, angle }
}

function activity(item, previous, now) {
  if (!item.id) return {samples: [], change: null}
  const current = [now, item.points, item.comments]
  const kept = (previous || []).filter(([t]) => t >= now - 30 * minute && t < now)
  const base = kept.filter(([t]) => now - t >= 5 * minute)
    .sort(([x],[y]) => Math.abs(now - x - 15*minute) - Math.abs(now - y - 15*minute))[0]
  const samples = [...kept.slice(-30), current]
  if (!base) return {samples, change:null}
  const [t, p, c] = base
  const elapsed = now - t
  const dp = item.points - p, dc = item.comments - c
  const rate = (Math.max(0, dp) + 2 * Math.max(0, dc)) * 15 * minute / elapsed
  return {samples, change:{elapsed, dp, dc, rate}}
}

export function rank(items, prior = {}, now = Date.now(), feedback = {}) {
  const byLink = new Map(), history = {}, ranked = []
  const weights = new Map()
  for (const {topic, vote} of Object.values(feedback)) {
    if (vote === 1 || vote === -1) weights.set(topic, (weights.get(topic) || 0) + vote)
  }
  for (const item of items) {
    const link = cleanLink(item.url)
    if (!link || !item.title?.trim()) continue
    const row = byLink.get(link.key) || {...link}
    if (item.id && /^\d+$/.test(item.id) && item.discussed <= now &&
        item.discussed > now - day && item.discussed > (row.story?.discussed || 0)) {
      row.story = item
    }
    if (!item.id && Number.isFinite(item.published) && item.published <= now &&
        (!row.post || item.published < row.post.published)) row.post = item
    const d = item.publishedDay
    if (!item.id && typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) &&
        Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10) === d &&
        d <= new Date(now).toISOString().slice(0,10) && !row.day) row.day = item
    byLink.set(link.key,row)
  }
  for (const row of byLink.values()) {
    const {key,domain,story,post} = row
    const observed = row.day?.observed
    const observedToday = Number.isFinite(observed) && observed <= now &&
      new Date(observed).toISOString().slice(0,10) === row.day.publishedDay
    if (!story && !post && !observedToday) continue
    const source = post || row.day
    const publishedDay = !post && row.day?.publishedDay || null
    const published = post?.published ?? null
    const discussed = story?.discussed ?? null
    const seen = !post && observedToday ? observed : null
    const activityTime = Math.max(published ?? seen ?? -Infinity, discussed ?? -Infinity)
    if (activityTime <= now - day) continue
    const title = (source || story).title.trim().slice(0, 350)
    const html = String(source ? source.text || "" : story?.text || "").slice(0, 16000)
    const citedText = html.replace(/<(?!a\s)[^>]*>/gi, " ")
    const citations = new Set((citedText.match(/https?:\/\/[a-z0-9.-]+/ig) || [])
      .map(x => x.toLowerCase().replace(/^https?:\/\/(www\.)?/, "")))
    citations.delete(domain)
    const body = html.replace(/<[^>]*>/g, " ").replace(/\s+/g," ").trim()
    const info = diagnostics(title, body, citations.size)
    if (!info) continue
    const id = story?.id
    const points = Math.max(0, Number(story?.points) || 0)
    const comments = Math.max(0, Number(story?.comments) || 0)
    const observedAt = story?.polledAt ?? now
    const {samples, change} = activity({id,points,comments}, prior[id], observedAt)
    if (id) history[id] = samples
    if (feedback[key]?.vote === -1) continue
    const {topic,evidence,early,angle} = info
    const surge = change && change.rate >= 12 && change.dp >= 3 && change.dc >= 1
    const traction = points >= 30 && comments >= 6
    const newPost = published !== null && published > now - day
    const detailed = early && (newPost || (seen !== null && seen > now-day) || (!source && story))
    if (!detailed && !(angle && (surge || traction))) continue
    const basis = detailed ? (source ? "Feed evidence" : "Submission evidence") :
      surge ? "Discussion growing" : "Active discussion"
    const recency = 2 ** (-(now - activityTime) / (6 * 60 * minute))
    const momentum = Math.min(20, (change?.rate || 0) / 1.5)
    const attention = Math.min(15, 2 * Math.log2(1 + points + comments))
    const personal = Math.max(-4, Math.min(4, weights.get(topic) || 0))
    const score = ((detailed ? 36 : 14) + 4 * evidence.length + attention + momentum + personal) * recency
    const previousDay = new Date(now - day).toISOString().slice(0,10)
    const old = publishedDay ? publishedDay < previousDay : published !== null && !newPost
    const label = old ? "Resurfacing" : newPost ? "Published" : !story ? "First seen" : "Discussed"
    ranked.push({key, domain, title, url: cleanLink((source || story).url).url,
      topic, published, publishedDay, seen, discussed, activityTime, label, basis, evidence, points,
      comments, observedAt, change, score, evidenceBased: Boolean(detailed), discussion: id ? "https://news.ycombinator.com/item?id=" + id : null})
  }
  ranked.sort((a,b) => b.score - a.score || b.activityTime - a.activityTime || a.key.localeCompare(b.key))
  const counts = new Map(), front = [], more = []
  for (const row of ranked) {
    const n = counts.get(row.domain) || 0
    counts.set(row.domain,n + 1)
    if (n < 2) front.push(row)
    else more.push(row)
  }
  return {articles: [...front, ...more], history}
}
