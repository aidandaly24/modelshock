import { createIcons, Activity, Columns2, FileSpreadsheet, FolderOpen, CircleHelp, Github, Upload, Download, Play, Pause, RotateCcw, ArrowUpRight, ArrowDownRight, ChevronDown, ChevronRight, ChevronLeft, X, ShieldCheck, Info, Equal, Minus, LockKeyhole, Search, Copy, Check, Repeat2, Link2Off, Link2, SlidersHorizontal, ArrowRight, Sun, TrendingUp, Network, ChartSpline, ArrowLeft, Expand, CircleAlert, BadgeCheck } from 'lucide'

export const icons = () => createIcons({icons:{Activity,Columns2,FileSpreadsheet,FolderOpen,CircleHelp,Github,Upload,Download,Play,Pause,RotateCcw,ArrowUpRight,ArrowDownRight,ChevronDown,ChevronRight,ChevronLeft,X,ShieldCheck,Info,Equal,Minus,LockKeyhole,Search,Copy,Check,Repeat2,Link2Off,Link2,SlidersHorizontal,ArrowRight,Sun,TrendingUp,Network,ChartSpline,ArrowLeft,Expand,CircleAlert,BadgeCheck}})
export const icon=(name:string)=>'<i aria-hidden="true" data-lucide="'+name+'"></i>'
export const el=(id:string)=>document.getElementById(id)!
export const btn=(id:string)=>el(id) as HTMLButtonElement
export const input=(id:string)=>el(id) as HTMLInputElement
export const put=(id:string,value:string)=>{el(id).textContent=value}
export const click=(id:string,fn:()=>void)=>{el(id).onclick=fn}
export const esc=(value:unknown)=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;")
export const panel=el('panel') as HTMLDialogElement
export function modal(title:string,body:string){
  put('dialogTitle',title)
  el('contents').innerHTML=body
  el('contents').scrollTop=0
  icons()
  if(!panel.open) panel.showModal()
}
click('dismiss',()=>panel.close())
panel.addEventListener('click',e=>{
  if(e.target!==panel)return
  const r=panel.getBoundingClientRect()
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)panel.close()
})
export const short=(n:number)=>n.toLocaleString('en-US',{maximumFractionDigits:2})
export const pct=(n:number)=>(n<0?'−':n>0?'+':'')+short(Math.abs(n))+'%'
export const cash=(n:number,decimals=0)=>(n<0?'−':'')+'$'+Math.abs(n).toLocaleString('en-US',{minimumFractionDigits:decimals,maximumFractionDigits:decimals})
