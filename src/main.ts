import '@fontsource-variable/inter/index.css'
import '@fontsource/ibm-plex-mono/latin-400.css'
import './style.css'
import type {Workbook, Cell} from './types.ts'
import {rankImpact} from './impact.ts'
import {findThreshold} from './threshold.ts'
import {replay,verifiedBase} from './replay.ts'
import {createEngine} from './engine.ts'
import {parseWorkbook, compareWorkbooks} from './workbook.ts'
import {solar, solarIds as ids} from './solar.ts'
import {choices, label, formatNumber} from './selection.ts'
import {plot} from './chart.ts'
import {icon, icons, panel, modal, el, btn, input, put, click, esc, cash, pct} from './screen.ts'

type Engine=ReturnType<typeof createEngine>
const primary=solar(), alternate=solar(true)
let book=primary, peer:Workbook|null=alternate, eng=createEngine(book)
let out:string=ids.output, driver:string=ids.input
let goal=0
let comparing=false, delta=0, start=65, baseline=0, root:number|null=null
let curve:number[]=[], peers:ReturnType<typeof compareWorkbooks>=[]
let pending:'primary'|'secondary'='primary', release:undefined|((pct:number,n:number,other?:number)=>void)
let demoStep=-1, timer=0, showCount=24, bad='', link:string[]=[], saved=false
const isDemo=()=>book===primary||book===alternate
const simple=()=>isDemo()&&out===ids.output
const samplePair=()=>comparing&&book===primary&&peer===alternate&&driver===ids.input&&out===ids.output
let second:ReturnType<typeof replay>|undefined, pairError=''
const sideBySide=()=>comparing&&!!second
const get=(id:string,source=book):Cell|undefined => {
  const pos=id.lastIndexOf('!')
  return source.sheets.find(s=>s.name===id.slice(0,pos))?.cells[id.slice(pos+1)]
}
const fmt=(id:string,n:number,small=false)=>formatNumber(book,id,n,small).replace(/^-/,'−')
const price=(d:number)=>start+Math.abs(start)*d/100
const shock=(id:string,d:number)=>eng.value(id,{[driver]:price(d)})
const money=(v:number)=>simple()?cash(v):fmt(out,v)
const message=(error:unknown)=>error instanceof Error?error.message:String(error)
function notify(s=''){put('notice',s);el('notice').hidden=!s}
function pickFile(which:'primary'|'secondary'){
  stopDemo();pending=which
  input('file').value='';input('file').click()
}
function applyBook(w:Workbook){
  stopDemo(); panel.close();notify()
  comparing=false;goal=0;book=w;peer=w===primary?alternate:null;delta=0
  eng=createEngine(w)
  out=choices(book,'output','','',1)[0]??''
  driver=w===primary||w===alternate?ids.input:autoInput()
  draw()
}
function autoInput(){
  let leaves:string[]=[]
  try{leaves=eng.inputs(out)}catch{}
  const nearby=new Set(leaves)
  return choices(book,'input','','',250).find(id=>nearby.has(id)&&get(id)?.value!==0)??leaves[0]??choices(book,'input','','',1)[0]??''
}
function calculate(){
  curve=[];root=null;bad='';saved=false;link=[]
  try {
    if(!out)throw Error('No formulas found. Choose a workbook containing editable assumptions and a calculated output.')
    if(!driver)throw Error('No numeric assumptions found. You can still compare saved values with another file.')
    const src=get(driver)
    if(typeof src?.value!=='number'||src.formula!==undefined)throw Error('Choose a numeric input.')
    start=src.value
    if(start===0)throw Error('A percentage shock cannot change a zero input. Choose a nonzero assumption.')
    baseline=verifiedBase(eng,out,book)
    saved=typeof get(out)?.value==='number'
    link=eng.path(driver,out)
    const t=performance.now()
    for(let i=-20;i<=20;i++){
      if(performance.now()-t>1100)throw Error('This range takes too long to recalculate. Try a simpler output.')
      curve.push(shock(out,i))
    }
    root=findThreshold(curve,goal,d=>shock(out,d))
  } catch(e){bad=message(e);curve=[]}
}
function header(){
  const title=comparing?'Compare workbooks':isDemo()?'Sunridge Solar':book.name.replace(/\.xlsx$/i,'')
  const txt=samplePair()?'Both files start at $293,753. Only one responds to the power price.':comparing?'Compare matching cells and test the same assumption in both files.':isDemo()?
    'Can this 50 MW solar farm cover its debt if power prices fall?':book.sheets.length+' worksheets · '+Object.values(book.sheets).reduce((n,s)=>n+Object.values(s.cells).filter(c=>c.formula!==undefined).length,0).toLocaleString()+' formula cells'
  return '<div class="intro"><div class="heading"><div class="titleline"><h1>'+esc(title)+'</h1>'+
    (isDemo()?'<button class="sample" id="sample">'+(book===alternate?'Fixed price':'Example')+icon('chevron-down')+'</button>':'')+
    '</div><p>'+txt+'</p></div><div class="tools">'+
    (isDemo()&&!comparing?'<a href="/'+book.name+'" download class="subtle download" aria-label="Download Excel file">'+icon('download')+'<span>Excel file</span></a>':'')+
    (book===primary?'<button class="play" id="play">'+icon(demoStep>=0?'pause':'play')+(demoStep>=0?'Stop demo':'Play demo')+'</button>':
      '<button class="line" id="export">'+icon('copy')+'Copy results</button>')+'</div></div>'
}
function hero(){
  const target=label(book,out)
  const threshold=root===null?'Outside range':fmt(driver,price(root))
  return '<div class="board"><div class="dark '+(isDemo()?'scenic':'')+'"><section class="reading">'+
    '<button id="chooseOut" class="target" aria-label="Choose output">'+esc(target)+icon('chevron-down')+'</button>'+
    '<div id="number"></div><div id="statusline"><span id="verdict"></span><span id="change"></span></div>'+
    (isDemo()?'<img src="/solar.svg" alt="" draggable="false" class="hills">':'<div class="gridland"></div>')+
    '</section><div class="analytics"><div class="chartbar"><div><strong>'+(samplePair()?'Linked vs. fixed price':sideBySide()?'Both versions':'Sensitivity curve')+'</strong>'+
    '<button id="chartHelp" aria-label="About this chart">'+icon('info')+'</button></div>'+
    (sideBySide()?'<span class="nochange">'+(samplePair()?'Fixed at $65':'Second file')+'</span>':
    '<button id="target" aria-label="Set a target">'+(root!==null?(goal===0?'Break-even':esc(money(goal))+' at')+' <b>'+esc(threshold)+'</b><span class="rootDelta">'+pct(root)+'</span>':goal===0?'Set target':esc(money(goal))+' · No crossing')+icon('chevron-down')+'</button>')+
    '</div><div id="plot" aria-label="Drag across the chart to change the assumption"></div>'+
    '<div id="axis">'+esc(label(book,driver))+(driver===ids.input&&isDemo()?' ($/MWh)':'')+'</div></div></div>'+
    '<section class="controls"><div class="setting"><button id="chooseIn" aria-label="Choose assumption">'+esc(label(book,driver))+icon('chevron-down')+'</button>'+
    '<div class="settingValue"><b id="amount"></b>'+(driver===ids.input&&isDemo()?'<small>/ MWh</small>':'')+' <span id="delta"></span></div></div>'+
    '<div class="track"><input type="range" id="slider" aria-label="Change assumption" min="-20" max="20" step="0.1" value="'+delta+'">'+
    '<div class="ticks">'+[-20,-10,0,10,20].map(i=>'<button data-tick="'+i+'">'+(i?pct(i):'Base')+'</button>').join('')+'</div></div>'+
    '<div class="pills">'+[-10,-5,5,10].map(i=>'<button class="preset" data-d="'+i+'">'+pct(i)+'</button>').join('')+
    '<button class="square" id="reset" title="Reset to base" aria-label="Reset to base">'+icon('rotate-ccw')+'</button></div></section>'+
    '<p id="mathError" role="alert" hidden></p></div>'
}
const cashIds=[ids.revenue,'Operations!B8',ids.tax,ids.service,ids.output]
function breakdown(){
  const cashView=simple()
  const sections=cashView?cashIds:link.length?link.slice(0,10):[driver,out]
  return '<div class="breakHead"><h2>'+(cashView?'Cash flow breakdown':'Formula path')+'</h2>'+
    '<div class="tools actions"><button id="rank" class="subtle">'+icon('sliders-horizontal')+'Rank drivers</button><button id="trace" class="subtle">'+icon('network')+'Trace formulas</button></div></div>'+
    '<div class="breakdown '+(cashView?'formula':'chain')+'">'+sections.map((id,i)=>{
      const title=cashView?['Revenue','Operating costs','Cash tax','Debt service','Cash after debt'][i]:label(book,id)
      return (i?'<span class="op">'+(cashView?i===4?'=':'−':'›')+'</span>':'')+
      '<button data-cell="'+esc(id)+'"><span>'+esc(title)+'</span><b id="m'+i+'"></b><small>'+esc(id)+'</small></button>'
    }).join('')+'</div><div class="footnote"><span id="explain"></span><button id="copy" class="subtle">'+icon('copy')+'Copy results</button></div>'
}
function draw(){
  release=undefined
  for(const n of ['stress','compare'])btn(n).setAttribute('aria-pressed',String(n==='compare'?comparing:!comparing))
  el('return').hidden=book===primary
  second=undefined;pairError=''
  if(!comparing||peer)calculate()
  if(comparing&&peer&&!bad){
    try{second=replay(peer,driver,out,price)}
    catch(e){pairError=message(e)}
  }
  if(comparing)peers=peer?compareWorkbooks(book,peer):[]
  let html=header()+'<div id="narrator" aria-live="polite" hidden></div>'
  if(book.warnings.length)html+='<button id="warnings" class="warn">'+icon('circle-alert')+esc(book.warnings[0])+' · Details</button>'
  if(!comparing||sideBySide()){
    if(bad){
      html+='<div class="empty"><h2>Scenario unavailable</h2><p>'+esc(bad)+'</p><button class="line" id="chooseOut">Output · '+esc(out||'Select cell')+'</button><button class="line" id="chooseIn">Input · '+esc(driver||'Select cell')+'</button></div>'
    }else{
      html+=hero()
      if(!link.length)html+='<div class="warn">'+icon('link-2-off')+' No formula path from '+esc(driver)+' to '+esc(out)+'. Check for a fixed value or a disconnected input.</div>'
      else if(new Set(curve).size===1)html+='<div class="warn">The cells are linked, but all 41 tested values give the same result. Check for caps, rounding or a conditional formula.</div>'
      if(!saved)html+='<div class="warn">No saved numeric result. This scenario uses an unverified calculation.</div>'
      if(!comparing)html+=breakdown()
    }
  }
  if(comparing){
    if(peer&&!sideBySide())html+='<div class="warn">Only saved cells can be compared. '+esc(bad||pairError)+' Choose the cells in Stress test to try another pair.</div>'
    if(second&&!second.saved)html+='<div class="warn">The second file has no saved numeric result to check against.</div>'
    html+=comparison()
  }
  el('workspace').innerHTML=html;icons()
  bind()
  if(el('plot')){
    redrawPlot()
    update(delta)
  }
}

function redrawPlot(){
  if(!el('plot')||!curve.length)return
  release=plot({values:curve,horizontal:i=>fmt(driver,price(i),true).replace(/\.00$/,''),
    vertical:v=>fmt(out,v,true).replace(/\.00$/,''),threshold:root,goal,compare:second?.curve})
}
function update(d:number){
  delta=Math.round(Math.max(-20,Math.min(20,d))*10)/10
  const node=input('slider')
  node.value=String(delta)
  node.style.setProperty('--fill', (50+delta*2.5)+'%')
  const txt=fmt(driver,price(delta))
  node.setAttribute('aria-valuetext',txt+' '+pct(delta))
  put('amount',txt);put('delta',delta?pct(delta):'Base')
  el('delta').className=delta===0?'':delta<0?'down':'up'
  document.querySelectorAll<HTMLElement>('[data-d]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.d)===delta)))
  try {
    const value=shock(out,delta), diff=value-baseline
    el('mathError').hidden=true
    put('number',money(value))
    el('number').classList.toggle('dense',money(value).length>10)
    const loss=value<0
    el('statusline').className=loss?'loss':''
    put('verdict',simple()?(loss?'Shortfall':'Surplus'):value===baseline?'Base':value>baseline?'Higher':'Lower')
    put('change',diff===0?(delta?'Unchanged':'Base case'):(diff>0?'+':'')+money(diff)+' vs base')
    const other=second?.value(delta)
    release?.(delta,value,other)
    if(comparing&&other!==undefined){
      put('linked',money(value));put('gap',money(Math.abs(value-other)));put('flat',money(other))
      el('flat').className=other<0?'negative':''
      el('linked').className=loss?'negative':''
    }
    if(el('explain')){
      const items=document.querySelectorAll<HTMLButtonElement>('[data-cell]')
      items.forEach((b,i)=>{
        const id=b.dataset.cell!
        try{
          const v=shock(id,delta)
          put('m'+i,simple()?cash(v):fmt(id,v))
          el('m'+i).className=v<0?'negative':''
        }catch{put('m'+i,'—')}
      })
      if(simple())put('explain','Debt coverage is '+shock(ids.coverage,delta).toFixed(2)+'×. '+(loss?'Cash is short of the scheduled debt payments.':'Cash covers the scheduled debt payments.'))
      else put('explain',link.length>10?'First 10 cells shown. Open the trace for more.':link.length?'One path through the referenced cells.':'No linked cells found.')
    }
  }catch(e){
    put('mathError',message(e));el('mathError').hidden=false;put('number','—');put('change','');put('verdict','Unavailable')
    for(const n of el('workspace').querySelectorAll('.breakdown b, #explain, #linked, #gap, #flat'))n.textContent='—'
  }
}
function fmtCell(cell?:Cell){
  if(!cell)return 'Missing'
  return cell.error??(cell.formula!==undefined?'='+cell.formula:cell.value==null?'Blank':String(cell.value))
}
function exportTest(id:string){
  const text:string[]=['ModelShock · '+book.name]
  if(comparing){
    if(!peer){notify('Choose a second workbook to copy a comparison.');return}
    text.push('Compared with '+peer.name,peers.length+' changed cells',...peers.slice(0,200).map(p=>p.sheet+'!'+p.address+' · '+p.kind+' · '+fmtCell(p.before)+' → '+fmtCell(p.after)))
  }
  if(el('slider')&&el('mathError').hidden){
    text.push(label(book,driver)+' ('+driver+') '+fmt(driver,start)+' → '+fmt(driver,price(delta)),label(book,out)+' ('+out+') '+money(baseline)+' → '+money(shock(out,delta)),saved?'Selected output matches the saved base result.':'Base result unverified.',link.length?link.join(' → '):'No path.')
  }
  if(el('slider')&&el('mathError').hidden){
    text.push('One input changed by '+pct(delta)+' with all others held fixed. Recalculated with ModelShock.',
      'Target '+money(goal)+' · '+(root===null?'No crossing found in ±20%':fmt(driver,price(root))+' ('+pct(root)+')'),
      ...book.warnings)
    if(link.length&&new Set(curve).size===1)text.push('Formula path exists, but the sampled results were flat.')
  }
  if(second&&el('mathError')?.hidden){
    const first=shock(out,delta),other=second.value(delta)
    text.push('Second file at '+fmt(driver,price(delta))+' · '+money(other),'Difference · '+money(Math.abs(first-other)),second.saved?'Second output matches its saved base.':'Second base result unverified.')
  }
  navigator.clipboard?.writeText(text.join('\n')).then(()=>{
    const n=el(id);if(!n)return
    n.textContent='Copied'
    setTimeout(()=>{n.innerHTML=icon('copy')+'Copy results';icons()},1450)
  }).catch(()=>modal('Copy results','<pre>'+esc(text.join('\n'))+'</pre>'))
  if(!navigator.clipboard)modal('Copy results','<pre>'+esc(text.join('\n'))+'</pre>')
}
function rankDrivers(){
  stopDemo()
  const {rows,total}=rankImpact(eng,out)
  const limit=rows[0]?.change||1
  const diff=(v:number)=>(v>0?'+':'')+money(v)
  const body=rows.map(({id,change,minus,plus},i)=>
    '<button class="impact" data-rank="'+i+'"><span><strong>'+esc(label(book,id))+'</strong><small>'+esc(id)+'</small></span>'+
    '<span class="bars"><i style="width:'+100*change/limit+'%"></i></span>'+
    '<span class="'+(minus<0?'negative':'')+'">'+esc(diff(minus))+'</span><span class="'+(plus<0?'negative':'')+'">'+esc(diff(plus))+'</span></button>').join('')
  modal('What moves this number?',
    '<p>Change in <strong>'+esc(label(book,out))+'</strong> when each linked input moves on its own. Select a row to test the larger effect.</p>'+
    '<div class="impact captions"><span>Assumption</span><span>−10%</span><span>+10%</span></div>'+body+
    '<p class="rankNote">'+rows.length+' of '+total+' linked inputs tested in the first file. Zero inputs and failed calculations are skipped. The scan stops after 80 inputs or 350 ms. Check that a 10% change makes sense for the input.</p>')
  el('contents').querySelectorAll<HTMLButtonElement>('[data-rank]').forEach((b,i)=>b.onclick=()=>{
    const row=rows[i]
    driver=row.id
    delta=Math.abs(row.minus)>=Math.abs(row.plus)?-10:10
    panel.close();draw()
  })
}
function editTarget(){
  stopDemo()
  const explain=root!==null?'The estimated crossing for '+esc(label(book,driver))+' is '+esc(fmt(driver,price(root)))+' ('+pct(root)+').':'No crossing found within ±20% of the starting input.'
  modal('Set a target','<p>What value should '+esc(label(book,out))+' reach? The current target is '+esc(money(goal))+'. '+explain+'</p>'+
    '<label for="goal">Target output · '+esc(out)+'</label><input id="goal" type="text" inputmode="decimal" autocomplete="off" value="'+goal+'">'+
    '<p>Enter the value in workbook units. Use 10% or 0.1 for ten percent. The chart estimates the nearest crossing it can verify.</p><p id="goalError" role="alert"></p>'+
    '<div class="tools"><button class="solid" id="setGoal">Set target</button><button class="line" id="zero">Reset to zero</button></div>')
  function confirm(value:number){goal=value;panel.close();draw()}
  click('zero',()=>confirm(0))
  click('setGoal',()=>{
    const raw=input('goal').value.trim().replace(/^[£€$]/,'').replaceAll('−','-')
    const n=Number(raw.replaceAll(',','').replace(/%$/,''))/(raw.endsWith('%')?100:1)
    if(!/^[+-]?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?%?$/.test(raw)||!Number.isFinite(n)){
      put('goalError','Enter a number such as 100000 or 10%.');return
    }
    confirm(n)
  })
  input('goal').onkeydown=e=>{if(e.key==='Enter')btn('setGoal').click()}
  input('goal').select()
}
function choose(kind:'input'|'output'){
  stopDemo()
  modal(kind==='input'?'Choose assumption':'Choose output','<div class="filters"><input id="search" placeholder="Search labels or cells" aria-label="Search cells" autocomplete="off"><select id="sheet" aria-label="Worksheet"><option value="">All sheets</option>'+
  book.sheets.map(s=>'<option value="'+esc(s.name)+'">'+esc(s.name)+(s.hidden?' (hidden)':'')+'</option>').join('')+'</select></div>'+
  '<p class="desc">'+(kind==='output'?'Pick a formula to recalculate.':'Pick a numeric input to change. Linked cells are marked.')+'</p>'+
    (kind==='input'&&!bad?'<button id="assumptions" class="subtle">'+icon('sliders-horizontal')+'Rank by impact</button>':'')+'<div id="options"></div>')
  if(el('assumptions'))click('assumptions',rankDrivers)
  let upstream=new Set<string>()
  try{upstream=new Set(eng.inputs(out))}catch{}
  const render=()=>{
    const list=choices(book,kind,input('search').value,(el('sheet') as HTMLSelectElement).value,100)
    if(kind==='input')list.sort((a,b)=>Number(upstream.has(b))-Number(upstream.has(a)))
    el('options').innerHTML=list.map((id,i)=>{
      const c=get(id)!
      return '<button class="option" data-index="'+i+'"><span><strong>'+esc(label(book,id))+'</strong><small>'+esc(id)+(kind==='input'&&upstream.has(id)?' · Linked':'')+'</small></span><code>'+esc(typeof c.value==='number'?fmt(id,c.value):c.error??'—')+'</code></button>'
    }).join('')+(list.length===100?'<p>Showing 100 matches. Refine your search.</p>':list.length?'':'<p>No matching cells.</p>')
    el('options').querySelectorAll<HTMLButtonElement>('button').forEach((b,i)=>b.onclick=()=>{
      delta=0
      if(kind==='output'){out=list[i];goal=0;driver=autoInput()}else driver=list[i]
      panel.close();draw()
    })
  }
  input('search').oninput=render;el('sheet').onchange=render;render();input('search').focus()
}
function inspect(id?:string){
  stopDemo()
  const trace=id?[id,...eng.precedents(id)]:link.length?link:[driver,out]
  const html=trace.slice(0,80).map(k=>{
    let change='Unavailable'
    try{
      const prev=fmt(k,eng.value(k)),curr=fmt(k,shock(k,delta));change=prev===curr?curr:prev+' → '+curr
    }catch{}
    const c=get(k)
    return '<article><small>'+esc(k)+'</small><strong>'+esc(label(book,k))+'</strong><code>'+esc(c?.formula!==undefined?'='+c.formula:'Input · '+String(c?.value??'—'))+'</code><b>'+esc(change)+'</b></article>'
  }).join('')
  modal(id?'Cell details':'Formula trace','<p class="desc">'+(id?'Selected cell and its direct references.':link.length?'One route from your assumption to the result. Values reflect your current scenario.':'These cells are disconnected. The selected input does not feed this result.')+'</p><div class="trace">'+html+'</div>'+(trace.length>80?'<p>Showing the first 80 references.</p>':''))
}
function comparison(){
  const banner=sideBySide()?'<div class="compareResults"><div><small>'+(samplePair()?'Linked formula':'First file')+'</small><b id="linked"></b></div><div><small>'+(samplePair()?'Fixed price':'Second file')+'</small><b id="flat"></b></div><div><small>Difference</small><b id="gap"></b></div></div>':''
  const note=!second?'':samplePair()?'Both files start at $293,753. The second one ignores price changes because its reference to Inputs!B5 is gone.':
    'Both files use the same test value for '+driver+'. The solid line shows the first file. The dashed line shows the second.'+
    (start===second.start?'':' Their original inputs differ. The slider starts at the first file’s value.')+
    (second.path.length?'':' No formula path connects '+driver+' to '+out+' in the second file.')
  return banner+'<div class="cmpfiles"><button id="pickA" class="line">'+icon('file-spreadsheet')+esc(book.name)+icon('chevron-down')+'</button>'+
  icon('columns-2')+'<button class="line" id="pickB">'+icon('file-spreadsheet')+esc(peer?.name??'Choose second file')+icon('chevron-down')+'</button></div>'+
  (peer?'<div class="breakHead"><h2>'+peers.length.toLocaleString()+' changed cell'+(peers.length===1?'':'s')+'</h2>'+
  (book===primary?'<div class="tools"><button class="subtle" id="copy">'+icon('copy')+'Copy results</button>'+(peer===alternate?'<a class="subtle" download href="/solar-frozen.xlsx">'+icon('download')+'Fixed copy</a>':'')+'</div>':'')+'</div>'+
  (note?'<p class="diffwhy">'+esc(note)+'</p>':'')+
  (peer.warnings.length?'<div class="warn">'+esc(peer.warnings.slice(0,2).join(' · '))+'</div>':'')+
  '<div id="diff"></div><p class="desc">Saved values and formula text, matched by sheet name and address. Moving a row can show multiple differences. Formatting is ignored.</p>':
  '<div class="empty"><h2>Choose a second .xlsx file</h2><p>Compare two versions without uploading either file to a server.</p></div>')
}
function renderDiff(){
  if(!el('diff'))return
  el('diff').innerHTML=peers.slice(0,showCount).map(p=>{
    const value=(c?:Cell)=>esc(p.kind==='result'?String(c?.value??'—'):fmtCell(c))
    return '<div class="diffrow"><span>'+esc(p.sheet+'!'+p.address)+'<small>'+esc(p.kind==='formula'&&p.before?.formula!==undefined&&p.after?.formula===undefined?'Formula replaced by value':p.kind)+'</small></span><code>'+value(p.before)+'</code>'+icon('arrow-right')+'<code>'+value(p.after)+'</code></div>'
  }).join('')+(peers.length>showCount?'<button id="more" class="line">Show more</button>':peers.length?'':'<p>All compared cells match.</p>')
  icons()
  if(el('more'))click('more',()=>{showCount+=50;renderDiff()})
}

function stopDemo(){
  if(demoStep===-1)return
  clearTimeout(timer);demoStep=-1
  if(el('narrator'))el('narrator').hidden=true
  if(el('play')){el('play').innerHTML=icon('play')+'Play demo';icons()}
}
function demo(){
  if(demoStep>=0){stopDemo();return}
  book=primary;peer=alternate;eng=createEngine(book);driver=ids.input;out=ids.output
  delta=0;comparing=false;goal=0;demoStep=0;notify();draw()
  const steps=[
    'At $65 per MWh, this solar farm has $293,753 left after paying its debt.',
    'Lower the power price by 10%. Cash now falls $69,239 short.',
    'Same starting cash. Same price cut. The second file still shows a $293,753 surplus.',
    'Operations!B5 used to read the price from Inputs!B5. Someone pasted $65 over that formula.'
  ]
  function next(){
    if(demoStep===steps.length){stopDemo();return}
    if(demoStep===2){delta=-10;comparing=true;draw()}
    el('narrator').hidden=false;put('narrator',steps[demoStep])
    if(demoStep===1){
      const t=performance.now()
      function frame(time:number){
        if(demoStep!==1)return
        const frac=Math.min(1,(time-t)/1150)
        update(-10*(1-Math.pow(1-frac,3)))
        if(frac<1)requestAnimationFrame(frame)
      }
      if(matchMedia('(prefers-reduced-motion: reduce)').matches)update(-10)
      else requestAnimationFrame(frame)
    }
    timer=window.setTimeout(()=>{demoStep++;next()},[3100,3900,3800,5300][demoStep])
  }
  next()
}
function setTab(c:boolean){
  stopDemo();comparing=c;showCount=24
  draw()
}
function bind(){
  const on=(s:string,fn:()=>void)=>{if(el(s))click(s,fn)}
  on('sample',()=>{stopDemo();modal('Example workbooks',
    '<p class="desc">A 50 MW solar project in its first operating year. Both files have identical starting results.</p>'+
    '<button class="option" id="normal"><span><strong>Sunridge Solar</strong><small>Live formula · solar.xlsx</small></span>'+icon('link-2')+'</button>'+
    '<button class="option" id="frozen"><span><strong>Sunridge Solar · Fixed price</strong><small>One disconnected input · solar-frozen.xlsx</small></span>'+icon('link-2-off')+'</button>'+
    '<a class="option" href="/?example=xray" target="_blank" rel="noreferrer">Trace the broken formula in X-ray'+icon('network')+'</a>'+
    '<button class="option" id="both">Compare both examples'+icon('columns-2')+'</button>')
    click('normal',()=>applyBook(primary));click('frozen',()=>applyBook(alternate));click('both',()=>{applyBook(primary);setTab(true)})
  })
  on('warnings',()=>modal('Workbook notes',book.warnings.map(s=>'<p>'+esc(s)+'</p>').join('')))
  on('rank',rankDrivers)
  on('trace',()=>inspect())
  on('play',demo)
  on('copy',()=>exportTest('copy'));on('export',()=>exportTest('export'))
  on('pickA',()=>pickFile('primary'));on('pickB',()=>pickFile('secondary'))
  on('chooseIn',()=>choose('input'));on('chooseOut',()=>choose('output'))
  on('target',editTarget)
  on('chartHelp',()=>{stopDemo();modal('Read the curve','<p>The horizontal axis changes '+esc(label(book,driver))+' in a range of ±20%. The vertical axis shows '+esc(label(book,out))+' after recalculation.</p><p>Drag the dot or use the slider. The horizontal zero line separates positive and negative values. Set a custom output target in Stress test. The chart marks the closest crossing found in this range. The line connects 41 samples. The dot recalculates at your actual input.</p><p>Each test changes a single input. Other assumptions stay fixed.</p>')})
  renderDiff()
  if(!el('slider'))return
  input('slider').oninput=e=>{stopDemo();update(Number((e.target as HTMLInputElement).value))}
  on('reset',()=>{stopDemo();update(0)})
  document.querySelectorAll<HTMLElement>('[data-d],[data-tick]').forEach(b=>b.onclick=()=>{stopDemo();update(Number(b.dataset.d??b.dataset.tick))})
  document.querySelectorAll<HTMLElement>('[data-cell]').forEach(b=>b.onclick=()=>inspect(b.dataset.cell))
  const plot=el('plot')
  function drag(e:PointerEvent){const left=Number(plot.dataset.l);update(40*(e.clientX-plot.getBoundingClientRect().left-left)/(Number(plot.dataset.r)-left)-20)}
  plot.onpointerdown=e=>{stopDemo();plot.setPointerCapture(e.pointerId);drag(e)}
  plot.onpointermove=e=>{if(plot.hasPointerCapture(e.pointerId))drag(e)}
}
async function read(file:File){
  stopDemo();notify()
  try{
    if(!/\.xlsx$/i.test(file.name)||file.size>20*1024*1024)throw Error('Choose a .xlsx workbook up to 20 MiB.')
    btn('open').disabled=true
    const target=pending, wasComparing=comparing
    const w=parseWorkbook(new Uint8Array(await file.arrayBuffer()),file.name)
    if(target==='secondary'){peer=w;setTab(true)}
    else {
      const oldPeer=peer
      applyBook(w)
      if(wasComparing){peer=oldPeer===alternate?null:oldPeer;setTab(true)}
    }
    if(!comparing&&out)choose('output')
  }catch(e){notify('Could not open workbook. '+message(e))}
  finally{btn('open').disabled=false}
}
click('open',()=>pickFile(comparing&&peer===null?'secondary':'primary'))
click('stress',()=>setTab(false));click('compare',()=>setTab(true));click('return',()=>applyBook(primary))
click('guide',()=>{stopDemo();modal('How ModelShock works',
  '<h3>1. Pick a number to test</h3><p>Sunridge Solar starts with $293,753 left after one year of debt payments. Click the output name to choose a different result.</p>'+
  '<h3>2. Change an assumption</h3><p>Drag the slider or select −10% to cut the sale price for power. Each cell in the cash flow breakdown recalculates immediately. Select a cell to inspect its formula. Rank drivers tests the linked inputs one at a time.</p>'+
  '<h3>3. Compare two copies</h3><p>The example files differ by one pasted value. Compare them to see why the same price cut produces different results.</p>'+
  '<h3>Bring your own workbook</h3><p>Open a supported .xlsx file, choose a formula, then select an input. Use Compare to inspect a second version. Files stay in memory until you leave or reload.</p><button class="solid" id="try">Play the example</button>')
  click('try',()=>{panel.close();applyBook(primary);demo()})
})
click('limits',()=>{stopDemo();modal('Calculation limits',
  '<p>ModelShock is an experimental review tool. Confirm decisions in the original workbook. Sunridge Solar is a simplified example in US dollars.</p>'+
  '<p>Supported formulas include basic arithmetic, ordinary cell ranges and selected financial functions. Complex Excel features, custom functions, circular calculations, macros and external data can be unsupported.</p>'+
  '<p>Before a scenario, the selected output is checked against its stored numeric value when available. Matching one result cannot prove every formula is correct. A missing cache is flagged. A mismatch stops that scenario.</p>'+
  '<p>We compare cells at the same address on sheets with matching names. A disconnected assumption may be intentional. A flat result by itself does not establish a mistake.</p>')})
input('file').onchange=e=>{const f=(e.target as HTMLInputElement).files?.[0];if(f)void read(f)}
window.addEventListener('dragover',e=>e.preventDefault())
window.addEventListener('drop',e=>{e.preventDefault();const f=e.dataTransfer?.files[0];if(f){pending=comparing?'secondary':'primary';panel.close();void read(f)}})
window.addEventListener('resize',()=>{if(el('plot')){redrawPlot();update(delta)}})
const example=new URLSearchParams(location.search).get('example')
if(example==='compare'){comparing=true;delta=-10}
draw()
if(example==='demo') demo()
