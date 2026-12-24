import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

// Sample the shared dynamic buffer without exposing controls in the page.
function measure(){
  const gl=WebGL2RenderingContext.prototype
  const upload=gl.bufferSubData,draw=gl.drawArrays
  let points,glow,ready=false
  window.samples=[]
  // Three uploads before sorting draws. The light pool is the final
  // point draw (renderOrder 2), after tree, snow and gift.
  let pending
  const raf=requestAnimationFrame.bind(window)
  window.requestAnimationFrame=cb=>raf(t=>{
    cb(t)
    if(ready && pending) samples.push(pending)
    ready=false
    pending=null
  })
  gl.bufferSubData=function(target,offset,data,...args){
    if(data.length===1088*3) points=data
    if(data.length===1088*2){glow=data;ready=true}
    return upload.call(this,target,offset,data,...args)
  }
  gl.drawArrays=function(mode,start,count){
    if(ready && points && mode===this.POINTS && count<=1088){
      let size=0,peak=0,ring=false
      for(let i=0;i<count;i++){
        size=Math.max(size,points[i*3+2])
        peak=Math.max(peak,glow[i*2])
        ring ||= glow[i*2+1]<0
      }
      pending={count,size,peak,ring}
    }
    return draw.call(this,mode,start,count)
  }
}

async function run(browser,width,height,gx,gy){
  const mobile=width<900
  const p=await browser.newPage({offline:true,viewport:{width,height},hasTouch:mobile,
    isMobile:mobile,deviceScaleFactor:mobile?3:1,reducedMotion:'reduce'})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{if(m.type()==='error') errors.push(m.text())})
  p.setDefaultTimeout(8000)
  await p.addInitScript(measure)
  await p.goto(pathToFileURL('Christmas_Tree.html').href)
  const wait=ms=>p.waitForTimeout(ms)
  const tap=(x,y)=>mobile?p.touchscreen.tap(x,y):p.mouse.click(x,y)
  const sky=async n=>{for(let i=0;i<n;i++) await tap(Math.round(width*.22),Math.round(height*.16))}
  const effect=async name=>assert.equal(await p.locator('#night').getAttribute('data-effect'),name)
  const shot=name=>p.screenshot({path:'screenshots/'+width+'-'+name+'.png',scale:'css'})
  const sample=()=>p.evaluate(()=>samples.splice(0))
  const peak=(rows,key)=>Math.max(...rows.map(f=>f[key]))
  const session=await p.context().newCDPSession(p)
  const cx=Math.round(width*.5),cy=Math.round(height*.61)
  async function drag(distance,steps){
    async function send(kind,x){
      if(mobile)await session.send('Input.dispatchTouchEvent',{type:'touch'+kind,
        touchPoints:kind==='End'?[]:[{x,y:cy}]})
      else if(kind==='Start'){await p.mouse.move(x,cy);await p.mouse.down()}
      else if(kind==='Move')await p.mouse.move(x,cy)
      else await p.mouse.up()
    }
    await send('Start',cx)
    for(let i=1;i<=steps;i++){
      await send('Move',cx+Math.round(distance*i/steps))
      await wait(22)
    }
    await send('End')
  }
  await p.locator('#begin').click()
  await p.waitForSelector('#night[aria-label*=左右拖动]')
  await sky(4)
  await effect('idle')
  await p.emulateMedia({reducedMotion:'no-preference'})
  await wait(100)
  await sky(1)
  await effect('meteor')
  await wait(705)
  await shot('ordinary')
  const normal=await sample()
  await tap(cx,cy)
  await drag(35,3)
  await sky(2)
  await effect('meteor')
  await wait(3100)
  await sky(3)
  await effect('meteor')
  await sample()
  await sky(1)
  await effect('special')
  const triggered=Date.now()
  await wait(740)
  await shot('special')
  await wait(730)
  await shot('afterglow')
  await wait(850)
  await effect('idle')
  const star=await sample()
  console.log(width,'normal vs special light, size, samples',...[normal,star].map(rows=>[peak(rows,'peak'),peak(rows,'size'),rows.length]))
  assert(star.some(f=>f.ring))
  assert(peak(star,'peak')>peak(normal,'peak') && peak(star,'size')>peak(normal,'size'))
  await sky(4)
  await effect('meteor')
  await wait(1500)
  await sample()
  await drag(35,18)
  const slow=await sample()
  await wait(1300)
  await sample()
  await drag(Math.round(width*.42),5)
  await wait(85)
  await shot('fast')
  const fast=await sample()
  assert(peak(fast,'count')>peak(slow,'count') && peak(fast,'peak')>peak(slow,'peak'))
  await wait(220)
  assert((await sample()).length>0)
  await wait(1200)
  assert.equal(await p.locator('#night').getAttribute('data-turn'),null)
  await wait(Math.max(0,triggered+8100-Date.now()))
  await sky(4)
  await effect('special')
  await tap(gx,gy)
  await p.waitForSelector('#wish[data-state=WISH_INPUT]')
  await wait(870)
  await p.locator('textarea').fill('Draft')
  await p.locator('#skip').click()
  await p.waitForSelector('#wish[data-state=FINAL_GREETING] h2')
  await wait(2380)
  assert.equal(await p.locator('h2').innerText(),'Have a nice day.')
  assert(await p.locator('.blessing .sub').isHidden())
  assert.equal(await p.locator('textarea').inputValue(),'')
  await shot('skip')
  await p.locator('#return').click()
  await p.waitForSelector('#wish',{state:'detached'})
  await p.emulateMedia({reducedMotion:'reduce'})
  await tap(gx,gy)
  await p.locator('textarea').fill('平安喜乐')
  await p.locator('#send').click()
  await p.waitForSelector('#wish[data-state=FINAL_GREETING] h2')
  assert.equal(await p.locator('h2').innerText(),'May your dreams come true.')
  assert(await p.locator('.blessing .sub').isVisible())
  await p.locator('#return').click()
  await p.waitForSelector('#wish',{state:'detached'})
  assert.deepEqual(errors,[])
  console.log(width,'PASS peak rotation lights slow/fast',peak(slow,'count'),peak(fast,'count'))
  await p.close()
}
await mkdir('screenshots',{recursive:true})
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL || (process.platform==='win32'?'msedge':undefined)})
try{
  for(const size of [[390,844,338,679],[1366,768,940,680]]) await run(browser,...size)
}finally{await browser.close()}
