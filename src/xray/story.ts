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
  ['Both files agree. One is broken.',
    'Both Excel files say this solar farm can pay its loan. What if electricity prices fall 10%?','Cut power price 10%'],
  ['Can the farm still pay its loan?',
    'The original says no. The second file says yes, even at the same '+rate(stress)+' power price.','Find the break'],
  ['Someone pasted over a formula.',
    'The second file still uses '+rate(shock.used)+'. Someone replaced '+change.formula+' with '+change.constant+' in '+change.address+'.','Restore the formula'],
  ['Both files now show a shortfall.',
    'Restoring one formula changed the forecast by '+dollars(shock.cash-after.cash)+'. The farm is '+dollars(Math.abs(after.cash))+' short.','Replay']
]
document.title='ModelShock · X-ray a spreadsheet'
const p=new URLSearchParams(location.search)
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
let step=0,playing=false,original=true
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
      <button class="score" id="selectFirst" title="Trace the original file"><span><i></i>Original file</span><strong id="reference"></strong></button>
      <button id="action"></button>
      <button class="score" id="selectSecond" title="Trace the second file"><span><i></i>Second file</span><strong id="observed"></strong></button>
    </section>
    <div class="scrub">
      <button id="play" aria-label="Play story"></button>
      <nav aria-label="Scene">${['Start','Price cut','Find the cell','Repair'].map((l,i)=>'<button data-step="'+i+'"><span></span>'+l+'</button>').join('')}</nav>
    </div>
  </main>
  <footer>Example files only. Originals stay unchanged. <a href="/license.txt">MIT</a> <a href="/third-party.txt">Credits</a></footer>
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
function selectFile(first:boolean){
  original=first
  $('selectFirst').setAttribute('aria-pressed',String(first))
  $('selectSecond').setAttribute('aria-pressed',String(!first))
  $('stage').setAttribute('aria-label',(first?'Original':'Second')+' workbook. '+(first||step===3?'The power price feeds the cash after loan calculation.':'A fixed price of $65 interrupts the formula at Operations!B5.'))
  if(step===2){
    $('title').textContent=first?'The original follows the price.':steps[2][0]
    $('caption').textContent=first?'The formula '+change.formula+' reads the current price of '+rate(stress)+'. Select the second file to see the change.':steps[2][1]
    $('action').textContent=first?'Show second file':steps[2][2]
  }
}
function frame(now:number){
  const local=(now-changed)/1000
  const sec=(now-born)/1000
  const time=reduced?0:sec
  const progress=reduced?1:Math.min(1,Math.max(0,local/1.32))
  const d=progress*progress*(3-2*progress)
  const power=step===0?basePrice:step===1&&previous===0?basePrice+(stress-basePrice)*d:stress
  const fixed=step===3&&progress>=.37
  const result=step===0?base:fixed?after:power===stress?shock:readScenario(power,false)
  score('reference',result.reference)
  score('observed',result.cash)
  const view=original&&step!==0&&step!==3?(power===stress?after:readScenario(power,true)):result
  const phase=original?0:step===0?1:step===3&&!fixed?2:step
  render(view,phase,time,reduced?1:Math.min(1,sec/1.1),progress)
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
  selectFile(next===0)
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
function choose(first:boolean){pause();selectFile(first);frame(performance.now())}
$('selectFirst').onclick=()=>choose(true)
$('selectSecond').onclick=()=>choose(false)
$('action').onclick=()=>{if(original&&step===2){choose(false);return}go((step+1)%4);if(step===0)auto()}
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
