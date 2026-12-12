// 三维值噪声，叠几层用来生成地形的起伏。只求形状好看，不讲究物理正确。

function hash(x: number, y: number, z: number): number {
  let n = Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)
  n = Math.imul(n ^ (n >>> 13), 1274126177)
  n ^= n >>> 16
  return (n >>> 0) / 4294967295
}

const fade = (t: number) => t * t * (3 - 2 * t)

function noise(x: number, y: number, z: number): number {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const iz = Math.floor(z)
  const fx = fade(x - ix)
  const fy = fade(y - iy)
  const fz = fade(z - iz)

  const alongX = (atY: number, atZ: number) => {
    const near = hash(ix, atY, atZ)
    return near + fx * (hash(ix + 1, atY, atZ) - near)
  }
  const nearZ = alongX(iy, iz) + fy * (alongX(iy + 1, iz) - alongX(iy, iz))
  const farZ = alongX(iy, iz + 1) + fy * (alongX(iy + 1, iz + 1) - alongX(iy, iz + 1))
  return nearZ + fz * (farZ - nearZ)
}

/** 几层噪声叠在一起，返回 0 到 1 */
export function fbm(x: number, y: number, z: number, octaves = 4): number {
  let sum = 0
  let amplitude = 0.5
  let total = 0
  for (let i = 0; i < octaves; i++) {
    sum += noise(x, y, z) * amplitude
    total += amplitude
    amplitude *= 0.5
    x = x * 2.03 + 17.1
    y = y * 2.03 + 9.7
    z = z * 2.03 + 31.3
  }
  return sum / total
}
