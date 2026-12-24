import {
  BufferAttribute, BufferGeometry, CubicBezierCurve3, DoubleSide, Euler, Quaternion, Group, Matrix4, Mesh, Points,
  ShaderMaterial, Vector3,
} from 'three'
import { pointCloud, randomSource } from './fir.js'

// Local units. Tilt the box towards the viewer, keeping its plumb edges vertical.
const tilt = new Euler(.205, -.44, 0)
const corner = (x,y,z) => new Vector3(x,y,z).applyEuler(tilt)
const brightness = .54

function frost() {
  const random = randomSource(2412)
  const pos = [], detail = [], lids = []
  let lid = false
  function dot(p, light, radius = .65+random()**3*1.18) {
    pos.push(p.x,p.y,p.z)
    lids.push(lid ? 1 : 0)
    detail.push(radius, light*(.42+.58*random()), random(), 0)
  }
  function edge(a,b,light) {
    const n = Math.ceil(a.distanceTo(b)*1.4)
    for(let i=0;i<n;i++) {
      const p = a.clone().lerp(b,(i+random())/n)
      p.x += (random()-.5)*1.3
      p.y += (random()-.5)*1.3
      dot(p,light)
    }
  }
  function band(w,d,low,high,base) {
    for(const s of [-1,1]) {
      for(const y of [low,high]) {
        edge(corner(-w,y,s*d),corner(w,y,s*d),s>0 ? base : base*.39)
        edge(corner(s*w,y,-d),corner(s*w,y,d),s>0 ? base*.84 : base*.36)
      }
      for(const t of [-1,1]) {
        edge(corner(s*w,low,t*d),corner(s*w,high,t*d),s<0 && t<0 ? .12 : base)
      }
    }
  }
  band(43,30,0,49,.83)
  lid = true
  band(46,33,50,61,.94)
  // A dusting on the three visible faces and a sparser layer suspended inside.
  for(let i=0;i<850;i++){
    const x = (random()-.5)*86, y = random()*60, z = (random()-.5)*60
    lid = y>=50 || (i>=555 && i<705)
    if (i<380) dot(corner(x,y,30),.28+random()**4*.72)
    else if (i<555) dot(corner(43,y,z),.19+random()**4*.61)
    else if (i<705) dot(corner(x,61,z),.39)
    else dot(corner(x,y,z),.19)
  }
  lid = false
  for(let i=0;i<23;i++) {
    dot(new Vector3((random()-.5)*145, random()**2*90-13,0),.32,1+random())
  }
  pos.push(0,-9,0)
  detail.push(154,.48,0,1)
  const geo = pointCloud(pos,detail)
  geo.setAttribute('lid',new BufferAttribute(new Float32Array([...lids,0]),1))
  return geo
}

// One indexed mesh. The wrap splits at the lid seam. The bow and its
// four poses live in lid coordinates, including each band's two selvedges.
function silk() {
  const pos=[], bends=[], folds=[], ends=[], cross=[], motion=[], indices=[]
  const path=(...points)=>points.map(p=>new Vector3(...p))
  const up=new Vector3(0,1,0), front=new Vector3(0,0,1), right=new Vector3(1,0,0)
  function band(kind,light,width,closed,bent=closed,rest=bent,normal=up,unfold=rest,lag=0) {
    const start=pos.length/3
    const tangent=new Vector3()
    function vertex(points,i,offset,array) {
      const guide=kind===-2?closed:points
      tangent.subVectors(guide[Math.min(i+1,guide.length-1)],guide[Math.max(0,i-1)])
      tangent.cross(normal).normalize()
      const v=points[i].clone().addScaledVector(tangent,offset)
      v.applyEuler(tilt).toArray(array,array.length)
    }
    closed.forEach((_,i)=>{
      const t=i/(closed.length-1)
      const r=typeof width==='function'?width(t):width
      for(const side of [-1,1]){
        const x=(r+3.6)*side
        vertex(closed,i,x,pos)
        vertex(bent,i,x,bends)
        vertex(unfold,i,x,folds)
        vertex(rest,i,x,ends)
        cross.push(x,r,light)
        motion.push(kind,t,lag)
      }
      if(i){
        const j=start+i*2
        indices.push(j-2,j,j-1,j,j+1,j-1)
      }
    })
  }
  // The visible wrapping stays put until the loose ends slip over the rim.
  for(const [low,high,kind] of [[0,49,-1],[50,61,0]]){
    const z=kind<0?30:33, x=kind<0?43:46
    const a=path([0,low,z],[0,high,z]), b=path([x,low,0],[x,high,0])
    band(kind,.91,3.2,a,a,a,front)
    band(kind,.68,3.2,b,b,b,right)
  }
  // Each half unwraps from the centre. Its free end lifts off the lid
  // first, then folds over the rim before the lid starts to move.
  for(const side of [-1,1]){
    for(const across of [false,true]){
      const r=across?46:33
      const strip=(...points)=>new CubicBezierCurve3(...points.map(([d,y])=>
        across?new Vector3(d*side,y,0):new Vector3(0,y,d*side))).getPoints(20)
      const lag=across?(side<0?.055:.09):(side<0?0:.08)
      band(-2,across?.50:.69,3.2,
        strip([0,61],[r/3,61],[2*r/3,61],[r,61]),
        strip([5,72],[r*.48,67],[r*.62,61],[r,61]),
        strip([r+9,60-r],[r+12,61-r*.63],[r+3,61-r*.34],[r,61]),
        up,strip([r+18,66],[r+12,82],[r-7,76],[r,61]),lag)
    }
  }
  // The back fold bridges the small overhang at the pivot.
  const fold=path([0,49,-30],[0,50,-33])
  const back=path([0,50,-33],[0,61,-33])
  band(-1,.56,3.2,fold)
  band(0,.56,3.2,back,back,back,front)

  for(const side of [-1,1]){
    // Joined cubic arcs keep the outer folds round even as the loops settle.
    function arc(...controls){
      const points=controls.map(([x,y,z])=>new Vector3(side*x,y,z))
      const line=[]
      for(let i=0;i+3<points.length;i+=3){
        const curve=new CubicBezierCurve3(...points.slice(i,i+4))
        line.push(...curve.getPoints(20).slice(i?1:0))
      }
      return line
    }
    band(2,1.21,t=>1.6+1.8*Math.sin(Math.PI*t)**2,
      arc([3,69,-1],[10,75,-8],[17,83,-17],[24,83,-17],
          [30,83,-17],[32,78,-11],[32,74,-5],
          [32,70,2],[29,65,9],[22,65,9],[15,65,9],[9,68,4],[3,69,1]),
      arc([6,77,-7],[14,84,-17],[22,88,-22],[29,86,-21],
          [36,84,-20],[39,79,-12],[38,74,-5],
          [37,69,2],[34,67,10],[26,67,11],[19,67,12],[12,70,8],[6,71,3]),
      arc([58,17,-57],[60,20,-53],[61,24,-47],[60,30,-41],
          [59,36,-35],[55,42,-30],[53,45,-24],
          [51,48,-18],[51,51,-17],[50,54,-13],[49,57,-9],[48,60,-6],[48,61,-3]),
      up,
      arc([49,88,-50],[44,91,-46],[42,91,-40],[42,88,-34],
          [42,85,-28],[41,81,-23],[38,78,-18],
          [35,75,-13],[32,72,-9],[27,71,-6],[22,70,-3],[17,70,-1],[12,71,0]),
      side<0?.085:0)
    band(3,1.08,t=>2.1+1.65*t,
      arc([3,66,2],[14,68,10],[9,72,20],[22,66,25]),
      arc([6,71,3],[17,78,13],[18,79,23],[32,73,30]),
      arc([18,49,37],[28,43,46],[41,18,40],[49,11,54]),
      up,arc([12,71,5],[20,79,29],[39,81,24],[47,70,45]),
      side<0?0:.075)
  }
  // The knot unrolls onto the rear strap as the two loops pull clear.
  const knot=(...p)=>new CubicBezierCurve3(...path(...p)).getPoints(20)
  band(1,1.36,t=>4.6+.85*Math.sin(t*Math.PI),
    knot([0,64,-5.6],[0,76,-4.368],[0,76,4.368],[0,64,5.6]),
    knot([0,69,-10],[0,82,-8],[0,82,5],[0,68,6]),
    knot([0,26,-44],[0,29,-42],[0,32,-40],[0,37,-39]),
    up,knot([0,72,-36],[0,76,-31],[0,80,-26],[0,78,-22]))
  const geo=new BufferGeometry()
  for(const [name,data] of Object.entries({position:pos,strand:cross,motion,bend:bends,unfold:folds,endPose:ends})){
    geo.setAttribute(name,new BufferAttribute(new Float32Array(data),3))
  }
  geo.setIndex(indices)
  return geo
}

export function createGift(sparkle) {
  const group = new Group()
  group.name = 'Gift'
  const size = {value:1}
  const uniforms = { size, brightness:{value:brightness}, pixelRatio:sparkle.uniforms.pixelRatio }
  uniforms.hinge = {value:new Matrix4()}
  uniforms.loose = {value:0}
  uniforms.up = {value:corner(0,1,0)}
  uniforms.glint = {value:0}
  uniforms.near = {value:0}
  group.add(new Points(frost(), new ShaderMaterial({
    ...sparkle, uniforms,
    vertexShader: `
      uniform float size, pixelRatio, brightness, near;
      uniform mat4 hinge;
      attribute float lid;
      attribute vec4 detail;
      varying vec3 tint;
      varying float ground;
      void main() {
        float scale = size*pixelRatio;
        float d = detail.x*scale;
        ground = detail.w;
        gl_PointSize = ground>.5 ? d : max(3.,d*4.6);
        tint = mix(vec3(.22,.46,.94),vec3(.81,.93,1.),detail.z)*brightness*detail.y;
        if(ground<.5) tint *= min(1.,pow(d,1.45));
        if(ground>.5) tint *= 1.-near;
        vec4 p=vec4(position,1.);
        if(lid>.5) p=hinge*p;
        gl_Position = projectionMatrix*modelViewMatrix*p;
      }`,
    fragmentShader: `
      varying vec3 tint;
      varying float ground;
      void main() {
        vec2 p = gl_PointCoord-.5;
        float aa = .74*fwidth(p.x);
        if(ground>.5) {
          p.y *= 6.5;
          gl_FragColor=vec4(tint*exp(-dot(p,p)*15.),1.);
        } else {
          float core=1.-smoothstep(.105-aa,.105+aa,length(p));
          gl_FragColor=vec4(tint*(1.65*core+vec3(.075,.125,.225)*exp(-dot(p,p)*24.)),1.);
        }
      }`,
  })))
  group.add(new Mesh(silk(),new ShaderMaterial({
    ...sparkle, uniforms, side:DoubleSide, forceSinglePass:true,
    vertexShader: `
      attribute vec3 strand,bend,unfold,endPose;
      attribute vec3 motion;
      uniform float loose, glint;
      uniform vec3 up;
      varying vec3 thread;
      varying vec2 ribbon;
      void main(){
        float kind=motion.x, t=motion.y;
        float phase=clamp((loose-motion.z)/(1.-motion.z),0.,1.);
        float relax=0., release=0., fall=0., light=1.;
        if(kind==1.){
          relax=smoothstep(0.,.21,phase);
          release=smoothstep(.16,.57,phase);
          fall=smoothstep(.53,.88,phase);
          light=1.-smoothstep(.23,.52,phase);
        }else if(kind==2.){
          // A pull travels around the fold, with the inner end trailing it.
          relax=smoothstep(.065,.34,phase);
          release=smoothstep(.23+.09*t,.69+.04*t,phase);
          fall=smoothstep(.59+.06*t,.96,phase);
          light=1.-smoothstep(.68+.09*t,.99,phase);
        }else if(kind==3.){
          relax=smoothstep(.13,.44,phase);
          release=smoothstep(.35,.69,phase);
          fall=smoothstep(.61+.06*t,.93+.07*t,phase);
          light=1.-smoothstep(.69+.1*t,1.,phase);
        }else if(kind==-2.){
          relax=smoothstep(.17,.41,phase);
          release=smoothstep(.32,.73,phase);
          fall=smoothstep(.68,.99,phase);
          light=1.-smoothstep(.36,.78,phase);
        }else{
          light=1.-smoothstep(.62,.97,loose);
        }
        vec3 p=mix(mix(mix(position,bend,relax),unfold,release),endPose,fall);
        // Let the free ends clear the lip before gravity pulls them down.
        if(kind>=2.) p+=up*(42.*fall*(1.-fall));
        vec4 v=vec4(p,1.);
        thread=strand;
        // Feather the exposed cut ends as tension leaves the weave.
        if(kind>=2.){
          float edge=kind==2.?1.-t:t;
          float free=smoothstep(.16,.50,phase)*(1.-smoothstep(0.,.18,edge));
          light*=1.-free;
          thread.y*=1.-.47*free;
          if(kind==2.) thread.y+=1.55*release*(1.-smoothstep(.0,.24,t));
        }
        if(kind==-2.) light*=1.-smoothstep(.18,.46,phase)*(1.-smoothstep(0.,.32,t));
        thread.z*=light;
        ribbon=motion.xy;
        if(kind==1.) thread.z*=1.+glint*.54;
        if(kind==2.) thread.z*=.83+.23*cos(12.566*t-.9);
        gl_Position=projectionMatrix*modelViewMatrix*v;
      }`,
    fragmentShader: `
      uniform float brightness;
      uniform float loose;
      varying vec3 thread;
      varying vec2 ribbon;
      void main() {
        float x=abs(thread.x), r=thread.y;
        float aa=max(.001,.52*fwidth(thread.x));
        float w=length(vec2(.54,aa));
        float edge=x-r;
        float core=exp(-edge*edge/(w*w))*.54/w;
        float kind=ribbon.x, t=ribbon.y;
        float satin=.12+.27*pow(min(x/r,1.),2.);
        if(kind>.5 && kind<1.5) satin+=.91*sin(t*3.14159)*exp(-x*x*.052);
        if(kind>1.5) satin+=.21+.13*sin(16.*t+thread.x*.43);
        satin*=1.-smoothstep(-aa,aa,edge);
        vec3 ice=vec3(.69,.87,1.)*core+vec3(.06,.16,.33)*exp(-edge*edge*.27)
                +vec3(.50,.76,1.)*satin;
        if(kind>2.5) ice*=1.-smoothstep(.984,1.,t+.07*max(0.,1.-x/r));
        if(kind>1.5 && kind<2.5)
          ice*=smoothstep(0.,.015,t-.052*smoothstep(.16,.46,loose)*max(0.,1.-x/r));
        gl_FragColor=vec4(ice*brightness*thread.z,1.);
      }`,
  })))

  let cx,cy,unit,treeHeight,available
  const home = new Vector3()
  const pivot = corner(0,50,-33), axis = corner(1,0,0).normalize()
  const shift = new Vector3()
  function layout(w,width,height,centre,bottom) {
    const room = width/height
    const beside = room >= 1.17
    unit = height*(beside ? Math.min(.00136,(room*.5-.495)/78) : .00108)
    treeHeight = height
    size.value = unit
    const x = beside ? Math.min(height*.511,width*.5-unit*78) : Math.min(height*.352,width*.5-unit*71)
    const y = beside ? height*.526 : height*.519+unit*91
    cx = w/2+x
    cy = centre+y
    available = group.visible = unit>=.29 && cy+unit*20<bottom && x+unit*60<width/2
    // Keep the projected size stable at a fixed depth just in front of the tree.
    const z = .48, k = (1-z/sparkle.uniforms.distanceToTree.value)/height
    group.scale.setScalar(unit*k)
    group.position.set(x*k,sparkle.uniforms.offsetY.value*(z/sparkle.uniforms.distanceToTree.value)-y*k,z)
    home.copy(group.position)
  }
  const view=new Euler(), undoTilt=new Quaternion().setFromEuler(tilt).invert()
  const mouth=corner(0,49,0), projected=new Vector3(), screen=[0,0,0]
  function pose(approach,loose,open,glint,alpha) {
    const {frame,offsetY,distanceToTree} = sparkle.uniforms
    const d=distanceToTree.value
    const target=Math.min(4.25,treeHeight*frame.value.x*.00645,treeHeight*frame.value.y*.0048)
    // Orbit in the gift's reference frame so the blurred tree stays still.
    // Lead with the pan, then settle above the mouth of the box.
    const pan=1-(1-approach)**2
    const pitch=tilt.x+(84*Math.PI/180-tilt.x)*approach
    view.set(pitch,tilt.y*(1-approach),0)
    group.quaternion.setFromEuler(view).multiply(undoTilt)
    const homeDepth=1-home.z/d
    const k=homeDepth/(1+(Math.min(3.5,target/unit)-1)*approach)
    const s=size.value=unit+(target-unit)*approach
    const x=home.x/homeDepth*(1-pan)
    const y=(home.y-offsetY.value)/homeDepth*(1-pan)
      -(Math.cos(pitch)*44*pan+open*15)*s/treeHeight
    group.visible=available && alpha>0
    group.position.set(x*k,offsetY.value+y*k,d*(1-k))
    group.scale.setScalar(s*k/treeHeight)
    const hinge=uniforms.hinge.value.makeRotationAxis(axis,-open*110*Math.PI/180)
    shift.copy(pivot).applyMatrix4(hinge).negate().add(pivot)
    hinge.setPosition(shift)
    uniforms.glint.value=glint
    uniforms.loose.value=loose
    uniforms.near.value=approach
    uniforms.brightness.value=brightness*alpha*(1+.23*approach+.15*glint)
  }
  function contains(x,y) {
    if(!group.visible) return false
    const u=(x-cx)/unit, v=(cy-y)/unit
    return v>=-17 && v<=98 && Math.abs(u)<(v>75 ? 41 : 58)
  }
  function projection(w,h) {
    const {offsetY,distanceToTree}=sparkle.uniforms
    projected.copy(mouth).applyQuaternion(group.quaternion)
      .multiplyScalar(group.scale.x).add(group.position)
    const k=treeHeight/(1-projected.z/distanceToTree.value)
    screen[0]=w/2+projected.x*k
    screen[1]=h/2-(projected.y-offsetY.value)*k
    screen[2]=group.scale.x*k
    return screen
  }
  return {group,layout,contains,pose,projection}
}
