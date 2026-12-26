import {chromium} from 'playwright'
import {createServer} from 'vite'
import assert from 'node:assert/strict'

const server=await createServer({server:{host:'127.0.0.1', port:5173,strictPort:true},optimizeDeps:{include:['fflate']}})
await server.listen()
const browser=await chromium.launch()
try {
  const page=await browser.newPage()
  await page.goto('http://127.0.0.1:5173/package.json')
  const info = await page.evaluate(async()=>{
    const {testWorkbook}=await import('/tests/workbook.browser.ts')
    const {parseWorkbook,compareWorkbooks}=await import('/src/workbook.ts')
    const {createEngine}=await import('/src/engine.ts')
    const {solarIds}=await import('/src/solar.ts')
    const msg=testWorkbook()
    const [a,b]=await Promise.all(['solar.xlsx','solar-frozen.xlsx'].map(async name=>parseWorkbook(new Uint8Array(await (await fetch('/'+name)).arrayBuffer()), name)))
    return {msg,changes:compareWorkbooks(a,b).map(x=>x.kind), entries:[a,b].map(book=>createEngine(book).value(solarIds.output,{[solarIds.input]:58.5}))}
  })
  console.log(info.msg)
  assert.deepEqual(info.changes,['formula'])
  assert.deepEqual(info.entries.map(Math.round),[-69239,293753])
  console.log('Excel file import, formula comparison and stress replay passed.')
} finally {
  await browser.close()
  await server.close()
}
