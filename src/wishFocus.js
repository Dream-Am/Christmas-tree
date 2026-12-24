import { LinearMipmapLinearFilter, Mesh, PlaneGeometry, ShaderMaterial, WebGLRenderTarget } from 'three'

// Blur only the existing backdrop. The gift is drawn sharp using the same camera and renderer.
export function wishFocus(renderer, scene, camera, gift) {
  const uniforms = { night:{value:null}, amount:{value:0}, radius:{value:0} }
  const quad = new Mesh(new PlaneGeometry(2,2),new ShaderMaterial({
    uniforms, depthTest:false, depthWrite:false,
    vertexShader:`
      varying vec2 tex;
      void main(){tex=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`
      varying vec2 tex;
      uniform sampler2D night;
      uniform float amount,radius;
      void main(){
        vec2 d=1./vec2(textureSize(night,0));
        float r=amount*radius;
        float level=log2(max(1.,r));
        vec3 col=textureLod(night,tex,level).rgb*4.;
        vec2 a=d*r*.67,b=vec2(a.x,-a.y);
        col+=textureLod(night,tex+a,level).rgb+textureLod(night,tex-a,level).rgb;
        col+=textureLod(night,tex+b,level).rgb+textureLod(night,tex-b,level).rgb;
        float glow=exp(-dot(tex-.5,tex-.5)*6.);
        gl_FragColor=vec4(mix(col*.125,vec3(.012,.049,.115)+glow*vec3(.05,.14,.28),amount*.36),1.);
      }`,
  }))
  quad.frustumCulled=false
  renderer.compileAsync(quad,camera)
  let target, lastBackdrop=-Infinity
  return function paint(amount,now) {
    if (amount<=0) {
      if (target) {
        target.dispose()
        target = uniforms.night.value = null
      }
      renderer.render(scene,camera)
      return
    }
    const {width,height} = renderer.domElement
    if (!target) {
      lastBackdrop=-Infinity
      target = new WebGLRenderTarget(width,height,{
        depthBuffer:false, generateMipmaps:true, minFilter:LinearMipmapLinearFilter,
      })
      uniforms.night.value=target.texture
    }
    // When fully defocused, reuse the previous mip chain between backdrop
    // updates. The gift and the foreground still render every frame.
    const refresh = amount<1 || uniforms.amount.value<1 ||
      now-lastBackdrop>=1000/30-.8 || target.width!==width || target.height!==height
    uniforms.amount.value=amount
    uniforms.radius.value=Math.min(width,height)*.014
    const visible=gift.visible
    if (refresh) {
      target.setSize(width,height)
      gift.visible=false
      renderer.setRenderTarget(target)
      renderer.render(scene,camera)
      renderer.setRenderTarget(null)
      gift.visible=visible
      lastBackdrop=now
    }
    renderer.render(quad,camera)
    if (visible) {
      renderer.autoClear=false
      renderer.render(gift,camera)
      renderer.autoClear=true
    }
  }
}
