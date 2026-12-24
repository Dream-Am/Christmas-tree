import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

const v4=process.argv.includes('--v4')
const v3=v4||process.argv.includes('--v3')
const v2=v3||process.argv.includes('--v2')
const edition=v4?'-v4':v3?'-v3':v2?'-v2':''
const folder='screenshots/wish'+edition
const url=pathToFileURL('Christmas_Tree.html').href
const samples=[
  '愿家人平安健康，希望所有美好都能如约而至。',
  'I hope all my dreams come true.',
  '希望明年能够实现 my dream，也希望家人每天都开心。',
]
const sizes=[[390,844,338,679],[1366,768,940,680],[375,667,325,585],[844,390,553,345],
  [393,852,340,685],[430,932,372,749],[1440,900,1021,797],[1920,1080,1321,956]]
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL || (process.platform==='win32'?'msedge':undefined)})
await mkdir(folder,{recursive:true})
async function test(width,height,x,y){
  const mobile=width<1000
  const p=await browser.newPage({viewport:{width,height},offline:true,reducedMotion:'reduce',
    isMobile:mobile,hasTouch:mobile,deviceScaleFactor:mobile?3:1})
  try {
    const errors=[]
    p.on('request',r=>{if(r.url()!==url) errors.push('external request')})
    p.on('pageerror',()=>errors.push('page error'))
    p.on('console',m=>{if(m.type()==='error') errors.push('console error')})
    const session=await p.context().newCDPSession(p)
    p.setDefaultTimeout(8000)
    const state=s=>p.locator('#wish[data-state='+s+']').waitFor()
    const idle=()=>p.locator('#wish').waitFor({state:'detached'})
    const wait=ms=>p.waitForTimeout(ms)
    const tap=(x,y)=>mobile?p.touchscreen.tap(x,y):p.mouse.click(x,y)
    const hit=sel=>mobile?p.locator(sel).tap():p.locator(sel).click()
    const field=p.locator('textarea')
    const shot=name=>p.screenshot({path:folder+'/'+width+'-'+name+'.png',scale:'css'})
    const ready=async()=>{
      await hit('#begin')
      await p.locator('#night[aria-label*=左右拖动]').waitFor()
      await wait(150)
    }
    const drag=async()=>{
      if(mobile){
        for(const [type,px] of [['touchStart',x],['touchMove',width*.25],['touchEnd',0]]) {
          await session.send('Input.dispatchTouchEvent',{type,touchPoints:px?[{x:px,y}]:[]})
        }
      }else{
        await p.mouse.move(x,y)
        await p.mouse.down()
        await p.mouse.move(width*.25,y,{steps:5})
        await p.mouse.up()
      }
      await p.locator('#night[data-turn=left]').waitFor()
      assert.equal(await p.locator('#wish').count(),0)
    }
    const clear=async()=>{
      assert.equal(await field.inputValue(),'')
      assert.equal(p.url(),url)
      assert.equal(await p.title(),'Merry Christmas')
      assert(await p.evaluate(()=>!localStorage.length&&!sessionStorage.length&&!document.cookie))
    }
    const keyboard=async h=>{
      // Simulate a keyboard's visual viewport, leaving the layout viewport untouched.
      await p.evaluate(h=>{
        if(h)Object.defineProperty(visualViewport,'height',{configurable:true,value:h})
        else delete visualViewport.height
        visualViewport.dispatchEvent(new Event('resize'))
      },h)
      await wait(120)
      assert.equal(await p.locator('#night').evaluate(c=>c.clientHeight),height)
      for (const selector of ['textarea','#send','#skip']) {
        const b=await p.locator(selector).boundingBox()
        assert(b.y>=0 && b.y+b.height<=(h||height)+1,selector+' obscured')
      }
    }
    await p.goto(url)
    await ready()
    await p.emulateMedia({reducedMotion:'no-preference'})
    await drag()
    await wait(200)
    await tap(x,y)
    await state('GIFT_APPROACH')
    await tap(x,y)
    await state('GIFT_OPENING')
    if(v3){
      const start=Date.now()
      const capture=async(ms,name)=>{
        await wait(Math.max(0,start+ms-Date.now()))
        await shot(name)
      }
      await capture(0,'overhead')
      await capture(580,'loops')
      if(v4) await capture(895,'unfold')
      await capture(1230,'ribbons')
      await capture(1760,'hinge')
      await capture(2420,'light')
    } else if(v2 && [390,1366,844].includes(width)){
      await wait(420)
      await shot('loops')
      await wait(580)
      await shot('ribbons')
      await wait(960)
    } else await wait(2160)
    await shot('unwrapped')
    await state('WISH_INPUT')
    await wait(830)
    await shot('paper')
    assert.equal(await p.locator('#wish').count(),1)
    const paper=await p.locator('.letter').boundingBox()
    assert(paper.x>=0 && paper.y>=0 && paper.x+paper.width<=width+1 && paper.y+paper.height<=height)
    if(v2) assert(await p.evaluate(()=>{
      const card=document.querySelector('.letter')
      return getComputedStyle(card,'::before').borderTopWidth==='0px' &&
        getComputedStyle(card).borderTopWidth==='1px' &&
        [...document.fonts].some(font=>font.family.includes('Cormorant') && font.status==='loaded')
    }))
    await field.fill('  \n  ')
    await hit('#send')
    assert.equal(await field.getAttribute('aria-invalid'),'true')
    await state('WISH_INPUT')
    if(mobile) {
      await keyboard(height<500?200:Math.round(height*.52))
      if(width===390 || width===844) await shot('keyboard')
      await keyboard(0)
    }
    const sample=v2?({390:samples[0],375:samples[1],393:samples[2],844:samples[2],
      430:samples.join('\n')+'\n'+samples.join('\n'),1366:samples[2],1440:samples[0],1920:samples[1]})[width]:
      'Snow over the hills\n平安喜乐'
    await field.fill(sample)
    if(v2) await shot('written')
    await hit('#send')
    await state('WISH_SENDING')
    await p.evaluate(()=>document.querySelector('#send').click())
    await wait(720)
    if(width===390 || width===1366) await shot('stardust')
    if(v2) {
      await state('WISH_ECHO')
      await wait(610)
      const echo=p.locator('.echo')
      assert(await echo.evaluate((node,s)=>node.textContent===s,sample))
      assert(await echo.evaluate(node=>{
        const rect=node.getBoundingClientRect()
        return rect.top>0 && rect.bottom<innerHeight && rect.left>=0 && rect.right<=innerWidth &&
          node.scrollWidth<=node.clientWidth+1 && Number(getComputedStyle(node).opacity)>.97
      }))
      await clear()
      await shot('wish')
      await wait(1370)
      await state('WISH_ECHO')
    }
    await state('FINAL_GREETING')
    if(v2) assert(await p.locator('.echo').evaluate(node=>node.hidden && !node.textContent))
    await clear()
    await wait(2940)
    await shot('greeting')
    assert.equal(await p.locator('h2').innerText(),'May your dreams come true.')
    assert.equal(await p.locator('.blessing .sub').innerText(),'With love, this Christmas.')
    assert(await p.locator('h2').evaluate(h=>h.scrollWidth<=innerWidth))
    await hit('#return')
    await idle()
    await drag()
    await tap(width*.5,height*.6)
    await p.locator('#night[data-effect=dust]').waitFor()
    await p.locator('#night[data-effect=idle]').waitFor()
    await tap(30,45)
    await p.locator('#night[data-effect=meteor]').waitFor()
    await p.emulateMedia({reducedMotion:'reduce'})
    await wait(100)
    await tap(x,y)
    await state('WISH_INPUT')
    await clear()
    await hit('#skip')
    await state('FINAL_GREETING')
    await p.locator('h2').waitFor()
    assert.equal(await p.locator('h2').innerText(),'Have a nice day.')
    assert(await p.locator('.blessing .sub').isHidden())
    assert(await p.locator('.echo').isHidden())
    await clear()
    await hit('#return')
    await idle()
    await tap(x,y)
    await state('WISH_INPUT')
    await field.fill('Draft')
    await hit('#return')
    await idle()
    await tap(x,y)
    await state('WISH_INPUT')
    await clear()
    await field.fill('Draft')
    await p.reload()
    await ready()
    await tap(x,y)
    await state('WISH_INPUT')
    await clear()
    assert.deepEqual(errors,[])
    console.log(width,height,'PASS open/empty/multiline/send/skip/return/drag/dust/meteor/reload/privacy',mobile?'simulated viewport':'mouse')
  }finally{await p.close()}
}
try{
  const widths=process.argv.slice(2).filter(a=>!['--v2','--v3','--v4'].includes(a))
  for (const size of sizes) if(!widths.length||widths.includes(String(size[0]))) await test(...size)
}finally{await browser.close()}
