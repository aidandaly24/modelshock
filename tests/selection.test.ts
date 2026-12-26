import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { choices, formatNumber, label } from '../src/selection.ts'
import { solar, solarIds as id } from '../src/solar.ts'
import type { Workbook } from '../src/types.ts'

test('starts on cash and power price, with searchable names and cell references', () => {
  const book = solar()
  assert.deepEqual(choices(book, 'input', '', '', 1), [id.input])
  assert.deepEqual(choices(book, 'output', '', '', 1), [id.output])
  assert.equal(label(book, id.output), 'Cash after debt')
  assert.deepEqual(choices(book, 'output', 'debt cash after', 'Cash Flow'), [id.output])
  assert.deepEqual(choices(book, 'output', "'Cash Flow'!$B$10", ''), [id.output])
  assert.deepEqual(choices(book, 'input', 'B5', 'Operations'), [])
  assert.deepEqual(choices(solar(true), 'input', 'B5', 'Operations'), [id.price])
  assert.deepEqual(choices(book, 'input', '', '', 0), [])
})

const sparse: Workbook = {
  name: 'example.xlsx', warnings: [],
  sheets: [{
    name: 'Case A',
    cells: {
      A1: { address: 'A1', value: 'Year' },
      B1: { address: 'B1', value: 2026 },
      C1: { address: 'C1', value: 2027 },
      A8: { address: 'A8', value: 'Operating margin' },
      B8: { address: 'B8', value: 0.25, format: '0.0%' },
      C8: { address: 'C8', value: null, formula: 'B8*1.1' },
      XFD1048576: { address: 'XFD1048576', value: 900, format: '[$£-809]#,##0.00' },
    },
  }],
}

test('handles sparse ranges, annual headings and formulas without saved results', () => {
  assert.equal(label(sparse,'Case A!C8'),'Operating margin · 2027')
  assert.deepEqual(choices(sparse,'output','margin 2027',''),['Case A!C8'])
  assert.deepEqual(choices(sparse,'input','XFD1048576',''),['Case A!XFD1048576'])
  assert.deepEqual(choices(sparse,'input','margin',''),['Case A!B8'])
  assert.equal(label(sparse,'Case A!Z9'),'Case A!Z9')
})

test('renders financial units without interpreting formulas as labels', () => {
  const sample = solar()
  assert.equal(formatNumber(sample, id.input, 58.5),'$58.50')
  assert.equal(formatNumber(sample, id.output, -69239.375, true),'-$69.2K')
  assert.equal(formatNumber(sample, id.coverage, 1.093061),'1.093×')
  assert.equal(formatNumber(sparse, 'Case A!B8', .25),'25.0%')
  assert.equal(formatNumber(sparse, 'Case A!XFD1048576', -900),'-£900.00')
  assert.equal(formatNumber(sample, id.input, NaN),'—')
})
