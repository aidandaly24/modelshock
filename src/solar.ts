import type { Cell, Sheet, Workbook } from './types.ts'

// Readable, unquoted IDs match createEngine. Each ID is independent of sheet order.
export const solarIds = {
  input: 'Inputs!B5',
  price: 'Operations!B5',
  volume: 'Operations!B6',
  revenue: 'Operations!B7',
  tax: 'Cash Flow!B7',
  available: 'Cash Flow!B8',
  service: 'Debt!B9',
  output: 'Cash Flow!B10',
  coverage: 'Cash Flow!B11',
} as const

const money = '"$"#,##0.00;[Red]("$"#,##0.00);"$"0.00'
const percent = '0.0%'
const units = '#,##0'

type Line = [
  row: number,
  label: string,
  value: number,
  format: string,
  unit: string,
  note: string,
  formula?: string | undefined,
]

function page(name: string, title: string, subtitle: string, lines: Line[]): Sheet {
  const cells: Record<string, Cell> = {}
  function caption(address: string, value: string) {
    cells[address] = { address, value }
  }
  caption('A1', title)
  caption('A2', subtitle)
  caption('A4', name === 'Inputs' ? 'Assumption' : 'Metric')
  caption('B4', name === 'Inputs' ? 'Value' : 'Year 1')
  caption('C4', 'Unit')
  caption('D4', 'Reading the model')
  for (const [row, label, value, format, unit, note, formula] of lines) {
    const address = 'B' + row
    caption('A' + row, label)
    cells[address] = { address, value, format, ...(formula ? { formula } : {}) }
    caption('C' + row, unit)
    caption('D' + row, note)
  }
  return { name, cells }
}

/**
 * Synthetic USD teaching case for the first operating year of a solar project.
 * Both versions have identical saved results. Only one cell changes from a
 * live reference to a pasted value. Recalculate from the formulas to see it.
 * Interest uses average principal. Taxes exclude depreciation and loss offsets.
 */
export function solar(frozen = false): Workbook {
  const inputs = page('Inputs', 'Solar project   /   Assumptions',
    'Start here. Change the power price in B5 from 65 to 58.50, then check Cash Flow B10.', [
      [5, 'Power price', 65, money, '$ / MWh', 'Starting price paid for energy sold'],
      [6, 'Capacity', 50, units, 'MW', 'Installed capacity'],
      [7, 'Capacity factor', 0.17, percent, '%', 'Share of maximum annual generation'],
      [8, 'Operating cost / MW', 15000, money, '$ / MW', 'Annual cost per installed megawatt'],
      [9, 'Tax rate', 0.25, percent, '%', 'Applies to positive earnings after interest'],
      [11, 'Build cost / MW', 750000, money, '$ / MW', 'Upfront cost per installed megawatt'],
      [12, 'Debt share', 0.65, percent, '%', 'Share of build cost funded by debt'],
      [13, 'Interest rate', 0.065, percent, '%', 'Annual rate on average principal'],
      [14, 'Loan term', 15, units, 'years', 'Equal annual principal repayments'],
    ])

  const operations = page('Operations', 'Solar project   /   Operations',
    'Price and annual energy sales drive revenue. This example uses a 365-day year.', [
      [5, 'Contract price', 65, money, '$ / MWh', 'Price used to calculate revenue', frozen ? undefined : 'Inputs!B5'],
      [6, 'Energy sold', 74460, units, 'MWh', 'Capacity × 8,760 hours × capacity factor', 'Inputs!B6*8760*Inputs!B7'],
      [7, 'Revenue', 4839900, money, 'USD', 'Contract price × energy sold', 'B5*B6'],
      [8, 'Operating costs', 750000, money, 'USD', 'Capacity × annual cost per megawatt', 'Inputs!B6*Inputs!B8'],
      [9, 'Operating profit', 4089900, money, 'USD', 'Revenue less operating costs', 'B7-B8'],
    ])

  const debt = page('Debt', 'Solar project   /   Financing',
    'The loan is fully drawn before the first operating year. Principal falls in equal steps.', [
      [5, 'Opening debt', 24375000, money, 'USD', 'Total build cost × debt share', 'Inputs!B6*Inputs!B11*Inputs!B12'],
      [6, 'Principal repayment', 1625000, money, 'USD', 'Opening debt divided by the loan term', 'B5/Inputs!B14'],
      [7, 'Closing debt', 22750000, money, 'USD', 'Opening debt less principal repaid', 'B5-B6'],
      [8, 'Interest', 1531562.5, money, 'USD', 'Average debt × annual rate', '(B5+B7)/2*Inputs!B13'],
      [9, 'Debt service', 3156562.5, money, 'USD', 'Principal plus interest due this year', 'B6+B8'],
    ])

  const cash = page('Cash Flow', 'Solar project   /   Cash flow',
    'A negative value in B10 means project cash alone cannot meet the scheduled debt payments.', [
      [5, 'Operating profit', 4089900, money, 'USD', 'Before interest and tax', 'Operations!B9'],
      [6, 'Interest expense', 1531562.5, money, 'USD', 'Deducted when calculating taxable profit', 'Debt!B8'],
      [7, 'Cash tax', 639584.375, money, 'USD', 'Positive taxable profit × tax rate', 'MAX(B5-B6,0)*Inputs!B9'],
      [8, 'Cash available for debt', 3450315.625, money, 'USD', 'Operating profit less cash tax', 'B5-B7'],
      [9, 'Debt service', 3156562.5, money, 'USD', 'Scheduled principal and interest', 'Debt!B9'],
      [10, 'Cash after debt', 293753.125, money, 'USD', 'Cash available less debt service', 'B8-B9'],
      [11, 'Debt coverage', 1.093061083061083, '0.000"×"', 'ratio', 'Below 1× indicates a shortfall', 'B8/B9'],
    ])

  return {
    name: frozen ? 'solar-frozen.xlsx' : 'solar.xlsx',
    sheets: [inputs, operations, debt, cash],
    warnings: [],
  }
}
