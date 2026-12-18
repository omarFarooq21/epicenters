'use client'
import React,{createContext,useContext,useRef} from 'react'
import {journals,defaults,type Scope} from '../lib/venues'
export const ScopeContext=createContext<Scope>(defaults)
export const useScope=()=>useContext(ScopeContext)
export default function ScopeBar({change,aggregate}:{change:(s:Scope)=>void,aggregate:boolean}){
 const value=useScope(),dialog=useRef<HTMLDialogElement>(null)
 return <div className="scopebar">
   <label><input type="checkbox" checked={value.selected} onChange={()=>change({...value,selected:!value.selected})}/>Selected journals only</label>
   <label title="Turn off Selected journals only as well to include preprints."><input type="checkbox" checked={value.hideArxiv} onChange={()=>change({...value,hideArxiv:!value.hideArxiv})}/>Hide arXiv</label>
   <button onClick={()=>dialog.current?.showModal()}>List ({journals.length})</button>
   {aggregate&&<small>Filters apply to papers. Trend totals cover all sources.</small>}
   <dialog className="settings journals-list" ref={dialog} onClick={e=>{if(e.target===e.currentTarget)dialog.current?.close()}}>
    <article><button className="close" onClick={()=>dialog.current?.close()}>Close</button><h2>Selected journals</h2>
    <p>These {journals.length} journals are an editorial selection across fields. We match full venue names and known aliases. Unknown venues, conferences and preprints are excluded in this mode. Selection does not guarantee peer review of an individual item.</p>
    <p>Turn off both switches to see arXiv records where available. Radar and Intelligence trend totals use unfiltered source counts.</p>
    <ol>{journals.map(j=><li key={j}>{j}</li>)}</ol>
    </article>
   </dialog>
 </div>
}
