import type { Workbook } from './types.ts'

type Kind = 'input' | 'output'
type Option = { id: string, name: string, sheet: string, rank: number }
type Index = { names: Map<string,string>, input: Option[], output: Option[] }

// Each import gets a fresh workbook. Scenario overrides live outside it, so
// the index can be reused while the user drags a slider or types a search.
const cache = new WeakMap<Workbook,Index>()

function heading(value: string) {
  return /^(?:(?:FY|CY|Q[1-4]|H[12]|Y(?:ear)?)\s*[-'’]?\d{0,4}[aefp]?|(?:19|20|21)\d\d[aefp]?|Q[1-4]\s*FY\s*\d{2,4}|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[-\s']?\d{2,4}|(?:base|upside|downside|stress)(?: case)?|actual|forecast|budget|exit|entry|ltm|ttm)$/i.test(value)
}

function relevance(label: string, kind: Kind) {
  if (kind === 'input') {
    if (/^(?:year|date|period|month|quarter|fy)\b/i.test(label)) return -80
    if (/\b(price|margin|growth|interest rate|discount rate|wacc|multiple|rent|occupancy|capacity factor)\b/i.test(label)) return 60
    return label ? 10 : 0
  }
  if (/\b(cash after debt|net cash after debt service)\b/i.test(label)) return 110
  if (/\b(?:irr|xirr|internal rate of return|npv|net present value|enterprise value|equity value|moic)\b/i.test(label)) return 100
  if (/\b(?:dscr|dsrc|dcsr|debt (?:service )?coverage|llcr|debt yield|cash on cash|implied share price)\b/i.test(label)) return 90
  if (/\b(?:free cash flow|fcf|cfads|ebitda|net income|net profit|ending cash|net cash flow|noi)\b/i.test(label)) return 70
  if (/\b(?:revenue|sales|income|profit|cash flow|margin)\b/i.test(label)) return 40
  return label ? 10 : 0
}

function index(wb: Workbook): Index {
  const previous = cache.get(wb)
  if (previous) return previous
  const out: Index = { names: new Map(), input: [], output: [] }
  for (const sheet of wb.sheets) {
    // Work only with populated cells. XFD1048576 must not allocate a grid.
    const rows = new Map<number, { col:number, address:string }[]>()
    for (const address of Object.keys(sheet.cells)) {
      const m = /^([A-Z]{1,3})([1-9]\d{0,6})$/.exec(address)
      if (!m) continue
      let col = 0
      for (const letter of m[1]!) col = col * 26 + letter.charCodeAt(0) - 64
      const row = Number(m[2])
      const list = rows.get(row) ?? []
      list.push({ col, address })
      rows.set(row,list)
    }
    const columns = new Map<number,string>()
    for (const row of [...rows.keys()].sort((a,b)=>a-b)) {
      let left = ''
      const cells = rows.get(row)!
      for (const {col,address} of cells.sort((a,b)=>a.col-b.col)) {
        const cell = sheet.cells[address]!
        const v = cell.value
        if (typeof v === 'string' && !cell.error) {
          const title = v.slice(0,140).replace(/\s+/g, ' ').trim()
          if (title && !/^(?:[-–—$£€%]|USD|EUR|GBP|n\/a)$/i.test(title)) {
            if (heading(title)) columns.set(col,title)
            else left = title
          }
        }
        const calculated = cell.formula !== undefined
        const numeric = typeof v === 'number' && Number.isFinite(v)
        if (!calculated && (!numeric || cell.error)) continue
        const kind = calculated ? 'output' : 'input'
        const id = sheet.name + '!' + address
        const period = columns.size > 1 ? columns.get(col) : undefined
        const name = left ? left + (period ? ' · ' + period : '') : id
        const year = numeric && Number.isInteger(v) && v >= 1900 && v <= 2199 &&
          (!left || /^(year|date|period|fy|fiscal year|calendar year)\b/i.test(left))
        if (year) columns.set(col, String(v))
        const rank = relevance(left,kind) - (sheet.hidden ? 25 : 0) -
          (cell.error ? 180 : calculated && typeof v === 'string' ? 90 : 0) -
          (year ? 80 : 0) - (kind === 'input' && v === 0 ? 10 : 0)
        out.names.set(id,name)
        out[kind].push({id,name,sheet:sheet.name,rank})
      }
    }
  }
  for (const options of [out.input,out.output]) options.sort((a,b)=>b.rank-a.rank)
  cache.set(wb,out)
  return out
}

export function label(wb: Workbook,id: string): string {
  return index(wb).names.get(id) ?? id
}

export function choices(wb: Workbook,kind: Kind,query: string,sheet: string,limit=60): string[] {
  if (!(limit >= 1)) return []
  const hits: string[] = []
  const tokens = query.slice(0,256).toLowerCase().replace(/['$]/g,'').trim().split(/\s+/).filter(Boolean)
  const exact = tokens.length === 1 && /^[a-z]{1,3}[1-9]\d*$/.test(tokens[0]!) && !/^fy\d+/.test(tokens[0]!)
  for (const row of index(wb)[kind]) {
    if (sheet && sheet !== row.sheet) continue
    if (tokens.length) {
      const text = (row.id+' '+row.name).toLowerCase().replace(/['$]/g,'')
      if (exact ? !row.id.toLowerCase().endsWith('!'+tokens[0]) : !tokens.every(word => text.includes(word))) continue
    }
    hits.push(row.id)
    if (hits.length >= Math.floor(limit)) break
  }
  return hits
}

const formats = new Map<string,Intl.NumberFormat>()

export function formatNumber(wb: Workbook,id: string,value: number,compact=false): string {
  if (!Number.isFinite(value)) return '—'
  const bang = id.lastIndexOf('!')
  const raw = wb.sheets.find(s => s.name===id.slice(0,bang))
    ?.cells[id.slice(bang+1)]?.format ?? ''
  // Handle the most common financial conventions. Ignore Excel locale IDs,
  // colors, secondary sections and alignment directives.
  const fmt = raw.slice(0,256).split(';')[0]!
    .replace(/\[\$([€£$])?-[^\]]*\]/g,'$1')
    .replace(/\[[^\]]*\]/g,'')
  const pct = fmt.replace(/"[^"]*"|\\./g,'').includes('%')
  const ratio = /×|(?:[0#]"?|\\)x"?\s*$/i.test(fmt)
  const unit = pct || ratio ? '' : fmt.match(/[£€$]/)?.[0] ?? ''
  const amount = pct ? value*100 : value
  if (!Number.isFinite(amount)) return '—'
  const magnitude = Math.abs(amount)
  const shorten = compact && !pct && !ratio && magnitude >= 1000
  const decimals = fmt.match(/[0#]\.([0#]+)/)?.[1]
  const fixed = decimals ? Math.min(6,decimals.replace(/#/g,'').length) : 0
  const min = shorten ? 0 : fixed
  const max = shorten ? 1 : decimals ? Math.min(6,decimals.length) :
    ratio ? 2 : pct ? 2 : unit ? 2 : 4
  const key = min+'-'+max+'-'+shorten
  let formatter = formats.get(key)
  if (!formatter) {
    formatter = new Intl.NumberFormat('en-US',{
      minimumFractionDigits:min, maximumFractionDigits:max,
      notation:shorten ? 'compact' : 'standard',
    })
    formats.set(key,formatter)
  }
  const text = formatter.format(magnitude)
  const sign = amount < 0 && !/^0(?:\.0+)?$/.test(text) ? '-' : ''
  return sign + unit + text + (pct ? '%' : ratio ? '×' : '')
}
