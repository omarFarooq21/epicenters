import React,{useEffect,useId,useRef,useState} from 'react'
import {ChevronDown} from 'lucide-react'

type Props={label:string,icon:React.ReactNode,align?:'left'|'right',children:React.ReactNode}

// Buttons within the panel are ordinary controls with a natural tab order.
export default function MapMenu({label,icon,align='left',children}:Props){
  const [open,setOpen]=useState(false)
  const host=useRef<HTMLDivElement>(null)
  const button=useRef<HTMLButtonElement>(null)
  const id=useId()
  useEffect(()=>{
    if(!open)return
    function outside(e:Event){
      if(!host.current?.contains(e.target as Node))setOpen(false)
    }
    function escape(e:KeyboardEvent){
      if(e.key==='Escape'&&!host.current?.querySelector('dialog[open]')){
        e.stopPropagation()
        setOpen(false)
        button.current?.focus()
      }
    }
    document.addEventListener('pointerdown',outside)
    document.addEventListener('focusin',outside)
    document.addEventListener('keydown',escape,true)
    return ()=>{
      document.removeEventListener('pointerdown',outside)
      document.removeEventListener('focusin',outside)
      document.removeEventListener('keydown',escape,true)
    }
  },[open])
  return <div ref={host} className={'map-menu '+align}>
    <button className="map-trigger" ref={button} aria-label={label} title={label} aria-expanded={open} aria-controls={open?id:undefined} onClick={()=>setOpen(!open)}>
      {icon}{align==='left'&&<><span>{label}</span><ChevronDown size={14}/></>}
    </button>
    {open&&<div className="map-popover" id={id} role="group" aria-label={label}
      onClick={event=>{
        if((event.target as Element).closest('[data-dismiss]')){
          setOpen(false)
          button.current?.focus()
        }
      }}>{children}</div>}
  </div>
}
