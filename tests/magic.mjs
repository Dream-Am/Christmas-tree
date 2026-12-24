import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { randomSource } from '../src/fir.js'
import { flightPath } from '../src/meteor.js'

const sizes = [[1920,1080],[1440,900],[1366,768],[375,667],[390,844],[393,852],[430,932],[844,390]]
const random = randomSource(701)

function checkPaths(w,h) {
  const scale = Math.min(h*(w<h?.63:.655),w*1.04)
  const frame = {x:w/scale,y:h/scale}
  const offset = Math.min(.111,w/h*.12)
  let right = 0
  for(let i=0; i<5000; i++) {
    const {sx,sy,dx,dy} = flightPath((random()-.5)*frame.x,offset+(random()-.5)*frame.y,frame,offset,random)
    if (dx>0) right++
    for (let j=0; j<=20; j++) {
      const x=sx+dx*j/20, y=sy+dy*j/20
      assert(Math.abs(x)<frame.x/2 && Math.abs(y-offset)<frame.y/2)
      assert(y>.55 || y<-.515 || Math.abs(x)>.036+.419*(.5-y))
      assert(Math.hypot(x,y-.5)>.078)
    }
  }
  assert(right>0 && right<5000)
}

async function exercise(browser,width,height) {
  const mobile = width<1000
  const page = await browser.newPage({
    viewport:{width,height}, deviceScaleFactor:mobile?3:1, hasTouch:mobile, isMobile:mobile,
    offline:true, reducedMotion:'reduce'
  })
  const errors = []
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error') errors.push(m.text())})
  const wait = ms=>page.waitForTimeout(ms)
  const canvas = page.locator('canvas')
  const effect = async value=>assert.equal(await canvas.getAttribute('data-effect'),value)
  const turn = async value=>assert.equal(await canvas.getAttribute('data-turn'),value)
  const idle = async()=>page.waitForSelector('canvas[data-effect=idle]:not([data-turn])',{timeout:3500})
  const capture = async name=>{
    if (width===390 || width===1366) await page.screenshot({path:'screenshots/'+name+'-'+width+'.png',scale:'css'})
  }
  const session = await page.context().newCDPSession(page)
  const x = Math.round(width/2), y = Math.round(height*.61)
  async function send(kind,px=x,py=y) {
    if (mobile) {
      await session.send('Input.dispatchTouchEvent',{
        type:'touch'+kind, touchPoints:kind==='End'?[]:[{x:px,y:py}]
      })
    } else {
      if (kind!=='End') await page.mouse.move(px,py)
      if (kind==='Start') await page.mouse.down()
      if (kind==='End') await page.mouse.up()
    }
  }
  const tap = async (px,py)=>{await send('Start',px,py);await send('End')}
  try {
    // Skip only the intro, which is exercised separately in visual.mjs.
    await page.goto(pathToFileURL('Christmas_Tree.html').href)
    await page.locator('button').click()
    await page.waitForSelector('canvas[aria-label*=左右拖动]',{timeout:2500})
    await page.emulateMedia({reducedMotion:'no-preference'})
    await wait(200)
    await page.evaluate(()=>{
      window.times=[]
      function frame(now){window.times.push(now);requestAnimationFrame(frame)}
      requestAnimationFrame(frame)
      window.changes=[]
      new MutationObserver(records=>{
        for (const r of records) window.changes.push(r.target.dataset.effect)
      }).observe(document.querySelector('canvas'),{attributes:true,attributeFilter:['data-effect']})
    })
    await tap(x,y)
    await effect('dust')
    await tap(22,55)
    await tap(x+25,y)
    await wait(180)
    await effect('dust')
    await capture('dust')
    await idle()
    await send('Start')
    await wait(400)
    for(let k=1;k<=10;k++){
      await send('Move',x+3*k)
      await wait(45)
    }
    await turn('right')
    await effect('idle')
    await send('Move',Math.round(width*.17))
    await wait(95)
    await turn('left')
    await capture('trails')
    await send('End')
    await effect('idle')
    await wait(1100)
    await turn(null)

    await tap(Math.round(width*.19),Math.round(height*.19))
    await effect('meteor')
    await tap(x,y)
    await wait(535)
    await capture('shooting-star')
    await effect('meteor')
    await idle()

    await send('Start')
    await send('Move',x+1,y-1)
    await wait(680)
    await effect('idle')
    await wait(350)
    await effect('rain')
    await send('End')
    await tap(x,y)
    await tap(30,60)
    await wait(1250)
    await effect('rain')
    await capture('starlight')
    await idle()
    const results=await page.evaluate(()=>{
      let gap=0
      for(let i=1;i<times.length;i++) gap=Math.max(gap,times[i]-times[i-1])
      return {gap:Math.round(gap),changes}
    })
    assert.deepEqual(results.changes,['dust','idle','meteor','idle','rain','idle'])
    assert.equal(await page.locator('#hint').count(),0)
    await tap(x,y)
    await effect('dust')
    await page.setViewportSize({width:height,height:width})
    await wait(300)
    await effect('idle')
    await tap(height/2,width*.6)
    await effect('dust')
    await page.evaluate(()=>window.dispatchEvent(new Event('blur')))
    await effect('idle')
    assert.equal(await page.locator('button,#hint,#greeting').count(),0)
    assert.deepEqual(errors,[])
    console.log(width,height,mobile?'touch':'mouse','PASS, max rAF gap (ms)',results.gap)
  } finally {await page.close()}
}

await mkdir('screenshots',{recursive:true})
for (const [w,h] of sizes) checkPaths(w,h)
console.log('40000 trajectory samples OK')
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL || (process.platform==='win32'?'msedge':undefined)})
try {
  for (const [w,h] of sizes) {
    if (!process.argv[2] || process.argv.slice(2).includes(String(w))) await exercise(browser,w,h)
  }
} finally {await browser.close()}
