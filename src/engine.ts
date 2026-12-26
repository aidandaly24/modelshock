import type { Workbook, Cell } from './types.ts'

type Atom = string | number | boolean | null
type Term =
  | { kind: 'scalar'; value: Atom }
  | { kind: 'refs'; ids: string[]; range: boolean }
  | { kind: 'op'; name: string; args: Term[] }
type Formula = { root: Term; deps: string[] }
type Resolver = (id: string) => Atom

// One-way references only. No dynamic ranges, macros, formulas as source
// code, network lookups or fallback to cached results on evaluation failure.
const maxRange = 50_000
const maxEdges = 500_000
const maxDepth = 256

function finite(n: number): number {
  if (!Number.isFinite(n)) throw Error('Invalid or out-of-range numeric result')
  return n
}

function numeric(a: Atom): number {
  if (typeof a === 'string') throw Error('Expected a number, found text')
  return finite(Number(a))
}

function boolean(a: Atom): boolean {
  return numeric(a) !== 0
}

function coordinates(s: string): [number, number] {
  const m = /^([A-Z]{1,3})([1-9][0-9]{0,6})$/.exec(s.toUpperCase().replace(/\$/g, ''))
  if (!m) throw Error('Unsupported cell reference or name: ' + s)
  let c = 0
  for (const t of m[1]!) c = c * 26 + t.charCodeAt(0) - 64
  const r = Number(m[2])
  if (c > 16384 || r > 1048576) throw Error('Cell outside spreadsheet bounds')
  return [c, r]
}

function letters(c: number): string {
  let s = ''
  while (c > 0) {
    c--
    s = String.fromCharCode(65 + c % 26) + s
    c = Math.floor(c / 26)
  }
  return s
}

const priority = new Map<string, number>([
  ['=', 1], ['<>', 1], ['<=', 1], ['>=', 1], ['<', 1], ['>', 1],
  ['+', 2], ['-', 2], ['*', 3], ['/', 3], ['^', 4]
])

function parse(source: string, sheet: string, sheets: Map<string, string>): Formula {
  if (source.length > 8192) throw Error('Formula too long')
  const tokens = source.trim().replace(/^=/, '').match(
    /"(?:[^"]|"")*"|'(?:[^']|'')*'|(?:\d+\.?\d*|\.\d+)(?:[Ee][+-]?\d+)?|[\p{L}_$][\p{L}\d_.$]*|<>|<=|>=|\S/gu
  ) ?? []
  if (!tokens.length || tokens.length > 2048) throw Error('Empty or oversized formula')
  const deps = new Set<string>()
  let pos = 0
  let refs = 0
  function next(): string {
    const token = tokens[pos++]
    if (token === undefined) throw Error('Incomplete formula')
    return token
  }
  function eat(s: string): boolean {
    if (tokens[pos] !== s) return false
    pos++
    return true
  }
  function requireToken(s: string) {
    if (!eat(s)) throw Error('Expected ' + s)
  }
  function resolveSheet(token: string): string {
    const raw = token.startsWith("'") ? token.slice(1, -1).replace(/''/g, "'") : token
    const canonical = sheets.get(raw.toUpperCase())
    if (!canonical || raw.includes('[')) throw Error('Missing or external worksheet: ' + raw)
    return canonical
  }
  function reference(first: string): Term {
    let tab = sheet
    if (eat('!')) {
      tab = resolveSheet(first)
      first = next()
    }
    const [c1,r1] = coordinates(first)
    let c2 = c1, r2 = r1
    const range = eat(':')
    if (range) {
      let second = next()
      if (eat('!')) {
        if (resolveSheet(second) !== tab) throw Error('Unsupported 3-D range')
        second = next()
      }
      ;[c2,r2] = coordinates(second)
    }
    refs += (1 + Math.abs(c2 - c1)) * (1 + Math.abs(r2 - r1))
    if (refs > maxRange) throw Error('Range too large')
    const ids: string[] = []
    for (let row = Math.min(r1,r2); row <= Math.max(r1,r2); row++) {
      for (let col = Math.min(c1,c2); col <= Math.max(c1,c2); col++) {
        const id = tab + '!' + letters(col) + row
        deps.add(id)
        ids.push(id)
      }
    }
    return { kind:'refs', ids, range }
  }
  function unit(depth: number): Term {
    const t = next()
    const name = t.toUpperCase()
    if (/^[A-Z][A-Z0-9_.]*$/.test(name) && eat('(')) {
      const args: Term[] = []
      if (!eat(')')) {
        do {
          args.push(expr(1, depth+1))
        } while (eat(','))
        requireToken(')')
      }
      return { kind:'op', name, args }
    }
    if (t === '(') {
      const inner = expr(1,depth+1)
      requireToken(')')
      return inner
    }
    if (t === '+' || t === '-') return { kind:'op', name:'u'+t, args:[expr(6,depth+1)] }
    if (tokens[pos] === '!') return reference(t)
    if (t.startsWith('"')) return { kind:'scalar', value:t.slice(1,-1).replace(/""/g,'"') }
    if (/^[\d.]/.test(t)) return { kind:'scalar', value:finite(Number(t)) }
    if (name === 'TRUE' || name === 'FALSE') return { kind:'scalar', value:name === 'TRUE' }
    return reference(t)
  }
  function expr(min: number, depth: number): Term {
    if (depth > 96) throw Error('Formula nested too deeply')
    let lhs = unit(depth)
    while (pos < tokens.length) {
      if (min <= 5 && eat('%')) {
        lhs = { kind:'op', name:'%', args:[lhs] }
        continue
      }
      const name = tokens[pos]!
      const rank = priority.get(name)
      if (!rank || rank < min) break
      pos++
      lhs = { kind:'op', name, args:[lhs,expr(rank+1,depth+1)] }
    }
    return lhs
  }
  const root = expr(1,0)
  if (pos !== tokens.length) throw Error('Unsupported token ' + tokens[pos])
  return { root, deps:[...deps] }
}

// Accept conventional single-sign-change cash flows. For non-conventional
// streams a root found near a guess can be misleading, so report uncertainty.
function irr(flows: number[], years?: number[]): number {
  let changes = 0, sign = 0
  for (const v of flows) {
    if (!v) continue
    if (sign && Math.sign(v) !== sign) changes++
    sign = Math.sign(v)
  }
  if (changes !== 1) throw Error('IRR requires a single sign change')
  // Shift discount times to keep the exponents nonpositive.
  const first = flows.findIndex(v=>v!==0)
  let last = flows.length-1
  while (!flows[last]) last--
  const time = (i: number) => years?.[i] ?? i
  function score(rate: number) {
    let y = 0
    const origin = time(rate < 0 ? last : first)
    for (let i=first; i<=last; i++) y += flows[i]! * (1+rate)**(origin-time(i))
    return finite(y) * sign
  }
  let lo = -1 + Number.EPSILON, hi = 1
  while (score(hi) > 0 && hi < 1e8) hi *= 2
  if (score(lo) < 0 || score(hi) > 0) throw Error('IRR cannot be bracketed')
  for (let i=0; i<90; i++) {
    const mid = (lo+hi)/2
    if (score(mid) > 0) lo = mid
    else hi = mid
  }
  return (lo+hi)/2
}

function compare(a: Atom, b: Atom): number {
  if (a === null) a = typeof b === 'string' ? '' : typeof b === 'boolean' ? false : 0
  if (b === null) b = typeof a === 'string' ? '' : typeof a === 'boolean' ? false : 0
  if (typeof a === 'string' && typeof b === 'string') {
    const x = a.toUpperCase(), y = b.toUpperCase()
    return x === y ? 0 : x < y ? -1 : 1
  }
  if (typeof a !== typeof b) throw Error('Comparison of mixed data types')
  return numeric(a) - numeric(b)
}

function evaluate(n: Term, resolve: Resolver, depth: number): Atom {
  if (depth > maxDepth) throw Error('Calculation nested too deeply')
  if (n.kind === 'scalar') return n.value
  if (n.kind === 'refs') {
    if (n.range && n.ids.length !== 1) throw Error('Array calculation not supported')
    return resolve(n.ids[0]!)
  }
  const { name, args } = n
  const item = (i: number) => evaluate(args[i]!, resolve, depth+1)
  const num = (i: number) => numeric(item(i))
  const count = (min: number,max=min) => {
    if (args.length < min || args.length > max) throw Error('Wrong argument count for ' + name)
  }
  // Ranges ignore empty cells, text and logical values for numeric aggregates.
  function list(start = 0, logical = false) {
    const out: number[] = []
    for (let i=start; i<args.length; i++) {
      const node = args[i]!
      if (node.kind !== 'refs') {
        out.push(num(i))
        continue
      }
      for (const id of node.ids) {
        const a = resolve(id)
        if (typeof a === 'number' || logical && typeof a === 'boolean') out.push(numeric(a))
      }
    }
    return out
  }
  switch (name) {
    case 'u+': return num(0)
    case 'u-': return -num(0)
    case '%': return num(0) / 100
    case '+': return finite(num(0) + num(1))
    case '-': return finite(num(0) - num(1))
    case '*': return finite(num(0) * num(1))
    case '/': return finite(num(0) / num(1))
    case '^': case 'POWER': count(2); return finite(num(0) ** num(1))
    case '=': return compare(item(0),item(1)) === 0
    case '<>': return compare(item(0),item(1)) !== 0
    case '<': return compare(item(0),item(1)) < 0
    case '>': return compare(item(0),item(1)) > 0
    case '<=': return compare(item(0),item(1)) <= 0
    case '>=': return compare(item(0),item(1)) >= 0
    case 'IF': count(2,3); return boolean(item(0)) ? item(1) : args.length === 3 ? item(2) : false
    case 'NOT': count(1); return !boolean(item(0))
    case 'TRUE': case 'FALSE': count(0); return name === 'TRUE'
    case 'AND': case 'OR': {
      const values = list(0,true)
      if (!values.length) throw Error('No logical values')
      return name === 'AND' ? values.every(Boolean) : values.some(Boolean)
    }
    case 'SUM': case 'MIN': case 'MAX': case 'AVERAGE': case 'COUNT': case 'PRODUCT': {
      count(1,255)
      const values = list()
      if (!values.length && name !== 'AVERAGE') return 0
      if (name === 'COUNT') return values.length
      if (name === 'MAX') return values.reduce((a,b)=>Math.max(a,b))
      if (name === 'MIN') return values.reduce((a,b)=>Math.min(a,b))
      if (name === 'PRODUCT') return finite(values.reduce((a,b)=>a*b,1))
      const sum = finite(values.reduce((a,b)=>a+b,0))
      return name === 'AVERAGE' ? finite(sum/values.length) : sum
    }
    case 'ABS': count(1); return Math.abs(num(0))
    case 'SQRT': count(1); return finite(Math.sqrt(num(0)))
    case 'INT': count(1); return Math.floor(num(0))
    case 'ROUND': case 'ROUNDUP': case 'ROUNDDOWN': {
      count(2)
      const val = num(0), digits = Math.trunc(num(1))
      if (Math.abs(digits)>15) throw Error('Unsupported rounding precision')
      const m = 10 ** digits
      const x = Math.abs(val) * m
      if (Number.isInteger(x)) return val
      const rounded = name === 'ROUND' ? Math.round(x + x*Number.EPSILON) :
        name === 'ROUNDUP' ? Math.ceil(x) : Math.floor(x)
      return finite(Math.sign(val) * rounded / m)
    }
    case 'IRR': {
      count(1,2)
      const range = args[0]!
      if (range.kind !== 'refs') throw Error('IRR needs a cash-flow range')
      if (args.length === 2) num(1)
      return irr(range.ids.map(resolve).filter((x): x is number=>typeof x === 'number'))
    }
    case 'XIRR': case 'XNPV': {
      const offset = name === 'XIRR' ? 0 : 1
      count(2+offset,3)
      const amounts = args[offset]!, dates = args[offset+1]!
      if (amounts.kind !== 'refs' || dates.kind !== 'refs' || amounts.ids.length !== dates.ids.length)
        throw Error(name + ' requires matching amounts and dates')
      function read(ref: string) {
        const v = resolve(ref)
        if (typeof v !== 'number') throw Error('Missing number or date in ' + name)
        return finite(v)
      }
      const flows = amounts.ids.map(read)
      const days = dates.ids.map(id=>Math.trunc(read(id)))
      if (days[0]! <= 0 || days.some((d,i)=>i>0 && d<=days[i-1]!))
        throw Error('Expected strictly increasing Excel dates')
      const years = days.map(d=>(d-days[0]!)/365)
      if (name === 'XIRR') {
        if (args.length===3) num(2)
        return irr(flows,years)
      }
      const rate = num(0)
      if (rate <= -1 || !flows.some(v=>v>0) || !flows.some(v=>v<0)) throw Error('Invalid XNPV series')
      return finite(flows.reduce((acc,v,i)=>acc+v/(1+rate)**years[i]!,0))
    }
    case 'NPV': {
      count(2,255)
      const rate = num(0)
      if (rate <= -1) throw Error('Invalid discount rate')
      return finite(list(1).reduceRight((acc,v)=>(acc+v)/(1+rate),0))
    }
    case 'PMT': case 'PV': case 'FV': {
      count(3,5)
      const r=num(0), periods=num(1), a=num(2), b=args.length>=4?num(3):0, due=args.length===5?num(4):0
      if (r<=-1 || periods<=0 || (due!==0 && due!==1)) throw Error('Invalid annuity parameters')
      const change = finite(Math.expm1(periods*Math.log1p(r)))
      const factor = (r===0 ? periods : change/r)*(1+r*due)
      if (name === 'PMT') return finite(-(a*(1+change)+b)/factor)
      if (name === 'PV') return finite(-(a*factor+b)/(1+change))
      return finite(-(a*factor+b*(1+change)))
    }
    default: throw Error('Unsupported formula function: ' + name)
  }
}

export function createEngine(wb: Workbook) {
  const tabs = new Map<string,string>()
  const cells = new Map<string,Cell>()
  const parsed = new Map<string,Formula>()
  const failures = new Map<string,string>()
  let edges = 0
  for (const sheet of wb.sheets) {
    const key = sheet.name.toUpperCase()
    if (tabs.has(key)) throw Error('Ambiguous worksheet: ' + sheet.name)
    tabs.set(key, sheet.name)
    for (const cell of Object.values(sheet.cells)) {
      cells.set(sheet.name+'!'+cell.address.toUpperCase(),cell)
    }
  }

  function getFormula(id: string): Formula | undefined {
    const cell = cells.get(id)
    if (!cell || cell.formula === undefined) return undefined
    const previous = parsed.get(id)
    if (previous) return previous
    const failure = failures.get(id)
    if (failure) throw Error(failure)
    try {
      const result = parse(cell.formula,id.slice(0,id.lastIndexOf('!')),tabs)
      if (edges + result.deps.length > maxEdges) throw Error('Dependency limit exceeded')
      edges += result.deps.length
      parsed.set(id,result)
      return result
    } catch (err) {
      const message = id + ': ' + (err instanceof Error ? err.message : 'Invalid formula')
      failures.set(id,message)
      throw Error(message)
    }
  }

  function precedents(id: string): string[] {
    try { return getFormula(id)?.deps.slice() ?? [] }
    catch { return [] }
  }
  function input(id: string): boolean {
    const c = cells.get(id)
    return !!c && c.formula === undefined && !c.error && typeof c.value === 'number' && Number.isFinite(c.value)
  }
  // Follow all structural references, even in branches an IF is not currently using.
  function trace(output: string, target?: string): string[] {
    if (!cells.has(output)) return []
    const queue = [output]
    const from = new Map<string,string>([[output,'']])
    const found: string[] = []
    for (let i=0; i<queue.length; i++) {
      const id = queue[i]!
      if (id === target) {
        let hop = id
        while (hop) { found.push(hop); hop = from.get(hop)! }
        return found
      }
      if (target === undefined && input(id)) found.push(id)
      for (const ref of precedents(id)) {
        if (!from.has(ref)) {
          from.set(ref,id)
          queue.push(ref)
        }
      }
    }
    return found
  }

  function value(id: string, overrides: Record<string,number> = {}): number {
    if (!cells.has(id)) throw Error('Missing cell: ' + id)
    for (const [key,v] of Object.entries(overrides)) {
      if (!input(key) || !Number.isFinite(v)) throw Error('Not a numeric input: ' + key)
    }
    const done = new Map<string,Atom>()
    const active = new Set<string>()
    let visited = 0
    function resolve(ref: string): Atom {
      if (++visited > maxEdges) throw Error('Evaluation limit exceeded')
      if (done.has(ref)) return done.get(ref)!
      const c = cells.get(ref)
      if (!c) return null
      if (c.error) throw Error(ref + ': ' + c.error)
      if (Object.prototype.hasOwnProperty.call(overrides,ref)) return finite(overrides[ref]!)
      const formula = getFormula(ref)
      if (!formula) return c.value
      if (active.has(ref)) throw Error('Circular reference: ' + ref)
      if (active.size >= maxDepth) throw Error('Dependency chain too deep')
      active.add(ref)
      const result = evaluate(formula.root,resolve,0)
      active.delete(ref)
      // A blank reference returned by a spreadsheet formula displays as zero.
      done.set(ref,result ?? 0)
      return result ?? 0
    }
    const result = resolve(id)
    if (typeof result !== 'number') throw Error('Output must be numeric: ' + id)
    return finite(result)
  }

  return {
    value,
    precedents,
    inputs: (id: string): string[] => trace(id),
    path: (input: string, output: string): string[] => trace(output,input),
  }
}
