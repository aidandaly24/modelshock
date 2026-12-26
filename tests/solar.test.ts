import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { createEngine } from '../src/engine.ts'
import { solar, solarIds as id } from '../src/solar.ts'

function near(actual: number, expected: number) {
  assert.ok(Math.abs(actual - expected) < 1e-7, 'Expected ' + expected + ', got ' + actual)
}

test('both workbook variants reproduce every saved formula before a shock', () => {
  for (const frozen of [false, true]) {
    const book = solar(frozen)
    const engine = createEngine(book)
    for (const sheet of book.sheets) {
      for (const cell of Object.values(sheet.cells)) {
        if (!cell.formula) continue
        assert.ok(typeof cell.value === 'number')
        near(engine.value(sheet.name + '!' + cell.address), cell.value)
      }
    }
    near(engine.value(id.output), 293753.125)
    near(engine.value(id.coverage), 1.093061083061083)
  }
})

test('a 10% price cut flips cash negative while debt service stays fixed', () => {
  const engine = createEngine(solar())
  const cut = { [id.input]: 58.5 }
  near(engine.value(id.price, cut), 58.5)
  near(engine.value(id.volume, cut), 74460)
  near(engine.value(id.revenue, cut), 4355910)
  near(engine.value(id.tax, cut), 518586.875)
  near(engine.value(id.available, cut), 3087323.125)
  near(engine.value(id.service, cut), 3156562.5)
  near(engine.value(id.output, cut), -69239.375)
  near(engine.value(id.coverage, cut), 0.978064944064944)
  near(engine.value(id.output, { [id.input]: 71.5 }), 656745.625)
  near(engine.value(id.output), 293753.125)
})

test('a single pasted number hides the price shock but leaves other drivers live', () => {
  const active = createEngine(solar())
  const pasted = createEngine(solar(true))
  const cut = { [id.input]: 58.5 }
  assert.ok(active.path(id.input, id.output).includes(id.price))
  assert.deepEqual(pasted.path(id.input, id.output), [])
  near(pasted.value(id.input, cut), 58.5)
  near(pasted.value(id.price, cut), 65)
  near(pasted.value(id.output, cut), 293753.125)
  // Changing volume still reaches revenue through another route.
  near(pasted.value(id.output, { 'Inputs!B7': 0.153 }), -69239.375)
})

test('break-even price and the tax floor hold at the edges', () => {
  const active = createEngine(solar())
  near(active.value(id.output, { [id.input]: 59.73984913600143 }), 0)
  near(active.value(id.tax, { [id.input]: 15 }), 0)
  near(active.value(id.output, { [id.input]: 15 }), -2789662.5)
})
