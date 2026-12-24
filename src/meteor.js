// Use the same projected tree-height units as the sky. Each half-plane is
// convex: if both endpoints lie in it, so does the entire straight flight.
export function clearSky(x,y,u,v) {
  if (Math.min(y,v)>.60 || Math.max(y,v)<-.57) return true
  for(const sign of [-1,1]) {
    if (Math.min(sign*x,sign*u)>.49) return true
    if (Math.min(sign*x,sign*u)>.105 &&
        Math.min(sign*x+.44*y,sign*u+.44*v)>.29) return true
  }
  return false
}

export function flightPath(x,y,frame,offset,random) {
  const side = frame.x/2-.035
  const top = offset+frame.y/2-.035, bottom = offset-frame.y/2+.035
  const length = Math.min(.52,frame.x*.36)
  const dxSign = random()<.5 ? -1 : 1
  // Compare the tap to the whole segment, including either end near a corner.
  let best, nearest = Infinity
  function consider(sx,sy,dx,dy) {
    if (!clearSky(sx,sy,sx+dx,sy+dy)) return
    const t = Math.min(1,Math.max(0,((x-sx)*dx+(y-sy)*dy)/(dx*dx+dy*dy)))
    const gap = Math.hypot(sx+dx*t-x,sy+dy*t-y)
    if (gap < nearest) {
      best = {sx,sy,dx,dy}
      nearest = gap
    }
  }
  for(let i=0;i<60;i++) {
    const angle = .34+random()*.59
    const distance = length*(.72+.28*random())*(i<30?1:.72)
    const dx = Math.cos(angle)*distance*(i%2?1:-1)*dxSign
    const dy = -Math.sin(angle)*distance
    const spread = .035+i*.004
    const fraction = .16+random()*.67
    const a = x-dx*fraction+spread*(random()*2-1)
    const b = y-dy*fraction+spread*(random()*2-1)
    const sx = Math.max(-side,Math.min(side-Math.abs(dx),a+Math.min(dx,0)))-Math.min(dx,0)
    const sy = Math.max(bottom-dy,Math.min(top,b))
    consider(sx,sy,dx,dy)
    if (nearest < .055) return best
  }
  // Fit a shorter, shallower streak into the actual space below or above the tree.
  const span = length*(.5+.24*random())
  const left = Math.max(-side,Math.min(side-span,x-span*(.28+.44*random())))
  const sx = dxSign>0 ? left : left+span
  for (const [low,high] of [[bottom,-.571],[.601,top]]) {
    if (high <= low) continue
    const drop = Math.min(span*(.33+.25*random()), (high-low)*.88)
    const sy = Math.min(high,Math.max(low+drop,y+drop*.5))
    consider(sx,sy,span*dxSign,-drop)
  }
  // Near a branch tip, follow its sloping clearance boundary down and out.
  // The lower end stays inside the viewport even on narrow phones.
  const sign = x < 0 ? -1 : 1
  const slope = .44
  const drop = Math.min(span*.76,(side-.106)/slope)
  const endY = Math.min(top-drop,Math.max(bottom,(.291-side)/.44,y-drop*.35))
  const endX = Math.min(side,Math.max(Math.abs(x)+slope*(y-endY),.291-.44*endY,.106+slope*drop))
  consider(sign*(endX-slope*drop),endY+drop,sign*slope*drop,-drop)
  return best
}
