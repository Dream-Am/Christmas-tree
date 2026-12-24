import { BufferAttribute, BufferGeometry } from 'three'

// Repeatable branch and light placement across reloads and screen sizes.
export function randomSource(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

export function pointCloud(positions, attributes) {
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  geometry.setAttribute('detail', new BufferAttribute(new Float32Array(attributes), 4))
  return geometry
}

export function makeFir() {
  const rnd = randomSource(2436)
  const signed = () => rnd() * 2 - 1
  const normal = () => (signed() + signed() + signed()) * 0.95
  const points = [], details = [], lights = [], bulbs = [], lampIndices = []
  const tiers = 17

  // Distances are in tree heights, measured downward from the star.
  for (let i = 0; i < tiers; i++) {
    const h = 0.048 + 0.896 * Math.pow(i / (tiers - 1), 1.24)
    const count = Math.round(5 + h * 27)
    const offset = rnd() * Math.PI * 2
    const lampCount = i < 1 ? 0 : i < 7 ? 1 : i < 12 ? 2 : 3
    // Distribute highlights around the tree, staggered between successive tiers.
    const firstLamp = Math.floor(rnd() * count)
    for (let j = 0; j < count; j++) {
      const angle = offset + (j + signed() * 0.26) * Math.PI * 2 / count
      const c = Math.cos(angle), s = Math.sin(angle)
      const reach = (0.012 + h * 0.394) * (0.98 + signed() * 0.075)
      const tip = h + signed() * (0.010 + 0.008 * h) + Math.sin(angle * 3 + i) * h * 0.008
      const span = Math.min(reach * 0.8, 0.032 + h * 0.085)
      const drop = Math.min(tip * 0.46, 0.021 + 0.021 * h) * (1 + signed() * 0.25)
      const bend = signed() * span * 0.18
      const lightness = 0.71 + signed() * 0.18
      const shoots = Math.round(6 + 7 * h)
      const lampBranch = ((j + firstLamp) * lampCount) % count < lampCount
      // A curved bough fans into alternating side shoots, each with its own tuft.
      for (let k = 0; k < shoots; k++) {
        const t = (k + rnd()) / shoots
        const side = k % 2 ? -1 : 1
        const spread = (0.45 - 0.32 * t) * (0.75 + rnd() * 0.6)
        const slope = signed() * 0.014
        const n = Math.round(10 + rnd() * 9)
        for (let p = 0; p < n; p++) {
          const u = rnd()
          const f = t + (1 - t) * 0.36 * u
          const fuzz = (0.0034 + 0.0016 * h) * (rnd() < 0.035 ? 2.4 : 1)
          const r = reach - span * (1 - f) + normal() * fuzz
          const a = bend * f * f + side * span * spread * u + normal() * fuzz
          const y = 0.5 - tip + drop * (1 - f ** 1.55) + slope * u - 0.014 * u * u + normal() * fuzz
          const x = r * c - a * s, z = r * s + a * c
          const size = 0.82 + 1.21 * rnd() ** 2 + (rnd() < 0.018 ? 1.21 : 0)
          points.push(x, y, z)
          details.push(size, rnd() ** 1.65, rnd() * 6.283, lightness * (0.31 + 0.69 * f))
          if (p === 0 && k === shoots - 2 && lampBranch) {
            lampIndices.push(points.length / 3 - 1)
            lights.push(x, y, z)
            bulbs.push(85 + 52 * rnd(), rnd(), rnd() * 6.283, 0.48 + 0.42 * rnd())
          }
        }
      }
    }
  }
  const fir = pointCloud(points, details)
  const lamps = pointCloud(lights, bulbs)
  // Independent seeds keep the original tree identical, including its light placement.
  const random = randomSource(2512)
  const seeds = Float32Array.from({ length: points.length / 3 * 4 }, () => random())
  fir.setAttribute('seed', new BufferAttribute(seeds, 4))
  const lampSeeds = lampIndices.flatMap(i => Array.from(seeds.subarray(i*4, i*4+4)))
  lamps.setAttribute('seed', new BufferAttribute(new Float32Array(lampSeeds), 4))
  return { fir, lights: lamps, trails: makeTrails(fir) }
}

// A few bright particles retrace their own paths. All segments share one draw call.
function makeTrails(fir) {
  const { position, seed } = fir.attributes
  const paths = [], seeds = [], ages = [], indices = []
  const steps = 10
  for (let i = 0; i < position.count; i++) {
    if (seed.getW(i) < 0.982) continue
    for (let k = 0; k <= steps; k++) {
      if (k) indices.push(ages.length - 1, ages.length)
      ages.push(k / steps)
      paths.push(position.getX(i), position.getY(i), position.getZ(i))
      seeds.push(seed.getX(i), seed.getY(i), seed.getZ(i), seed.getW(i))
    }
  }
  const lines = new BufferGeometry()
  lines.setAttribute('position', new BufferAttribute(new Float32Array(paths), 3))
  lines.setAttribute('seed', new BufferAttribute(new Float32Array(seeds), 4))
  lines.setAttribute('age', new BufferAttribute(new Float32Array(ages), 1))
  lines.setIndex(indices)
  return lines
}
