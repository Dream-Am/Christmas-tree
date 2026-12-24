import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { flightPath, clearSky } from '../src/meteor.js'
import { randomSource } from '../src/fir.js'

const sizes = [[1920,1080],[1440,900],[1366,768],[375,667],[390,844],[393,852],[430,932],[844,390]]
const rand = randomSource(1701)
function bottomPaths(w,h) {
  const scale = Math.min(h*(w<h?.63:.655),w*1.04)
  const frame = {x:w/scale,y:h/scale}
  const offset = Math.min(.111,w/h*.12)
  let worst = 0
  for (let i=0;i<5000;i++) {
    const x = (rand()-.5)*frame.x
    const y = offset+(.04*rand()-.5)*frame.y
    const {sx,sy,dx,dy} = flightPath(x,y,frame,offset,rand)
    const t = Math.min(1,Math.max(0,((x-sx)*dx+(y-sy)*dy)/(dx*dx+dy*dy)))
    const gap = Math.hypot(sx+dx*t-x,sy+dy*t-y)
    assert(clearSky(sx,sy,sx+dx,sy+dy))
    assert(gap<.07,'meteor too far from bottom tap')
    worst = Math.max(worst,gap*scale)
  }
  return Math.ceil(worst)
}

// Observe real shader inputs without adding debug hooks to the exported page.
function instrument() {
  const gl = WebGL2RenderingContext.prototype
  const names = new WeakMap()
  const get = gl.getUniformLocation
  gl.getUniformLocation = function(program,name) {
    const loc = get.call(this,program,name)
    if (loc) names.set(loc,name)
    return loc
  }
  const uniforms = {}
  window.probe = {uniforms, overlap:[], frames:0, low:false}
  for (const key of ['uniform1f','uniform3f']) {
    const orig = gl[key]
    gl[key] = function(loc,...values) {
      uniforms[names.get(loc)] = values.at(-1)
      return orig.call(this,loc,...values)
    }
  }
  const upload = gl.bufferSubData
  gl.bufferSubData = function(target,offset,data,...rest) {
    if (data.length===1088*3) probe.points = data
    return upload.call(this,target,offset,data,...rest)
  }
  const draw = gl.drawArrays
  gl.drawArrays = function(mode,start,count) {
    if (count>10000) probe.frames++
    if (probe.points && count<=512 && this.canvas.dataset.effect==='rain' && uniforms.blessing>0) {
      if (uniforms.ripple>0) probe.overlap.push('dust')
      if (probe.points[2]===32) probe.overlap.push('meteor')
    }
    return draw.call(this,mode,start,count)
  }
  const raf = window.requestAnimationFrame.bind(window)
  window.requestAnimationFrame = fn => raf(t=>{
    if (probe.low) setTimeout(()=>fn(performance.now()),46)
    else fn(t)
  })
}
async function run(browser,width,height) {
  const mobile = width<1000
  const ctx = await browser.newContext({offline:true,viewport:{width,height},isMobile:mobile,
    hasTouch:mobile,deviceScaleFactor:mobile?3:1,reducedMotion:'reduce'})
  const p = await ctx.newPage()
  const errors = []
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  const session = await ctx.newCDPSession(p)
  const wait = ms=>p.waitForTimeout(ms)
  const cx = Math.round(width/2), cy = Math.round(height*.6)
  async function send(kind,x=cx,y=cy) {
    if (mobile) {
      await session.send('Input.dispatchTouchEvent',{type:'touch'+kind,touchPoints:kind==='End'?[]:[{x,y}]})
    } else {
      if (kind!=='End') await p.mouse.move(x,y)
      if (kind==='Start') await p.mouse.down()
      if (kind==='End') await p.mouse.up()
    }
  }
  const effect = value=>p.locator('canvas[data-effect='+value+']').waitFor({timeout:4500})
  try {
    const worst = bottomPaths(width,height)
    await p.addInitScript(instrument)
    await p.goto(pathToFileURL('Christmas_Tree.html').href)
    assert.equal(await p.title(),'Merry Christmas')
    await p.locator('button').click()
    await p.locator('canvas[aria-label*=左右拖动]').waitFor()
    await p.emulateMedia({reducedMotion:'no-preference'})
    await wait(180)
    for (const tap of ['meteor','dust']) {
      await send('Start',cx,tap==='meteor'?height-18:cy)
      await send('End')
      await effect(tap)
      await send('Start')
      await wait(655)
      if (tap==='meteor' && [390,1366].includes(width)) {
        await p.screenshot({path:'screenshots/bottom-'+width+'.png',scale:'css'})
      }
      await effect('rain')
      await send('End')
      await wait(220)
      assert(await p.evaluate(name=>probe.overlap.includes(name),tap),'missing overlap '+tap)
      await effect('idle')
      assert(await p.evaluate(()=>probe.uniforms.blessing===0 && probe.uniforms.ripple===-1))
    }
    assert.equal(await p.evaluate(()=>probe.uniforms.economy),0)
    await send('Start')
    await p.evaluate(()=>probe.low=true)
    for (let i=1;i<=26;i++) {
      await send('Move',cx+Math.round(width*i*.009))
      await wait(54)
    }
    await p.waitForFunction(()=>probe.uniforms.economy===1,null,{timeout:1800})
    await p.locator('canvas[data-turn=right]').waitFor({timeout:800})
    await send('Move',Math.round(width*.22))
    await p.locator('canvas[data-turn=left]').waitFor({timeout:800})
    await send('End')
    await p.evaluate(()=>probe.low=false)
    await effect('idle')
    await send('Start')
    await send('End')
    await effect('dust')
    // Headless Edge keeps tabs visible. Exercise both visibilitychange branches explicitly.
    const paused = await p.evaluate(()=>{
      Object.defineProperty(document,'hidden',{configurable:true,value:true})
      document.dispatchEvent(new Event('visibilitychange'))
      return probe.frames
    })
    await wait(180)
    assert.equal(await p.evaluate(()=>probe.frames),paused)
    await p.evaluate(()=>{
      delete document.hidden
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await p.waitForFunction(n=>probe.frames>n+2,paused,{timeout:1500})
    await effect('idle')
    await send('Start',cx,height-10)
    await send('End')
    await effect('meteor')
    assert.equal(await p.title(),'Merry Christmas')
    assert.deepEqual(errors,[])
    console.log(width,height,'PASS: bottom gap <=',worst,'px, both fades, economy drag/reverse, simulated visibility')
  } finally {await ctx.close()}
}
const browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL || (process.platform==='win32'?'msedge':undefined)})
try {
  for(const [w,h] of sizes) {
    if (!process.argv[2] || process.argv.slice(2).includes(String(w))) await run(browser,w,h)
  }
} finally {await browser.close()}
