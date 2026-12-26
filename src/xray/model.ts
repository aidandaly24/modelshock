import {solar, solarIds as ids} from '../solar.ts'
import {createEngine} from '../engine.ts'
import {compareWorkbooks} from '../workbook.ts'

const original=solar()
const copy=solar(true)
const differences=compareWorkbooks(original,copy)
const edit=differences[0]
if(differences.length!==1||!edit.before?.formula||typeof edit.after?.value!=='number')
  throw Error('The example needs one formula changed to a numeric constant')
const repaired=structuredClone(copy)
const sheet=repaired.sheets.find(s=>s.name===edit.sheet)!
sheet.cells[edit.address]={...edit.before}
const linked=createEngine(original)
const frozen=createEngine(copy)
const restored=createEngine(repaired)
export const change={address:edit.sheet+'!'+edit.address,formula:'='+edit.before.formula,constant:String(edit.after.value)}
export const path=linked.path(ids.input,ids.output)
export const tabs=[...new Set(path.map(key=>key.split('!')[0]))].map(name=>original.sheets.find(s=>s.name===name)!)
export const basePrice=linked.value(ids.input)
export const stress=basePrice*.9
export const dollars=(value:number)=> (value<0?'−':'')+'$'+Math.abs(value).toLocaleString('en-US',{maximumFractionDigits:0})
export const rate=(value:number)=>'$'+value.toFixed(2)
export function readScenario(power:number,fixed:boolean){
  const engine=fixed?restored:frozen
  const input={[ids.input]:power}
  const read=(id:string)=>engine.value(id,input)
  return {power,used:read(ids.price),cash:read(ids.output),reference:linked.value(ids.output,input),read}
}
export type Scenario=ReturnType<typeof readScenario>
