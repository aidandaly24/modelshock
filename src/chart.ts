import {esc, el} from './screen.ts'

type Curve = {
  values:number[]
  horizontal:(pct:number)=>string
  vertical:(value:number)=>string
  goal:number
  threshold:number|null
  compare?:number[]
}

const green='#68eac4',orange='#ff9263'

export function plot({values,horizontal,vertical,threshold,goal,compare}:Curve) {
  const root=el('plot')
  const w=Math.round(root.clientWidth), h=Math.round(root.clientHeight)
  if(w<120||h<90||!values.length)return
  const mobile=w<490
  const left=mobile?54:76, end=w-(mobile?18:30), top=23, bottom=h-36
  const lo=Math.min(...values,...(compare??[])),hi=Math.max(...values,...(compare??[]))
  const size=hi-lo||Math.max(1,Math.abs(hi)*.2)
  const min=lo-size*(lo===hi ? .52 : .08),max=hi+size*(lo===hi ? .52 : .08)
  const y=(value:number)=>bottom-(value-min)*(bottom-top)/(max-min)
  const x=(pct:number)=>left+(pct+20)*(end-left)/40
  const crossing=min<0&&max>0
  const zero=crossing?y(0):bottom
  const polyline=(points:number[])=>points.map((n,i)=>(i?'L':'M')+x(i*40/(points.length-1)-20)+' '+y(n)).join(' ')
  const line=polyline(values)
  function path(d:string,color:string,width=1,dash=''){
    return '<path fill="none" stroke="'+color+'" stroke-width="'+width+'" stroke-dasharray="'+dash+'" d="'+d+'"/>'
  }
  function text(px:number,py:number,s:string,anchor='middle',c='#acbecb'){
    return '<text x="'+px+'" y="'+py+'" text-anchor="'+anchor+'" fill="'+c+'">'+esc(s)+'</text>'
  }
  const cut=(zero-top)/(bottom-top)
  const shade=(color:string)=>'<stop stop-color="'+color+'" stop-opacity=".22"/><stop offset="1" stop-color="'+color+'" stop-opacity=".01"/>'
  let svg='<svg width="'+w+'" height="'+h+'" viewBox="0 0 '+w+' '+h+'" aria-hidden="true"><defs>'+
    '<linearGradient id="tone" gradientUnits="userSpaceOnUse" x1="0" y1="'+top+'" x2="0" y2="'+bottom+'"><stop offset="'+cut+'" stop-color="'+(max<=0?orange:green)+'"/><stop offset="'+cut+'" stop-color="'+orange+'"/></linearGradient>'+
    '<linearGradient id="pos" x1="0" x2="0" y1="0" y2="1">'+shade(max<=0?orange:green)+'</linearGradient>'+
    '<linearGradient id="neg" x1="0" x2="0" y1="1" y2="0">'+shade(orange)+'</linearGradient>'+
    '<clipPath id="gain"><rect width="'+w+'" height="'+zero+'"/></clipPath>'+
    '<clipPath id="loss"><rect y="'+zero+'" width="'+w+'" height="'+(h-zero)+'"/></clipPath></defs>'
  const step0=(max-min)/(mobile?3.7:4.2), pow=10**Math.floor(Math.log10(step0))
  const step=([1,1.5,2,2.5,3,4,5,6,8,10].find(v=>v*pow>=step0)??10)*pow
  for(let i=0;i<=7;i++){
    const tick=(Math.ceil(min/step)+i)*step
    if(tick>max||!Number.isFinite(tick))break
    const row=y(tick)
    svg+=path('M'+left+' '+row+'H'+end,tick===0?'#75828c':'#314350',1,tick===0?'5 5':'')+text(left-10,row+4,vertical(tick),'end',tick===0?'#edf5f8':'#acbecb')
  }
  for(const pct of (mobile?[-20,0,20]:[-20,-10,0,10,20])){
    const px=x(pct)
    svg+=path('M'+px+' '+top+'V'+bottom,'#334654',1,'2 5')+text(px,bottom+23,horizontal(pct))
  }
  const area=line+' L'+end+' '+zero+' H'+left+' Z'
  svg+='<path d="'+area+'" clip-path="url(#gain)" fill="url(#pos)"/><path d="'+area+'" clip-path="url(#loss)" fill="url(#neg)"/>'
  svg+='<g id="curve">'+path(line,'url(#tone)',3.2)+'</g>'
  if(compare)svg+=path(polyline(compare),'#ffc574',2.5,'7 5')+
    '<g id="peerPoint"><path id="spread" stroke="#ffc574" stroke-width="2"/><circle id="otherDot" r="5" stroke="#fff" stroke-width="2" fill="#ffc574"/></g>'
  if(threshold!==null){
    const row=y(goal)
    if(goal!==0)svg+=path('M'+left+' '+row+'H'+end,'#cbd6de',1,'4 5')
    const px=x(threshold),align=px<left+76?'start':'end'
    svg+='<circle cx="'+px+'" cy="'+row+'" r="4" fill="#112231" stroke="#e1e7ea" stroke-width="2"/>'
    if(!mobile&&!compare)svg+=text(px+(align==='start'?10:-10),row-13,goal===0?'Break-even':'Target',align,'#e0e8ec')
  }
  svg+='<g id="point"><path id="guideLine" stroke="#cbd6de" stroke-dasharray="3 4"/><circle id="halo" r="11" opacity=".2"/><circle id="dot" r="5.8" stroke="white" stroke-width="2.4"/></g></svg>'
  root.innerHTML=svg
  root.dataset.l=String(left); root.dataset.r=String(end)
  return (pct:number,n:number,other?:number)=>{
    const px=x(pct),py=y(n)
    if(compare&&other!==undefined){
      const otherY=y(other)
      el('peerPoint').setAttribute('opacity',Math.abs(otherY-py)<5?'0':'1')
      el('otherDot').setAttribute('cx',String(px))
      el('otherDot').setAttribute('cy',String(otherY))
      el('spread').setAttribute('d','M'+px+' '+py+'V'+otherY)
    }
    el('guideLine').setAttribute('d','M'+px+' '+(top-3)+'V'+bottom)
    for(const id of ['halo','dot']){
      el(id).setAttribute('cx',String(px));el(id).setAttribute('cy',String(py))
      el(id).setAttribute('fill',n<0?orange:green)
    }
  }
}
