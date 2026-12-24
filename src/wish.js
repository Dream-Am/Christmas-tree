import style from './wish.css?inline'
import { wishDust } from './wishDust.js'

const ease = t => {
  t=Math.max(0,Math.min(t,1))
  return t*t*(3-2*t)
}

// Rasterize only the smooth colour washes. Keeping these small avoids a cold
// gradient paint in the middle of the button and letter opacity transitions.
function cacheGradients() {
  const tile=document.createElement('canvas')
  const ctx=tile.getContext('2d',{willReadFrequently:true})
  function wash(name,w,h,angle,stops) {
    tile.width=w
    tile.height=h
    const x=Math.sin(angle*Math.PI/180), y=-Math.cos(angle*Math.PI/180)
    const span=(w*Math.abs(x)+h*Math.abs(y))/2
    const g=ctx.createLinearGradient(w/2-x*span,h/2-y*span,w/2+x*span,h/2+y*span)
    for(const [at,color] of stops) g.addColorStop(at,color)
    ctx.fillStyle=g
    ctx.fillRect(0,0,w,h)
    if(name==='paper') {
      ctx.translate(w/2,0)
      ctx.scale(w/2,h)
      const glow=ctx.createRadialGradient(0,0,0,0,0,.55*Math.SQRT2)
      glow.addColorStop(0,'#5084c444')
      glow.addColorStop(1,'#5084c400')
      ctx.fillStyle=glow
      ctx.fillRect(-1,0,2,1)
    }
    document.documentElement.style.setProperty('--wash-'+name,'url('+tile.toDataURL()+')')
  }
  wash('begin',160,32,175,[[0,'#6fa7eb39'],[.49,'#14356d38'],[1,'#538fe932']])
  wash('paper',128,148,158,[[0,'#17345ae6'],[.55,'#0a1c39e3'],[1,'#112b50e6']])
  wash('send',144,24,172,[[0,'#76b7fc63'],[.58,'#437fd040'],[1,'#669df557']])
  wash('line',96,1,90,[[0,'#a4d4ff00'],[1,'#a4d4ff90']])
}

export function createWish(canvas,gift,reduced,economy) {
  cacheGradients()
  const css=document.createElement('style')
  css.textContent=style
  document.head.append(css)
  const root=document.querySelector('#wish-template').content.firstElementChild.cloneNode(true)
  const find=s=>root.querySelector(s)
  const paper=find('.letter'),field=find('textarea'),back=find('#return')
  const echo=find('.echo')
  let pages=1, page=0
  const message=find('.blessing'),title=find('h2'),sub=message.querySelector('.sub')
  const wishTitle=title.textContent
  const dust=wishDust(find('.sparks'),economy)
  const viewport=window.visualViewport
  let state='NORMAL',t=0,focus=0,age=0,leaving=0,fromMessage=false
  let width,height,locked=false

  function set(next) {
    state=root.dataset.state=next
    t=0
    paper.inert=state!=='WISH_INPUT'
    back.disabled=state!=='WISH_INPUT' && state!=='FINAL_GREETING'
  }
  function fit() {
    if(state==='NORMAL' || locked) return
    const h=viewport?.height || innerHeight
    root.style.setProperty('--viewH',h+'px')
    root.style.setProperty('--viewY',(viewport?.offsetTop || 0)+'px')
    root.classList.toggle('compact',h<580)
    root.classList.toggle('tiny',h<300)
    if(state==='WISH_ECHO') fitEcho(h)
  }
  viewport?.addEventListener('resize',fit)
  viewport?.addEventListener('scroll',fit)
  function layout(w,h,top,starY) {
    if(w!==width) canvas.style.height=''
    width=w; height=h
    root.style.setProperty('--message',top+(starY-top)*.45+'px')
    if (state!=='NORMAL') {
      if(state!=='FINAL_GREETING') dust.resize(w,h)
      fit()
    }
  }
  function resetInput() {
    field.value=''
    echo.textContent=''
    echo.hidden=true
    field.removeAttribute('aria-invalid')
  }
  // Use actual browser line breaks and CJK fallback metrics. Only unusually
  // long wishes need multiple screens, each containing whole lines.
  function fitEcho(h) {
    const maxHeight=Math.max(56,Math.floor(h*.44))
    echo.style.maxHeight='none'
    echo.style.paddingBottom='0'
    let size=Math.round(Math.min(35,Math.max(22,width*.059),Math.max(20,h*.055)))
    let line
    for(;size>=16;size--) {
      line=Math.round(size*1.62)
      echo.style.fontSize=size+'px'
      echo.style.lineHeight=line+'px'
      if(echo.scrollHeight<=maxHeight && echo.scrollWidth<=echo.clientWidth) break
    }
    const rows=Math.max(1,Math.floor(maxHeight/line))
    const pageHeight=rows*line
    pages=Math.max(1,Math.ceil(echo.scrollHeight/pageHeight))
    // Allow the last page to scroll to its own first line without repeating earlier rows.
    if(pages>1) echo.style.paddingBottom=(pages*pageHeight-echo.scrollHeight)+'px'
    page=Math.min(page,pages-1)
    echo.style.maxHeight=pageHeight+'px'
    echo.scrollTop=page*pageHeight
  }
  function recall() {
    locked=false
    canvas.style.height=''
    dust.release()
    echo.textContent=field.value
    field.value=''
    page=0
    echo.hidden=false
    echo.style.opacity='0'
    set('WISH_ECHO')
    fit()
  }
  function finish() {
    resetInput()
    dust.release()
    root.remove()
    root.classList.remove('finished')
    root.style.opacity=''
    root.setAttribute('aria-label','Make a Wish')
    message.hidden=true
    canvas.style.height=''
    locked=false
    focus=0
    gift.pose(0,0,0,0,1)
    set('NORMAL')
  }
  function start() {
    if(state!=='NORMAL') return
    title.textContent=wishTitle
    sub.style.visibility=''
    document.querySelector('#hint')?.remove()
    resetInput()
    age=0
    document.body.append(root)
    root.style.opacity='1'
    find('.sheet').scrollTop=0
    paper.style.opacity=back.style.opacity='0'
    set('GIFT_APPROACH')
    dust.resize(width,height)
    fit()
  }
  function showInput() {
    set('WISH_INPUT')
    paper.style.transform='none'
    root.style.opacity='1'
    fit()
  }
  function greet(kind='wish') {
    title.textContent=kind==='skip'?'Have a nice day.':wishTitle
    // Keep the main line on the same baseline in both endings.
    sub.style.visibility=kind==='skip'?'hidden':''
    locked=false
    canvas.style.height=''
    dust.release()
    resetInput()
    set('FINAL_GREETING')
    fit()
  }
  function send() {
    if (state!=='WISH_INPUT') return
    if (!field.value.trim()) {
      field.setAttribute('aria-invalid','true')
      field.focus({preventScroll:true})
      return
    }
    locked=true
    if(!reduced.matches) dust.capture(field)
    field.blur()
    set('WISH_SENDING')
  }
  function leave() {
    if(state!=='WISH_INPUT' && state!=='FINAL_GREETING') return
    fromMessage=state==='FINAL_GREETING'
    leaving=focus
    locked=true
    field.blur()
    set('RETURNING')
  }
  // Some embedded browsers shrink the CSS layout viewport as well as visualViewport.
  field.addEventListener('focus',()=>{canvas.style.height=height+'px'})
  field.addEventListener('input',()=>field.removeAttribute('aria-invalid'))
  find('#send').addEventListener('click',send)
  find('#skip').addEventListener('click',()=>{
    if(state!=='WISH_INPUT') return
    field.blur()
    greet('skip')
  })
  back.addEventListener('click',leave)
  // Keep keyboard geometry stable until the glyph positions have been sampled.
  root.addEventListener('pointerdown',e=>{
    if(document.activeElement===field && e.target.closest('button')) e.preventDefault()
  })
  window.addEventListener('pagehide',()=>{ if(state!=='NORMAL') finish() })

  function update(dt) {
    if(state==='NORMAL') return
    t+=dt
    age+=dt
    if(state!=='FINAL_GREETING') dust.clear()
    const still=reduced.matches
    if(state==='GIFT_APPROACH' || state==='GIFT_OPENING') {
      // One clock from the tap, including the frame that crosses a phase boundary.
      if(state==='GIFT_APPROACH' && age>=1.2) set('GIFT_OPENING')
      const p=ease(age/1.2)
      const loose=Math.max(0,Math.min(1,(age-1.16)/1.32))
      const flash=Math.sin(Math.PI*ease(loose/.49))
      const open=ease((age-2.5)/.94)
      const fade=1-ease((age-3.82)/.62)
      focus=p
      gift.pose(p,loose,open,flash,fade)
      if(!still) {
        const [x,y,u]=gift.projection(width,height)
        dust.open(x,y,u,p,ease((age-2.89)/.94),ease((age-3.11)/1.32),flash,fade)
        if (age>3.94) paper.style.opacity=.32*ease((age-3.94)/.5)
      }
      if(age>=4.44 || still) showInput()
    }
    if(state==='WISH_INPUT') {
      focus=1
      gift.group.visible=false
      const f=still?1:ease(t/.82)
      paper.style.opacity=.32+.68*f
      back.style.opacity=f
      if(!still) dust.drift(age,.6)
    }
    if(state==='WISH_SENDING') {
      gift.group.visible=false
      const fade=1-ease((t-.14)/.72)
      paper.style.opacity=back.style.opacity=fade
      if(!still) dust.send(t)
      if(t>=2.48 || still) recall()
    }
    if(state==='WISH_ECHO') {
      gift.group.visible=false
      const u=still?1:ease(t/.38)*(1-ease((t-2.58)/.46))
      echo.style.opacity=u
      if(t>=(still?2.2:3.04)) {
        if(page+1<pages) {
          echo.scrollTop=++page*echo.clientHeight
          t=0
        } else greet()
      }
    }
    if(state==='FINAL_GREETING') {
      gift.group.visible=false
      const f=still?1:ease(t/.46)
      focus=still?0:1-ease((t-.74)/2.12)
      if (f<1) {
        paper.style.opacity=Math.min(Number(paper.style.opacity),1-f)
        back.style.opacity=0
      } else {
        if(message.hidden) {
          root.classList.add('finished')
          root.setAttribute('aria-label',title.textContent)
          message.hidden=false
          find('.sheet').scrollTop=0
        }
        title.style.opacity=still?1:ease((t-.46)/1.18)
        sub.style.opacity=still?1:ease((t-1.12)/1.25)
        back.style.opacity=still?1:ease((t-1.9)/.9)
      }
    }
    if(state==='RETURNING') {
      const p=still?1:ease(t/(fromMessage?.72:1.1))
      root.style.opacity=1-p
      focus=leaving*(1-p)
      gift.pose(0,0,0,0,p)
      if(p===1) finish()
    }
  }
  return {start,layout,update,
    get active(){return state!=='NORMAL'},
    get focus(){return focus},
    get settling(){return state!=='NORMAL' && (t===0 || (state!=='WISH_INPUT' && state!=='FINAL_GREETING'))},
  }
}
