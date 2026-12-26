import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { createEngine } from '../src/engine.ts'
import type { Sheet } from '../src/types.ts'

function sheet(name: string, values: Record<string,string|number>): Sheet {
  return { name, cells: Object.fromEntries(Object.entries(values).map(([address, value]) => [
    address, typeof value === 'number' ? { address, value } : { address, value: -999, formula: value }
  ])) }
}

function engine(...sheets: Sheet[]) {
  return createEngine({ name:'Test', sheets, warnings:[] })
}

test('recalculate a price shock through four stages without changing saved values', () => {
  const wb = engine(
    sheet('Inputs',{B5:65,B6:50,B7:0.17}),
    sheet('Plant',{B1:'Inputs!B5',B2:'Inputs!B6*8760*Inputs!B7',B3:'B1*B2'}),
    sheet("Plant's tax",{B4:'MAX(Plant!B3-750000-1531562.5,0)*25%'}),
    sheet('Cash Flow',{B5:"Plant!B3-750000-'Plant''s tax'!$B$4-3156562.5"})
  )
  const target = 'Cash Flow!B5'
  assert.equal(wb.value(target),293753.125)
  assert.equal(wb.value(target,{'Inputs!B5':58.5}),-69239.375)
  assert.equal(wb.value(target),293753.125)
  assert.deepEqual(wb.precedents(target),['Plant!B3',"Plant's tax!B4"])
  assert.deepEqual(wb.path('Inputs!B5',target),['Inputs!B5','Plant!B1','Plant!B3',target])
  assert.deepEqual(wb.inputs(target),['Inputs!B5','Inputs!B6','Inputs!B7'])
  assert.throws(()=>wb.value(target,{'Plant!B3':1}),/numeric input/)
})

test('distinguish a pasted value from an inactive branch', () => {
  const wb = engine(sheet('A',{A1:20,A2:0,A3:20,A4:'IF(A2>0,A1,20)',A5:'IF(A2=0,12,1/0)'}))
  assert.deepEqual(wb.path('A!A1','A!A3'),[])
  assert.deepEqual(wb.path('A!A1','A!A4'),['A!A1','A!A4'])
  assert.equal(wb.value('A!A4',{'A!A1':10}),20)
  assert.equal(wb.value('A!A4',{'A!A1':10,'A!A2':1}),10)
  assert.equal(wb.value('A!A5'),12)
})

test('standard and dated cash flows, discounting, payment and signs', () => {
  const wb = engine(sheet('A',{A1:-100,A2:110,B1:44000,B2:44365,C1:'IRR(A1:A2)',
    C2:'XIRR(A1:A2,B1:B2)',C3:'XNPV(10%,A1:A2,B1:B2)',C4:'NPV(10%,A2)+A1',
    C5:'PMT(0,10,-500)',C6:'PV(0,10,-50)',C7:'FV(0,10,-50)',C8:'ROUND(-1.005,2)',
    C9:'IF(AND(1<=1,2<>1),2^3^2,0)'}))
  assert.ok(Math.abs(wb.value('A!C1')-0.1)<1e-10)
  assert.ok(Math.abs(wb.value('A!C2')-0.1)<1e-10)
  assert.ok(Math.abs(wb.value('A!C3'))<1e-10)
  assert.ok(Math.abs(wb.value('A!C4'))<1e-10)
  assert.equal(wb.value('A!C5'),50)
  assert.equal(wb.value('A!C6'),500)
  assert.equal(wb.value('A!C7'),500)
  assert.equal(wb.value('A!C8'),-1.01)
  assert.equal(wb.value('A!C9'),64)
})

test('range expansion is row-major, respects sheet names and ignores empty cells', () => {
  const wb = engine(sheet('01 Inputs',{Z1:1,AA1:2,AA2:3}),
    sheet('Y',{B1:"SUM('01 inputs'!$Z1:AA$2)",B2:"AVERAGE('01 Inputs'!Z1:AA2)",B3:'COUNT(B1:B2)'}))
  assert.deepEqual(wb.precedents('Y!B1'),['01 Inputs!Z1','01 Inputs!AA1','01 Inputs!Z2','01 Inputs!AA2'])
  assert.equal(wb.value('Y!B1'),6)
  assert.equal(wb.value('Y!B2'),2)
  assert.equal(wb.value('Y!B3'),2)
})

test('unsupported or divergent expressions cannot return cached numbers', () => {
  const wb = engine(sheet('A',{A1:10,A2:-30,A3:3,C1:'C2',C2:'C1',C3:'IRR(A1:A3)',
    C4:'SUM(A1:XFD1048576)',C5:'INDIRECT("A1")',C6:'[Other]Tab!A1',C7:'1/0',C8:'A1+B',
    C9:'HYPERLINK("https://invalid.test")',C10:'1+2 3',C11:'('.repeat(150)+'1'+')'.repeat(150)}))
  for (let i=1;i<=11;i++) assert.throws(()=>wb.value('A!C'+i))
  assert.deepEqual(wb.inputs('A!C1'),[])
  assert.throws(()=>wb.value('A!A1',{'A!A1':Infinity}))
})
