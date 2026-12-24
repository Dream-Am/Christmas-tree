import {randomSource} from './fir.js'

const clamp = x=>Math.max(0,Math.min(1,x))
const smooth = x=>clamp(x)**2*(3-2*clamp(x))

// Measure actual wrapped glyphs, including the textarea's scroll offset.
// Only point coordinates survive the synchronous sampling pass.
function letters(field,rand,limit) {
  const rect = field.getBoundingClientRect()
  const {clientWidth,clientHeight,clientLeft,clientTop}=field
  const left=rect.left+clientLeft, top=rect.top+clientTop
  const css = getComputedStyle(field)
  const mirror = document.createElement('div')
  mirror.lang=field.lang
  mirror.setAttribute('aria-hidden','true')
  const run = document.createTextNode(field.value)
  mirror.append(run)
  Object.assign(mirror.style,{position:'fixed',visibility:'hidden',pointerEvents:'none',
    left:left+'px',top:top-field.scrollTop+'px',
    boxSizing:'border-box',width:clientWidth+'px',padding:css.padding,font:css.font,
    fontFamily:css.fontFamily,fontSize:css.fontSize,fontWeight:css.fontWeight,
    lineHeight:css.lineHeight,whiteSpace:css.whiteSpace,overflowWrap:css.overflowWrap,
    wordBreak:css.wordBreak,lineBreak:css.lineBreak,letterSpacing:css.letterSpacing,tabSize:css.tabSize})
  document.body.append(mirror)
  const mask=document.createElement('canvas')
  mask.width=clientWidth
  mask.height=clientHeight
  const ctx=mask.getContext('2d',{willReadFrequently:true})
  ctx.font=css.fontStyle+' '+css.fontWeight+' '+css.fontSize+' '+css.fontFamily
  ctx.textBaseline='alphabetic'
  const range=document.createRange()
  const segmenter=typeof Intl.Segmenter==='function' && new Intl.Segmenter('zh',{granularity:'grapheme'})
  const glyphs=segmenter ? segmenter.segment(field.value) : field.value
  try {
    let index=0
    for(const item of glyphs) {
      const glyph=segmenter ? item.segment : item
      range.setStart(run,index)
      index+=glyph.length
      range.setEnd(run,index)
      if(!glyph.trim() || /\p{Extended_Pictographic}/u.test(glyph)) continue
      const b=range.getBoundingClientRect()
      if(b.bottom<rect.top) continue
      if(b.top>rect.bottom) break
      const metrics=ctx.measureText(glyph)
      const baseline=Number.isFinite(metrics.fontBoundingBoxAscent)
        ? metrics.fontBoundingBoxAscent : b.height*.8
      ctx.fillText(glyph,b.left-left,b.top+baseline-top)
    }
  } finally {
    mirror.remove()
    run.data=''
  }
  const alpha=ctx.getImageData(0,0,mask.width,mask.height).data
  const pixels=[]
  for(let i=3;i<alpha.length;i+=4) if(alpha[i]>65) pixels.push(i>>2)
  mask.width=0
  const stars=[]
  const n=Math.min(limit,Math.ceil(pixels.length*.54))
  for(let i=0;i<n;i++) {
    const p=pixels[Math.floor((i+rand())*pixels.length/n)]
    stars.push({x:left+p%clientWidth, y:top+Math.floor(p/clientWidth),
      delay:rand()*.36, depth:.4+rand()*.6, drift:rand()-.5, phase:rand()*6.28})
  }
  return stars
}

export function wishDust(canvas,economy) {
  const ctx=canvas.getContext('2d')
  // Rasterize the three soft gradients once. The sharp cores still use the
  // exact subpixel positions of the sampled glyphs.
  const halo=glowSprite(32,true)
  const diffuse=glowSprite(256,false)
  const ice=glowSprite(256,true)
  const rand=randomSource(251225)
  const seeds=Array.from({length:66},()=>[rand(),rand(),rand(),rand()])
  let w=0,h=0,stars=[]
  function resize(width,height){
    if(w===width && h===height)return
    w=width; h=height
    const scale=Math.min(devicePixelRatio, economy.value?1:1.65,Math.sqrt(2600000/(w*h)))
    canvas.width=w*scale
    canvas.height=h*scale
    ctx.setTransform(scale,0,0,scale,0,0)
    ctx.globalCompositeOperation='lighter'
  }
  function glowSprite(size,core) {
    const image=document.createElement('canvas')
    image.width=image.height=size
    const context=image.getContext('2d')
    const r=size/2
    const g=context.createRadialGradient(r,r,0,r,r,r)
    g.addColorStop(0,core?'#f5fdff':'#aedfff')
    g.addColorStop(.25,'#6bb2ff85')
    g.addColorStop(1,'#347fff00')
    context.fillStyle=g
    context.fillRect(0,0,size,size)
    return image
  }
  function light(x,y,r,alpha,core=false) {
    if(alpha<.002 || r<=0) return
    ctx.globalAlpha=alpha
    ctx.drawImage(core?ice:diffuse,x-r,y-r,r*2,r*2)
  }
  function dot(x,y,r,a){
    if(a<.008) return
    if(r>1) {
      ctx.globalAlpha=a*.58
      ctx.drawImage(halo,x-5*r,y-5*r,10*r,10*r)
    }
    ctx.globalAlpha=clamp(a)
    ctx.fillStyle='#cdeaff'
    ctx.beginPath()
    ctx.arc(x,y,r,0,Math.PI*2)
    ctx.fill()
  }
  function open(x,y,u,approach,glow,lift,flash,fade) {
    light(x,y,43*u,flash*.17)
    light(x,y-lift*12*u,(50+lift*82)*u,glow*fade*.37)
    ctx.save()
    ctx.translate(x,y)
    ctx.scale(1,.68)
    light(0,0,(39+18*lift)*u,glow*fade*.59,true)
    ctx.restore()
    for(const [a,b,c,d] of seeds) {
      const angle=a*6.28+approach*.85
      const r=(38+110*b)*(1-approach)
      if(approach<1) dot(x+Math.cos(angle)*r*u,y+Math.sin(angle)*r*u,
        .4+c,Math.sin(approach*Math.PI)*(.2+b*.48))
      if(lift<=d*.28) continue
      const t=smooth((lift-d*.28)/.82)
      const reach=(10+14*b+t*(26+33*b))*u
      dot(x+Math.cos(angle+t*.48)*reach,y+Math.sin(angle+t*.48)*reach*.68-t*33*u,
        .58+1.22*c,fade*smooth(t*6)*(.34+.52*c))
    }
  }
  function drift(t,opacity) {
    for(let i=0;i<(economy.value?15:35);i++){
      const [a,b,c,d]=seeds[i]
      dot(w*a+Math.sin(d*6+t*.6)*6,h*((b+1-(t*(.007+.005*c))%1)%1),
        .48+c*.88,opacity*(.25+.2*Math.sin(a*11+t*1.4)))
    }
  }
  function send(t) {
    for (const star of stars) {
      const u=clamp((t-.16-star.delay)/1.97)
      const a=smooth(u*7)*(1-smooth((u-.38)/.62))
      const x=star.x+star.drift*u*112+Math.sin(star.phase+u*5)*19*u
      const y=star.y-Math.min(h*.47,335)*star.depth*u**1.45
      dot(x,y,.55+star.depth*.81,a*(.54+.35*Math.sin(star.phase+u*9)))
    }
  }
  return {resize,open,drift,send,
    capture(field){stars=letters(field,rand,economy.value?175:340)},
    clear(){ctx.clearRect(0,0,w,h)},
    release(){stars=[];canvas.width=canvas.height=w=h=0},
  }
}
