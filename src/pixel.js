// 16-bit pixel renderer.
// The 3D scene is drawn into a small render target (about 240-300 pixels tall), then copied to the canvas through a
// post pass that (1) snaps every colour to the game's fixed palette via a 32x32x32 lookup table, with a light 4x4
// Bayer dither so gradients become pixel-art dithering, and (2) draws 1-pixel dark outlines where depth jumps.
// The canvas itself stays at that low resolution and the browser scales it up by a whole number with
// image-rendering: pixelated, so every game pixel is a crisp square.
// Technique after the diorama look in amirmushichge/pixel-plays and palette lighting in NullTale/LutLight2D
// (ideas only; this code is original).
import * as THREE from 'three';
import { PALETTE } from './data/palette.js';

// Whole-number upscale: about 240-300 game pixels on the short side of the screen.
export function pixelScale(w, h) {
  const short = Math.min(h, w * 1.25);
  return Math.max(2, Math.round(short / 265));
}

function buildLut(hexes) {
  const pal = hexes.map(h => { const c = new THREE.Color(h); return [c.r * 255, c.g * 255, c.b * 255]; });
  // Perceptual-ish weighting so greens/skin tones pick sensible neighbours.
  const N = 32, data = new Uint8Array(N * N * N * 4);
  for (let b = 0; b < N; b++) for (let g = 0; g < N; g++) for (let r = 0; r < N; r++) {
    const R = r * 255 / 31, G = g * 255 / 31, B = b * 255 / 31;
    let best = 0, bd = Infinity;
    for (let i = 0; i < pal.length; i++) {
      const p = pal[i], dr = R - p[0], dg = G - p[1], db = B - p[2], rm = (R + p[0]) / 2;
      const d = (2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db;
      if (d < bd) { bd = d; best = i; }
    }
    const o = ((g) * (N * N) + b * N + r) * 4, p = pal[best];
    data[o] = p[0]; data[o + 1] = p[1]; data[o + 2] = p[2]; data[o + 3] = 255;
  }
  const t = new THREE.DataTexture(data, N * N, N, THREE.RGBAFormat);
  t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true;
  return t;
}

const VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const FRAG = `
precision highp float;
varying vec2 vUv;
uniform sampler2D tColor; uniform sampler2D tDepth; uniform sampler2D tLut;
uniform vec2 res; uniform float dither; uniform float outline; uniform float near; uniform float far; uniform float ortho;
float bayer(vec2 p){ int x = int(mod(p.x,4.0)), y = int(mod(p.y,4.0)); int i = x + y*4;
  int m[16]; m[0]=0;m[1]=8;m[2]=2;m[3]=10;m[4]=12;m[5]=4;m[6]=14;m[7]=6;m[8]=3;m[9]=11;m[10]=1;m[11]=9;m[12]=15;m[13]=7;m[14]=13;m[15]=5;
  for(int k=0;k<16;k++){ if(k==i) return float(m[k])/16.0 - 0.47; } return 0.0; }
float lin(float d){ if (ortho > 0.5) return d * (far - near); float z = d * 2.0 - 1.0; return (2.0 * near * far) / (far + near - z * (far - near)); }
vec3 lut(vec3 c){
  c = clamp(c, 0.0, 1.0) * 31.0;
  vec3 i = floor(c + 0.5);
  vec2 uv = vec2((i.r + i.b * 32.0 + 0.5) / 1024.0, (i.g + 0.5) / 32.0);
  return texture2D(tLut, uv).rgb;
}
void main(){
  vec2 px = 1.0 / res;
  vec4 col = texture2D(tColor, vUv);
  vec3 c = col.rgb;
  // render target holds linear colour; the palette is sRGB
  c = mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
  c += bayer(gl_FragCoord.xy) * dither;
  vec3 q = lut(c);
  if (outline > 0.0) {
    float d = lin(texture2D(tDepth, vUv).r);
    float dm = 0.0;
    dm = max(dm, lin(texture2D(tDepth, vUv + vec2(px.x, 0.0)).r) - d);
    dm = max(dm, lin(texture2D(tDepth, vUv - vec2(px.x, 0.0)).r) - d);
    dm = max(dm, lin(texture2D(tDepth, vUv + vec2(0.0, px.y)).r) - d);
    dm = max(dm, lin(texture2D(tDepth, vUv - vec2(0.0, px.y)).r) - d);
    float edge = step(outline * max(1.0, d * 0.04), dm);
    q = mix(q, lut(q * 0.42 + vec3(0.03, 0.02, 0.06)), edge);
  }
  gl_FragColor = vec4(q, 1.0);
}`;

export class PixelRenderer {
  constructor(renderer, canvas) {
    this.r = renderer; this.canvas = canvas; this.enabled = true;
    this.rt = null; this.scale = 3; this.w = 1; this.h = 1;
    this.lut = buildLut(PALETTE);
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false,
      uniforms: { tColor: { value: null }, tDepth: { value: null }, tLut: { value: this.lut }, res: { value: new THREE.Vector2(1, 1) },
        dither: { value: 0.028 }, outline: { value: 0.35 }, near: { value: 0.5 }, far: { value: 260 }, ortho: { value: 1 } },
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
    this.qscene = new THREE.Scene(); this.qscene.add(this.quad);
    this.qcam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }
  // Sizes the canvas to whole game pixels and returns the CSS size it should be shown at.
  resize(w, h) {
    this.scale = this.enabled ? pixelScale(w, h) : 1;
    this.w = Math.ceil(w / this.scale); this.h = Math.ceil(h / this.scale);
    this.r.setPixelRatio(1);
    this.r.setSize(this.w, this.h, false);
    this.canvas.style.width = this.w * this.scale + 'px'; this.canvas.style.height = this.h * this.scale + 'px';
    if (this.rt) this.rt.dispose();
    const depth = new THREE.DepthTexture(this.w, this.h); depth.type = THREE.UnsignedIntType;
    this.rt = new THREE.WebGLRenderTarget(this.w, this.h, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: depth, depthBuffer: true, samples: 0, type: THREE.HalfFloatType });
    this.mat.uniforms.res.value.set(this.w, this.h);
  }
  // World units per game pixel for an orthographic camera of the given visible height.
  texel(viewH) { return viewH / this.h; }
  render(scene, camera, opts = {}) {
    const u = this.mat.uniforms;
    u.ortho.value = camera.isOrthographicCamera ? 1 : 0; u.near.value = camera.near; u.far.value = camera.far;
    u.outline.value = opts.outline ?? (camera.isOrthographicCamera ? 0.35 : 0.6);
    u.dither.value = opts.dither ?? 0.028;
    this.r.setRenderTarget(this.rt); this.r.render(scene, camera);
    this.r.setRenderTarget(null);
    u.tColor.value = this.rt.texture; u.tDepth.value = this.rt.depthTexture;
    this.r.render(this.qscene, this.qcam);
  }
}
