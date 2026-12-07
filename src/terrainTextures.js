// Hand-painted terrain textures (Beach, Grass, Mud, Ice, Water, Desert, Fire Grass, Burned Earth, Magical Forest sets)
// blended per-vertex into the cel-shaded terrain, softened toward the pastel palette.
import * as THREE from 'three';
import { assetUrl } from './assets.js';

export const TERRAIN_LAYERS = ['grass', 'forest', 'path', 'sand', 'plaza', 'rock', 'snow', 'ice', 'crater', 'cave', 'wet', 'fire', 'ridge'];
// Layers shown as luminance detail over the vertex color (keeps lavender rock/cave pastel).
const LUMA_LAYERS = [5, 8, 9];
export const terrainUniforms = { uStrength: { value: 0.9 } };
// 128 px per 7-unit tile is about one texel per game pixel at the default zoom, so ground detail reads as pixel art.
const SIZE = 128;

function loadImage(url) {
  return new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('Missing texture ' + url)); im.src = assetUrl(url); });
}
export async function loadLayerArray(onMissing) {
  const n = TERRAIN_LAYERS.length, data = new Uint8Array(SIZE * SIZE * 4 * n);
  const cv = document.createElement('canvas'); cv.width = cv.height = SIZE; const g = cv.getContext('2d', { willReadFrequently: true }); g.imageSmoothingEnabled = false;
  for (let i = 0; i < n; i++) {
    try { const im = await loadImage(`assets/terrain/${TERRAIN_LAYERS[i]}.png`); g.drawImage(im, 0, 0, SIZE, SIZE); }
    catch (e) { onMissing?.(`assets/terrain/${TERRAIN_LAYERS[i]}.png`); g.fillStyle = '#ffffff'; g.fillRect(0, 0, SIZE, SIZE); }
    data.set(g.getImageData(0, 0, SIZE, SIZE).data, i * SIZE * SIZE * 4);
  }
  const t = new THREE.DataArrayTexture(data, SIZE, SIZE, n);
  t.format = THREE.RGBAFormat; t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestMipmapNearestFilter;
  t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

export function applyTerrainTextures(material, layers) {
  material.onBeforeCompile = sh => {
    sh.uniforms.uLayers = { value: layers }; sh.uniforms.uStrength = terrainUniforms.uStrength;
    sh.vertexShader = 'attribute vec4 aW0, aW1, aW2, aW3;\nvarying vec4 vW0, vW1, vW2, vW3;\nvarying vec2 vXZ;\n' +
      sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vW0 = aW0; vW1 = aW1; vW2 = aW2; vW3 = aW3; vXZ = position.xz;');
    // Pixel-art tile edges: each game pixel shows the single strongest layer, with a dithered border
    // (noise fixed to a world-space grid of 18 texels per unit so it doesn't crawl as the camera moves).
    const body = TERRAIN_LAYERS.map((_, i) => {
      const w = `vW${Math.floor(i / 4)}.${'xyzw'[i % 4]}`;
      const luma = LUMA_LAYERS.includes(i);
      return `if (${w} > 0.004) { float wv = ${w} + (hash2(floor(vXZ * 18.0) + ${i}.0 * 17.0) - 0.5) * 0.55; if (wv > best) { best = wv; vec3 c = texture(uLayers, vec3(uv, ${i}.0)).rgb; ${luma ? 'bestC = base * (0.62 + 0.85 * dot(c, vec3(0.3, 0.59, 0.11)));' : 'bestC = mix(c, base, 0.22) * 1.03;'} } ws += ${w}; }`;
    }).join('\n');
    sh.fragmentShader = 'precision highp sampler2DArray;\nfloat hash2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\nuniform sampler2DArray uLayers;\nuniform float uStrength;\nvarying vec4 vW0, vW1, vW2, vW3;\nvarying vec2 vXZ;\n' +
      sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  {
    vec3 base = diffuseColor.rgb; vec2 uv = vXZ / 7.0; vec3 bestC = base; float best = -1.0; float ws = 0.0;
    ${body}
    // Where layer weights are thin, show either the tile or the plain ground colour, never a washed-out mix.
    float on = step(0.16, ws + (hash2(floor(vXZ * 18.0) + 91.0) - 0.5) * 0.18);
    if (ws > 0.0) diffuseColor.rgb = mix(base, bestC, uStrength * on);
  }`);
  };
  material.customProgramCacheKey = () => 'terrain-splat-px';
}

// A single tiling texture (water, arena floors)
const single = new Map();
export function terrainTexture(name, repeat = 1) {
  const key = name + ':' + repeat;
  if (!single.has(key)) {
    const t = new THREE.TextureLoader().load(assetUrl(`assets/terrain/${name}.png`));
    t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat);
    t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestMipmapNearestFilter;
    single.set(key, t);
  }
  return single.get(key);
}
