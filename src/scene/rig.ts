import * as THREE from 'three'

/** 镜头的一个姿态 */
export interface Pose {
  /** 星球直径占画面宽度的多少 */
  size: number
  /** 镜头比环带平面高多少（弧度） */
  elevation: number
  /** 星球中心落在画面的什么位置，0 到 1，从左上角量起 */
  x: number
  y: number
  /** 显示在降落刻度上的高度，单位是星球半径 */
  altitude: number
}

const REST: Pose = { size: 0.4, elevation: 0.28, x: 0.796, y: 0.6, altitude: 2.6 }
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)

/**
 * 管镜头，用法像一支移轴镜头：
 * 镜头永远正对星球中心，所以星球长什么样不会因为它在画面里的位置而变；
 * 每个板块只是换三样东西：离得多远、比环带高多少、整幅画面往哪儿挪。
 */
export class CameraRig {
  readonly camera: THREE.PerspectiveCamera
  private readonly fov: number
  private from: Pose = { ...REST }
  private to: Pose = { ...REST }
  private start = 0
  private duration = 0

  constructor(fov = 34) {
    this.fov = THREE.MathUtils.degToRad(fov)
    this.camera = new THREE.PerspectiveCamera(fov, 1, 0.05, 160)
  }

  /** 挪到另一个姿态。duration 为 0 时直接切过去 */
  goTo(pose: Pose, duration: number, now: number) {
    this.from = this.at(now)
    this.to = { ...pose }
    this.start = now
    this.duration = duration
  }

  /** 此刻画面对应的高度，用在降落刻度上 */
  altitude(now: number): number {
    return this.at(now).altitude
  }

  update(now: number, aspect: number) {
    const pose = this.at(now)
    const tanV = Math.tan(this.fov / 2)
    const tanH = tanV * aspect
    // 星球直径要占画面宽度的 pose.size，由此算出镜头离得多远
    const distance = 1 / (pose.size * tanH)
    this.camera.up.set(0, Math.cos(pose.elevation), -Math.sin(pose.elevation))
    this.camera.position.set(0, Math.sin(pose.elevation) * distance, Math.cos(pose.elevation) * distance)
    this.camera.aspect = aspect
    this.camera.updateProjectionMatrix()
    // 移轴：不动镜头，只把投影出来的画面整体平移，星球就落到了要它待的位置
    this.camera.projectionMatrix.elements[8] = -(pose.x * 2 - 1)
    this.camera.projectionMatrix.elements[9] = -(1 - pose.y * 2)
    this.camera.projectionMatrixInverse.copy(this.camera.projectionMatrix).invert()
    this.camera.lookAt(0, 0, 0)
  }

  private at(now: number): Pose {
    if (this.duration <= 0) return this.to
    const t = THREE.MathUtils.clamp((now - this.start) / this.duration, 0, 1)
    if (t >= 1) return this.to
    const k = ease(t)
    const mix = (from: number, to: number) => THREE.MathUtils.lerp(from, to, k)
    return {
      size: mix(this.from.size, this.to.size),
      elevation: mix(this.from.elevation, this.to.elevation),
      x: mix(this.from.x, this.to.x),
      y: mix(this.from.y, this.to.y),
      altitude: mix(this.from.altitude, this.to.altitude),
    }
  }
}
