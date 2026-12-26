import {test} from 'node:test'
import assert from 'node:assert/strict'
import {findThreshold} from '../src/threshold.ts'
import {replay} from '../src/replay.ts'
import {solar, solarIds as ids} from '../src/solar.ts'

test('the threshold follows the selected result and driver',()=>{
  const {curve,value}=replay(solar(),ids.input,ids.output,d=>65*(1+d/100))
  const delta=findThreshold(curve,0,value)!
  assert.equal(delta.toFixed(2),'-8.09')
  assert.equal((65*(1+delta/100)).toFixed(2),'59.74')
  const custom=findThreshold(curve,100000,value)!
  assert.ok(Math.abs(value(custom)-100000)<0.001)
  assert.ok(custom>delta)
  assert.equal(findThreshold(curve,2000000,value),null)
})
test('ignore jumps, flat results and nonexistent roots, prefer nearest verified crossing',()=>{
  const check=(fn:(d:number)=>number)=>findThreshold(Array.from({length:41},(_,i)=>fn(i-20)),0,fn)
  assert.equal(check(d=>d<0?-100:10),null)
  assert.equal(check(d=>d===0?0:0),null)
  assert.equal(check(d=>(d+4)*(d-1)),1)
  assert.equal(check(d=>d-20),20)
})
