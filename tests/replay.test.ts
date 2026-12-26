import {test} from 'node:test'
import assert from 'node:assert/strict'
import {solar,solarIds as ids} from '../src/solar.ts'
import {replay} from '../src/replay.ts'

const price=(d:number)=>65*(1+d/100)
test('same shock through two real formula paths, including a constant in place of a link',()=>{
  const linked=replay(solar(),ids.input,ids.output,price)
  const frozen=replay(solar(true),ids.input,ids.output,price)
  assert.equal(linked.base,frozen.base)
  assert.equal(linked.curve.length,41)
  assert.equal(new Set(frozen.curve).size,1)
  assert.ok(linked.path.includes(ids.price))
  assert.deepEqual(frozen.path,[])
  assert.equal(Math.round(frozen.value(-10)-linked.value(-10)),362993)
  assert.ok(linked.value(1.5)>linked.value(1))
})
test('matching versions use the absolute value and validate each original base',()=>{
  const other=solar()
  other.sheets[0]!.cells.B5!.value=80
  assert.throws(()=>replay(other,ids.input,ids.output,price),/saved result/)
  other.sheets[3]!.cells.B10!.value=null
  const second=replay(other,ids.input,ids.output,price)
  assert.equal(second.saved,false)
  assert.equal(second.start,80)
  assert.equal(Math.round(second.value(-10)),-69239)
  assert.throws(()=>replay(other,'Inputs!C8',ids.output,price),/numeric input/)
  assert.throws(()=>replay(other,ids.input,'Flow!A1',price),/matching output/)
})
