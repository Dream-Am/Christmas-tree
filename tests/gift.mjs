import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {createGift} from '../src/gift.js'
import {makeFir} from '../src/fir.js'

const sizes = [[1920,1080,1],[1440,900,1],[1366,768,1],[375,667,3],[390,844,3],
  [393,852,3],[430,932,3],[844,390,3],[768,1024,2],[1024,768,2]]
const {fir}=makeFir()
const pos=fir.attributes.position
const gift=createGift({uniforms:{distanceToTree:{value:9},pixelRatio:{value:1},offsetY:{value:0}}})
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL || (process.platform==='win32'?'msedge':undefined)})
try {
  for(const [width,height,dpr] of sizes) {
    const mobile=dpr>1
    const page=await browser.newPage({viewport:{width,height},offline:true,deviceScaleFactor:dpr,
      isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
    const session=await page.context().newCDPSession(page)
    const h=Math.min(height*(width<height?.63:.655),width*1.04)
    const centre=height/2+h*Math.min(.111,width/height*.12)
    gift.layout(width,width,h,centre,height)
    assert(gift.group.visible)
    const x=width/2+gift.group.position.x*h/(1-.48/9)
    const unit=gift.group.scale.x*h/(1-.48/9)
    const y=centre-(gift.group.position.y*h+(centre-height/2)*.48/9)/(1-.48/9)
    assert(x+unit*60<width && y+unit*17<height)
    // Project every branch through a full turn. No tree particle should enter the decoration.
    for(let step=0;step<72;step++){
      const c=Math.cos(step*Math.PI/36),s=Math.sin(step*Math.PI/36)
      for(let i=0;i<pos.count;i++){
        if(pos.getY(i)>-.28) continue
        const z=c*pos.getZ(i)-s*pos.getX(i)
        const u=width/2+(c*pos.getX(i)+s*pos.getZ(i))*h*9/(9-z)
        const v=height/2+(centre-height/2-h*pos.getY(i))*9/(9-z)
        assert(!gift.contains(u,v),'branch behind gift')
      }
    }
    // Branch highlights change the background behind a translucent bow. Compare
    // actual transforms of both meshes as well as the unobstructed lower face.
    await page.addInitScript(([points,indices])=>{
      const gl=WebGL2RenderingContext.prototype
      window.transforms={}
      for (const method of ['drawArrays','drawElements']) {
        const draw=gl[method]
        gl[method]=function(...args){
          const count=method==='drawArrays'?args[2]:args[1]
          const key=count===points?'box':count===indices?'bow':count>10000?'tree':null
          if(key) {
            const program=this.getParameter(this.CURRENT_PROGRAM)
            const location=this.getUniformLocation(program,key==='tree'?'modelMatrix':'modelViewMatrix')
            if(location) transforms[key]=Array.from(this.getUniform(program,location))
          }
          return draw.apply(this,args)
        }
      }
    },[gift.group.children[0].geometry.attributes.position.count,gift.group.children[1].geometry.index.count])
    await page.goto(pathToFileURL('Christmas_Tree.html').href)
    assert.equal(await page.title(),'Christmas')
    await page.locator('button').click()
    const canvas=page.locator('canvas[aria-label*=左右拖动]')
    await canvas.waitFor({timeout:2500})
    const detail=()=>page.screenshot({clip:{x:x-54*unit,y:y-32*unit,width:108*unit,height:46*unit}})
    const still=await detail()
    const before=await page.evaluate(()=>transforms)
    assert(before.box && before.bow && before.tree)
    const event=async(type,px=x,py=y-unit*30)=>{
      if (mobile) await session.send('Input.dispatchTouchEvent',{type:'touch'+type,touchPoints:type==='End'?[]:[{x:px,y:py}]})
      else {
        if(type!=='End') await page.mouse.move(px,py)
        if(type==='Start') await page.mouse.down()
        if(type==='End') await page.mouse.up()
      }
    }
    await event('Start')
    await event('Move',width*.42)
    await event('End')
    await page.waitForTimeout(100)
    const after=await page.evaluate(()=>transforms)
    assert.notDeepEqual(after.tree,before.tree)
    assert.deepEqual(after.box,before.box)
    assert.deepEqual(after.bow,before.bow)
    assert(still.equals(await detail()),'gift moved with tree')
    await page.emulateMedia({reducedMotion:'no-preference'})
    await page.waitForTimeout(100)
    for(const dy of [30,78]){
      await event('Start',x,y-unit*dy)
      await event('End')
      assert.equal(await canvas.getAttribute('data-effect'),'idle')
    }
    await event('Start')
    await page.waitForTimeout(990)
    await event('End')
    assert.equal(await canvas.getAttribute('data-effect'),'idle')
    await event('Start',width/2,height*.6)
    await event('End')
    assert.equal(await canvas.getAttribute('data-effect'),'dust')
    assert.deepEqual(errors,[])
    console.log(width,height,'PASS: clearance, fixed gift, tap/hold ignored, tree tap OK')
    await page.close()
  }
} finally {await browser.close()}
