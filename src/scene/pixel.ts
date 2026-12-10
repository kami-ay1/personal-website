import * as THREE from 'three'
import { MAX_SWATCHES } from './palette'

/**
 * 8-bit 像素风的后期。场景先用很低的分辨率画出来，再整倍放大：
 * 1. 每个像素的视线空间法线（用来描边）
 * 2. 正常的颜色和深度
 * 3. 合成：吸附到一小块色板上，渐变处用抖动花纹过渡，描一圈边，最后不插值地放大到屏幕
 */

/** 悬停的物件额外放在这一层，描边时只画它们 */
export const HOVER_LAYER = 1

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

const COMPOSITE_VERTEX = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`

const COMPOSITE_FRAGMENT = /* glsl */ `
  uniform sampler2D tColor;
  uniform sampler2D tNormal;
  uniform sampler2D tDepth;
  uniform sampler2D tMask;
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
  varying vec2 vUv;

  vec3 toSRGB(vec3 c) {
    return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
  }

  float linearDepth(float bufferDepth) {
    float z = bufferDepth * 2.0 - 1.0;
    return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear));
  }

  // 和中心像素相比，法线转了很多、或者深度差了很多，中间就算一条描边
  float edge(vec2 uv, vec3 normal, float depth) {
    vec4 n = texture2D(tNormal, uv);
    float d = linearDepth(texture2D(tDepth, uv).x);
    float normalJump = length(n.rgb - normal) * 2.0;
    float depthJump = abs(d - depth) / min(d, depth);
    return max(step(0.6, normalJump), step(0.012, depthJump));
  }

  // 4×4 的有序抖动：两种颜色之间的过渡变成棋盘小格子，而不是渐变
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
    vec3 color = toSRGB(texture2D(tColor, uv).rgb);

    vec3 normal = texture2D(tNormal, uv).rgb;
    float depth = linearDepth(texture2D(tDepth, uv).x);
    vec2 x = vec2(uTexel.x, 0.0);
    vec2 y = vec2(0.0, uTexel.y);
    float line = edge(uv + x, normal, depth);
    line = max(line, edge(uv - x, normal, depth));
    line = max(line, edge(uv + y, normal, depth));
    line = max(line, edge(uv - y, normal, depth));
    // 斜角也要比，不然只有一个像素宽的侧面描出来的边是一段一段的
    line = max(line, edge(uv + x + y, normal, depth));
    line = max(line, edge(uv + x - y, normal, depth));
    line = max(line, edge(uv - x + y, normal, depth));
    line = max(line, edge(uv - x - y, normal, depth));

    // 悬停：沿着物件的轮廓描一圈一闪一闪的边
    float mask = texture2D(tMask, uv).r;
    float around = max(max(texture2D(tMask, uv + x).r, texture2D(tMask, uv - x).r), max(texture2D(tMask, uv + y).r, texture2D(tMask, uv - y).r));
    float ring = uHover * (1.0 - mask) * around;

    color += (bayer4(px) - 0.5) * uDither;
    color = quantize(color);
    color = mix(color, uInk, line);
    color = mix(color, step(0.5, fract(uTime * 2.5)) > 0.5 ? uHoverA : uHoverB, ring);
    gl_FragColor = vec4(color, 1.0);
  }
`

export class PixelPipeline {
  private readonly depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType)
  private readonly color: THREE.WebGLRenderTarget
  private readonly normal: THREE.WebGLRenderTarget
  private readonly mask: THREE.WebGLRenderTarget
  private readonly normalMaterial = new THREE.ShaderMaterial({
    vertexShader: NORMAL_VERTEX,
    fragmentShader: NORMAL_FRAGMENT,
  })
  /** 蒙版只关心形状，所以全场用同一个纯白材质覆盖 */
  private readonly maskMaterial = new THREE.MeshBasicMaterial()
  private readonly composite: THREE.ShaderMaterial
  private readonly quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2))
  private readonly quadScene = new THREE.Scene()
  private readonly quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private readonly targetHeight: number

  /** targetHeight：低分辨率画面的高度大约多少个像素，越小色块越大 */
  constructor(targetHeight: number) {
    this.targetHeight = targetHeight
    const sharp = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }
    this.color = new THREE.WebGLRenderTarget(1, 1, { ...sharp, type: THREE.HalfFloatType, depthTexture: this.depthTexture })
    this.normal = new THREE.WebGLRenderTarget(1, 1, sharp)
    this.mask = new THREE.WebGLRenderTarget(1, 1, sharp)
    this.composite = new THREE.ShaderMaterial({
      vertexShader: COMPOSITE_VERTEX,
      fragmentShader: COMPOSITE_FRAGMENT,
      uniforms: {
        tColor: { value: this.color.texture },
        tNormal: { value: this.normal.texture },
        tDepth: { value: this.depthTexture },
        tMask: { value: this.mask.texture },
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
        uDither: { value: 0.06 },
        uTime: { value: 0 },
        uHover: { value: 0 },
      },
      depthTest: false,
      depthWrite: false,
    })
    this.quad.material = this.composite
    this.quad.frustumCulled = false
    this.quadScene.add(this.quad)
  }

  /** 色板：sRGB 十六进制颜色，写进 shader 时不再做颜色空间换算 */
  setSwatches(hexes: string[]) {
    const swatches = Array.from({ length: MAX_SWATCHES }, (_, i) => toDisplay(hexes[i] ?? hexes[0] ?? '#000000'))
    this.composite.uniforms.uSwatches.value = swatches
    this.composite.uniforms.uCount.value = Math.min(hexes.length, MAX_SWATCHES)
  }

  /** 描边色，以及悬停时轮换闪烁的两种颜色 */
  setInk(ink: string, hoverA: string, hoverB: string) {
    const uniforms = this.composite.uniforms
    uniforms.uInk.value.copy(toDisplay(ink))
    uniforms.uHoverA.value.copy(toDisplay(hoverA))
    uniforms.uHoverB.value.copy(toDisplay(hoverB))
  }

  /** width、height 是画布的实际像素数（已含像素比）。放大倍数取整，色块才是正方形 */
  setSize(width: number, height: number) {
    const scale = Math.max(2, Math.round(height / this.targetHeight))
    const w = Math.max(1, Math.floor(width / scale))
    const h = Math.max(1, Math.floor(height / scale))
    this.color.setSize(w, h)
    this.normal.setSize(w, h)
    this.mask.setSize(w, h)
    const uniforms = this.composite.uniforms
    uniforms.uTexel.value.set(1 / w, 1 / h)
    uniforms.uScale.value = scale
    // 除不尽的几像素平分到两边
    uniforms.uOffset.value.set((width - w * scale) / 2, (height - h * scale) / 2)
  }

  setView(near: number, far: number) {
    this.composite.uniforms.uNear.value = near
    this.composite.uniforms.uFar.value = far
  }

  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, hover: boolean, time: number) {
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
    renderer.setRenderTarget(this.color)
    renderer.render(scene, camera)

    const uniforms = this.composite.uniforms
    uniforms.uHover.value = hover ? 1 : 0
    uniforms.uTime.value = time
    renderer.setRenderTarget(null)
    renderer.render(this.quadScene, this.quadCamera)
  }
}

/** 十六进制颜色 → 屏幕上的 RGB（0 到 1） */
function toDisplay(hex: string) {
  const n = Number.parseInt(hex.slice(1), 16)
  return new THREE.Vector3(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255)
}
