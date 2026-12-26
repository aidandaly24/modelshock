import '@fontsource-variable/inter/index.css'
import '@fontsource/ibm-plex-mono/latin-400.css'
import './story.css'
import {readScenario,basePrice,change,stress,dollars,rate} from './model.ts'
import {scene} from './scene.ts'

const base=readScenario(basePrice,false)
const shock=readScenario(stress,false)
const after=readScenario(stress,true)
const balance=(n:number)=>dollars(Math.abs(n))+(n>=0?' left':' short')
const steps=[
  ['Can this solar farm pay its loan?',
    'Two Excel files say yes. Both show '+dollars(base.cash)+' left after the payment.','Cut power price 10%'],
  ['One file says yes. One says no.',
    'The solar farm now earns '+rate(stress)+' per unit. The second file still calculates sales at '+rate(shock.used)+'.','Find the break'],
  ['Someone pasted over a formula.',
    'In '+change.address+', the number '+change.constant+' replaced '+change.formula+'. This cell stopped reading the new price.','Restore the formula'],
  ['Both files now show a shortfall.',
    'Restoring one formula erased the apparent surplus. The farm is '+dollars(Math.abs(after.cash))+' short of its loan payment.','Replay']
]
document.title='ModelShock · X-ray a spreadsheet'
const p=new URLSearchParams(location.search)
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
let step=0,playing=false
document.body.innerHTML=`
<div class="shell">
  <header><a class="brand" href="/"><img width="33" height="33" src="/mark.svg" alt="">ModelShock</a><span class="mode">Workbook X-ray</span>
    <a class="back" href="/?example=compare">Open comparison <span>↗</span></a>
  </header>
  <main>
    <div class="story" aria-live="polite">
      <div class="tag"><i></i> Sunridge Solar <span>/</span> Example</div>
      <h1 id="title"></h1><p id="caption"></p>
    </div>
    <figure>
      <canvas id="stage" role="img" aria-label="Three worksheets show how power price affects the cash left after the loan payment."></canvas>
    </figure>
    <section class="controls">
      <div class="score"><div><i></i>Original file</div><strong id="reference"></strong></div>
      <button id="action"></button>
      <div class="score"><div><i></i>Second file</div><strong id="observed"></strong></div>
    </section>
    <div class="scrub">
      <button id="play" aria-label="Play story"></button>
      <nav aria-label="Scene">${['Start','Price cut','Find the cell','Repair'].map((l,i)=>'<button data-step="'+i+'"><span></span>'+l+'</button>').join('')}</nav>
    </div>
  </main>
  <footer>Illustrative model · Only the example copy changes in memory. <a href="/license.txt">MIT</a> <a href="/third-party.txt">Credits</a></footer>
</div>`
const $=(id:string)=>document.getElementById(id)!
const render=scene($('stage') as HTMLCanvasElement)
const buttons=Array.from(document.querySelectorAll<HTMLButtonElement>('[data-step]'))
const born=performance.now()
let last=born,changed=born,timer=0,previous=0

function score(id:string,n:number){
  const node=$(id)
  if(node.textContent!==balance(n))node.textContent=balance(n)
  node.parentElement!.classList.toggle('negative',n<0)
}
function frame(now:number){
  const local=(now-changed)/1000
  const sec=(now-born)/1000
  const time=reduced?0:sec
  const progress=reduced?1:Math.min(1,Math.max(0,local/1.32))
  const d=progress*progress*(3-2*progress)
  const power=step===0?basePrice:step===1&&previous===0?basePrice+(stress-basePrice)*d:stress
  const fixed=step===3&&progress>=.37
  const result=readScenario(power,fixed)
  score('reference',result.reference)
  score('observed',result.cash)
  render(result,step===3&&!fixed?2:step,time,reduced?1:Math.min(1,sec/1.1),progress)
}
function loop(now:number){
  if(!document.hidden&&(now-last>=1000/45||now<changed+80)){
    frame(now);last=now
  }
  if(!reduced)requestAnimationFrame(loop)
}
function setStep(next:number){
  previous=step;step=next;changed=performance.now()
  const [title,caption,action]=steps[step]
  $('title').textContent=title;$('caption').textContent=caption;$('action').textContent=action
  buttons.forEach((b,i)=>{b.setAttribute('aria-current',i===step?'step':'false');b.classList.toggle('done',i<step)})
  document.body.dataset.step=String(step)
  frame(changed)
}
function pause(){
  playing=false;clearTimeout(timer)
  $('play').textContent='▶';$('play').setAttribute('aria-label','Play story')
}
function auto(){
  playing=true
  $('play').textContent='Ⅱ';$('play').setAttribute('aria-label','Pause story')
  timer=window.setTimeout(()=>{
    if(step===3){pause();return}
    setStep(step+1);auto()
  },[3400,4400,4900,4000][step])
}
function go(n:number){pause();setStep(n)}
buttons.forEach((b,i)=>b.onclick=()=>go(i))
$('action').onclick=()=>{go((step+1)%4);if(step===0)auto()}
$('play').onclick=()=>{if(playing)pause();else{if(step===3)go(0);auto()}}
window.addEventListener('keydown',e=>{
  if(e.key==='ArrowRight')go(Math.min(3,step+1))
  if(e.key==='ArrowLeft')go(Math.max(0,step-1))
})
go([0,1,2,3].includes(Number(p.get('step')))?Number(p.get('step')):0)
if(p.get('play')==='1'&&!reduced)auto()
if(reduced){
  new ResizeObserver(()=>frame(performance.now())).observe($('stage'))
  void document.fonts.ready.then(()=>frame(performance.now()))
}else requestAnimationFrame(loop)
