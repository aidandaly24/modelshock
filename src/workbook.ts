import { Inflate } from 'fflate'
import type { Cell, Sheet, Workbook } from './types'

const MiB = 1024 * 1024
const maxCells = 200_000
const maxRows = 1_048_576
const maxCols = 16_384
const invalid = (reason: string) => new Error('Cannot read this workbook. ' + reason)
const decoder = new TextDecoder('utf-8', { fatal: true })

type Entry = { start: number; end: number; method: number; length: number; crc: number }

const crcTable = Uint32Array.from({ length: 256 }, (_, index) => {
  let c = index
  for (let i = 0; i < 8; i++) c = (c >>> 1) ^ ((c & 1) ? 0xedb88320 : 0)
  return c >>> 0
})

// Inspect the central directory first. Never extract paths to disk, inflate
// embedded objects, or accept an output buffer size solely on trust.
function archive(data: Uint8Array) {
  if (data.byteLength > 20 * MiB) throw invalid('Use an .xlsx file up to 20 MiB.')
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
  const u16 = (n: number) => view.getUint16(n, true)
  const u32 = (n: number) => view.getUint32(n, true)
  const badZip = () => invalid('Open and save a fresh, unencrypted .xlsx copy in Excel.')
  let eocd = data.length - 22
  const min = Math.max(0, eocd - 65535)
  while (eocd >= min && (u32(eocd) !== 0x06054b50 || eocd + 22 + u16(eocd + 20) !== data.length)) eocd--
  if (eocd < min || u32(eocd + 4) !== 0) throw badZip()
  const count = u16(eocd + 10)
  const directory = u32(eocd + 16)
  if (!count || count > 4096 || u16(eocd + 8) !== count || directory + u32(eocd + 12) !== eocd) throw badZip()
  const files = new Map<string, Entry>()
  let cursor = directory
  for (let i = 0; i < count; i++) {
    if (cursor + 46 > eocd || u32(cursor) !== 0x02014b50 || (u16(cursor + 8) & 1)) throw badZip()
    const bytes = u16(cursor + 28)
    const filename = decoder.decode(data.subarray(cursor + 46, cursor + 46 + bytes))
    const local = u32(cursor + 42)
    const method = u16(cursor + 10)
    if (!filename || files.has(filename) || local + 30 > directory ||
        u32(local) !== 0x04034b50 || method !== u16(local + 8) || (u16(local + 6) & 1)) throw badZip()
    const start = local + 30 + u16(local + 26) + u16(local + 28)
    const end = start + u32(cursor + 20)
    if (end > directory) throw badZip()
    files.set(filename, { start, end, method, length: u32(cursor + 24), crc: u32(cursor + 16) })
    cursor += 46 + bytes + u16(cursor + 30) + u16(cursor + 32)
  }
  if (cursor !== eocd) throw badZip()

  let total = 0
  function xml(path: string, root: string) {
    const part = files.get(path)
    if (!part) throw invalid('The required workbook or worksheet XML is missing.')
    const { start, end, method, length, crc } = part
    total += length
    if (length > 16 * MiB || total > 64 * MiB) throw invalid('The worksheet data exceeds the import limit.')
    const bytes = data.subarray(start, end)
    let out: Uint8Array
    if (method === 0) {
      if (bytes.length !== length) throw badZip()
      out = bytes
    } else if (method === 8) {
      out = new Uint8Array(length)
      let size = 0
      const stream = new Inflate((chunk: Uint8Array) => {
        if (chunk.length + size > out.length) throw badZip()
        out.set(chunk, size)
        size += chunk.length
      })
      for (let i = 0; i < bytes.length; i += 2048) {
        stream.push(bytes.subarray(i, i + 2048), i + 2048 >= bytes.length)
      }
      if (size !== length) throw badZip()
    } else throw badZip()
    let value = 0xffffffff
    for (const byte of out) value = (value >>> 8) ^ crcTable[(value ^ byte) & 255]!
    if ((~value >>> 0) !== crc) throw invalid('The file failed its integrity check.')
    const text = decoder.decode(out)
    if (/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet/i.test(text)) throw invalid('External XML instructions are unsupported.')
    const doc = new DOMParser().parseFromString(text, 'application/xml')
    if (doc.documentElement.localName !== root || doc.getElementsByTagName('parsererror').length) {
      throw invalid('Malformed or unsupported spreadsheet XML.')
    }
    return doc.documentElement
  }
  return { xml, files }
}

const children = (node: Element | undefined, name: string): Element[] =>
  node ? Array.from(node.children).filter(el => el.localName === name) : []
const child = (node: Element | undefined, name: string) => children(node, name)[0]
const attr = (node: Element, key: string) => node.getAttribute(key) ?? ''

// Ignore phonetic annotations in rich strings.
function rich(node?: Element): string {
  if (!node) return ''
  return Array.from(node.children).map(el =>
    el.localName === 'r' ? child(el, 't')?.textContent : el.localName === 't' ? el.textContent : ''
  ).join('').replace(/_x([a-f\d]{4})_/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
}

const builtin: Record<number, string> = {
  0:'General', 1:'0', 2:'0.00', 3:'#,##0', 4:'#,##0.00',
  5:'$#,##0', 6:'$#,##0', 7:'$#,##0.00', 8:'$#,##0.00',
  9:'0%', 10:'0.00%', 11:'0.00E+00', 12:'# ?/?', 13:'# ??/??',
  14:'mm-dd-yy', 15:'d-mmm-yy', 16:'d-mmm', 17:'mmm-yy', 18:'h:mm AM/PM',
  19:'h:mm:ss AM/PM', 20:'h:mm', 21:'h:mm:ss', 22:'m/d/yy h:mm',
  37:'#,##0;(#,##0)', 38:'#,##0;[Red](#,##0)', 39:'#,##0.00;(#,##0.00)',
  40:'#,##0.00;[Red](#,##0.00)', 45:'mm:ss', 46:'[h]:mm:ss', 47:'mmss.0', 48:'##0.0E+0', 49:'@'
}

function numberFormats(styles: Element): (string | undefined)[] {
  const formats = new Map<number, string>()
  for (const fmt of children(child(styles, 'numFmts'), 'numFmt')) {
    formats.set(Number(attr(fmt, 'numFmtId')), attr(fmt, 'formatCode'))
  }
  return children(child(styles, 'cellXfs'), 'xf').map(xf => {
    const id = Number(attr(xf, 'numFmtId'))
    return formats.get(id) ?? builtin[id]
  })
}

function letters(n: number): string {
  let result = ''
  for (; n > 0; n = Math.floor((n - 1) / 26)) result = String.fromCharCode(65 + (n - 1) % 26) + result
  return result
}

function colNumber(s: string): number {
  let col = 0
  for (const ch of s.toUpperCase()) col = col * 26 + ch.charCodeAt(0) - 64
  return col
}

type Point = { col: number; row: number }
type Master = Point & { formula: string }

function point(a1: string): Point {
  const m = /^([A-Z]{1,3})([1-9]\d{0,6})$/.exec(a1)
  if (!m) throw invalid('Invalid cell address.')
  const col = colNumber(m[1]!), row = Number(m[2])
  if (col > maxCols || row > maxRows) throw invalid('Cell outside the Excel grid.')
  return { col, row }
}

// Shared-formula followers inherit the master's formula with relative references
// moved. Leave strings, quoted sheet names, names like LOG10(), and absolute
// axes alone. Never invent a translation for unsupported structured references.
function translate(master: Master, to: Point): string {
  const source = master.formula
  const token = /"(?:[^"]|"")*"|'(?:[^']|'')*'|(\$?)([a-z]{1,3})(\$?)([1-9]\d{0,6})/gi
  if (/[\[\]]|\$?[a-z]{1,3}:\$?[a-z]{1,3}\b|\d+:\$?\d+/i.test(source)) {
    throw invalid('Convert shared whole-column, whole-row and structured formulas to ordinary formulas first.')
  }
  return source.replace(token, (all: string, fixedX: string, x: string, fixedY: string, y: string, i: number) => {
    if (!x || /[\p{L}\d_.\\]/u.test(source[i - 1] ?? '') ||
        /[\p{L}\d_.!(]/u.test(source[i + all.length] ?? '')) return all
    const start = colNumber(x)
    if (start > maxCols || Number(y) > maxRows) return all
    const col = start + (fixedX ? 0 : to.col - master.col)
    const row = Number(y) + (fixedY ? 0 : to.row - master.row)
    if (col < 1 || row < 1 || col > maxCols || row > maxRows) return '#REF!'
    return fixedX + letters(col) + fixedY + row
  })
}

function cellValue(c: Element, strings: string[], address: string): Cell {
  const t = attr(c, 't')
  const raw = child(c, 'v')?.textContent
  const cell: Cell = { address, value: null }
  if (t === 'inlineStr') cell.value = rich(child(c, 'is'))
  else if (t === 'e') cell.error = raw || '#ERROR!'
  else if (raw != null && raw !== '') {
    if (t === 's') {
      const text = strings[Number(raw)]
      if (text === undefined) throw invalid('A cell references a missing shared string.')
      cell.value = text
    } else if (t === 'b') cell.value = raw === '1' || raw === 'true'
    else if (t === 'str' || t === 'd') cell.value = raw
    else if (!t || t === 'n') {
      const n = Number(raw)
      if (!Number.isFinite(n) || !raw.trim()) throw invalid('An Excel number could not be read.')
      cell.value = n
    } else throw invalid('Unsupported cell type.')
  } else if (t === 'str' && raw === '') cell.value = ''
  return cell
}

type Budget = { cells: number; chars: number; missing: number; errors: number; special: number }

function readCells(root: Element, strings: string[], styles: (string | undefined)[], budget: Budget) {
  const cells: Record<string, Cell> = Object.create(null)
  const masters = new Map<string, Master>()
  const pending: { cell: Cell; key: string }[] = []
  let lastRow = 0
  for (const row of children(child(root, 'sheetData'), 'row')) {
    let col = 0
    lastRow = Number(attr(row, 'r')) || lastRow + 1
    for (const raw of children(row, 'c')) {
      const address = attr(raw, 'r').toUpperCase() || letters(col + 1) + lastRow
      const pos = point(address)
      col = pos.col
      const formula = child(raw, 'f')
      const cell = cellValue(raw, strings, address)
      if (cell.value === null && !formula && !cell.error) continue
      if (cells[address]) throw invalid('Duplicate cell in a worksheet.')
      if (++budget.cells > maxCells) throw invalid('Use a workbook with at most 200,000 populated cells.')
      if (cell.error) budget.errors++
      const style = styles[Number(attr(raw, 's'))]
      if (style && style !== 'General') cell.format = style
      if (formula) {
        const text = (formula.textContent ?? '').replace(/^=/, '')
        const type = attr(formula, 't')
        if (type === 'shared') {
          const key = attr(formula, 'si')
          if (!key) throw invalid('Missing shared formula index.')
          if (text) {
            if (masters.has(key)) throw invalid('Duplicate shared formula definition.')
            masters.set(key, { ...pos, formula: text })
          } else pending.push({ cell, key })
        } else if (type && type !== 'normal') {
          budget.special++
          cell.error ??= 'Unsupported ' + type + ' formula'
        }
        if (text) cell.formula = text
        else if (type !== 'shared') cell.error ??= 'Formula unavailable'
        if (cell.value === null && !cell.error) budget.missing++
      }
      budget.chars += (cell.formula?.length ?? 0) + (typeof cell.value === 'string' ? cell.value.length : 0)
      if (budget.chars > 16 * MiB) throw invalid('Expanded text or formulas exceed the import limit.')
      cells[address] = cell
    }
  }
  for (const { cell, key } of pending) {
    const master = masters.get(key)
    if (!master) throw invalid('Shared formula definition is missing.')
    cell.formula = translate(master, point(cell.address))
    budget.chars += cell.formula.length
    if (budget.chars > 16 * MiB) throw invalid('Expanded formulas exceed the import limit.')
  }
  return cells
}

function workbook(data: Uint8Array, name: string): Workbook {
  const { xml, files } = archive(data)
  const paths = [...files.keys()]
  if (paths.some(path => /\/vbaProject\.bin$/i.test(path))) throw invalid('Save a macro-free .xlsx copy first.')
  const book = xml('xl/workbook.xml', 'workbook')
  const rels = xml('xl/_rels/workbook.xml.rels', 'Relationships')
  const warnings: string[] = []
  const relationships = new Map<string, { type: string; path: string }>()
  for (const item of children(rels, 'Relationship')) {
    if (attr(item, 'TargetMode').toLowerCase() === 'external') continue
    const id = attr(item, 'Id')
    const type = attr(item, 'Type').split('/').pop() ?? ''
    const target = attr(item, 'Target')
    const path = target.startsWith('/') ? target.slice(1) : 'xl/' + target.replace(/^\.\//, '')
    if (relationships.has(id)) throw invalid('Duplicate workbook relationship.')
    relationships.set(id, { type, path })
  }
  if (paths.some(p => p.startsWith('xl/externalLinks/') || p === 'xl/connections.xml')) {
    warnings.push('External sources were not contacted. Linked values may be stale.')
  }
  if (child(book, 'calcPr')?.getAttribute('calcMode') === 'manual') {
    warnings.push('Manual calculation was enabled. Recalculate in Excel before relying on saved results.')
  }
  const strings = files.has('xl/sharedStrings.xml')
    ? children(xml('xl/sharedStrings.xml', 'sst'), 'si').map(rich) : []
  const styles = files.has('xl/styles.xml')
    ? numberFormats(xml('xl/styles.xml', 'styleSheet')) : []
  const tabs = children(child(book, 'sheets'), 'sheet')
  if (tabs.length > 128) throw invalid('Use a workbook with at most 128 sheets.')
  const sheets: Sheet[] = []
  const names = new Set<string>()
  const used = new Set<string>()
  const budget: Budget = { cells: 0, chars: 0, missing: 0, errors: 0, special: 0 }
  for (const tab of tabs) {
    const sheetName = attr(tab, 'name')
    const relID = Array.from(tab.attributes).find(a => a.localName === 'id')?.value
    const rel = relID && relationships.get(relID)
    if (!sheetName || !rel) throw invalid('Missing worksheet relationship.')
    if (rel.type === 'chartsheet') {
      warnings.push('A chart-only tab was skipped.')
      continue
    }
    if (rel.type !== 'worksheet' || !/^xl\/worksheets\/[^\\/:\x00]+\.xml$/i.test(rel.path)) {
      throw invalid('Unsupported or external worksheet.')
    }
    if (names.has(sheetName.toUpperCase()) || used.has(rel.path)) throw invalid('Duplicate worksheet.')
    names.add(sheetName.toUpperCase())
    used.add(rel.path)
    const root = xml(rel.path, 'worksheet')
    const sheet: Sheet = { name: sheetName, cells: readCells(root, strings, styles, budget) }
    if (['hidden', 'veryHidden'].includes(attr(tab, 'state'))) sheet.hidden = true
    sheets.push(sheet)
  }
  if (!sheets.length || !budget.cells) throw invalid('No populated worksheets were found.')
  if (budget.errors) warnings.push(budget.errors + ' saved cell errors found.')
  if (budget.missing) warnings.push(budget.missing + ' formulas have no saved result. Recalculate and save in Excel.')
  if (budget.special) warnings.push(budget.special + ' array or data-table formulas need Excel for verification.')
  return { name, sheets, warnings }
}

export function parseWorkbook(data: Uint8Array, name: string): Workbook {
  try {
    return workbook(data, name)
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Cannot read this workbook.')) throw error
    throw invalid('Check the file, then save an unencrypted .xlsx copy in Excel.')
  }
}

export type WorkbookChange = {
  sheet: string
  address: string
  kind: 'added' | 'removed' | 'formula' | 'value' | 'result'
  before?: Cell
  after?: Cell
}

// A formula pasted over with a matching constant is still a logic change.
// Comparing saved results alone would conceal the broken dependency.
export function compareWorkbooks(a: Workbook, b: Workbook): WorkbookChange[] {
  const index = (book: Workbook) => new Map(book.sheets.map(sheet => [sheet.name.toUpperCase(), sheet] as const))
  const left = index(a), right = index(b)
  const changes: WorkbookChange[] = []
  for (const key of new Set([...left.keys(), ...right.keys()])) {
    const first = left.get(key), second = right.get(key)
    const sheet = second?.name ?? first!.name
    const addresses = new Set([...Object.keys(first?.cells ?? {}), ...Object.keys(second?.cells ?? {})])
    for (const address of addresses) {
      const before = first?.cells[address], after = second?.cells[address]
      if (!before && after) changes.push({ sheet, address, kind: 'added', after })
      else if (before && !after) changes.push({ sheet, address, kind: 'removed', before })
      else if (before && after) {
        if (before.formula !== after.formula) changes.push({ sheet, address, kind: 'formula', before, after })
        else if (before.value !== after.value || before.error !== after.error) {
          const kind = after.formula === undefined ? 'value' : 'result'
          changes.push({ sheet, address, kind, before, after })
        }
      }
    }
  }
  return changes
}
