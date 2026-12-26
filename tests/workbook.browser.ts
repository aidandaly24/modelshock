import { strToU8, zipSync } from 'fflate'
import { compareWorkbooks, parseWorkbook } from '../src/workbook'

function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw Error('Workbook test failed: ' + message)
}

const ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const pkg = 'http://schemas.openxmlformats.org/package/2006/relationships'

function fixture(overrides: Record<string, string> = {}, stored = false) {
  const parts: Record<string,string> = {
    'xl/workbook.xml': '<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><sheets>' +
      '<sheet name="Inputs" sheetId="2" state="veryHidden" r:id="rId1"/>' +
      '<sheet name="Returns" sheetId="1" r:id="rId2"/></sheets><calcPr calcMode="manual"/></workbook>',
    'xl/_rels/workbook.xml.rels': '<Relationships xmlns="'+pkg+'">' +
      '<Relationship Id="rId1" Type="'+rel+'/worksheet" Target="/xl/worksheets/sheet2.xml"/>' +
      '<Relationship Id="rId2" Type="'+rel+'/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    'xl/styles.xml': '<styleSheet xmlns="'+ns+'"><numFmts><numFmt numFmtId="170" formatCode="0.000%"/></numFmts>' +
      '<cellXfs><xf numFmtId="0"/><xf numFmtId="10"/><xf numFmtId="170"/></cellXfs></styleSheet>',
    'xl/sharedStrings.xml': '<sst xmlns="'+ns+'"><si><r><t>Power </t></r><r><t>price</t></r><rPh sb="0" eb="1"><t>ignored</t></rPh></si></sst>',
    'xl/worksheets/sheet2.xml': '<worksheet xmlns="'+ns+'"><sheetData>' +
      '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" s="1"><v>0.15</v></c></row>' +
      '<row r="2"><c t="inlineStr"><is><t>Rate &amp; cost</t></is></c><c s="2"><v>-2e-2</v></c></row>' +
      '<row r="3"><c r="A3" t="b"><v>0</v></c><c r="B3" t="e"><v>#N/A</v></c></row></sheetData></worksheet>',
    'xl/worksheets/sheet1.xml': '<worksheet xmlns="'+ns+'"><sheetData><row r="1">' +
      '<c r="A1"><f t="shared" ref="A1:B2" si="0">IF(A3="A3",LOG10(Z3),Inputs!$B$1+$D3+B$1)</f><v>42</v></c>' +
      '<c r="B1"><f t="shared" si="0"/><v>2</v></c></row>' +
      '<row r="2"><c r="A2"><f t="shared" si="0"/><v>0</v></c>' +
      '<c r="B2"><f t="shared" si="0"/></c></row>' +
      '<row r="3"><c r="A3"><v>10</v></c><c r="B3" s="1"/></row></sheetData></worksheet>',
    ...overrides
  }
  return zipSync(Object.fromEntries(Object.entries(parts).map(([path, xml]) => [path, strToU8(xml)])), { level: stored ? 0 : 6 })
}

// Call through the Vite dev server in a real browser, where DOMParser is available.
export function testWorkbook(): string {
  const book = parseWorkbook(fixture(), 'case.xlsx')
  const other = parseWorkbook(fixture({}, true), 'copy.xlsx')
  check(compareWorkbooks(book, other).length === 0, 'compressed and uncompressed imports differ')
  const inputs = book.sheets[0]!, returns = book.sheets[1]!
  check(inputs.hidden && inputs.name === 'Inputs', 'worksheet order and visibility')
  check(inputs.cells.A1?.value === 'Power price', 'rich text')
  check(inputs.cells.A2?.value === 'Rate & cost', 'inline string')
  check(inputs.cells.B1?.format === '0.00%' && inputs.cells.B2?.format === '0.000%', 'built-in and custom formats')
  check(inputs.cells.B2?.value === -0.02 && inputs.cells.A3?.value === false, 'numbers and booleans')
  check(inputs.cells.B3?.error === '#N/A' && !returns.cells.B3, 'error and style-only cells')
  check(returns.cells.B2?.value === null && returns.cells.B2?.formula === 'IF(B4="A3",LOG10(AA4),Inputs!$B$1+$D4+C$1)', 'shared formula translation')
  check(book.warnings.length === 3, 'manual calculation, missing result and Excel error warnings')
  other.sheets[1]!.cells.A1 = { address:'A1', value:42 }
  other.sheets[1]!.cells.A2!.value = 1
  other.sheets[0]!.cells.B1!.value = 0.1
  delete other.sheets[0]!.cells.A3
  other.sheets[1]!.cells.Z99 = { address:'Z99', value:'manual override' }
  other.sheets.reverse()
  const kinds = compareWorkbooks(book, other).map(c=>c.kind).sort()
  check(kinds.join(',') === 'added,formula,removed,result,value', 'structural, input, formula, and cached-result diff')
  const corrupted = fixture({}, true)
  corrupted[65] = corrupted[65]! ^ 1
  const bad = [
    new Uint8Array(12),
    corrupted,
    fixture({ 'xl/workbook.xml': '<!DOCTYPE workbook><workbook/>' }),
    fixture({ 'xl/vbaProject.bin': 'unused' }),
    fixture({ 'xl/_rels/workbook.xml.rels': '<Relationships><Relationship TargetMode="External" Id="rId1" Target="https://example.invalid"/></Relationships>' }),
    fixture({ 'xl/worksheets/sheet1.xml': '<worksheet><sheetData><row><c r="B2"><f t="shared" si="0"/></c></row></sheetData></worksheet>' })
  ]
  for (const [i, data] of bad.entries()) {
    let rejected = false
    try { parseWorkbook(data, 'invalid.xlsx') } catch { rejected = true }
    check(rejected, 'invalid workbook accepted at index ' + i)
  }
  return 'Workbook XML, comparators and malformed inputs passed.'
}
