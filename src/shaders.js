import { flight } from './flight.js'

// All shader colours are tuned directly in the display colour space.
export const skyVertex = /* glsl */ `
  varying vec2 screen;
  void main() {
    screen = position.xy * 0.5;
    gl_Position = vec4(position.xy, 0.999, 1.0);
  }
`

export const skyFragment = /* glsl */ `
  uniform float blessing;
  uniform vec3 ripple;
  uniform float compact;
  uniform float time;
  uniform float ceremony;
  uniform vec2 frame;
  uniform float offsetY;
  varying vec2 screen;

  float flare(vec2 q) {
    return exp(-abs(q.x)*171.0/(1.0 + 19.0*abs(q.y)) - abs(q.y)*14.8);
  }
  float mist(vec2 p, vec2 spread) {
    vec2 q = p / spread;
    return exp(-dot(q, q));
  }
  void main() {
    vec2 p = screen * frame;
    p.y += offsetY;
    vec3 col = vec3(0.009, 0.054, 0.118);
    col += vec3(0.083, 0.118, 0.18) * mist(vec2(p.x, (screen.y-0.56)*1.5), vec2(0.64, 0.41));
    col += vec3(0.008, 0.021, 0.049) * mist(p, vec2(0.55, 0.73));

    float base = smoothstep(0.2,2.4,ceremony);
    float moon = smoothstep(0.6,6.9,ceremony)*(1.0+0.035*sin(time*0.61));
    col += vec3(0.018,0.063,0.134)*moon*(1.0+compact*0.32)
      *mist(p,vec2(mix(0.54,0.36,compact),0.54));
    vec2 floorP = p + vec2(0.0, 0.495);
    col += vec3(0.044,0.082,0.15)*moon*mist(floorP+vec2(0.0,0.016),vec2(0.41,0.055));
    col += base * vec3(0.093, 0.15, 0.24) * mist(floorP, vec2(0.29, 0.045));
    col += base * vec3(0.12, 0.22, 0.35) * mist(floorP, vec2(0.113, 0.021));
    col += base * vec3(0.20, 0.32, 0.42) * mist(floorP, vec2(0.04, 0.006));
    if (ceremony < 6.0) {
      vec2 field = screen + vec2(0.0,0.29);
      float haze = mist(field,vec2(0.4,0.104)) + 0.45*mist(field,vec2(0.32,0.21));
      col += vec3(0.036,0.093,0.204)*haze*(1.0-smoothstep(0.0,5.2,ceremony));
      float flash = smoothstep(0.0,0.28,ceremony)*(1.0-smoothstep(0.28,1.65,ceremony));
      col += vec3(0.13,0.23,0.38)*flash*mist((screen-vec2(0.0,0.04))*frame,vec2(0.4,0.18));
    }

    vec2 q = p - vec2(0.0, 0.5);
    float d = length(q);
    float pulse = 1.0 + 0.055 * sin(time*1.9) + 0.028 * sin(time*3.1);
    vec2 diag = vec2(q.x+q.y, q.y-q.x) * 0.7071;
    float rays = flare(q) + flare(q.yx) +
      0.64 * (flare(diag*1.52) + flare(diag.yx*1.52));
    float star = smoothstep(6.95,7.75,ceremony);
    star *= 1.0 + 0.7*(1.0-smoothstep(7.68,8.65,ceremony));
    star *= 1.0 + .62*blessing*blessing;
    col += star * vec3(0.255,0.345,0.49) * pulse *
      (rays * 0.51 + 0.45*exp(-d*22.0) + 0.94*exp(-d*67.0));
    col += star * vec3(0.39,0.45,0.53) * exp(-d*d*3500.0) * pulse;
    if (ripple.z >= 0.0) {
      float t = ripple.z;
      float r = length(p-ripple.xy);
      float gap = (r-.17*(1.0-(1.0-t)*(1.0-t)))/(.005+.009*t);
      col += vec3(.12,.28,.50) * smoothstep(0.,.09,t)*(1.-t)*(1.-t)*
        (.58*exp(-gap*gap)+.42*exp(-.12*gap*gap)+.48*exp(-r*r*150.));
    }
    // Subtle dithering keeps dark gradients smooth on 8-bit displays.
    float noise = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.005837))));
    gl_FragColor = vec4(col + (noise - 0.5)/255.0, 1.0);
  }
`

export const treeVertex = /* glsl */ `
  uniform float blessing;
  uniform vec3 ripple;
  ${flight}
  uniform float scale;
  uniform float distanceToTree;
  attribute vec4 detail;
  varying vec3 tint;
  void main() {
    float flying, settled;
    vec3 point = travel(time, ceremony, flying, settled);
    vec4 view = viewMatrix * vec4(point, 1.0);
    if (ripple.z >= 0.0) {
      vec2 delta = view.xy*distanceToTree/(-view.z)+vec2(0.,offsetY)-ripple.xy;
      float r = length(delta);
      float wave = smoothstep(0.,.23,ripple.z)*(1.-smoothstep(.23,.96,ripple.z));
      view.xy += delta/max(.017,r)*.035*wave*(1.-smoothstep(.0,.119,r))*(.45+.8*seed.y);
    }
    float front = view.z + distanceToTree;
    float radius = 0.021 + 0.40 * (0.5-position.y);
    float facing = smoothstep(-0.42, 0.45, front / radius);
    float phase = detail.z + position.y * 17.0;
    float flicker = 0.5+0.5*sin(phase+time*(1.6+detail.y*1.8)+0.86*sin(time*0.91+detail.z));
    float light = 0.64 + 0.34*flicker + 0.72*pow(flicker, 12.0);
    float size = detail.x * scale * distanceToTree / -view.z;
    float glint = pow(seed.w, 8.0);
    float wake = smoothstep(0.0,0.45,ceremony)*(1.0-smoothstep(0.45,1.6,ceremony));
    #ifdef LAMP
      gl_PointSize = size;
      tint = vec3(0.54, 0.63, 1.0)*detail.w*mix(0.72,facing,settled)*(0.65+0.49*flicker);
    #else
      size *= mix(0.78 + glint*0.59 + 0.10*flying,1.0,settled);
      gl_PointSize = max(4.0, size * 4.6);
      tint = mix(vec3(0.22,0.43,0.89), vec3(0.83,0.95,1.0), detail.y);
      float branch = detail.w * (0.016 + facing*(0.61 + 0.60*smoothstep(0.13,0.84,front / radius)));
      float fringe = smoothstep(0.0,0.18,seed.y)*(1.0-smoothstep(0.75,1.0,seed.y));
      float field = (0.066 + glint*0.75)*(0.27+0.85*fringe)*(1.0+0.66*wake);
      float stream = (0.055+glint*0.37)*(0.86+0.56*point.z);
      tint *= light * mix(mix(field,stream,flying),branch,settled);
      tint *= min(1.0, pow(size * 1.15, 1.6));
    #endif
    tint *= 1.0 + .23*blessing;
    gl_Position = projectionMatrix * view;
  }
`

export const treeFragment = /* glsl */ `
  varying vec3 tint;
  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float d2 = dot(p,p);
    #ifdef LAMP
      float d = sqrt(d2);
      vec3 rgb = tint * (exp(-d*10.0)*0.46 + exp(-d*30.0)*0.42 + 1.45*exp(-d2*3400.0));
    #else
      // Keep the luminous centre distinct from the halo. Smooth its rim over
      // roughly one physical pixel to avoid shimmer during rotation.
      float aa = 0.74 * fwidth(p.x);
      float core = 1.0 - smoothstep(0.105-aa, 0.105+aa, length(p));
      vec3 halo = vec3(0.075,0.125,0.225) * exp(-d2*24.0);
      vec3 rgb = tint * (vec3(1.39,1.48,1.60)*core + halo);
    #endif
    gl_FragColor = vec4(rgb, 1.0);
  }
`

export const snowVertex = /* glsl */ `
  uniform float compact;
  uniform float economy;
  uniform float time;
  uniform float ceremony;
  uniform float pixelRatio;
  uniform vec2 frame;
  uniform float offsetY;
  attribute vec4 detail;
  varying float intensity;
  void main() {
    float depth = position.z;
    float speed = (0.012 + 0.027 * depth) * detail.w;
    vec2 p = fract(position.xy - vec2(0.0, time*speed/frame.y)) - 0.5;
    p.x += (0.02*sin(time*0.56+detail.z) + 0.012*sin(time*0.9+detail.y*23.0))/frame.x;
    p *= 1.06;
    vec2 local = p*frame + vec2(0.0, offsetY);
    float edge = abs(local.x) - clamp(0.42*(0.5-local.y),0.04,0.42);
    float mask = smoothstep(-0.012, 0.14-0.08*compact, max(edge,abs(local.y)-0.52));
    float fade = mix(1.0, mask, smoothstep(0.2,2.4,ceremony));
    float mid = 1.0-step(0.2,abs(depth-0.51));
    float nearLayer = step(0.85,depth);
    float gain = mix(0.73,1.13,mid)+compact*(0.21+0.24*mid);
    intensity = fade * detail.y * gain * (0.84+0.16*sin(time*0.87+detail.z));
    gl_PointSize = pixelRatio * detail.x*(1.0+compact*(0.09+0.14*mid)-nearLayer*economy*0.34);
    gl_Position = vec4(p * 2.0, 0.95, 1.0);
  }
`

export const snowFragment = /* glsl */ `
  varying float intensity;
  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float flake = 0.78*exp(-dot(p,p)*18.0) + 0.22*exp(-dot(p,p)*9.0);
    gl_FragColor = vec4(vec3(0.78,0.89,1.0) * intensity * flake, 1.0);
  }
`
