import {tabs, rate, dollars, path, type Scenario} from './model.ts'
import type {Sheet} from '../types.ts'

type P={x:number,y:number}
type Ink=CanvasRenderingContext2D
const mint='#62ffd2', rust='#ff7249', steel='#789db7'
const mono='"IBM Plex Mono",monospace', face='"Inter Variable",Arial,sans-serif'
const tau=Math.PI*2
const clamp=(n:number)=>Math.max(0,Math.min(n,1))
const smooth=(n:number)=>{const k=clamp(n);return k*k*(3-2*k)}
const unit=(n:number)=>{const f=Math.sin(n*641.7+136.24)*4338.67;return f-Math.floor(f)}
function font(g:Ink,value:string,x:number,y:number,size:number,color:string,align:CanvasTextAlign='left',family=mono,weight=400){
  g.fillStyle=color;g.textAlign=align;g.font=weight+' '+size+'px '+family;g.fillText(value,x,y)
}
function line(g:Ink,a:P,b:P,color:string,width=1){
  g.beginPath();g.moveTo(a.x,a.y);g.lineTo(b.x,b.y);g.strokeStyle=color;g.lineWidth=width;g.stroke()
}
function orb(g:Ink,x:number,y:number,r:number,color:string){
  g.beginPath();g.arc(x,y,r,0,tau);g.fillStyle=color;g.fill()
}
function glow(g:Ink,x:number,y:number,r:number,color:string,alpha:number){
  const fade=g.createRadialGradient(x,y,0,x,y,r)
  fade.addColorStop(0,color);fade.addColorStop(.45,color+'60');fade.addColorStop(1,color+'00')
  g.save();g.globalCompositeOperation='lighter';g.globalAlpha*=alpha;g.fillStyle=fade;g.fillRect(x-r,y-r,r*2,r*2);g.restore()
}
function pane(g:Ink,x:number,y:number,w:number,h:number,r:number,fill:string|CanvasGradient,edge:string,width=1){
  g.beginPath();g.roundRect(x,y,w,h,r);g.fillStyle=fill;g.fill()
  g.lineWidth=width;g.strokeStyle=edge;g.stroke()
}

// Every label and numeric row on a plate comes from its worksheet.
// The visible grid is a compact view of columns A through C.
function grid(tab:Sheet,index:number,s:Scenario,active:string,broken:boolean){
  const off=document.createElement('canvas')
  const w=352,h=268
  off.width=w*3;off.height=h*3
  const g=off.getContext('2d')!
  g.scale(3,3)
  const glass=g.createLinearGradient(0,0,w,h)
  glass.addColorStop(0,'#294453');glass.addColorStop(.32,'#172d3c');glass.addColorStop(.78,'#102331');glass.addColorStop(1,'#1c3546')
  pane(g,1,1,w-2,h-2,8,glass,'#8bb8cc',1.6)
  const row=index===2?10:5
  const focus=tab.name+'!B'+row
  const tint=broken?'#ff8961':active
  g.save()
  g.clip()
  g.fillStyle='#b7e9ff0e';g.fillRect(0,0,w,55);g.fillRect(0,55,25,h-55)
  g.fillStyle='#365361';g.fillRect(0,0,w,33)
  for(let j=0;j<4;j++)g.fillStyle=tint,g.fillRect(13+j%2*7,10+Math.floor(j/2)*7,5,5)
  font(g,tab.name,37,23,17,'#ecf7fa','left',face,650)
  font(g,focus,w-11,22,12,'#b5d1db','right')
  for(const x of [25,175,277])line(g,{x,y:34},{x,y:h},'#385364',.8)
  for(const [i,x] of [99,225,315].entries())font(g,'ABC'[i],x,49,12,i===1?tint:'#aec5d0','center')
  for(let j=0;j<10;j++){
    const y=55+j*21,n=4+j
    const key=tab.name+'!B'+n
    const title=tab.cells['A'+n]?.value
    const cell=tab.cells['B'+n]
    const unit=tab.cells['C'+n]?.value
    const activeRow=row===n
    if(j%2===0){g.fillStyle='#a5dff904';g.fillRect(0,y,w,21)}
    if(activeRow){g.fillStyle=tint+'21';g.fillRect(0,y,w,21)}
    if(path.includes(key)&&!activeRow){g.fillStyle=tint+'16';g.fillRect(175,y,102,21)}
    line(g,{x:0,y},{x:w,y},'#476071',.7)
    font(g,String(n),13,y+15,11,activeRow?tint:'#8ba7b9','center')
    if(!title||!cell)continue
    font(g,String(title),31,y+14.8,12.4,activeRow?'#fff':'#c3d6e1','left',face,activeRow?650:480)
    let value=String(cell.value)
    if(typeof cell.value==='number'){
      const v=s.read(key)
      value=String(unit).includes('%')?(100*v).toFixed(1)+'%':String(unit).includes('ratio')?v.toFixed(2)+'×':
        String(unit).includes('MWh')&&n===5?rate(v):String(unit).includes('USD')?dollars(v):v.toLocaleString('en-US',{maximumFractionDigits:1})
    }
    if(activeRow){
      pane(g,175,y,102,21,0,tint,tint,1.4)
      g.fillStyle='#fff';g.fillRect(274,y+18,5,5)
    }
    font(g,value,270,y+15,12.3,activeRow?'#04181a':path.includes(key)?tint:'#d4e7f2','right')
    font(g,String(unit??'').slice(0,9),283,y+15,10,'#9fbcc8')
  }
  g.restore()
  return off
}

type Basis={x:number,y:number,xx:number,xy:number,yx:number,yy:number}
function project(b:Basis,x:number,y:number){
  return {x:b.x+(x-176)*b.xx+(y-134)*b.yx,y:b.y+(x-176)*b.xy+(y-134)*b.yy}
}
function plate(g:Ink,tex:HTMLCanvasElement,b:Basis,tint:string,signal:number){
  g.save()
  g.transform(b.xx,b.xy,b.yx,b.yy,b.x-176*b.xx-134*b.yx,b.y-176*b.xy-134*b.yy)
  const back=g.createLinearGradient(0,0,352,268)
  back.addColorStop(0,'#1e4256');back.addColorStop(.42,'#0c1a28');back.addColorStop(.78,'#416a81');back.addColorStop(1,'#0e2434')
  g.shadowColor='#010509';g.shadowBlur=28;g.shadowOffsetY=26
  pane(g,0,25,352,268,8,back,'#4e6b7c',1)
  g.shadowBlur=0;g.shadowOffsetY=0
  for(let j=20;j>0;j-=4) pane(g,0,j,352,268,8,back,j===12?tint+'83':'#416078',.8)
  g.imageSmoothingQuality='high'
  g.drawImage(tex,0,0,352,268)
  g.strokeStyle='#b4ecfe70';g.lineWidth=1;g.beginPath();g.moveTo(0,8);g.lineTo(0,261);g.quadraticCurveTo(0,268,8,268);g.lineTo(340,268);g.stroke()
  if(signal>0&&signal<1){
    const u=signal*460-54
    const flash=g.createLinearGradient(u-55,0,u+55,0)
    flash.addColorStop(0,tint+'00');flash.addColorStop(.5,tint+'42');flash.addColorStop(1,tint+'00')
    g.fillStyle=flash;g.fillRect(1,1,350,266)
  }
  g.restore()
}
function arc(a:P,b:P,u:number,lift:number,bend:number){
  const q=4*u*(1-u)
  return {x:a.x+(b.x-a.x)*u+q*bend,y:a.y+(b.y-a.y)*u-q*lift}
}
function stream(g:Ink,a:P,b:P,time:number,active:string,cut:boolean,small:boolean,weight:number){
  const lift=small?38:86, bend=small&&b.y>a.y+40?65:0
  const edge=cut ? .67 : 1
  const at=(u:number)=>arc(a,b,u,lift,bend)
  function thread(offset:number,width:number,color:string,from:number,to:number){
    g.beginPath()
    for(let i=0;i<40;i++){
      const u=from+(to-from)*i/39,p=at(u)
      g.lineTo(p.x,p.y+offset*Math.sin(u*Math.PI))
    }
    g.strokeStyle=color;g.lineWidth=width;g.stroke()
  }
  g.save();g.lineCap='round';g.globalAlpha=weight
  g.globalCompositeOperation='lighter'
  for(let j=0;j<17;j++)thread((unit(j)-.5)*(small?16:43),.75,active+'2e',0,edge)
  for(const [size,opacity] of [[19,'08'],[9,'14'],[4,'3b'],[1.7,'e8']] as const)thread(0,size,active+opacity,0,edge)
  if(cut){
    const u2=.80
    g.setLineDash([4,6]);thread(0,1.5,rust+'a2',u2,1);g.setLineDash([])
    const p=at(edge)
    glow(g,p.x,p.y,small?24:51,rust,.65)
    for(let j=0;j<60;j++){
      const life=(time*1.75+unit(j))%1,ang=unit(j+91)*tau
      const r=(small?22:52)*life*unit(j+73)
      g.globalAlpha=(1-life)*weight
      line(g,{x:p.x+Math.cos(ang)*r,y:p.y+Math.sin(ang)*r},{x:p.x+Math.cos(ang)*(r+3),y:p.y+Math.sin(ang)*(r+3)},rust,1.5)
    }
    g.globalAlpha=weight
    orb(g,p.x,p.y,3,'white')
  }
  for(let k=0;k<46;k++){
    const u=(time*(.28+.33*unit(k+37))+unit(k+91))%1*edge
    const p=at(u)
    const r=(unit(k)-.5)*(small?15:39)*Math.sin(Math.PI*u)
    orb(g,p.x,p.y+r,.6+unit(k+5),active+'9c')
  }
  for(let k=0;k<2;k++){
    const f=(time*.52+k*.5)%1*edge,p=at(f)
    glow(g,p.x,p.y,16,active,.7);orb(g,p.x,p.y,2,'white')
  }
  g.restore()
}
export function scene(canvas:HTMLCanvasElement){
  const g=canvas.getContext('2d')!
  let cw=0,ch=0,signature='',textures:HTMLCanvasElement[]=[]
  let mx=0,my=0,aimX=0,aimY=0
  const calm=matchMedia('(prefers-reduced-motion: reduce)').matches
  canvas.onpointermove=e=>{
    if(calm||e.pointerType==='touch')return
    const rect=canvas.getBoundingClientRect()
    aimX=(e.clientX-rect.left)/rect.width-.5
    aimY=(e.clientY-rect.top)/rect.height-.5
  }
  canvas.onpointerleave=()=>{aimX=0;aimY=0}
  const resize=new ResizeObserver(()=>{cw=canvas.clientWidth;ch=canvas.clientHeight;signature=''})
  resize.observe(canvas)
  return (s:Scenario,phase:number,t:number,open:number,progress:number)=>{
    const dpr=Math.min(2,window.devicePixelRatio)
    if(!cw||!ch)return
    if(canvas.width!==Math.round(cw*dpr)||canvas.height!==Math.round(ch*dpr)){
      canvas.width=Math.round(cw*dpr);canvas.height=Math.round(ch*dpr)
    }
    const small=window.innerWidth<700
    const W=small?400:1360,H=small?376:425
    const scale=Math.min(canvas.width/W,canvas.height/H)
    g.setTransform(1,0,0,1,0,0)
    g.clearRect(0,0,canvas.width,canvas.height)
    g.setTransform(scale,0,0,scale,(canvas.width-W*scale)/2,(canvas.height-H*scale)/2)
    const cut=phase===1||phase===2
    const inspecting=phase===2
    const colors=[mint,cut?rust:mint,cut?'#abbfd1':mint]
    const key=phase+'|'+s.power.toFixed(2)+'|'+s.used.toFixed(2)+'|'+document.fonts.status
    if(signature!==key){
      textures=tabs.map((tab,i)=>grid(tab,i,s,colors[i],i===1&&cut))
      signature=key
    }
    mx+=(aimX-mx)*.09;my+=(aimY-my)*.09
    const free=smooth(open)
    const plates:Basis[]=[], pins:P[]=[]
    const centers=small?[[100,134],[300,134],[200,302]]:[[240,246],[680,246],[1120,246]]
    for(let i=0;i<3;i++){
      const [x,y]=centers[i]
      const zoom=(small?.39:.94)*(inspecting&&i===1?1.05:1)
      const yaw=(small?.45:.51)*free+mx*.25
      const pitch=.92-(small?.29:.28)*free+my*.12
      const b:Basis={x:W*.5+(x-W*.5)*free,y:H*.55+(y-H*.55)*free+
          (1-free)*38*(i-1)+(calm?0:Math.sin(t*1.1+i)*3)+(inspecting&&i===1?-6:0),
        xx:zoom*Math.cos(yaw),yx:zoom*Math.sin(yaw),xy:-zoom*Math.sin(yaw)*pitch,yy:zoom*Math.cos(yaw)*pitch}
      plates.push(b)
      pins.push(project(b,226,i===2?191:86))
      glow(g,b.x,b.y+27,small?93:213,colors[i],.09)
    }
    // Metallic sheet edges, an engraved reference grid and a moving scan line.
    for(let i=0;i<3;i++){
      plate(g,textures[i],plates[i],colors[i],phase>0?clamp(progress*1.8-.38*i):0)
    }
    const visible=smooth((open-.43)/.57)
    if(visible<=0)return
    for(let i=0;i<2;i++){
      const from=pins[i],to=pins[i+1]
      const anchor=i===1?project(plates[1],226,170):from
      const finish=i===1?project(plates[2],226,86):to
      if(i===1){
        const p=project(plates[1],226,128)
        for(const q of [p,anchor]){
          const col=cut?steel:mint
          orb(g,q.x,q.y,small?1.85:3,col);glow(g,q.x,q.y,14,col,.36)
        }
        line(g,from,anchor,cut?steel:mint,1.4)
        line(g,finish,to,cut?steel:mint,1.4)
        orb(g,project(plates[2],226,149).x,project(plates[2],226,149).y,small?2:3,cut?steel:mint)
      }
      stream(g,anchor,finish,t+i*.74,cut&&i===1?steel:mint,cut&&i===0,small,visible*(cut&&i===1?.44:1))
    }
    const labels=['Power price','Price used','Cash after loan']
    const nums=[rate(s.power),rate(s.used),dollars(s.cash)]
    const subtitles=['Inputs!B5','Operations!B5','Cash Flow!B10']
    g.save();g.globalAlpha=visible
    for(let i=0;i<3;i++){
      const pin=pins[i],x=centers[i][0],y=small?(i===2?211:18):32
      const color=i===2&&s.cash<0?rust:colors[i]
      const label=inspecting&&i===1
      const end=y+(small?30:52)
      g.setLineDash([3,4])
      line(g,{x,y:end},pin,color+'a6',1)
      g.setLineDash([])
      glow(g,pin.x,pin.y,small?19:37,color,.4)
      orb(g,pin.x,pin.y,small?4:6,'#051019');orb(g,pin.x,pin.y,small?2:3.5,color)
      if(small&&i===2)glow(g,x,y+10,20,'#162126',.17)
      g.shadowColor='#02060b';g.shadowBlur=6
      font(g,label?'Pasted value':labels[i],x,y,small?12.5:17,'#acc2cc','center',face,530)
      font(g,label?'65':nums[i],x,y+(small?23:37),small?22:34,color,'center',face,590)
      g.shadowBlur=0
      if(!small){
        font(g,subtitles[i],x,408,14.5,i===1&&cut?rust:'#96a9b7','center')
      }
    }
    if(inspecting){
      const px=small?300:680,py=small?157:303,w=small?177:298,h=small?31:49
      g.shadowColor='#000b';g.shadowBlur=15
      pane(g,px-w/2,py,w,h,7,'#111a22','#ff8861',1.3)
      g.shadowBlur=0
      font(g,'=Inputs!B5',px-(small?78:128),py+h*.66,small?12.4:21,'#b4bec6')
      line(g,{x:px-(small?79:129),y:py+h*.55},{x:px-(small?4:1),y:py+h*.55},rust,2)
      font(g,'65',px+(small?65:105),py+h*.68,small?16:25,rust,'right')
      font(g,'→',px+(small?19:37),py+h*.66,small?16:25,'#869eab','center',face)
    }
    g.restore()
  }
}
