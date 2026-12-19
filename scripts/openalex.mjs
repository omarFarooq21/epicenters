// Server-side collectors only. Never put credentials into URLs, cache keys or snapshots.
export function openAlexHeaders(url){
  if(url.origin!=='https://api.openalex.org')throw Error('Unexpected OpenAlex origin')
  const headers={'User-Agent':'Epicenters/3.0 (+https://github.com/omarFarooq21/epicenters)'}
  const key=process.env.OPENALEX_API_KEY?.trim()
  if(key)headers.Authorization='Bearer '+key
  return headers
}
