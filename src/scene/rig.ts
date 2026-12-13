import * as THREE from 'three'

/** 镜头的一个姿态 */
export interface Pose {
  /** 镜头绕着哪一点看，这一点也会落在画面上指定的位置 */
  focus: THREE.Vector3
  /** 焦点处的"上"：看整个星球时是星球的轴，看地面时是当地的竖直方向 */
  up: THREE.Vector3
  /** 焦点处的"正前方"：镜头默认从这一侧看过去 */
  front: THREE.Vector3
  /** 离焦点多远 */
  range: number
  /** 比焦点处的地平线高多少（弧度），负数是仰视 */
  elevation: number
  /** 从正前方往东偏多少（弧度） */
  azimuth: number
  /** 视角，单位度 */
  fov: number
  /** 焦点落在画面的什么位置，0 到 1，从左上角量起 */
  x: number
  y: number
  /** 显示在降落刻度上的高度，单位是星球半径 */
  altitude: number
}

/** 镜头姿态可以每帧重新算一次，这样地面的东西挪动时镜头能跟得上 */
export type PoseSource = () => Pose

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)

export function createPose(setup: Partial<Pose> = {}): Pose {
  return {
    focus: setup.focus?.clone() ?? new THREE.Vector3(),
    up: setup.up?.clone() ?? new THREE.Vector3(0, 1, 0),
    front: setup.front?.clone() ?? new THREE.Vector3(0, 0, 1),
    range: setup.range ?? 5,
    elevation: setup.elevation ?? 0.3,
    azimuth: setup.azimuth ?? 0,
    fov: setup.fov ?? 34,
    x: setup.x ?? 0.5,
    y: setup.y ?? 0.5,
    altitude: setup.altitude ?? 0,
  }
}

/**
 * 管镜头，用法像一支移轴镜头：
 * 镜头正对焦点，画面里别的东西不会因为被挪到边上而变形，只是整幅画面平移到要它待的位置。
 * 每个板块换的是：绕着哪一点、离多远、多高、从哪一侧看、视角多宽。
 */
export class CameraRig {
  readonly camera: THREE.PerspectiveCamera
  private readonly from: Pose = createPose()
  private readonly mixed: Pose = createPose()
  private readonly up = new THREE.Vector3()
  private readonly front = new THREE.Vector3()
  private readonly east = new THREE.Vector3()
  private readonly outward = new THREE.Vector3()
  private source: PoseSource
  private blending = false
  private start = 0
  private duration = 0

  constructor(first: PoseSource) {
    this.camera = new THREE.PerspectiveCamera(34, 1, 0.02, 160)
    this.source = first
  }

  /** 挪到另一个姿态。duration 为 0 时直接切过去 */
  goTo(source: PoseSource, duration: number, now: number) {
    // 从此刻正在显示的姿态出发，半路被打断也不会跳
    copyPose(this.from, this.at(now))
    this.source = source
    this.start = now
    this.duration = duration
    this.blending = duration > 0
  }

  /** 此刻画面对应的高度，用在降落刻度上 */
  altitude(now: number): number {
    return this.at(now).altitude
  }

  update(now: number, aspect: number) {
    const pose = this.at(now)

    this.up.copy(pose.up).normalize()
    this.front.copy(pose.front).addScaledVector(this.up, -this.front.dot(this.up)).normalize()
    this.east.crossVectors(this.up, this.front).normalize()
    this.outward.copy(this.front).multiplyScalar(Math.cos(pose.azimuth)).addScaledVector(this.east, Math.sin(pose.azimuth))
    this.camera.position
      .copy(pose.focus)
      .addScaledVector(this.outward, Math.cos(pose.elevation) * pose.range)
      .addScaledVector(this.up, Math.sin(pose.elevation) * pose.range)
    this.camera.up.copy(this.up)
    this.camera.fov = pose.fov
    this.camera.aspect = aspect
    this.camera.updateProjectionMatrix()
    // 移轴：不动镜头，只把投影出来的画面整体平移，焦点就落到了要它待的位置
    this.camera.projectionMatrix.elements[8] = -(pose.x * 2 - 1)
    this.camera.projectionMatrix.elements[9] = -(1 - pose.y * 2)
    this.camera.projectionMatrixInverse.copy(this.camera.projectionMatrix).invert()
    this.camera.lookAt(pose.focus)
    // 这一帧里别的东西要往画面上反算位置，矩阵得是新的
    this.camera.updateMatrixWorld()
  }

  private at(now: number): Pose {
    const to = this.source()
    if (!this.blending) return to
    const t = THREE.MathUtils.clamp((now - this.start) / this.duration, 0, 1)
    if (t >= 1) {
      this.blending = false
      return to
    }
    const k = ease(t)
    const pose = this.mixed
    pose.focus.lerpVectors(this.from.focus, to.focus, k)
    pose.up.lerpVectors(this.from.up, to.up, k)
    pose.front.lerpVectors(this.from.front, to.front, k)
    pose.range = THREE.MathUtils.lerp(this.from.range, to.range, k)
    pose.elevation = THREE.MathUtils.lerp(this.from.elevation, to.elevation, k)
    pose.azimuth = THREE.MathUtils.lerp(this.from.azimuth, to.azimuth, k)
    pose.fov = THREE.MathUtils.lerp(this.from.fov, to.fov, k)
    pose.x = THREE.MathUtils.lerp(this.from.x, to.x, k)
    pose.y = THREE.MathUtils.lerp(this.from.y, to.y, k)
    pose.altitude = THREE.MathUtils.lerp(this.from.altitude, to.altitude, k)
    return pose
  }
}

function copyPose(out: Pose, pose: Pose) {
  out.focus.copy(pose.focus)
  out.up.copy(pose.up)
  out.front.copy(pose.front)
  out.range = pose.range
  out.elevation = pose.elevation
  out.azimuth = pose.azimuth
  out.fov = pose.fov
  out.x = pose.x
  out.y = pose.y
  out.altitude = pose.altitude
}
