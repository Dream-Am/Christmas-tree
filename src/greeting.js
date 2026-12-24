// Pen paths and pressure profiles for the two-line greeting.
// Each profile gives stroke widths at equal intervals along the curve.
const strokes = [
  // Merry
  [[1,2,3,2,1,1],'M373 169 C291 176 333 84 428 96 Q480 104 498 94'],
  [[1,3,4,6,5,3,2],'M292 198 C255 199 256 263 319 251 C390 239 429 102 488 98'],
  [[2,17,21,18,2],'M488 98 C458 112 450 194 422 250'],
  [[2,4,3,1],'M422 250 C484 192 575 64 629 88'],
  [[1,15,21,20,14,3,1],'M626 87 C590 63 461 259 535 284 Q553 292 570 277'],
  [[1,3,6,10,17,15,3,2,2],'M547 230 C574 198 604 219 634 182 C656 146 593 171 575 209 C551 264 609 258 664 181'],
  [[2,3,13,16,15],'M661 187 C689 145 701 156 674 202 L652 244'],
  [[2,3,4,13,9,2,2],'M652 244 C688 190 741 134 726 177 Q722 198 758 166'],
  [[2,4,13,16,16],'M751 174 C777 148 781 164 760 194 L733 241'],
  [[2,3,5,13,8,2,1],'M733 241 C767 191 824 129 808 175 Q802 193 833 173'],
  [[18,17,15,11,3,3,2,2],'M857 156 C846 188 802 237 834 235 Q860 236 916 153'],
  [[18,17,15,11,2,2,2,2,1],'M916 153 C871 222 833 332 785 324 C756 319 778 278 861 247 Q917 226 943 187'],
  // Christmas
  [[1,2,3,5,3,2,1],'M266 310 C217 296 135 236 74 303 C33 356 99 403 228 365'],
  [[2,7,6,3,7,18,23,23,17,5,3,2,2],'M256 342 C260 375 365 308 320 278 C271 245 130 339 121 430 C112 532 220 514 338 395'],
  [[2,2,3,6,13,16,17,17],'M356 378 C446 332 480 251 422 286 C382 312 344 411 307 469'],
  [[2,3,3,11,15,14,3,2,2],'M308 468 C337 421 423 332 398 402 C379 439 354 473 395 448 Q415 435 450 380'],
  [[2,4,12,16,15],'M444 389 C462 355 481 371 454 409 L430 455'],
  [[2,3,4,12,9,2,2],'M430 455 C472 391 512 346 501 389 Q498 406 539 375'],
  [[16,16,14,5,3,2,2],'M548 370 C524 412 491 462 532 446 Q560 430 595 377'],
  [[18,18],'M563 336 L561 339'],
  [[2,5,6,14,16,14,4,3,4],'M624 382 C649 351 576 356 594 397 C605 416 624 444 584 449 C547 455 548 429 566 423'],
  [[1,3,2],'M582 449 Q619 450 675 370'],
  [[17,17,16,14,3,2,2],'M721 302 C699 344 615 451 665 444 Q692 441 735 374'],
  [[2,5,3],'M649 350 L734 347'],
  [[2,9,16,16,2,2,2,12,16,16,3,2,2,12,16,14,3,2,2],'M728 384 C788 314 718 438 709 443 C739 389 821 322 789 391 L761 442 C805 366 872 331 840 397 C809 450 826 455 874 407'],
  [[2,4,10,16,15,6,3,2,2],'M948 374 C947 328 872 389 873 423 C875 463 924 424 964 357'],
  [[16,16,14,3,2,2,2],'M964 357 C940 397 906 447 945 437 Q975 425 1013 370'],
  [[2,4,5,14,17,13,5,3,4],'M1043 374 C1067 343 994 346 1012 387 C1026 409 1033 437 1000 441 C966 445 963 420 983 417']
]

function sparkle(ctx,x,y,size,opacity) {
  if (opacity<=0) return
  ctx.save()
  ctx.translate(x,y)
  ctx.globalAlpha=Math.min(1,opacity)
  const glow=ctx.createRadialGradient(0,0,0,0,0,size)
  glow.addColorStop(0,'#fff')
  glow.addColorStop(0.22,'#9fd4ff99')
  glow.addColorStop(1,'#76b3ff00')
  ctx.fillStyle=glow
  ctx.fillRect(-size,-size,2*size,2*size)
  ctx.fillStyle='#effaff'
  for(let i=0;i<8;i++){
    const ray=size*(i%2 ? 0.65 : 1)
    ctx.beginPath()
    ctx.moveTo(-size*0.075,0)
    ctx.lineTo(0,-ray)
    ctx.lineTo(size*0.075,0)
    ctx.fill()
    ctx.rotate(Math.PI/4)
  }
  ctx.restore()
}

export function makeGreeting() {
  const canvas = document.createElement('canvas')
  canvas.id = 'greeting'
  canvas.hidden = true
  canvas.setAttribute('role','img')
  canvas.setAttribute('aria-label','Merry Christmas')
  canvas.lang = 'en'
  document.body.append(canvas)
  const ctx = canvas.getContext('2d')
  const ink = document.createElement('canvas')
  ink.width = 480*4
  ink.height = 240*4
  const pen = ink.getContext('2d')
  pen.scale(4,4)
  pen.lineCap = 'round'
  pen.strokeStyle = '#e6f4ff'
  const samples = []
  for (const [widths,d] of strokes) {
    const path = document.createElementNS('http://www.w3.org/2000/svg','path')
    path.setAttribute('d',d)
    const n = Math.ceil(path.getTotalLength())
    for (let i=0; i<=n; i++) {
      const {x,y} = path.getPointAtLength(i)
      const u = (widths.length-1)*i/n
      const k = Math.min(Math.floor(u),widths.length-2)
      const width = widths[k]+(widths[k+1]-widths[k])*(u-k)
      samples.push({x:x/2.5,y:(y-30)/2.5,width:Math.max(1.45,width/2.5),start:i===0})
    }
  }

  let next = 1, elapsed = 0, shine = -1
  function advance(dt, reduced, lowPower) {
    elapsed = reduced ? 2.65 : elapsed + dt
    const t = Math.min(1,elapsed/2.65)
    const end = Math.ceil(samples.length*(t-0.065*Math.sin(2*Math.PI*t)))
    const sweep = (elapsed-2.65)%7
    const glow = t===1 && !reduced && !lowPower && sweep>5.4 ? (sweep-5.4)/1.6 : -1
    // Downsample the high-resolution ink once, directly to the display pixel grid.
    const pixels = Math.round(parseFloat(canvas.style.width)*devicePixelRatio/2)*2
    const resized = canvas.width !== pixels
    if (resized) {
      canvas.width = pixels
      canvas.height = pixels/2
      ctx.scale(pixels/480,pixels/480)
      ctx.imageSmoothingQuality = 'high'
    }
    if (!resized && next >= samples.length && shine === glow) return
    shine = glow
    canvas.hidden = false
    for (;next<end;next++) {
      const a=samples[next-1], b=samples[next]
      if (b.start) continue
      pen.lineWidth = b.width
      pen.beginPath()
      pen.moveTo(a.x,a.y)
      pen.lineTo(b.x,b.y)
      pen.stroke()
    }
    ctx.clearRect(0,0,480,240)
    ctx.drawImage(ink,0,0,480,240)
    sparkle(ctx,429,79,37,(t-0.41)*10)
    if (t<1) {
      const p=samples[next-1]
      const spot=ctx.createRadialGradient(p.x,p.y,0,p.x,p.y,12)
      spot.addColorStop(0,'white')
      spot.addColorStop(0.24,'#ccf1ff')
      spot.addColorStop(1,'#7fbdff00')
      ctx.fillStyle=spot
      ctx.fillRect(p.x-12,p.y-12,24,24)
    } else if (shine>=0) {
      const x=shine*640-80
      const band=ctx.createLinearGradient(x-60,0,x+60,26)
      band.addColorStop(0,'#fff0')
      band.addColorStop(0.5,'#fff')
      band.addColorStop(1,'#fff0')
      ctx.globalCompositeOperation='source-atop'
      ctx.fillStyle=band
      ctx.fillRect(0,0,480,240)
      ctx.globalCompositeOperation='source-over'
    }
  }
  return {canvas,advance}
}
