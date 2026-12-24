import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Points, ShaderMaterial, Vector3 } from 'three'
import { randomSource } from './fir.js'
import { flightPath } from './meteor.js'

// Screen coordinates are measured in projected tree heights, positive Y up.
// Reuse one dynamic point buffer for all transient lights.
function lightPool(scene, material) {
  const geometry = new BufferGeometry()
  // Even with overlapping effects: 520 trail samples + 60 flecks,
  // 184 special + 87 normal meteor points and at most 189 rain lights.
  const capacity = 1088
  const data = new BufferAttribute(new Float32Array(capacity*3), 3).setUsage(DynamicDrawUsage)
  const glow = new BufferAttribute(new Float32Array(capacity*2), 2).setUsage(DynamicDrawUsage)
  geometry.setAttribute('position', data)
  geometry.setAttribute('glow', glow)
  const points = new Points(geometry, new ShaderMaterial({
    ...material,
    vertexShader: `
      uniform vec2 frame;
      uniform float offsetY, pixelRatio;
      attribute vec2 glow;
      varying vec2 light;
      void main(){
        gl_Position = vec4(2.0*(position.xy-vec2(0.,offsetY))/frame,0.,1.);
        gl_PointSize = position.z*pixelRatio;
        light = glow;
      }`,
    fragmentShader: `
      varying vec2 light;
      void main(){
        vec2 p = abs(gl_PointCoord - 0.5);
        float r2 = dot(p,p);
        if(light.y<0.){
          float edge=(sqrt(r2)-.36)*38.;
          gl_FragColor=vec4(vec3(.32,.64,1.)*light.x*exp(-edge*edge),1.);
          return;
        }
        float halo = 0.29*exp(-18.*r2);
        float rays = exp(-82.*min(p.x,p.y)-7.*max(p.x,p.y));
        vec3 rgb = vec3(.78,.92,1.)*exp(-180.*r2) +
          vec3(.32,.61,1.)*(halo+light.y*rays);
        gl_FragColor = vec4(rgb*light.x,1.);
      }`,
  }))
  points.frustumCulled = false
  points.visible = false
  points.renderOrder = 2
  scene.add(points)
  let count = 0
  return {
    put(x,y,size,brightness,rays=0) {
      if (brightness < 0.004 || count >= data.count) return
      data.setXYZ(count,x,y,size)
      glow.setXY(count,brightness,rays)
      count++
    },
    flush() {
      points.visible = count > 0
      if (count) {
        data.needsUpdate = glow.needsUpdate = true
        geometry.setDrawRange(0,count)
      }
      count = 0
    }
  }
}

// Test a narrow cone about the camera ray against the front branches.
// Project directly from the immutable positions to avoid sorting thousands of hits.
function onBranch(tree, positions, camera, x, y, tolerance) {
  if (Math.hypot(x,y-0.5) < 0.046) return true
  if (Math.abs(x)>0.49 || Math.abs(y)>0.55) return false
  const c = Math.cos(tree.rotation.y), s = Math.sin(tree.rotation.y)
  const d = camera.position.z
  for (let i=0; i<positions.length; i+=3) {
    const z = c*positions[i+2]-s*positions[i]
    if (z < -0.01) continue
    const ratio = d/(d-z)
    const dy = (positions[i+1]-camera.position.y)*ratio+camera.position.y-y
    if (Math.abs(dy)>tolerance) continue
    const dx = (c*positions[i]+s*positions[i+2])*ratio-x
    if (dx*dx+dy*dy <= tolerance*tolerance) return true
  }
  return false
}

const tau = Math.PI*2
const clamp = x => Math.min(1,Math.max(0,x))
const smooth = x => clamp(x)**2*(3-2*clamp(x))

export function createMagic(canvas, scene, camera, tree, fir, material, duration, reduced, onGift, wish) {
  const { frame, time, ceremony, economy, compact } = material.uniforms
  const ripple = new Vector3(0,0,-1)
  material.uniforms.ripple = { value:ripple }
  const blessing = material.uniforms.blessing = { value:0 }
  const pool = lightPool(scene,material)
  const random = randomSource(1224)
  const seeds = Float32Array.from({length:512},random)
  let press = null, start = 0, effect = 'idle'
  let rainStart = null, rainPhase = 0, rainCooldown = 0
  let px = 0, py = 0, phase = 0
  let path
  const taps = new Float64Array(4)
  let tapCount=0, nextStar=0, starPath=null, starStart=0
  let orbit=0
  let lastTurn = -1, spin = 0, direction = 1
  const state = { target:1.8, update, reset, get pressed(){ return !!press } }

  function setEffect(name) {
    effect = name
    if (rainStart === null && !starPath) canvas.dataset.effect = name
    start = time.value
    ripple.z = -1
  }
  function reset() {
    press = null
    spin = 0
    orbit = 0
    tapCount = 0
    starPath = null
    delete canvas.dataset.turn
    lastTurn = -1
    rainStart = null
    blessing.value = 0
    setEffect('idle')
    pool.flush()
  }
  function summon(x,y) {
    const now=performance.now()
    if(now<nextStar) return false
    while(tapCount && now-taps[0]>3000) {
      taps.copyWithin(0,1,tapCount)
      tapCount--
    }
    taps[tapCount++]=now
    if(tapCount<4) return false
    tapCount=0
    nextStar=now+8000
    starStart=time.value
    starPath=flightPath(x,y,frame.value,camera.position.y,random)
    canvas.dataset.effect='special'
    return true
  }
  function tap(x,y,touch) {
    if (rainStart !== null || reduced.matches) return
    const height = canvas.clientHeight/frame.value.y
    const tx = (x-canvas.clientWidth/2)/height
    const ty = (canvas.clientHeight/2-y)/height+camera.position.y
    const branch=onBranch(tree,fir.attributes.position.array,camera,tx,ty,Math.max(.025,(touch?11:6)/height))
    // Count valid taps even during a flight, without moving the active effect.
    if (!branch && summon(tx,ty)) return
    if (effect!=='idle') return
    px=tx
    py=ty
    phase = random()*tau
    if (branch) {
      setEffect('dust')
    } else {
      path = flightPath(px,py,frame.value,camera.position.y,random)
      setEffect('meteor')
    }
  }

  function wishingStar(t) {
    const {sx,sy,dx,dy}=starPath
    const steps=economy.value?66:compact.value>.7?92:126
    const dustCount=economy.value?22:compact.value>.7?36:52
    const head=smooth(t/1.17)
    const power=smooth(t/.13)*(1-smooth((t-1.03)/.34))
    const x=sx+dx*head, y=sy+dy*head
    pool.put(x,y,88,.40*power)
    pool.put(x,y,53,1.06*power,1.35)
    pool.put(x,y,21,1.48*power)
    for(let i=1;i<=steps;i++){
      const u=i/steps, age=t-.72*u
      if(age<=0) break
      const f=smooth(age/1.17)
      const fade=smooth(age/.14)*(1-smooth((age-.98)/.27))*(1-u)**1.5
      pool.put(sx+dx*f,sy+dy*f,4+8*(1-u),.43*fade)
    }
    for(let i=0;i<dustCount;i++){
      const birth=.08+seeds[i]*.99, age=(t-birth)/.88
      if(age<=0 || age>=1) continue
      const f=smooth(birth/1.17), a=seeds[60+i]*tau
      const drift=(.008+.047*seeds[120+i])*age
      const pulse=.65+.35*Math.sin(18*t+a)
      const light=smooth(age/.13)*(1-smooth(age))*pulse
      pool.put(sx+dx*f+drift*Math.cos(a),sy+dy*f+drift*Math.sin(a)-age*.017,
        4+8*seeds[180+i],light,i%5===0?.78:0)
    }
    const u=clamp((t-1.04)/1.06)
    const glow=smooth(u/.18)*(1-smooth(u))
    pool.put(sx+dx,sy+dy,118+90*u,.35*glow)
    pool.put(sx+dx,sy+dy,26+136*(1-(1-u)**2),.19*glow,-1)
  }

  function meteor(t) {
    pool.put(px,py,22,smooth(t/.1)*(1-smooth((t-.12)/.33)),1.4)
    if (t<.16) return
    const steps = economy.value ? 48 : 84
    const {sx,sy,dx,dy} = path
    const fade = 1-smooth((t-1.03)/.37)
    for (let j=0;j<=steps;j++) {
      const u = j/steps
      const age = t-.16-.31*u
      if (age<=0) break
      const f = smooth(age/1.05)
      const a = fade*smooth(age/.18)*(1-u)**2
      const x = sx+dx*f, y = sy+dy*f
      if (!j) {
        pool.put(x,y,32,a*.54,1.0)
        pool.put(x,y,12,a,0)
      } else {
        pool.put(x,y,3+5*(1-u),a*.34)
      }
    }
  }

  function move(e) {
    if (press?.id !== e.pointerId) return
    const dx = e.clientX-press.x, dy = e.clientY-press.y
    if (!press.drag && Math.hypot(dx,dy) > (press.touch?9:5)) press.drag = true
    if (press.drag) {
      const target = press.angle+dx*5/Math.min(canvas.clientWidth,canvas.clientHeight)
      if (target !== state.target) lastTurn = time.value
      state.target = target
    }
  }
  canvas.addEventListener('pointerdown', e => {
    if (ceremony.value < duration || wish.active || e.button!==0) return
    if (!e.isPrimary) { press = null; return }
    canvas.setPointerCapture(e.pointerId)
    press = {id:e.pointerId,x:e.clientX,y:e.clientY,angle:state.target,touch:e.pointerType==='touch',
      since:performance.now(),drag:false,held:false,decoration:onGift(e.clientX,e.clientY)}
  })
  canvas.addEventListener('pointermove',move)
  canvas.addEventListener('pointerup',e => {
    if (press?.id !== e.pointerId) return
    move(e)
    hold()
    if (!press.drag && !press.held) {
      if (!press.decoration) tap(press.x,press.y,press.touch)
      else if (onGift(e.clientX,e.clientY) && performance.now()-press.since < 880) {
        reset()
        wish.start()
      }
    }
    press = null
  })
  for (const name of ['pointercancel','lostpointercapture']) {
    canvas.addEventListener(name,e => { if (press?.id === e.pointerId) press = null })
  }
  window.addEventListener('blur',reset)
  canvas.addEventListener('contextmenu',e => {
    if (press || e.pointerType==='touch') e.preventDefault()
  })

  function hold() {
    if (!press || press.drag || press.held || press.decoration || performance.now()-press.since < 880) return
    press.held = true
    if (reduced.matches || rainStart !== null || time.value<rainCooldown) return
    // A preceding tap can still be fading. Keep its clock, phase and ripple intact.
    rainStart = time.value
    rainCooldown = time.value+3.45
    rainPhase = random()*tau
    canvas.dataset.effect = 'rain'
  }

  function rain(t) {
    blessing.value = smooth(t/.34)*(1-smooth((t-.34)/1.9))
    const {x:w,y:h} = frame.value
    const count = economy.value ? 23 : compact.value>.7 ? 30 : 49
    const fade = 1-smooth((t-2.08)/.72)
    for(let i=0;i<count;i++) {
      const age = t-.17-seeds[i]*1.25
      if (age<=0) continue
      const u = age*(.29+seeds[70+i]*.17)
      const x = ((seeds[i+140]+rainPhase)%1-.5)*w+.04*Math.sin(rainPhase+i+age)
      const y = camera.position.y+h*(.50-u)
      const edge = Math.abs(x)-.42*(.5-y)
      const mask = smooth(Math.max(edge,Math.abs(y)-.51)/.1)
      const a = fade*smooth(age*5)*(0.06+.94*mask)*(.86+.31*Math.sin(i+age*7))
      const size = 16+12*seeds[210+i]
      pool.put(x,y,size,a,1.55)
      if (i%3===0) {
        for(let j=1;j<=7;j++) pool.put(x-j*.0007*Math.cos(rainPhase+i+age),y+j*.004,7-j*.46,a*.58*(1-j/8))
      }
    }
    for(let i=0;i<14;i++){
      const y = .45-seeds[i+300]*.92
      const x = ((.5-y)*.39+.055+.044*seeds[i+350])*(i%2?1:-1)
      pool.put(x,y+.023*t,20,blessing.value*(.54+.42*Math.sin(i+5*t)),1.45)
    }
  }

  function dust(t) {
    ripple.set(px,py,t)
    const fade = smooth(t*12)*(1-smooth((t-.24)/.76))
    const count = economy.value ? 18 : compact.value>.7 ? 26 : 34
    for(let i=0;i<count;i++){
      const a = phase+i*2.4+seeds[i]*0.44+t*.24
      const r = (.047+.11*seeds[i+40])*(1-(1-t)**3)
      const light = fade*(.7+.3*Math.sin(phase+14*t+i))
      pool.put(px+Math.cos(a)*r,py+Math.sin(a)*r+.047*t*t,8+seeds[i+80]*10,light,i%6===0?1:0)
    }
  }
  function rotation(dt,velocity) {
    if (reduced.matches) return
    const speed = time.value-lastTurn < .28 ? Math.abs(velocity) : 0
    if (speed>.12) direction = Math.sign(velocity)
    spin = Math.max(spin*Math.exp(-4.2*dt),clamp((speed-.06)/6)**.68)
    if (spin<.014) {
      if (canvas.dataset.turn) delete canvas.dataset.turn
      return
    }
    const sign = direction>0?'right':'left'
    if (canvas.dataset.turn!==sign) canvas.dataset.turn = sign
    const mobile=compact.value>.7
    const steps = economy.value ? 13 : mobile?20:25
    const count = economy.value ? 10 : mobile?15:20
    const density=3+(count-3)*spin
    const coast=clamp((time.value-lastTurn-.15)/.85)
    orbit+=direction*spin*dt*2.2
    for (let i=0;i<count;i++) {
      const intensity=spin*smooth(density-i)
      if(intensity<.004) break
      const level = .19+.76*((i*.618)%1)
      const radius = .405*level+.042+.035*seeds[i]
      const head = tree.rotation.y+i*2.4
      for(let j=0;j<=steps;j++) {
        const u = j/steps
        const angle = head-direction*u*(.09+spin*.68)
        const z = radius*Math.cos(angle)
        const projection = camera.position.z/(camera.position.z-z)
        const x = radius*Math.sin(angle)*projection
        const y = (0.5-level+.033*Math.sin(2*angle+i)-camera.position.y)*projection+camera.position.y
        const fade = intensity*(1-u)**1.65*(.22+.78*smooth((z/radius+.4)*1.5))
        pool.put(x,y,j===0?16+6*seeds[i]:6+4*seeds[i+32],j===0?1.32*fade:.45*fade,j===0?.9:0)
      }
    }
    // Loose clusters along an open helix, carried by the actual rotation.
    const flecks=economy.value?22:mobile?40:60
    for(let i=0;i<flecks;i++){
      const weight=spin*smooth(5+(flecks-5)*spin-i)
      if(weight<.004) break
      const level=.13+.8*seeds[200+i]
      const angle=tree.rotation.y+orbit+level*19+seeds[270+i]*.86
      const radius=.398*level+.05+seeds[340+i]*(.048+.07*coast)
      const z=radius*Math.cos(angle), k=camera.position.z/(camera.position.z-z)
      const x=radius*Math.sin(angle)*k
      const y=(.5-level+.024*Math.sin(angle)+.045*coast-camera.position.y)*k+camera.position.y
      const pulse=.65+.35*Math.sin(time.value*(5+seeds[i]*5)+i)
      pool.put(x,y,6+12*seeds[410+i],weight*pulse*(.48+.76*smooth(z/radius+.42)),i%6===0?.8:0)
    }
  }
  function update(dt,velocity) {
    hold()
    rotation(dt,velocity)
    const age = time.value-start
    if(starPath){
      const t=time.value-starStart
      if(t<2.1) wishingStar(t)
      else {
        starPath=null
        if(rainStart===null) canvas.dataset.effect=effect
      }
    }
    if (effect==='meteor') {
      if (age>=1.4) setEffect('idle')
      else meteor(age)
    }
    if (effect==='dust') {
      if (age>=1.35) setEffect('idle')
      else dust(age/1.35)
    }
    if (rainStart !== null) {
      const rainAge = time.value-rainStart
      if (rainAge < 2.8) rain(rainAge)
      else {
        rainStart = null
        blessing.value = 0
        canvas.dataset.effect = starPath?'special':effect
      }
    }
    pool.flush()
  }
  return state
}
