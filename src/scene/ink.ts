import * as THREE from 'three'

/**
 * 黑白漫画的“三渲二”后期。场景画三遍：
 * 1. 每个像素的视线空间法线
 * 2. 正常的颜色和深度
 * 3. 合成：比较周围像素的法线和深度画出墨线，再把亮度转成网点
 */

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
  uniform vec2 uTexel;
  uniform float uNear;
  uniform float uFar;
  uniform float uCell;
  uniform vec3 uPaper;
  uniform vec3 uInk;
  varying vec2 vUv;

  float linearDepth(float bufferDepth) {
    float z = bufferDepth * 2.0 - 1.0;
    return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear));
  }

  // 和中心像素相比，法线转了多少、深度差了多少。任一项明显就算一条墨线
  float lineTo(vec2 uv, vec3 normal, float depth) {
    vec4 n = texture2D(tNormal, uv);
    float d = linearDepth(texture2D(tDepth, uv).x);
    float normalJump = length(n.rgb - normal) * 2.0;
    float depthJump = abs(d - depth) / min(d, depth);
    return max(smoothstep(0.45, 0.7, normalJump), smoothstep(0.004, 0.012, depthJump));
  }

  // 外轮廓：一侧是房间、另一侧是空背景。贴着背景的边画得比房间内部的线粗
  float rimTo(vec2 uv, float background) {
    float d = linearDepth(texture2D(tDepth, uv).x);
    return abs(background - step(uFar - 1.0, d));
  }

  void main() {
    gl_FragColor = texture2D(tColor, vUv);
    #include <colorspace_fragment>
    vec3 shade = gl_FragColor.rgb;

    vec3 normal = texture2D(tNormal, vUv).rgb;
    float depth = linearDepth(texture2D(tDepth, vUv).x);
    vec2 x = vec2(uTexel.x, 0.0);
    vec2 y = vec2(0.0, uTexel.y);
    float line = 0.0;
    line = max(line, lineTo(vUv + x, normal, depth));
    line = max(line, lineTo(vUv - x, normal, depth));
    line = max(line, lineTo(vUv + y, normal, depth));
    line = max(line, lineTo(vUv - y, normal, depth));
    line = max(line, lineTo(vUv + x + y, normal, depth));
    line = max(line, lineTo(vUv + x - y, normal, depth));
    line = max(line, lineTo(vUv - x + y, normal, depth));
    line = max(line, lineTo(vUv - x - y, normal, depth));

    float background = step(uFar - 1.0, depth);
    vec2 X = x * 2.0;
    vec2 Y = y * 2.0;
    line = max(line, rimTo(vUv + X, background));
    line = max(line, rimTo(vUv - X, background));
    line = max(line, rimTo(vUv + Y, background));
    line = max(line, rimTo(vUv - Y, background));
    line = max(line, rimTo(vUv + X + Y, background));
    line = max(line, rimTo(vUv + X - Y, background));
    line = max(line, rimTo(vUv - X + Y, background));
    line = max(line, rimTo(vUv - X - Y, background));

    // 网点：越暗墨点越大，墨点盖住的面积比例等于暗度
    float luminance = dot(shade, vec3(0.2126, 0.7152, 0.0722));
    float darkness = clamp((0.95 - luminance) / 0.6, 0.0, 1.0);
    float radius = darkness <= 0.785 ? sqrt(darkness / 3.14159) : 0.5 + (darkness - 0.785) * 0.963;
    mat2 turn = mat2(0.70711, -0.70711, 0.70711, 0.70711);
    float distanceToDot = length(fract(turn * gl_FragCoord.xy / uCell) - 0.5);
    float tone = radius > 0.001 ? 1.0 - smoothstep(radius - 0.07, radius + 0.07, distanceToDot) : 0.0;

    gl_FragColor = vec4(mix(uPaper, uInk, max(tone, line)), 1.0);
  }
`

export class InkPipeline {
  private readonly depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType)
  private readonly color: THREE.WebGLRenderTarget
  private readonly normal: THREE.WebGLRenderTarget
  private readonly normalMaterial = new THREE.ShaderMaterial({
    vertexShader: NORMAL_VERTEX,
    fragmentShader: NORMAL_FRAGMENT,
  })
  private readonly composite: THREE.ShaderMaterial
  private readonly quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2))
  private readonly quadScene = new THREE.Scene()
  private readonly quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)

  constructor(pixelRatio: number) {
    this.color = new THREE.WebGLRenderTarget(1, 1, { depthTexture: this.depthTexture, samples: 4 })
    this.normal = new THREE.WebGLRenderTarget(1, 1, { samples: 4 })
    this.composite = new THREE.ShaderMaterial({
      vertexShader: COMPOSITE_VERTEX,
      fragmentShader: COMPOSITE_FRAGMENT,
      uniforms: {
        tColor: { value: this.color.texture },
        tNormal: { value: this.normal.texture },
        tDepth: { value: this.depthTexture },
        uTexel: { value: new THREE.Vector2() },
        uNear: { value: 0.1 },
        uFar: { value: 100 },
        // 网点单元的大小：屏幕像素越密，单元也跟着放大，看起来粗细一致
        uCell: { value: 3 * pixelRatio },
        uPaper: { value: new THREE.Color('#f6f3ea').convertLinearToSRGB() },
        uInk: { value: new THREE.Color('#141414').convertLinearToSRGB() },
      },
      depthTest: false,
      depthWrite: false,
    })
    this.quad.material = this.composite
    this.quad.frustumCulled = false
    this.quadScene.add(this.quad)
  }

  /** width、height 是画布的实际像素数（已含像素比） */
  setSize(width: number, height: number) {
    this.color.setSize(width, height)
    this.normal.setSize(width, height)
    this.composite.uniforms.uTexel.value.set(1 / width, 1 / height)
  }

  setView(near: number, far: number) {
    this.composite.uniforms.uNear.value = near
    this.composite.uniforms.uFar.value = far
  }

  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    scene.overrideMaterial = this.normalMaterial
    renderer.setRenderTarget(this.normal)
    renderer.render(scene, camera)
    scene.overrideMaterial = null

    renderer.setRenderTarget(this.color)
    renderer.render(scene, camera)

    renderer.setRenderTarget(null)
    renderer.render(this.quadScene, this.quadCamera)
  }
}
