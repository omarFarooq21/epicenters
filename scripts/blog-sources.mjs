import {fromHN} from "../lib/rising.mjs"

export async function download(url) {
  const response = await fetch(url,{signal:AbortSignal.timeout(15000),
    redirect:"error", headers:{"User-Agent":"Epicenters/1.0 (public blog index)"}})
  if (!response.ok) throw Error("HTTP " + response.status)
  let size = 0, text = ""
  const decoder = new TextDecoder()
  for await (const part of response.body) {
    size += part.length
    if (size > 8_000_000) throw Error("response too large")
    text += decoder.decode(part,{stream:true})
  }
  return text + decoder.decode()
}

export async function submissions(start, end, minPoints = 0) {
  const url = "https://hn.algolia.com/api/v1/search_by_date?tags=story&hitsPerPage=1000" +
    "&attributesToHighlight=none&attributesToRetrieve=title,url,points,num_comments,created_at_i,story_text" +
    "&numericFilters=" + encodeURIComponent("created_at_i>=" + start + ",created_at_i<" + end + (minPoints ? ",points>=" + minPoints : ""))
  const {hits, nbHits} = JSON.parse(await download(url).catch(async () => {
    await new Promise(resolve=>setTimeout(resolve,2000))
    return download(url)
  }))
  if (!Array.isArray(hits) || !Number.isInteger(nbHits) || hits.some(hit=>!/^\d+$/.test(hit.objectID))) throw Error("Bad response")
  if (hits.length >= 1000 || nbHits > hits.length) {
    if (end - start <= 1) throw Error("Incomplete submission interval")
    const mid = Math.floor((start + end)/2)
    return [...await submissions(start,mid,minPoints), ...await submissions(mid,end,minPoints)]
  }
  const polledAt = Date.now()
  return hits.map(hit=>({...fromHN(hit),polledAt}))
}
