// Shared materials: soft cel shading, screen-door fading for occluders, outlines.
import * as THREE from 'three';

let gradient = null;
export function toonGradient() {
  if (gradient) return gradient;
  const data = new Uint8Array([150, 150, 150, 255, 205, 205, 205, 255, 240, 240, 240, 255, 255, 255, 255, 255]);
  gradient = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
  gradient.minFilter = gradient.magFilter = THREE.NearestFilter;
  gradient.needsUpdate = true;
  return gradient;
}

export function toon(params) {
  return new THREE.MeshToonMaterial({ gradientMap: toonGradient(), ...params });
}

// Converts a loaded PBR material into a matte cel-shaded one, preserving its colors/texture.
const convCache = new Map();
export function toToon(mat) {
  if (!mat || mat.isMeshToonMaterial || mat.isMeshBasicMaterial) return mat;
  if (convCache.has(mat)) return convCache.get(mat);
  const m = toon({
    color: mat.color ? mat.color.clone() : new THREE.Color(1, 1, 1),
    map: mat.map || null, transparent: mat.transparent, opacity: mat.opacity,
    alphaTest: mat.alphaTest, side: mat.side, vertexColors: mat.vertexColors,
  });
  if (m.map) m.map.colorSpace = THREE.SRGBColorSpace;
  m.name = mat.name;
  convCache.set(mat, m);
  return m;
}

// ---- Screen-door (dithered) fading. Works with instancing and needs no sorting. ----
const DITHER = `
float dqBayer(vec2 p){ vec2 q = mod(floor(p), 4.0);
  int i = int(q.x) + int(q.y) * 4;
  float m[16] = float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
  for(int k=0;k<16;k++){ if(k==i) return (m[k]+0.5)/16.0; } return 0.5; }
`;
export function makeFadeable(mat, mode) {
  // mode: 'instanced' -> per-instance attribute aFade; 'uniform' -> material.userData.fade.value
  const m = mat.clone();
  m.userData.fade = { value: 1 };
  m.onBeforeCompile = sh => {
    sh.uniforms.uFade = m.userData.fade;
    if (mode === 'instanced') {
      sh.vertexShader = 'attribute float aFade;\nvarying float vFade;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFade = aFade;');
    } else {
      sh.vertexShader = 'uniform float uFade;\nvarying float vFade;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFade = uFade;');
    }
    sh.fragmentShader = 'varying float vFade;\n' + DITHER + sh.fragmentShader.replace('void main() {', 'void main() {\n if (vFade < 0.995 && dqBayer(gl_FragCoord.xy) > vFade) discard;');
  };
  m.customProgramCacheKey = () => 'fade-' + mode;
  return m;
}

// Inverted-hull outline for procedural characters (front-face culled shell).
const outlineMat = new THREE.MeshBasicMaterial({ color: 0x1a1426, side: THREE.BackSide });
export function addOutline(mesh, thickness = 0.04) {
  const o = new THREE.Mesh(mesh.geometry, outlineMat);
  o.scale.setScalar(1 + thickness / Math.max(0.1, mesh.geometry.boundingSphere?.radius || 0.3));
  o.name = 'outline'; o.castShadow = false;
  mesh.add(o);
  return o;
}

// Soft round contact shadow decal.
let contactTex = null;
export function contactShadow(radius = 0.5, opacity = 0.28) {
  if (!contactTex) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 2, 32, 32, 31);
    gr.addColorStop(0, 'rgba(60,40,90,1)'); gr.addColorStop(1, 'rgba(60,40,90,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    contactTex = new THREE.CanvasTexture(c);
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2),
    new THREE.MeshBasicMaterial({ map: contactTex, transparent: true, opacity, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.renderOrder = 1; m.name = 'contactShadow';
  return m;
}
