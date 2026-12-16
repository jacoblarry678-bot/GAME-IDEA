import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { screenFov } from './util.js';

/** Full-screen grading pass: vignette, chromatic split on impacts, glitch bands, colour tint. */
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uGlitch: { value: 0 },
    uAberration: { value: 0 },
    uVignette: { value: 0.35 },
    uTint: { value: new THREE.Color(1, 1, 1) },
    uSat: { value: 1 },
    uFlash: { value: 0 },
    uFlashColor: { value: new THREE.Color(1, 1, 1) },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime, uGlitch, uAberration, uVignette, uSat, uFlash;
    uniform vec3 uTint, uFlashColor; varying vec2 vUv;
    float h(float n){ return fract(sin(n)*43758.5453); }
    void main(){
      vec2 uv = vUv;
      if (uGlitch > 0.0) {
        float band = floor(uv.y * 24.0 + floor(uTime * 18.0));
        float r = h(band);
        if (r < uGlitch * 0.6) uv.x += (h(band + 3.1) - 0.5) * 0.12 * uGlitch;
      }
      float ab = uAberration * 0.012 + uGlitch * 0.01;
      vec2 dir = uv - 0.5;
      vec3 c;
      c.r = texture2D(tDiffuse, uv + dir * ab).r;
      c.g = texture2D(tDiffuse, uv).g;
      c.b = texture2D(tDiffuse, uv - dir * ab).b;
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(vec3(l), c, uSat) * uTint;
      float v = smoothstep(0.95, 0.25, length(dir) * (1.0 + uVignette));
      c *= mix(1.0, v, clamp(uVignette * 2.0, 0.0, 1.0));
      c = mix(c, uFlashColor, uFlash);
      gl_FragColor = vec4(c, 1.0);
    }`,
};

export class Engine {
  constructor(canvas, settings) {
    this.canvas = canvas;
    this.settings = settings;
    this.renderer = null;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(settings.get('fov'), 1, 0.1, 900);
    this.clock = new THREE.Clock();
    this.time = 0;
    this.frame = 0;
    this.fps = 60;
    this._fpsAcc = 0;
    this._fpsN = 0;
    this.createRenderer();
    addEventListener('resize', () => this.resize());
    settings.onChange((k) => {
      if (k === 'graphics' || k === '*') this.applyQuality();
      if (k === 'fov' || k === '*') this.applyFov();
    });
  }

  createRenderer() {
    const gfx = this.settings.gfx;
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.composer = new EffectComposer(this.renderer);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.85, 0.55, 0.72);
    this.composer.addPass(this.bloom);
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);
    this.composer.addPass(new OutputPass());
    this.applyQuality(gfx);
  }

  applyQuality() {
    const gfx = this.settings.gfx;
    this.renderer.shadowMap.enabled = gfx.shadows;
    this.bloom.enabled = gfx.bloom;
    this.pixelRatio = Math.min(devicePixelRatio || 1, gfx.pixelRatio);
    this.camera.far = gfx.drawDistance + 300;
    this.camera.updateProjectionMatrix();
    this.resize();
    // materials must recompile when the shadow map toggles
    this.scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => (m.needsUpdate = true)); });
    this.onQuality?.(gfx);
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setPixelRatio(this.pixelRatio || 1);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(this.pixelRatio || 1);
    this.composer.setSize(w, h);
    // bloom at half resolution is plenty and much cheaper
    this.bloom.resolution.set(w / 2, h / 2);
    this.camera.aspect = w / h;
    this.applyFov();
  }

  applyFov() {
    this.camera.fov = screenFov(this.settings.get('fov'), this.camera.aspect);
    this.camera.updateProjectionMatrix();
  }

  render() {
    this.grade.uniforms.uTime.value = this.time;
    this.composer.render();
  }

  tick() {
    const raw = this.clock.getDelta();
    this.frame++;
    this._fpsAcc += raw; this._fpsN++;
    if (this._fpsAcc > 0.5) { this.fps = this._fpsN / this._fpsAcc; this._fpsAcc = 0; this._fpsN = 0; }
    const dt = Math.min(raw, 1 / 20);
    this.realDt = Math.min(raw, 0.25); // wall-clock step for dialogue and cutscene timing
    this.time += dt;
    return dt;
  }
}
