import {preview} from 'vite'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'

const server=await preview({preview:{host:'127.0.0.1',port:4183,strictPort:true}})
const browser=await chromium.launch()
try {
  const page=await browser.newPage({viewport:{width:1440,height:972},deviceScaleFactor:1})
  const errors=[], requests=[]
  page.on('pageerror',e=>{console.log('Page error',e.message);errors.push(e.message)})
  page.on('console',e=>{if(e.type()==='error')console.log(e.text())})
  page.on('request',r=>requests.push([r.method(),r.url()]))
  page.setDefaultTimeout(5000)
  const origin='http://127.0.0.1:4183'
  const txt=selector=>page.locator(selector).innerText()
  const click=selector=>page.locator(selector).click()
  await page.goto(origin)
  await page.locator('#number').waitFor()
  await page.evaluate(()=>document.fonts.ready)
  const dump=(tag,b)=>{console.log('::group::'+tag);for(const line of b.toString('base64').match(/.{1,4096}/g)) console.log(tag+' '+line);console.log('::endgroup::')}
  dump('PNG_DATA',await page.screenshot({type:'png',fullPage:true}))
  await page.setViewportSize({width:390,height:844})
  await page.waitForTimeout(200)
  dump('MOBILE_DATA',await page.screenshot({type:'jpeg',quality:85,fullPage:true}))
  await page.setViewportSize({width:1440,height:972})
  assert.equal(await txt('#number'),'$293,753')
  for(const width of [320,375,390,768,1024,1440]){
    await page.setViewportSize({width,height:972})
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Page overflow at '+width)
  }
  assert.match(await txt('#target'),/59.74/)
  await click('#target')
  await page.locator('#goal').fill('100,000')
  await click('#setGoal')
  assert.match(await txt('#target'),/61.53/)
  await click('#target')
  await click('#zero')
  const offset=await page.evaluate(()=>{
    const line=document.querySelector('#curve path')
    const dot=document.querySelector('#dot')
    const center=line.getPointAtLength(line.getTotalLength()/2)
    return Math.hypot(center.x-Number(dot.getAttribute('cx')),center.y-Number(dot.getAttribute('cy')))
  })
  assert.ok(offset<0.05,'Dot must sit on the example curve, offset '+offset)
  await click('[data-d="-10"]')
  assert.equal(await txt('#number'),'−$69,239')
  assert.match(await txt('#explain'),/0\.98/)
  await click('#trace')
  assert.match(await txt('#panel'),/Operations!B5/)
  await click('#dismiss')
  await click('#compare')
  dump('SHOT_DATA',await page.screenshot({type:'jpeg',quality:88,fullPage:true}))
  await page.setViewportSize({width:1200,height:800})
  const cardCSS=await page.addStyleTag({content:`
    html,body,header,#workspace,main{background:#101f2c!important;color:white!important}
    header{border:none}nav,main{width:1200px;max-width:none;padding:0}
    nav{height:98px;padding-left:40px}.brand{font-size:28px}.brand img{width:42px;height:42px}
    #tabs,nav .right,.titleline .sample,.tools,.controls,.intro .tools,.compareResults,.cmpfiles,.breakHead,#diff,.desc,.diffwhy,footer,.target svg,#chartHelp{display:none}
    .heading h1{font-size:61px;letter-spacing:-2.75px;line-height:1.16}
    .heading p{font-size:24px;margin-top:11px;color:#c8d8e2}
    .intro{padding:10px 44px 24px;height:178px;align-items:flex-start}
    .board{box-shadow:none;border-radius:0}
    .dark{height:354px}
    .reading{padding-left:44px}
    .analytics{padding-right:41px}
    .target,.chartbar strong{font-size:20px}
    #statusline,#verdict,.chartbar{font-size:16px}
    #number{font-size:64px}
    #plot{font-size:14px}
  `})
  const oldHeading=await txt('h1'),oldP=await txt('.heading p')
  await page.evaluate(()=>{document.querySelector('h1').textContent='Same price cut. '+document.querySelector('#gap').textContent+' apart.'
    document.querySelector('.heading p').textContent='One Excel formula was replaced with a fixed price.'
    window.dispatchEvent(new Event('resize'))})
  dump('SOCIAL_DATA',await page.screenshot({type:'jpeg',quality:94,clip:{x:0,y:0,width:1200,height:630}}))
  await cardCSS.evaluate(el=>el.remove())
  await page.evaluate(([heading,p])=>{document.querySelector('h1').textContent=heading;document.querySelector('.heading p').textContent=p},[oldHeading,oldP])
  await page.setViewportSize({width:1440,height:972})
  assert.equal(await txt('#flat'),'$293,753')
  assert.equal(await txt('#linked'),'−$69,239')
  assert.equal(await page.locator('.diffrow').count(),1)
  assert.match(await txt('.diffrow'),/Inputs!B5/)
  await click('#stress')
  await click('#reset')
  await click('#rank')
  assert.match(await txt('#contents'),/Power price/)
  await page.locator('[data-rank]').filter({hasText:'Power price'}).click()
  assert.equal(await txt('#number'),'−$69,239')
  await click('#guide')
  await click('#try')
  assert.match(await txt('#narrator'),/65 per MWh/)
  await click('#play')
  assert.ok(await page.locator('#narrator').isHidden())
  const [download]=await Promise.all([page.waitForEvent('download'),click('a[href="/solar.xlsx"]')])
  assert.equal(download.suggestedFilename(),'solar.xlsx')
  await page.locator('#file').setInputFiles('public/solar.xlsx')
  await page.locator('#search').fill('Cash Flow!B10')
  await click('#options button')
  await click('#chooseIn')
  await page.locator('#search').fill('Inputs!B5')
  await click('#options button')
  await click('[data-d="-10"]')
  assert.match(await txt('#number'),/69,239/)
  await click('#compare')
  const [picker]=await Promise.all([page.waitForEvent('filechooser'),click('#pickB')])
  await picker.setFiles('public/solar-frozen.xlsx')
  await page.locator('.diffrow').waitFor()
  assert.equal(await page.locator('.diffrow').count(),1)
  assert.match(await txt('.diffrow'),/Operations!B5/)
  assert.match(await txt('#flat'),/293,753/)
  assert.match(await txt('#linked'),/69,239/)
  assert.match(await txt('#gap'),/362,992.50/)
  await click('#reset')
  assert.equal(await txt('#flat'),await txt('#linked'))
  await click('#return')
  await page.setViewportSize({width:390,height:844})
  await click('#play')
  await page.locator('#linked').waitFor({timeout:12000})
  assert.equal(await txt('#linked'),'−$69,239')
  assert.equal(await txt('#gap'),'$362,993')
  await click('#play')
  await click('#stress')
  await click('#sample')
  await click('#frozen')
  await click('[data-d="-10"]')
  assert.equal(await txt('#number'),'$293,753')
  assert.match(await txt('.warn'),/No formula path/)
  await page.goto(origin+'/?example=compare')
  await page.locator('#gap').waitFor()
  assert.equal(await txt('#gap'),'$362,993')
  await page.goto(origin+'/?example=demo')
  await page.locator('#narrator').waitFor()
  assert.match(await txt('#narrator'),/65 per MWh/)
  await click('#play')
  assert.deepEqual(errors,[])
  assert.deepEqual(requests.filter(([m,u])=>m!=='GET'||!u.startsWith(origin+'/')),[])
  console.log('Production UI, responsive layouts, trace, comparison, download and workbook imports passed.')
} finally {
  await browser.close()
  server.httpServer.close()
}
