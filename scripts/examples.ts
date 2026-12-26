import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import ExcelJS from 'exceljs'
import { solar } from '../src/solar.ts'

const colors = {
  ink: 'FF132A36',
  secondary: 'FF405567',
  line: 'FFDEE6E7',
  sea: 'FF086457',
  pale: 'FFD8F4E9',
  blue: 'FF1758A7',
  edit: 'FFEAF3FF',
  ice: 'FFF2F6F7',
  white: 'FFFFFFFF',
}

async function writeExample(frozen: boolean) {
  const source = solar(frozen)
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'ModelShock'
  workbook.title = 'Solar project | Year 1'
  workbook.description = 'Illustrative first-year cash flow in USD. Simplified teaching model.'
  workbook.calcProperties.fullCalcOnLoad = true

  for (const sheet of source.sheets) {
    const editable = sheet.name === 'Inputs'
    const isCash = sheet.name === 'Cash Flow'
    const ws = workbook.addWorksheet(sheet.name, {
      properties: {
        defaultRowHeight: 25,
        tabColor: { argb: editable ? colors.blue : isCash ? colors.sea : colors.secondary },
      },
      views: [{
        state: 'frozen', ySplit: 4, showGridLines: false, zoomScale: 95,
        activeCell: isCash ? 'B10' : 'B5',
      }],
      pageSetup: {
        fitToPage: true, fitToWidth: 1, fitToHeight: 1,
        orientation: 'landscape', horizontalCentered: true,
      },
      headerFooter: { oddFooter: '&LModelShock    /    Illustrative model&R&P   of   &N' },
    })
    ws.columns = [{ width: 31 }, { width: 23 }, { width: 15 }, { width: 53 }]
    ws.mergeCells('A1:D1')
    ws.mergeCells('A2:D2')
    ws.getRow(1).height = 41
    ws.getRow(2).height = 31
    ws.getRow(3).height = 10
    ws.getRow(4).height = 23
    if (editable) ws.getRow(10).height = 10
    if (isCash) ws.getRow(10).height = 35

    for (const item of Object.values(sheet.cells)) {
      const cell = ws.getCell(item.address)
      if (item.formula) {
        if (typeof item.value !== 'number') throw Error('Missing numeric cache at ' + item.address)
        cell.value = { formula: item.formula, result: item.value }
      } else {
        cell.value = item.value
      }
      if (item.format) cell.numFmt = item.format

      const row = Number(item.address.slice(1))
      const col = item.address.charAt(0)
      const figure = col === 'B'
      const note = col === 'C' || col === 'D'
      const key = isCash && row === 10
      const title = row === 1
      const header = row === 4
      const subhead = row === 2
      const entry = editable && figure && !header
      const background = title ? colors.ink : key ? colors.pale :
        entry ? colors.edit : header || subhead ? colors.ice : colors.white
      const color = title ? colors.white : key || header ? colors.sea :
        entry ? colors.blue : note || subhead ? colors.secondary : colors.ink
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: background } }
      cell.font = {
        name: 'Aptos', color: { argb: color }, bold: title || header || (key && !note) || entry,
        size: title ? 18 : header || note ? 10 : key ? 13 : 11,
      }
      cell.alignment = {
        horizontal: figure ? 'right' : 'left', vertical: 'middle', indent: 1,
        wrapText: note || subhead,
      }
      if (row >= 4) {
        cell.border = { bottom: { style: 'thin', color: { argb: colors.line } } }
      }
    }
  }
  const file = join('public', source.name)
  await workbook.xlsx.writeFile(file)

  // An XLSX import must work before Excel recalculates anything. Confirm every
  // number and formula actually survived the export with its saved result.
  const check = new ExcelJS.Workbook()
  await check.xlsx.readFile(file)
  for (const sheet of source.sheets) {
    const ws = check.getWorksheet(sheet.name)
    if (!ws) throw Error('Missing sheet ' + sheet.name)
    for (const item of Object.values(sheet.cells)) {
      const cell = ws.getCell(item.address)
      const value = item.formula ? cell.result : cell.value
      if (value !== item.value || (item.formula && cell.formula !== item.formula)) {
        throw Error('Export mismatch at ' + sheet.name + '!' + item.address)
      }
    }
  }
  console.log('Verified ' + file)
}

async function main() {
  await mkdir('public', { recursive: true })
  await writeExample(false)
  await writeExample(true)
}

main().catch(error => {
  console.error(error)
  process.exitCode = 1
})
