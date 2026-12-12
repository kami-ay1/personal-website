import * as THREE from 'three'
import { MAX_SWATCHES } from './palette'

/**
 * 像素风的后期。场景先用很低的分辨率画出来，再整倍放大：
 * 1. 每个像素的视线空间法线（找折痕）
 * 2. 正常的颜色和深度
 * 3. 亮的地方糊开一圈，做成灯光的光晕
 * 4. 合成：吸附到色板上，渐变处用抖动花纹过渡，轮廓线压深，最后不插值地放大到屏幕
 *
 * 色板不是手写的：把第 3 步的结果读回来到主线程，按画面里实际出现的颜色聚类出来（见 clusterColors）。
 */

/** 悬停的物件额外放在这一层，描边时只画它们 */
export const HOVER_LAYER = 1

/** 一个画面像素占多少 CSS 像素 */
const CSS_PER_PIXEL = 1

/** 把视线空间的法线写进颜色通道 */
const NORMAL_VERTEX = /* glsl */ `
  varying vec3 vNormal;

  void main() {
    vNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const NORMAL_FRAGMENT = /* glsl */ `
  varying vec3 vNormal;

  void main() {
    gl_FragColor = vec4(normalize(vNormal) * 0.5 + 0.5, 1.0);
  }
`

const QUAD_VERTEX = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`

/** 取出比周围亮的部分：灯、屏幕、窗外的灯 */
const BRIGHT_FRAGMENT = /* glsl */ `
  uniform sampler2D tColor;
  uniform float uThreshold;
  varying vec2 vUv;

  void main() {
    vec3 color = texture2D(tColor, vUv).rgb;
    // 按最亮的那个通道算：霓虹粉、青这种颜色亮度不高，但看着就是很亮
    float peak = max(max(color.r, color.g), color.b);
    gl_FragColor = vec4(color * smoothstep(uThreshold, uThreshold + 0.45, peak), 1.0);
  }
`

/** 横向或纵向糊开一遍。两遍连起来就是一圈光晕 */
const BLUR_FRAGMENT = /* glsl */ `
  uniform sampler2D tSource;
  uniform vec2 uStep;
  varying vec2 vUv;

  void main() {
    vec3 sum = texture2D(tSource, vUv).rgb * 0.227027;
    for (int i = 1; i < 5; i++) {
      vec2 offset = uStep * float(i);
      float weight = i == 1 ? 0.1945946 : i == 2 ? 0.1216216 : i == 3 ? 0.054054 : 0.016216;
      sum += (texture2D(tSource, vUv + offset).rgb + texture2D(tSource, vUv - offset).rgb) * weight;
    }
    gl_FragColor = vec4(sum, 1.0);
  }
`

const COMPOSITE_FRAGMENT = /* glsl */ `
  uniform sampler2D tColor;
  uniform sampler2D tNormal;
  uniform sampler2D tDepth;
  uniform sampler2D tMask;
  uniform sampler2D tBloom;
  uniform vec2 uTexel;
  uniform vec2 uOffset;
  uniform float uScale;
  uniform float uNear;
  uniform float uFar;
  uniform vec3 uSwatches[${MAX_SWATCHES}];
  uniform int uCount;
  uniform vec3 uInk;
  uniform vec3 uHoverA;
  uniform vec3 uHoverB;
  uniform float uDither;
  uniform float uTime;
  uniform float uHover;
  uniform float uBloom;
  uniform float uQuantize;
  uniform float uLine;
  uniform float uFold;
  varying vec2 vUv;

  vec3 toSRGB(vec3 c) {
    return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
  }

  float linearDepth(float bufferDepth) {
    float z = bufferDepth * 2.0 - 1.0;
    return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear));
  }

  // 轮廓：旁边那一格在更靠后的东西上（离镜头远了 6 厘米以上），这一格就是某个物件的边
  float rim(vec2 uv, float depth) {
    return step(depth + 0.06, linearDepth(texture2D(tDepth, uv).x));
  }

  // 折痕：法线突然转了一个角度，比如桌子的顶面和前面
  float crease(vec2 uv, vec3 normal) {
    return smoothstep(0.5, 0.7, length(texture2D(tNormal, uv).rgb - normal) * 2.0);
  }

  float bayer2(vec2 a) {
    a = floor(a);
    return fract(a.x / 2.0 + a.y * a.y * 0.75);
  }

  float bayer4(vec2 a) {
    return bayer2(0.5 * a) * 0.25 + bayer2(a);
  }

  // 吸附到色板上最接近的颜色。距离按人眼对绿光更敏感来加权
  vec3 quantize(vec3 c) {
    float best = 1e9;
    vec3 found = uSwatches[0];
    for (int i = 0; i < ${MAX_SWATCHES}; i++) {
      if (i >= uCount) break;
      vec3 p = uSwatches[i];
      vec3 d = c - p;
      float red = 0.5 * (p.r + c.r);
      float dist = (2.0 + red) * d.r * d.r + 4.0 * d.g * d.g + (3.0 - red) * d.b * d.b;
      if (dist < best) {
        best = dist;
        found = p;
      }
    }
    return found;
  }

  void main() {
    // 先算出这是低分辨率画面上的哪一个像素
    vec2 px = floor((gl_FragCoord.xy - uOffset) / uScale);
    vec2 uv = (px + 0.5) * uTexel;
    vec3 raw = texture2D(tColor, uv).rgb + texture2D(tBloom, uv).rgb * uBloom;
    vec3 color = toSRGB(raw);

    // 取色的时候只要吸附色板之前的颜色
    if (uQuantize < 0.5) {
      gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
      return;
    }

    vec3 normal = texture2D(tNormal, uv).rgb;
    float depth = linearDepth(texture2D(tDepth, uv).x);
    vec2 x = vec2(uTexel.x, 0.0);
    vec2 y = vec2(0.0, uTexel.y);
    float line = 0.0;
    float fold = 0.0;
    // 斜角也要比，不然只有一个像素宽的侧面描出来的边是一段一段的
    for (int i = 0; i < 8; i++) {
      vec2 direction = i == 0 ? x : i == 1 ? -x : i == 2 ? y : i == 3 ? -y : i == 4 ? x + y : i == 5 ? x - y : i == 6 ? -x + y : -x - y;
      line = max(line, rim(uv + direction, depth));
      fold = max(fold, crease(uv + direction, normal));
    }

    // 悬停：沿着物件的轮廓描一圈一闪一闪的边
    float mask = texture2D(tMask, uv).r;
    float around = max(max(texture2D(tMask, uv + x).r, texture2D(tMask, uv - x).r), max(texture2D(tMask, uv + y).r, texture2D(tMask, uv - y).r));
    float ring = uHover * (1.0 - mask) * around;

    color += (bayer4(px) - 0.5) * uDither;
    color = quantize(color);
    // 轮廓线比折痕深。都是把颜色往墨色上压，不是直接画一条黑线
    color = mix(color, uInk, max(line * uLine, fold * uFold));
    color = mix(color, step(0.5, fract(uTime * 2.5)) > 0.5 ? uHoverA : uHoverB, ring);
    gl_FragColor = vec4(color, 1.0);
  }
`

export class PixelPipeline {
  private readonly depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType)
  private readonly color: THREE.WebGLRenderTarget
  private readonly normal: THREE.WebGLRenderTarget
  private readonly mask: THREE.WebGLRenderTarget
  private readonly bright: THREE.WebGLRenderTarget
  private readonly blurA: THREE.WebGLRenderTarget
  private readonly blurB: THREE.WebGLRenderTarget
  /** 取色用的小画面：吸附色板之前的颜色按普通 8 位存进来，好读回主线程 */
  private readonly probe: THREE.WebGLRenderTarget
  private readonly normalMaterial = new THREE.ShaderMaterial({
    vertexShader: NORMAL_VERTEX,
    fragmentShader: NORMAL_FRAGMENT,
  })
  /** 蒙版只关心形状，所以全场用同一个纯白材质覆盖 */
  private readonly maskMaterial = new THREE.MeshBasicMaterial()
  private readonly brightMaterial = new THREE.ShaderMaterial({
    vertexShader: QUAD_VERTEX,
    fragmentShader: BRIGHT_FRAGMENT,
    uniforms: { tColor: { value: null }, uThreshold: { value: 1.0 } },
    depthTest: false,
    depthWrite: false,
  })
  private readonly blurMaterial = new THREE.ShaderMaterial({
    vertexShader: QUAD_VERTEX,
    fragmentShader: BLUR_FRAGMENT,
    uniforms: { tSource: { value: null }, uStep: { value: new THREE.Vector2() } },
    depthTest: false,
    depthWrite: false,
  })
  private readonly composite: THREE.ShaderMaterial
  private readonly quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2))
  private readonly quadScene = new THREE.Scene()
  private readonly quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private width = 1
  private height = 1
  private originX = 0
  private originY = 0
  /** 放大到屏幕时，一个画面像素占多少格；除不完的几格平分到两边 */
  private scale = 1
  private restX = 0
  private restY = 0

  constructor() {
    const sharp = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }
    const soft = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }
    this.color = new THREE.WebGLRenderTarget(1, 1, { ...sharp, type: THREE.HalfFloatType, depthTexture: this.depthTexture })
    this.normal = new THREE.WebGLRenderTarget(1, 1, sharp)
    this.mask = new THREE.WebGLRenderTarget(1, 1, sharp)
    this.bright = new THREE.WebGLRenderTarget(1, 1, { ...soft, type: THREE.HalfFloatType })
    this.blurA = new THREE.WebGLRenderTarget(1, 1, { ...soft, type: THREE.HalfFloatType })
    this.blurB = new THREE.WebGLRenderTarget(1, 1, { ...soft, type: THREE.HalfFloatType })
    this.probe = new THREE.WebGLRenderTarget(1, 1, { ...sharp, type: THREE.UnsignedByteType, depthBuffer: false })
    this.composite = new THREE.ShaderMaterial({
      vertexShader: QUAD_VERTEX,
      fragmentShader: COMPOSITE_FRAGMENT,
      uniforms: {
        tColor: { value: this.color.texture },
        tNormal: { value: this.normal.texture },
        tDepth: { value: this.depthTexture },
        tMask: { value: this.mask.texture },
        tBloom: { value: this.blurB.texture },
        uTexel: { value: new THREE.Vector2() },
        uOffset: { value: new THREE.Vector2() },
        uScale: { value: 1 },
        uNear: { value: 0.1 },
        uFar: { value: 100 },
        uSwatches: { value: [] },
        uCount: { value: 0 },
        uInk: { value: new THREE.Vector3() },
        uHoverA: { value: new THREE.Vector3(1, 1, 1) },
        uHoverB: { value: new THREE.Vector3() },
        uDither: { value: 0.05 },
        uTime: { value: 0 },
        uHover: { value: 0 },
        uBloom: { value: 0.3 },
        uQuantize: { value: 1 },
        uLine: { value: 0.3 },
        uFold: { value: 0.1 },
      },
      depthTest: false,
      depthWrite: false,
    })
    this.quad.material = this.composite
    this.quad.frustumCulled = false
    this.quadScene.add(this.quad)
    // 色板要等第一帧画完才能取，所以先垫一个占位的，免得第一次出画时着色器里是空数组
    this.setSwatches(['#808080'])
  }

  /** 低分辨率画面的像素数 */
  get size() {
    return { w: this.width, h: this.height }
  }

  /**
   * 画面像素格子的原点（像素数）。放大后除不完的几像素平分到两边，
   * 所以第 0 个像素并不在画布的左上角，给墙上的东西对齐格子时要用到。
   */
  get origin() {
    return { x: this.originX, y: this.originY }
  }

  /** 色板：sRGB 十六进制颜色，写进 shader 时不再做颜色空间换算 */
  setSwatches(hexes: string[]) {
    const swatches = Array.from({ length: MAX_SWATCHES }, (_, i) => toDisplay(hexes[i] ?? hexes[0] ?? '#000000'))
    this.composite.uniforms.uSwatches.value = swatches
    this.composite.uniforms.uCount.value = Math.min(hexes.length, MAX_SWATCHES)
  }

  /** 描边色、轮廓和折痕各压多深（0 到 1），以及悬停时轮换闪烁的两种颜色 */
  setInk(ink: string, hoverA: string, hoverB: string, line: number, fold: number) {
    const uniforms = this.composite.uniforms
    uniforms.uLine.value = line
    uniforms.uFold.value = fold
    uniforms.uInk.value.copy(toDisplay(ink))
    uniforms.uHoverA.value.copy(toDisplay(hoverA))
    uniforms.uHoverB.value.copy(toDisplay(hoverB))
  }

  /** width、height 是画布的 CSS 像素数。放大倍数取整，色块才是正方形 */
  setSize(width: number, height: number, pixelRatio: number) {
    const scale = Math.max(1, Math.round(CSS_PER_PIXEL * pixelRatio))
    const w = Math.max(1, Math.floor((width * pixelRatio) / scale))
    const h = Math.max(1, Math.floor((height * pixelRatio) / scale))
    this.width = w
    this.height = h
    this.color.setSize(w, h)
    this.normal.setSize(w, h)
    this.mask.setSize(w, h)
    this.bright.setSize(w, h)
    this.blurA.setSize(w, h)
    this.blurB.setSize(w, h)
    this.probe.setSize(w, h)
    const uniforms = this.composite.uniforms
    uniforms.uTexel.value.set(1 / w, 1 / h)
    this.scale = scale
    // 除不完的几像素平分到两边
    this.restX = Math.floor((width * pixelRatio - w * scale) / 2)
    this.restY = Math.floor((height * pixelRatio - h * scale) / 2)
    this.originX = this.restX / scale
    this.originY = this.restY / scale
  }

  setView(near: number, far: number) {
    this.composite.uniforms.uNear.value = near
    this.composite.uniforms.uFar.value = far
  }

  /** 用一块盖满屏幕的平面跑一遍全屏着色器 */
  private pass(renderer: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget, material: THREE.Material) {
    this.quad.material = material
    renderer.setRenderTarget(target)
    renderer.render(this.quadScene, this.quadCamera)
  }

  /** 场景画进低分辨率画面，再算出光晕。不碰屏幕 */
  private draw(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, hover: boolean) {
    // 法线和蒙版这两遍用不上阴影，阴影只在正式出画那遍更新
    renderer.shadowMap.autoUpdate = false
    scene.overrideMaterial = this.normalMaterial
    renderer.setRenderTarget(this.normal)
    renderer.render(scene, camera)

    if (hover) {
      // 只看悬停层：相机临时换成只看得到被悬停的物件
      const layers = camera.layers.mask
      camera.layers.set(HOVER_LAYER)
      scene.overrideMaterial = this.maskMaterial
      renderer.setRenderTarget(this.mask)
      renderer.render(scene, camera)
      camera.layers.mask = layers
    }
    scene.overrideMaterial = null
    renderer.shadowMap.autoUpdate = true
    renderer.shadowMap.needsUpdate = true

    renderer.setRenderTarget(this.color)
    renderer.render(scene, camera)

    this.brightMaterial.uniforms.tColor.value = this.color.texture
    this.pass(renderer, this.bright, this.brightMaterial)
    const step = this.blurMaterial.uniforms.uStep.value
    this.blurMaterial.uniforms.tSource.value = this.bright.texture
    step.set(1.6 / this.width, 0)
    this.pass(renderer, this.blurA, this.blurMaterial)
    this.blurMaterial.uniforms.tSource.value = this.blurA.texture
    step.set(0, 1.6 / this.height)
    this.pass(renderer, this.blurB, this.blurMaterial)
  }

  private compositeTo(renderer: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget | null, hover: boolean, time: number, quantize: boolean) {
    const uniforms = this.composite.uniforms
    uniforms.uHover.value = hover ? 1 : 0
    uniforms.uTime.value = time
    uniforms.uQuantize.value = quantize ? 1 : 0
    // 上一遍（模糊）换了材质，这里要换回来
    this.quad.material = this.composite
    // 画到屏幕上要放大；取色画面和低分辨率画面一样大，一格就是一格，不用放大
    const zoom = target === null ? this.scale : 1
    uniforms.uScale.value = zoom
    uniforms.uOffset.value.set(target === null ? this.restX : 0, target === null ? this.restY : 0)
    renderer.setRenderTarget(target)
    renderer.render(this.quadScene, this.quadCamera)
  }

  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, hover: boolean, time: number) {
    this.draw(renderer, scene, camera, hover)
    this.compositeTo(renderer, null, hover, time, true)
  }

  /**
   * 用另一台相机画一遍，把吸附色板之前的颜色读回来（sRGB，每像素 4 个字节，宽高和 size 一样）。
   * 只在换配色、开关灯的时候调用，会有一次同步读取的停顿。
   */
  capture(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera): Uint8Array | null {
    this.draw(renderer, scene, camera, false)
    const w = this.probe.width
    const h = this.probe.height
    const bytes = new Uint8Array(w * h * 4)
    try {
      this.compositeTo(renderer, this.probe, false, 0, false)
      renderer.readRenderTargetPixels(this.probe, 0, 0, w, h, bytes)
    } catch {
      return null
    } finally {
      renderer.setRenderTarget(null)
    }
    return bytes
  }
}

/**
 * 把画面里实际出现的颜色归成最多 count 种（中位切分）。
 * 画面大的地方分到的颜色多；亮着的灯、霓虹这些面积小但很扎眼的颜色，因为离别的颜色远，也会自己占一格。
 */
export function clusterColors(bytes: Uint8Array, count: number): string[] {
  // 先按每通道 5 位做个直方图，后面都在直方图上算
  const size = 32768
  const sum = new Float64Array(size * 3)
  const weight = new Float64Array(size)
  for (let i = 0; i < bytes.length; i += 4) {
    const index = ((bytes[i] >> 3) << 10) | ((bytes[i + 1] >> 3) << 5) | (bytes[i + 2] >> 3)
    sum[index * 3] += bytes[i]
    sum[index * 3 + 1] += bytes[i + 1]
    sum[index * 3 + 2] += bytes[i + 2]
    weight[index] += 1
  }
  const mean = new Float64Array(size * 3)
  const bins: number[] = []
  for (let i = 0; i < size; i++) {
    if (weight[i] === 0) continue
    for (let c = 0; c < 3; c++) mean[i * 3 + c] = sum[i * 3 + c] / weight[i]
    bins.push(i)
  }

  interface Box {
    items: number[]
    total: number
    /** 最宽的那个通道的范围，和是哪个通道 */
    spread: number
    axis: number
  }
  const measure = (items: number[]): Box => {
    let total = 0
    let spread = 0
    let axis = 0
    for (let c = 0; c < 3; c++) {
      let low = 255
      let high = 0
      for (const i of items) {
        const v = mean[i * 3 + c]
        if (v < low) low = v
        if (v > high) high = v
        total += c === 0 ? weight[i] : 0
      }
      if (high - low > spread) {
        spread = high - low
        axis = c
      }
    }
    return { items, total, spread, axis }
  }
  const boxes: Box[] = bins.length ? [measure(bins)] : []

  while (boxes.length < count) {
    // 每次切颜色最多、面积最大的那一箱
    let pick = -1
    let best = 0
    for (let i = 0; i < boxes.length; i++) {
      const score = boxes[i].total * boxes[i].spread
      if (boxes[i].items.length > 1 && boxes[i].spread >= 6 && score > best) {
        best = score
        pick = i
      }
    }
    if (pick < 0) break
    const box = boxes[pick]
    const axis = box.axis
    box.items.sort((a, b) => mean[a * 3 + axis] - mean[b * 3 + axis])
    // 按像素数从中间切开
    let seen = 0
    let cut = 0
    while (cut < box.items.length - 1 && seen * 2 < box.total) seen += weight[box.items[cut++]]
    boxes.splice(pick, 1, measure(box.items.slice(0, cut)), measure(box.items.slice(cut)))
  }

  return boxes.map((box) => {
    let r = 0
    let g = 0
    let b = 0
    for (const i of box.items) {
      r += sum[i * 3]
      g += sum[i * 3 + 1]
      b += sum[i * 3 + 2]
    }
    const hex = (n: number) => Math.round(Math.min(255, Math.max(0, n / box.total))).toString(16).padStart(2, '0')
    return `#${hex(r)}${hex(g)}${hex(b)}`
  })
}

/** 十六进制颜色 → 屏幕上的 RGB（0 到 1） */
function toDisplay(hex: string) {
  const n = Number.parseInt(hex.slice(1), 16)
  return new THREE.Vector3(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255)
}
