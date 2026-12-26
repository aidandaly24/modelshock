import {test} from 'node:test'
import assert from 'node:assert/strict'
import {rankImpact} from '../src/impact.ts'
import {createEngine} from '../src/engine.ts'
import {solar,solarIds as ids} from '../src/solar.ts'

test('a hardcode shifts exposure to the new input',()=>{
  const run=(fixed:boolean)=>rankImpact(createEngine(solar(fixed)),ids.output)
  const a=run(false).rows,b=run(true).rows
  assert.equal(a.find(r=>r.id===ids.input)?.minus,-362992.5)
  assert.ok(a.every((r,i)=>i===0||a[i-1].change>=r.change))
  assert.equal(b.some(r=>r.id===ids.input),false)
  assert.equal(b.find(r=>r.id===ids.price)?.minus,-362992.5)
  assert.ok(b.find(r=>r.id==='Inputs!B13')!.plus<0)
})
