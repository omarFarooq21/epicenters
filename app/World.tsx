'use client'
import React,{memo,useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react'
import {Plus,Minus,Scan,MapPin,X} from 'lucide-react'
import {cityKey,country,type Paper,type Place} from '../lib/research'
export type City={place:Place,id:string,papers:Paper[],total?:number}
export function cluster(rows:Paper[]){
  const buckets=new Map<string,City>()
  for(const p of rows){
    const id=cityKey(p.place)
    if(!buckets.has(id))buckets.set(id,{id,place:p.place,papers:[]})
    buckets.get(id)!.papers.push(p)
  }
  return Array.from(buckets.values()).sort((a,b)=>b.papers.length-a.papers.length)
}
const D=Math.PI/180, F=.68
const north=(lat:number)=>Math.asinh(Math.tan(lat*F*D))/(F*D)
const latitude=(n:number)=>Math.atan(Math.sinh(n*F*D))/(F*D)
const cap=(x:number,lo:number,hi:number)=>Math.max(lo,Math.min(x,hi))
const normal={z:1,x:0,y:0}
const cityTitle=(place:Place)=>place[0]==='New York City'?'New York':place[0]
function coast(raw:ArrayBuffer){
  const data=new DataView(raw), land=new Path2D(),water=new Path2D()
  let offset=0
  const get=()=>{const v=data.getInt16(offset,true);offset+=2;return v}
  while(offset<data.byteLength){
    const code=get(),shape=code<0?water:land
    for(let i=0;i<(code&32767);i++){
      const count=get()
      for(let j=0;j<count;j++){
        const x=get()/100,y=-north(get()/100)
        if(!j)shape.moveTo(x,y)
        else shape.lineTo(x,y)
      }
      shape.closePath()
    }
  }
  return {land,water}
}
type Marker=City & {x:number,y:number,r:number}
type Props={
  unit?:'paper'|'article'|'publisher',
  groups:City[],selected:string,hot:string,latest:Set<string>,onChoose:(id:string)=>void,
  reset:number,focus:string,labels:boolean, onHover:(id:string)=>void
}
const sprites=new Map<number,HTMLCanvasElement>()
function sprite(radius:number){
  const r=Math.round(radius*4)/4
  let tile=sprites.get(r)
  if(tile)return tile
  const side=Math.ceil(r*3.1)
  tile=document.createElement('canvas')
  tile.width=tile.height=side*4
  const c=tile.getContext('2d')!
  c.scale(2,2)
  c.translate(side,side)
  const glow=c.createRadialGradient(0,0,0,0,0,r*3.1)
  glow.addColorStop(0,'rgba(255,131,12,.46)');glow.addColorStop(1,'rgba(255,102,0,0)')
  c.fillStyle=glow;c.fillRect(-side,-side,2*side,2*side)
  c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.fillStyle=r>4?'#ff8a23':'#ff751b';c.fill()
  if(r>=3){c.beginPath();c.arc(0,0,r*.54,0,Math.PI*2);c.fillStyle='#ffca76';c.fill()}
  sprites.set(r,tile)
  return tile
}
function World({groups,selected,hot,latest,onChoose,reset,focus,labels,onHover,unit='paper'}:Props){
  const holder=useRef<HTMLDivElement>(null),base=useRef<HTMLCanvasElement>(null),dots=useRef<HTMLCanvasElement>(null)
  const [shapes,setShapes]=useState<ReturnType<typeof coast>|null>(null)
  const [size,resize]=useState({w:980,h:545}),[view,setView]=useState(normal)
  const [pointer,setPointer]=useState('')
  const [detail,setDetail]=useState<ReturnType<typeof coast>|null>(null)
  const coords=useRef<HTMLDivElement>(null)
  const motion=useRef(0),frame=useRef(0),pending=useRef(normal)
  const hovered=useRef(''),coordPoint=useRef({x:-1,y:-1})
  const [mapError,setError]=useState(false)
  const drag=useRef<{x:number,y:number,start:typeof normal,down:string}|null>(null)
  const pointers=useRef(new Map<number,{x:number,y:number}>())
  const pinch=useRef<{d:number,v:typeof normal}|null>(null)
  useEffect(()=>{
    let active=true
    const request=new AbortController()
    async function basemap(file:string){
      const res=await fetch(file,{signal:request.signal})
      if(!res.ok)throw Error('Map unavailable')
      return coast(await res.arrayBuffer())
    }
    basemap('./world.bin').catch(()=>active?basemap('./earth.bin'):null)
      .then(data=>{if(active)setShapes(data)}).catch(()=>{if(active)setError(true)})
    const ro=new ResizeObserver(rs=>{const {width:w,height:h}=rs[0].contentRect;if(w&&h)resize({w,h})})
    ro.observe(holder.current!)
    return ()=>{ro.disconnect();active=false;request.abort();cancelAnimationFrame(frame.current);cancelAnimationFrame(motion.current)}
  },[])
  useEffect(()=>{setView(normal);clear()},[reset])
  const {w,h}=size,{z}=view
  const zoomed=z>=2.3
  useEffect(()=>{
    if(!zoomed||detail)return
    const request=new AbortController()
    const timer=setTimeout(()=>{
      fetch('./earth.bin',{signal:request.signal}).then(r=>r.arrayBuffer())
        .then(raw=>setDetail(coast(raw))).catch(()=>{})
    },200)
    return ()=>{clearTimeout(timer);request.abort()}
  },[zoomed,detail])
  const geometry=zoomed&&detail?detail:shapes
  const sx=Math.min(w/348,h/137),sy=Math.min(h/174,sx*1.17)
  const left=w/2+view.x-8*sx*z,mid=h/2+view.y+15*sy*z
  const pins=useMemo<Marker[]>(()=>groups.map(g=>({...g,x:left+g.place[3]*sx*z,y:mid-north(g.place[2])*sy*z,r:Math.min(7.5,2.1+Math.log2(g.total??g.papers.length)*1.02)})).filter(p=>p.x>-12&&p.x<w+12&&p.y>-12&&p.y<h+12),[groups,left,mid,sx,sy,z,w,h])
  function constrain(v:typeof view){
    const dx=Math.max(0,180*sx*v.z-w/2)+sx*9*v.z,dy=Math.max(0,93*sy*v.z-h/2)+15*sy*v.z
    return {z:v.z,x:cap(v.x,-dx,dx),y:cap(v.y,-dy,dy)}
  }
  function queueView(v:typeof view){
    pending.current=v
    if(!motion.current)motion.current=requestAnimationFrame(()=>{
      motion.current=0
      setView(pending.current)
    })
  }
  function zoom(factor:number,x=w/2,y=h/2,init=motion.current?pending.current:view){
    clear()
    // Stop only at the precision where map coordinates lose whole pixels.
    const level=Math.max(1,init.z*factor)
    if(!Number.isSafeInteger(Math.ceil(level*360*Math.max(sx,sy))))return
    const s=level/init.z
    queueView(level<=1?normal:constrain({z:level,x:(x-w/2)*(1-s)+init.x*s,y:(y-h/2)*(1-s)+init.y*s}))
  }
  useEffect(()=>{
    const g=groups.find(g=>g.id===focus)
    if(!g)return
    const l=left+g.place[3]*sx*z,t=mid-north(g.place[2])*sy*z
    if(l<35||l>w-35||t<50||t>h-50|| (t<98&&l<353&&z>1))setView(constrain({z,x:-(g.place[3]-8)*sx*z,y:(north(g.place[2])-15)*sy*z}))
  },[focus])
  useEffect(()=>{
    const el=holder.current!
    function wheel(e:WheelEvent){
      if(e.target instanceof Element && e.target.closest('button'))return
      e.preventDefault()
      const box=el.getBoundingClientRect()
      zoom(Math.exp(cap(-e.deltaY*.002,-.5,.5)),e.clientX-box.left,e.clientY-box.top)
    }
    el.addEventListener('wheel',wheel,{passive:false})
    return ()=>el.removeEventListener('wheel',wheel)
  },[view,w,h,onHover])
  function prepare(canvas:HTMLCanvasElement){
    const dpr=Math.min(cap(window.devicePixelRatio,1,2),Math.sqrt(4_000_000/(w*h)))
    const width=Math.round(w*dpr),height=Math.round(h*dpr)
    if(canvas.width!==width||canvas.height!==height){
      canvas.width=width;canvas.height=height
    }
    const c=canvas.getContext('2d')!
    c.setTransform(dpr,0,0,dpr,0,0)
    c.clearRect(0,0,w,h)
    return c
  }
  useLayoutEffect(()=>{
    const c=prepare(base.current!)
    if(!geometry)return
    const {land,water}=geometry
    c.save()
    c.translate(left,mid);c.scale(sx*z,sy*z)
    c.fillStyle='#212c37';c.fill(land,'evenodd')
    c.strokeStyle='#465461';c.lineJoin='round';c.lineWidth=.72/(sx*z);c.stroke(land)
    c.fillStyle='#0a1017';c.fill(water,'evenodd');c.strokeStyle='#303f4b';c.stroke(water)
    c.restore()
    // A very fine, fixed-pitch screen on land only.
    c.save()
    c.translate(left,mid);c.scale(sx*z,sy*z);c.clip(land,'evenodd')
    c.scale(1/(sx*z),1/(sy*z));c.translate(-left,-mid)
    const tile=document.createElement('canvas')
    tile.width=tile.height=7
    const stipple=tile.getContext('2d')!
    stipple.fillStyle='rgba(151,180,210,.17)'
    for(const x of [1,4.5])for(const y of [1,4.5])stipple.fillRect(x,y,1,1)
    c.fillStyle=c.createPattern(tile,'repeat')!
    c.fillRect(0,0,w,h)
    c.restore()
    c.strokeStyle='rgba(116,149,180,.115)';c.lineWidth=.75
    c.beginPath()
    const step=z<2?20:z<5?10:z<9?5:2
    for(let lng=-180;lng<=180;lng+=step){
      const x=Math.floor(left+lng*sx*z)+.5;c.moveTo(x,0);c.lineTo(x,h)
    }
    for(let lat=-80;lat<=80;lat+=step){
      const y=Math.floor(mid-north(lat)*sy*z)+.5;c.moveTo(0,y);c.lineTo(w,y)
    }
    c.stroke()
    if(z===1&&w>700){
      c.font='500 11px Mono,monospace';c.textAlign='center';c.fillStyle='#52606e'
      for(const [name,lng,lat] of [['P A C I F I C',-135,13],['A T L A N T I C',-29,-5],['I N D I A N',79,-28],['S O U T H   P A C I F I C',-115,-37]] as const){
        const x=left+lng*sx*z, y=mid-north(lat)*sy*z, pad=c.measureText(name).width/2+8
        if(x>pad&&x<w-pad&&!(lng===-29&&w<960))c.fillText(name,x,y)
      }
    }
  },[geometry,w,h,left,mid,sx,sy,z])
  const highlighted=pointer||hot||selected
  const priority=useMemo(()=>{
    const prominent:Marker[]=[]
    for(const p of pins){
      if(p.x<12||p.x>w-12||p.y<12||p.y>h-12)continue
      if(prominent.some(a=>Math.hypot(a.x-p.x,a.y-p.y)<Math.max(62,w*.105)))continue
      prominent.push(p)
      if(prominent.length>=Math.min(12,Math.ceil(w/100)))break
    }
    return prominent
  },[pins,w,h])
  const tags=useMemo(()=>{
    const occupied:{x:number,y:number,width:number}[]=[]
    if(!labels)return []
    return priority.flatMap(p=>{
      const name=cityTitle(p.place).toUpperCase(),width=name.length*7.6+12
      if(width>140)return []
      const dir=p.x>w*.74?-1:1
      for(const [d,b] of [[dir,-1],[-dir,-1],[dir,1],[-dir,1]]){
        const endX=p.x+22*d, y=p.y+24*b,x=endX+(d===1?0:-width)
        if(x<8||x+width>w-9||y<21||y>h-40||(x+width>w-63&&y>h-175)||(x<210&&y<62))continue
        if(occupied.some(t=>Math.abs(t.y-y)<31&&x<t.x+t.width+8&&x+width+8>t.x))continue
        if(pins.some(t=>Math.abs(t.y-y)<13&&t.x>x-6&&t.x<x+width+6))continue
        occupied.push({x,y,width})
        return [{name,x,y,width,endX,p}]
      }
      return []
    })
  },[priority,labels,w,h,pins])
  useLayoutEffect(()=>{
    const c=prepare(dots.current!)
    for(let i=pins.length-1;i>=0;i--){
      const {x,y,r}=pins[i]
      const stamp=sprite(r),side=stamp.width/4
      c.drawImage(stamp,x-side,y-side,side*2,side*2)
    }
  },[pins,w,h])
  // A 24px cell is larger than either mouse or touch hit radius.
  const grid=useMemo(()=>{
    const cells=new Map<number,Marker[]>()
    for(const p of pins){
      const key=Math.floor(p.x/24)+65536*Math.floor(p.y/24)
      if(!cells.has(key))cells.set(key,[])
      cells.get(key)!.push(p)
    }
    return cells
  },[pins])
  function hit(x:number,y:number){
    let target='',best=window.matchMedia('(pointer:coarse)').matches?19**2:10**2
    const cell=Math.floor(x/24)+65536*Math.floor(y/24)
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      const candidates=grid.get(cell+i+65536*j)
      if(!candidates)continue
      for(const p of candidates){
        const d=(p.x-x)**2+(p.y-y)**2
        if(d<best){best=d;target=p.id}
      }
    }
    if(!target)target=tags.find(t=>x>=t.x&&x<=t.x+t.width&&Math.abs(t.y-y)<12)?.p.id||''
    return target
  }
  function local(e:React.PointerEvent){
    const rect=holder.current!.getBoundingClientRect()
    return {x:e.clientX-rect.left,y:e.clientY-rect.top}
  }
  function down(e:React.PointerEvent){
    if(e.button!==0||(e.target as Element).closest('button'))return
    const {x,y}=local(e)
    e.currentTarget.setPointerCapture(e.pointerId)
    pointers.current.set(e.pointerId,{x,y})
    drag.current={x,y,start:view,down:hit(x,y)}
    if(pointers.current.size===2){
      const [a,b]=Array.from(pointers.current.values())
      pinch.current={d:Math.hypot(a.x-b.x,a.y-b.y)||1,v:view};drag.current=null
    }
  }
  function pointAt(id:string){
    if(hovered.current===id)return
    hovered.current=id
    setPointer(id)
    onHover(id)
  }
  function clear(){
    cancelAnimationFrame(frame.current);frame.current=0
    pointAt('')
    if(coords.current)coords.current.textContent=z.toFixed(1)+'×'
  }
  function move(e:React.PointerEvent){
    const {x,y}=local(e)
    if(pointers.current.has(e.pointerId))pointers.current.set(e.pointerId,{x,y})
    if(pinch.current&&pointers.current.size===2){
      const [a,b]=Array.from(pointers.current.values())
      zoom(Math.hypot(a.x-b.x,a.y-b.y)/pinch.current.d,(a.x+b.x)/2,(a.y+b.y)/2,pinch.current.v)
      return
    }
    const start=drag.current
    if(start){
      if(Math.hypot(x-start.x,y-start.y)>4&&start.start.z>1){queueView(constrain({...start.start,x:start.start.x+x-start.x,y:start.start.y+y-start.y}));clear()}
      return
    }
    if((e.target as Element).closest('button')){clear();return}
    coordPoint.current={x,y}
    if(!frame.current)frame.current=requestAnimationFrame(()=>{
      frame.current=0
      const {x,y}=coordPoint.current
      pointAt(hit(x,y))
      if(coords.current)coords.current.textContent=coord(latitude((mid-y)/(sy*z)),'N','S')+'  '+coord((((x-left)/(sx*z)+540)%360)-180,'E','W')
    })
  }
  function up(e:React.PointerEvent){
    const st=drag.current,{x,y}=local(e)
    if(e.type==='pointerup'&&st&&Math.hypot(x-st.x,y-st.y)<5){onChoose(st.down);clear()}
    drag.current=null;pointers.current.delete(e.pointerId);pinch.current=null
  }
  const hi=pins.find(p=>p.id===highlighted)
  const bursts=useMemo(()=>latest.size?pins.filter(p=>latest.has(p.id)).slice(0,14):[],[latest,pins])
  const coord=(v:number,a:string,b:string)=>Math.abs(v).toFixed(2)+'°'+(v>=0?a:b)
  return <div ref={holder} className={'world '+(pointer?'aim':'')} role="region" aria-label={'World map. Select a city to filter '+unit+'s. Zoom with the wheel or controls and drag to pan.'}
      onPointerDown={down} onPointerMove={move} onPointerLeave={clear} onPointerUp={up} onPointerCancel={up}
      onDoubleClick={e=>{if(!(e.target as Element).closest('button')){const b=e.currentTarget.getBoundingClientRect();zoom(1.7,e.clientX-b.left,e.clientY-b.top)}}}>
    <canvas ref={base}/><canvas ref={dots}/>
    <svg className="marks" width="100%" height="100%" aria-hidden>
      {priority.map((p,i)=><g key={p.id} transform={'translate('+p.x+' '+p.y+')'}>
        <circle r={p.r+5} stroke="#ff8b27" strokeOpacity=".8" fill="#ff7300" fillOpacity=".08"/>
        <circle r={p.r+11} stroke="#ff8b27" strokeOpacity=".36" fill="none"/>
        <circle className="wave" style={{animationDelay:-i*.58+'s'}} r={p.r+6} fill="none" stroke="#ff8b27"/>
      </g>)}
      {bursts.map(p=><g key={p.id} transform={'translate('+p.x+' '+p.y+')'}><circle r="8" fill="#ffc670" stroke="#fff1d8" className="burst"/><circle r="4" fill="white"/></g>)}
      {tags.map(({p,x,y,name,endX,width})=><g key={p.id}>
        <path d={'M'+p.x+' '+p.y+'L'+endX+' '+y} stroke="#ebaa70" strokeWidth=".8" opacity=".8"/>
        <rect x={x} y={y-10} width={width} height="20" fill="#090d12" opacity=".93" rx="1"/>
        <text x={x+width/2} y={y+4} textAnchor="middle" fill="#f3f5f7">{name}</text>
      </g>)}
      {hi&&<g><circle cx={hi.x} cy={hi.y} r={hi.r+9} fill="#ff9d3622" stroke="#fff" strokeWidth="1.5"/><circle cx={hi.x} cy={hi.y} r={hi.r+2} fill="#fff1c8" stroke="#ff8324" strokeWidth="2"/></g>}
    </svg>
    {hi&&<div className="callout" style={{left:cap(hi.x-115,8,w-238),top:hi.y<108?hi.y+22:hi.y-95}}>
      <strong>{hi.place[0]}, {hi.place[1]}</strong><span>{(hi.total??hi.papers.length).toLocaleString('en-US')} {(hi.total??hi.papers.length)===1?unit:unit+'s'} · {country(hi.place[1])}</span>
    </div>}
    {mapError&&<div className="missing">Map baselayer unavailable</div>}
    <div className="maptools">
      <button onClick={()=>zoom(1.55)} title="Zoom in" aria-label="Zoom in"><Plus/></button>
      <button onClick={()=>zoom(1/1.55)} disabled={z<=1} title="Zoom out" aria-label="Zoom out"><Minus/></button>
      <button onClick={()=>setView(normal)} title="Reset map view" aria-label="Reset map view"><Scan/></button>
    </div>
    <div className="coord" ref={coords}>{z.toFixed(1)}×</div>
    <div className="legend"><span>{unit[0].toUpperCase()+unit.slice(1)}s per city</span><i/>1<i/>2–5<i/>6+</div>
    {selected&&<button className="selectedCity" onClick={()=>onChoose('')}><MapPin size={15}/>{groups.find(p=>p.id===selected)?.place[0]||'Clear city'}<X size={15}/></button>}
  </div>
}

export default memo(World)
