// Shared by the tree points, their glows and the delayed samples in each trail.
// Positions are world-space until projection. One unit is the finished tree height.
export const flight = /* glsl */ `
  uniform float time;
  uniform float ceremony;
  uniform vec2 frame;
  uniform float offsetY;
  attribute vec4 seed;

  vec3 travel(float clock, float elapsed, out float flying, out float settled) {
    vec3 target = (modelMatrix * vec4(position, 1.0)).xyz;
    flying = 0.0;
    settled = 1.0;
    if (elapsed >= 7.85) return target;

    float height = clamp(position.y + 0.485, 0.0, 1.0);
    // The last sparks curl into the star, then settle on their original tips
    // under the flare. This also moves the associated trail samples.
    if (height > 0.874 && seed.w > 0.84 && elapsed > 5.6) {
      float coil = smoothstep(5.6,6.62,elapsed);
      float close = smoothstep(6.23+0.45*seed.x,7.38,elapsed);
      float turn = 4.8*elapsed + seed.y*6.283185;
      vec3 orbit = vec3(0.107*cos(turn), 0.026*sin(turn*2.0), 0.107*sin(turn));
      vec3 spark = mix(target + orbit, vec3(0.0,0.5,0.0), close);
      target = mix(target, spark, coil*(1.0-smoothstep(7.38,7.85,elapsed)));
    }
    float arrival = 2.08 + 4.65*height + 0.61*seed.z;
    float duration = 1.80 + 1.27*height + 0.34*seed.x;
    float u = clamp((elapsed-arrival)/duration + 1.0, 0.0, 1.0);
    if (u >= 1.0) return target;
    float wake = smoothstep(0.0, 1.25, elapsed);
    float phase = seed.w * 6.283185;
    float depth = seed.y*2.0-1.0;
    float dx = seed.x-0.5;
    float bob = sin(clock*0.68 + phase + 7.0*depth);
    float wave = sin(dx*9.0 + depth*1.8 + clock*0.24);
    float lift = pow(seed.z, 11.0) * (0.07 + 0.058*seed.w);
    float scatterY = fract(seed.z*37.0) - 0.5;
    float ridge = 0.021*wave + 0.014*sin(dx*15.0+clock*0.35+depth*4.0);
    float fieldY = -0.284 - 0.048*depth + lift + ridge + bob*0.006;
    fieldY += scatterY * (0.018 + 0.135*pow(abs(depth),3.0));
    vec3 ground = vec3(
      frame.x*(dx*1.11 + 0.005*cos(clock*0.51+phase+depth)),
      offsetY + frame.y*fieldY,
      depth * 1.35
    );
    ground.x *= 1.0 - 0.18*wake;
    ground.y += wake*(0.019 + 0.021*sin(dx*14.0 + elapsed*2.8 + phase));
    settled = smoothstep(0.66, 1.0, u);
    flying = smoothstep(0.0,0.32,u) * (1.0-settled);
    if (u <= 0.0) return ground;

    // Two winding streams, with loose outer sparks and narrower bright centres.
    float lane = floor(seed.x*2.0);
    float spread = 0.055 + 0.945*pow(1.0-seed.w,1.8);
    float scatter = (seed.z-0.5)*spread;
    float altitude = height*smoothstep(0.13,0.94,u) + (0.052+0.13*seed.y)*sin(u*3.141593);
    float theta = lane*3.141593 - elapsed*1.65 + altitude*16.0 + scatter*4.0;
    float radius = (0.442 - 0.383*altitude)*(1.0 + 0.44*depth*spread);
    radius *= min(1.0, frame.x*0.96);
    vec3 spiral = vec3(radius*cos(theta), -0.46 + altitude + 0.066*depth*spread, radius*sin(theta));
    vec3 rising = mix(ground, spiral, smoothstep(0.0, 0.38, u));
    return mix(rising, target, settled);
  }
`

export const trailVertex = /* glsl */ `
  ${flight}
  attribute float age;
  varying float strength;
  void main() {
    float flying, settled;
    float lag = age * (0.078 + 0.05*seed.y);
    vec3 point = travel(time-lag, ceremony-lag, flying, settled);
    strength = (1.0-age)*(1.0-age)*flying*(0.17+0.23*seed.y);
    gl_Position = projectionMatrix * viewMatrix * vec4(point,1.0);
  }
`

export const trailFragment = /* glsl */ `
  varying float strength;
  void main() {
    gl_FragColor = vec4(vec3(0.34,0.63,1.0)*strength,1.0);
  }
`
