'use client'
import React,{memo,useLayoutEffect,useRef,useState} from 'react'
import {Bookmark,MapPin} from 'lucide-react'
import {cityKey,type Paper} from '../lib/research'
import {clock} from '../lib/analytics'
import {bases,type Basis} from '../lib/timeline'

const shortDate=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',timeZone:'UTC'})
const dateFormat=new Intl.DateTimeFormat('en-GB',{day:'2-digit',month:'short',year:'numeric',timeZone:'UTC'})
export const day=(value:number)=>dateFormat.format(value).toUpperCase()
type Handlers={basis:Basis,select:(paper:Paper)=>void,highlight:(city:string)=>void}
type RowProps=Handlers&{paper:Paper,marked:boolean,hovered:boolean,fine:boolean,index:number,length:number}
const Row=memo(function Row({basis,paper:p,marked,hovered,fine,index,length,select,highlight}:RowProps){
 const focus=()=>highlight(cityKey(p.place)),blur=()=>highlight('')
 return <button aria-posinset={index+1} aria-setsize={length} className={'item '+(hovered?'hovered':'')}
   onClick={()=>select(p)} onMouseEnter={focus} onMouseLeave={blur} onFocus={focus} onBlur={blur}>
   <div className="itemmeta">{marked&&<Bookmark size={13} fill="currentColor"/>}
     <time dateTime={new Date(p.time).toISOString().slice(0,basis==='published'?10:undefined)} title={bases[basis]+' '+day(p.time)+(basis==='published'?'':' '+clock(p.time,p.time%1000!==0)+' UTC')}>{basis==='published'?day(p.time):shortDate.format(p.time)+' · '+(fine?clock(p.time,p.time%1000!==0):clock(p.time).slice(0,5))}</time>
     <span className="loc"><MapPin size={13}/>{p.place[0]}, {p.place[1]}</span>
   </div>
   <div className="title">{p.title}</div>
   <div className="journal">{p.journal}</div>
 </button>
})
type Props=Handlers&{rows:Paper[],saved:Set<string>,hover:string,fine:boolean,hidden:boolean,resetKey:string,empty:React.ReactNode}
export default function Feed({basis,rows,saved,hover,fine,hidden,resetKey,empty,select,highlight}:Props){
 const panel=useRef<HTMLDivElement>(null)
 const [size,measure]=useState({height:720,row:118})
 const [offset,setOffset]=useState(0)
 const first=Math.min(Math.max(0,rows.length-1),Math.max(0,offset-6))
 const end=Math.min(rows.length,first+Math.ceil(size.height/size.row)+12)
 useLayoutEffect(()=>{
   const el=panel.current!
   el.scrollTop=0
   setOffset(0)
 },[resetKey])
 const populated=rows.length>0
 useLayoutEffect(()=>{
   const el=panel.current!
   if(hidden||!populated)return
   function resize(){
     const row=el.querySelector('.item')?.getBoundingClientRect().height
     const height=el.clientHeight
     if(row&&height){
       measure(prev=>prev.row===row&&prev.height===height?prev:{row,height})
       setOffset(Math.floor(el.scrollTop/row))
     }
   }
   resize()
   const observer=new ResizeObserver(resize)
   observer.observe(el)
   observer.observe(el.firstElementChild!)
   return ()=>observer.disconnect()
 },[hidden,populated])
 return <div ref={panel} className="items" style={hidden?{display:'none'}:undefined}
   onScroll={e=>setOffset(Math.floor(e.currentTarget.scrollTop/size.row))}>
   {populated?<div style={{paddingTop:first*size.row,paddingBottom:(rows.length-end)*size.row}}>
     {rows.slice(first,end).map((paper,i)=><Row basis={basis} key={paper.doi} paper={paper} index={i+first} length={rows.length}
       marked={saved.has(paper.doi)} hovered={!!hover&&hover===cityKey(paper.place)}
       fine={fine} select={select} highlight={highlight}/>)}
   </div>:empty}
 </div>
}
