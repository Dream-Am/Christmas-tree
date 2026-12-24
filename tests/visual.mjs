import { chromium } from 'playwright'
import { copyFile, mkdir, mkdtemp, rmdir, unlink } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

const offline = process.argv.includes('--offline')
const viewport = process.argv.slice(2).find(arg => arg !== '--offline')
const channel = process.env.BROWSER_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined)
const browser = await chromium.launch({ channel })
console.log('Browser', browser.version())
await mkdir('screenshots', { recursive: true })
const folder = offline && await mkdtemp('screenshots/isolated-')
const file = folder + '/index.html'
const url = offline ? pathToFileURL(file).href : process.env.TEST_URL || 'http://127.0.0.1:5173/'
try {
  if (offline) await copyFile('Christmas_Tree.html', file)
  for (const [name, width, height, dpr] of [
    ['desktop', 1264, 810, 1],
    ['mobile', 390, 844, 3],
    ['wide', 1920, 1080, 1],
  ]) {
    if (viewport && name !== viewport) continue
    const page = await browser.newPage({
      viewport: { width, height }, deviceScaleFactor: dpr, isMobile: dpr > 1, hasTouch: dpr > 1,
    })
    const errors = []
    if (offline) {
      await page.context().setOffline(true)
      page.on('request', req => {
        if (req.url() !== url) errors.push('External dependency: ' + req.url())
      })
    }
    page.on('pageerror', e => errors.push(e.message))
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
    // One large POINTS draw per rendered frame. Count it independently of display refresh.
    await page.addInitScript(() => {
      window.treeFrames = 0
      window.snowCount = 0
      const proto = WebGL2RenderingContext.prototype
      const original = proto.drawArrays
      proto.drawArrays = function (mode, first, count) {
        if (mode === this.POINTS && count > 10000) window.treeFrames++
        if (mode === this.POINTS && count >= 100 && count <= 1100) window.snowCount = count
        return original.call(this, mode, first, count)
      }
    })
    await page.goto(url, { waitUntil: 'networkidle' })
    assert.deepEqual(errors, [])
    const button = page.getByRole('button', { name: 'Merry Christmas' })
    const message = page.locator('#greeting')
    assert(await message.isHidden())
    const tree = page.locator('canvas[aria-label*="左右拖动"]')
    assert(await button.isVisible())
    assert.equal(await tree.count(), 0)
    const bounds = await button.boundingBox()
    assert(bounds.x >= 0 && bounds.x + bounds.width <= width)
    const stage = (step) => page.screenshot({
      path: 'screenshots/' + name + '-' + step + '.png', scale: 'css',
    })
    const opening = await stage('opening')
    if (dpr > 1) await button.tap()
    else if (name === 'wide') await button.press('Enter')
    else await button.click()
    await page.waitForTimeout(1400)
    assert.equal(await button.count(), 0)
    const first = await page.evaluate(() => [performance.now(), window.treeFrames])
    await page.waitForTimeout(2300)
    const middle = await stage('gather')
    assert(!opening.equals(middle))
    assert.equal(await tree.count(), 0)
    await page.waitForTimeout(1900)
    const forming = await stage('branches')
    assert(await message.isHidden())
    assert(!middle.equals(forming))
    const flightFps = await page.evaluate(([t,n]) =>
      Math.round(1000*(window.treeFrames-n)/(performance.now()-t)), first)
    console.log(name, 'gathering draws/s', flightFps)
    await tree.waitFor({ timeout: 12000 })
    const assertTreeOnly = async (hintVisible=false) => {
      assert.equal(await message.count(), 0)
      assert.equal(await page.locator('canvas').count(), 1)
      assert.equal(await page.locator('body').innerText(), hintVisible?'Touch the stars, feel the magic.':'')
    }
    await assertTreeOnly(true)
    await page.waitForTimeout(2800)
    await assertTreeOnly(true)
    await stage('hint')
    await page.locator('#hint').waitFor({state:'detached',timeout:3500})
    await assertTreeOnly()
    assert(!forming.equals(await stage('card')))
    const fps = await page.evaluate(async () => {
      const canvas = document.querySelector('canvas')
      const gl = canvas?.getContext('webgl2')
      if (!gl || gl.isContextLost()) throw new Error('WebGL 2 unavailable')
      if (canvas.clientWidth !== innerWidth || canvas.clientHeight !== innerHeight) throw new Error('Viewport mismatch')
      const start = performance.now()
      const frames = window.treeFrames
      await new Promise(resolve => setTimeout(resolve, 1000))
      return Math.round((window.treeFrames - frames) * 1000 / (performance.now() - start))
    })
    assert(fps > 0, "No tree draw calls")
    const snowCount = await page.evaluate(() => window.snowCount)
    assert(snowCount >= Math.min(1100, width * height / 4000), 'Missing or sparse snow')
    const shot = await page.screenshot({ path: 'screenshots/' + name + '.png' })
    await page.waitForTimeout(250)
    assert(!shot.equals(await page.screenshot()), 'Animation is frozen')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.waitForTimeout(800)
    const paused = await page.screenshot()
    await page.waitForTimeout(100)
    assert(paused.equals(await page.screenshot()), 'Motion continues after pause')
    await page.mouse.move(width / 2, height / 2)
    await page.mouse.down()
    await page.mouse.move(width * 0.73, height / 2, { steps: 5 })
    await page.mouse.up()
    await page.waitForTimeout(400)
    const turned = await page.screenshot({ path: 'screenshots/' + name + '-turned.png' })
    assert(!paused.equals(turned), 'The scene did not change')
    await assertTreeOnly()
    if (dpr > 1) {
      const session = await page.context().newCDPSession(page)
      for (const [type, x] of [['touchStart', 200], ['touchMove', 105], ['touchEnd', 0]]) {
        await session.send('Input.dispatchTouchEvent', {
          type, touchPoints: x ? [{ x, y: 400 }] : [],
        })
      }
      await page.waitForTimeout(200)
      assert(!turned.equals(await page.screenshot()), 'Touch rotation failed')
    }
    // The reduced-motion preference must work from first load as well.
    await page.reload({ waitUntil: 'networkidle' })
    const still = await page.screenshot()
    await page.waitForTimeout(180)
    assert(still.equals(await page.screenshot()))
    await button.click()
    await tree.waitFor({ timeout: 1200 })
    await assertTreeOnly(true)
    assert.equal(await button.count(), 0)
    assert(!still.equals(await page.screenshot()))
    assert.deepEqual(errors, [])
    console.log(name, width, height, 'tree draws/s (sample)', fps, 'snow', snowCount, 'OK')
    await page.close()
  }
} finally {
  await browser.close()
  if (offline) {
    await unlink(file)
    await rmdir(folder)
  }
}
