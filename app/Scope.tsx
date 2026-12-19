'use client'
import React,{createContext,useContext,useRef,useState} from 'react'
import {journalMatches,selection,defaults,type Scope} from '../lib/venues'
export const ScopeContext=createContext<Scope>(defaults)
export const useScope=()=>useContext(ScopeContext)
const fields:Record<string,string>=selection.fields
const options=Object.entries(fields).sort((a,b)=>a[1].localeCompare(b[1],'en'))
export function JournalList(){
 const dialog=useRef<HTMLDialogElement>(null)
 const [query,search]=useState(''),[field,choose]=useState(''),[open,setOpen]=useState(false)
 const matches=open?journalMatches(query,field):[]
 return <>
   <button onClick={()=>{setOpen(true);dialog.current?.showModal()}}>List ({selection.journals.length.toLocaleString('en-US')})</button>
   <dialog className="settings journals-list" ref={dialog} onClose={()=>setOpen(false)} onClick={e=>{if(e.target===e.currentTarget)dialog.current?.close()}}>
    <article><button className="close" onClick={()=>dialog.current?.close()}>Close</button><h2>Selected journals</h2>
    <p>Choose a journal to map papers published in the past 12 months. The main map shows recent DOI registrations.</p>
    <div className="journal-filters">
      <input type="search" aria-label="Find a journal" placeholder="Journal title or ISSN" value={query} onChange={e=>search(e.target.value)}/>
      <select aria-label="Journal field" value={field} onChange={e=>choose(e.target.value)}><option value="">All fields</option>
       {options.map(([id,name])=><option key={id} value={id}>{name}</option>)}</select>
    </div>
    <details><summary>How we select journals</summary>
      <p>We keep 138 original titles and 12 specialist journals. The remaining 850 places use within-field scores and quotas across 26 OpenAlex fields. Five broad titles are multidisciplinary.</p>
      <p>We weight two-year mean citedness (40%), h-index (20%), citations in {selection.year} (20%), publication consistency (10%) and DOI and institution coverage (10%). Inclusion does not guarantee peer review or mapped papers.</p>
      <p>ISSNs take priority over exact title matches. Unidentified venues and preprints are excluded from the selected view. Radar and Intelligence totals still use all sources.</p>
      <a href="https://github.com/omarFarooq21/epicenters/blob/main/JOURNALS.md" target="_blank" rel="noreferrer">Read the selection method ↗</a>
    </details>
    <p role="status">{matches.length.toLocaleString('en-US')} {matches.length===1?'journal':'journals'}</p>
    <ul>{matches.map(j=><li key={j.id}><a href={'#journals?q='+j.id} onClick={()=>dialog.current?.close()}>
      <b>{j.name}</b><small>{fields[j.field]} · {j.issns[0]}</small></a></li>)}</ul>
    </article>
   </dialog>
 </>
}
export default function ScopeBar({change,aggregate}:{change:(s:Scope)=>void,aggregate:boolean}){
 const value=useScope()
 return <div className="scopebar">
   <label><input type="checkbox" checked={value.selected} onChange={()=>change({...value,selected:!value.selected})}/>Selected journals only</label>
   <label title="Turn off Selected journals only as well to include preprints."><input type="checkbox" checked={value.hideArxiv} onChange={()=>change({...value,hideArxiv:!value.hideArxiv})}/>Hide arXiv</label>
   <JournalList/>
   {aggregate&&<small>Filters apply to papers. Trend totals cover all sources.</small>}
 </div>
}
