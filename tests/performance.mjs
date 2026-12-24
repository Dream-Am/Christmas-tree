import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'

const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL || (process.platform==='win32'?'msedge':undefined)})
console.log(browser.version())
try {
  for(const [width,height,dpr,gx,gy] of [[1366,768,1,940,680],[390,844,3,338,679],[1920,1080,1,1321,956]]) {
    if(process.argv[2] && width!==Number(process.argv[2])) continue
    const mobile=dpr>1
    const p=await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:dpr,offline:true,reducedMotion:'no-preference'})
    const errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    await p.addInitScript(()=>{
      const proto=WebGL2RenderingContext.prototype,clear=proto.clear
      window.stage='load'
      window.frames=[]
      let last,first,stage
      // Count only frames that actually render. Offscreen passes share a timestamp.
      proto.clear=function(...args){
        const t=document.timeline.currentTime
        if(t!=null && t!==last){
          const key=document.querySelector('#wish')?.dataset.state||window.stage
          if(key!==stage){first=t;stage=key}
          if(last!=null) frames.push([key,t-last,t-first])
          last=t
        }
        return clear.apply(this,args)
      }
    })
    const mark=s=>p.evaluate(s=>window.stage=s,s)
    const wait=t=>p.waitForTimeout(t)
    const tap=(x,y)=>mobile?p.touchscreen.tap(x,y):p.mouse.click(x,y)
    const effect=s=>p.waitForSelector('#night[data-effect='+s+']',{timeout:6000})
    await p.goto(pathToFileURL('Christmas_Tree(1).html').href)
    console.log(width,await p.evaluate(()=>{
      const gl=document.querySelector('canvas').getContext('webgl2'),ext=gl.getExtension('WEBGL_debug_renderer_info')
      return ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)
    }))
    await wait(700)
    await mark('intro')
    await p.locator('#begin').click()
    await p.waitForSelector('#night[aria-label*=左右拖动]')
    await mark('idle')
    await wait(1600)
    await mark('sky')
    for(let i=0;i<4;i++) {await tap(65,110);await wait(155)}
    await effect('special')
    await effect('idle')
    await mark('turn')
    const session=await p.context().newCDPSession(p)
    const pointer=async(kind,x)=>{
      const y=Math.round(height*.61)
      if(mobile) return session.send('Input.dispatchTouchEvent',{type:'touch'+kind,touchPoints:kind==='End'?[]:[{x,y}]})
      if(kind==='Start'){await p.mouse.move(x,y);await p.mouse.down()}
      else if(kind==='End')await p.mouse.up()
      else await p.mouse.move(x,y)
    }
    await pointer('Start',width*.5)
    for(let i=1;i<=120;i++){
      await pointer('Move',Math.round(width*(.5+.31*Math.sin(i*.22))))
      await wait(15)
    }
    await pointer('End')
    await wait(1100)
    await mark('rain')
    await pointer('Start',width*.5)
    await effect('rain')
    await pointer('End')
    await effect('idle')
    await mark('gift')
    await tap(gx,gy)
    await p.waitForSelector('#wish[data-state=WISH_INPUT]')
    await wait(950)
    await p.locator('textarea').fill('愿家人平安健康，所有美好如约而至。')
    await p.locator('#send').click()
    await p.waitForSelector('#wish[data-state=FINAL_GREETING]')
    await wait(3400)
    await mark('end')
    await p.locator('#return').click()
    await p.waitForSelector('#wish',{state:'detached'})
    await mark('repeat')
    await tap(gx,gy)
    await p.waitForSelector('#wish[data-state=WISH_INPUT]')
    await wait(950)
    await p.locator('#skip').click()
    await p.waitForSelector('#wish[data-state=FINAL_GREETING]')
    await wait(3400)
    assert.equal(await p.locator('h2').innerText(),'Have a nice day.')
    await p.locator('#return').click()
    await p.waitForSelector('#wish',{state:'detached'})
    const data=await p.evaluate(()=>window.frames)
    console.log('gaps [stage, gap ms, elapsed ms]',JSON.stringify(data.filter(x=>x[1]>30).map(([s,g,t])=>[s,Math.round(g),Math.round(t)])))
    console.log('stage fps p95_ms max_ms gaps>50ms / frames')
    for(const key of new Set(data.map(x=>x[0]))){
      const a=data.filter(x=>x[0]===key).map(x=>x[1]).sort((a,b)=>a-b)
      const n=a.length
      console.log(key,(1000*n/a.reduce((a,b)=>a+b)).toFixed(1),a[Math.ceil(.95*n)-1].toFixed(1),a[n-1].toFixed(1),a.filter(x=>x>50.1).length,'/',n)
    }
    assert.deepEqual(errors,[])
    await p.close()
  }
}finally{await browser.close()}
