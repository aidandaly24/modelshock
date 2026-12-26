import {createEngine} from './engine.ts'
import type {Workbook} from './types.ts'

type Engine = ReturnType<typeof createEngine>

function locate(w: Workbook, id: string) {
  const pos=id.lastIndexOf('!')
  const sheet=w.sheets.find(s=>s.name.toUpperCase()===id.slice(0,pos).toUpperCase())
  const address=id.slice(pos+1)
  return {key:sheet?.name+'!'+address, cell:sheet?.cells[address]}
}

export function verifiedBase(engine:Engine,id:string,w:Workbook) {
  const base=engine.value(id)
  const cached=locate(w,id).cell?.value
  const display=(n:number)=>n.toLocaleString('en-US',{maximumFractionDigits:8})
  if(typeof cached==='number' && Math.abs(cached-base)>Math.max(1e-7,1e-8*Math.abs(cached))){
    throw Error('The saved result is '+display(cached)+' but recalculation gives '+display(base)+'. Recalculate this workbook in Excel before relying on a scenario.')
  }
  return base
}

// Apply the same absolute input to both versions, even when the starting
// prices disagree. Compare each saved base before applying any overrides.
export function replay(w:Workbook,input:string,output:string,price:(d:number)=>number) {
  const src=locate(w,input), dest=locate(w,output)
  if(typeof src.cell?.value!=='number'||src.cell.formula!==undefined||src.cell.error)
    throw Error('The second file needs a numeric input at '+input+'.')
  if(!dest.cell)throw Error('No matching output at '+output+' in the second file.')
  const engine=createEngine(w)
  const base=verifiedBase(engine,dest.key,w)
  const value=(d:number)=>engine.value(dest.key,{[src.key]:price(d)})
  const curve:number[]=[]
  const t=performance.now()
  for(let i=-20;i<=20;i++){
    if(performance.now()-t>1100)throw Error('This pair takes too long to recalculate.')
    curve.push(value(i))
  }
  return {value,curve,base,start:src.cell.value,saved:typeof dest.cell.value==='number',path:engine.path(src.key,dest.key)}
}
