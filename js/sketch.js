import * as THREE from "../vendor/three.module.js";

/** Shared clock for the ink outline's slow boil. Fills stay still so aiming does not swim. */
export const TIME = { value: 0 };

const REDUCE = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

let INK, FOG, RUST;
let TRACK = "#2c2824";
let STEEL = "#5c564c";
let EDGE;
const edgeCache = new Map();

export const FOG_NEAR = 38;
export const FOG_FAR = 112;

export function updateTime(seconds) {
  TIME.value = REDUCE ? 0 : seconds;
}

export function initSketch(palette) {
  INK = new THREE.Color(palette.ink);
  FOG = new THREE.Color(palette.fog);
  RUST = new THREE.Color(palette.rust);
  TRACK = palette.charcoal;
  STEEL = palette.metal;
  EDGE = new THREE.LineBasicMaterial({
    color: INK,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
}

export function fogColor() {
  return FOG;
}

export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.35));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(FOG, 1);
  return renderer;
}

const HATCH_VERT = `
varying vec3 vN;
varying vec3 vW;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vW = worldPos.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const HATCH_FRAG = `
uniform vec3 uColor;
uniform vec3 uColorB;
uniform vec3 uInk;
uniform vec3 uRust;
uniform vec3 uFog;
uniform float uFogNear;
uniform float uFogFar;
uniform float uCamo;
uniform float uStyle;
uniform float uLight;
uniform float uFlat;
uniform float uFlash;
varying vec3 vN;
varying vec3 vW;
varying vec2 vUv;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float hatch(vec2 p) {
  float d = abs(fract(p.x + p.y) - 0.5);
  float e = abs(fract(p.x * 0.85 - p.y * 1.15) - 0.5);
  float a = smoothstep(0.085, 0.02, d);
  float b = smoothstep(0.07, 0.02, e);
  return clamp(a * 0.9 + b * 0.55, 0.0, 1.0);
}

void main() {
  vec3 N = normalize(vN);
  if (uFlat > 0.5) {
    vec3 flatN = normalize(cross(dFdx(vW), dFdy(vW)));
    if (dot(flatN, N) < 0.0) flatN = -flatN;
    N = flatN;
  }
  vec3 L = normalize(vec3(0.32, 0.86, 0.22));
  float wrap = clamp(dot(N, L) * 0.5 + 0.5, 0.0, 1.0);
  wrap = mix(wrap, wrap * 0.55 + 0.08, clamp(1.0 - uLight, 0.0, 1.0));
  float band = mix(wrap, floor(wrap * 3.0 + 0.15) / 2.0, 0.72);

  vec3 base = uColor;
  if (uStyle > 1.5) {
    float slope = smoothstep(0.14, 0.46, 1.0 - clamp(N.y, 0.0, 1.0));
    float field = vnoise(vW.xz * 0.04);
    base = mix(uColor, uColorB, slope);
    base = mix(base, uRust, smoothstep(0.64, 0.82, field) * (1.0 - slope) * 0.85);
    float edge = smoothstep(68.0, 84.0, length(vW.xz));
    base = mix(base, uInk, edge * 0.28);
  } else if (uCamo > 0.5) {
    float blot = hash(floor(vW.xz * 0.42 + vW.y * 0.15));
    float nick = hash(floor(vW.xz * 1.15 + 3.7));
    base = mix(base, uColorB, step(0.68, blot));
    base = mix(base, uColorB * 0.82, step(0.9, nick) * 0.7);
  }

  vec3 col = base * (0.42 + band * 0.64);
  float grain = hash(floor(vW.xz * 36.0) + floor(vW.y * 12.0));
  col *= 0.92 + grain * 0.1;

  float shade = smoothstep(0.84, 0.28, wrap);
  float lines = hatch(vW.xz * 1.35 + vW.xy * 0.35);
  col = mix(col, uInk, lines * shade * 0.5);

  if (uStyle > 1.5) {
    float contour = abs(fract(vW.y * 0.9) - 0.5);
    float mark = smoothstep(0.045, 0.0, contour);
    float flow = abs(fract(vW.x * 0.17 + vW.z * 0.11) - 0.5);
    float furrow = smoothstep(0.02, 0.0, flow);
    col = mix(col, uInk, mark * 0.7 + furrow * 0.28);
  }

  if (uStyle > 0.5 && uStyle < 1.5) {
    float tread = smoothstep(0.16, 0.03, abs(fract(vUv.y * 9.0) - 0.5));
    col = mix(col, uInk, tread * 0.75);
  }

  col = mix(col, uRust, clamp(uFlash, 0.0, 1.0) * 0.32);

  float dist = distance(vW, cameraPosition);
  float fogF = smoothstep(uFogNear, uFogFar, dist);
  col = mix(col, uFog, fogF);

  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}
`;

const OUT_VERT = `
uniform float uTime;
uniform float uWeight;
varying vec3 vW;
void main() {
  float boil = 0.78 + 0.22 * sin(uTime * 1.25 + position.x * 19.0 + position.y * 13.0 + position.z * 17.0);
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vW = worldPos.xyz;
  vec4 clip = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  vec3 viewN = mat3(modelViewMatrix) * normal;
  vec2 off = viewN.xy;
  float len = length(off);
  off = len < 0.04 ? vec2(0.0) : off / len;
  float px = clamp(uWeight * 0.5, 0.0065, 0.016);
  clip.xy += off * clip.w * px * boil;
  gl_Position = clip;
}
`;

const OUT_FRAG = `
uniform vec3 uInk;
uniform vec3 uFog;
uniform float uFogNear;
uniform float uFogFar;
varying vec3 vW;
void main() {
  float dist = distance(vW, cameraPosition);
  float fogF = smoothstep(uFogNear, uFogFar, dist);
  vec3 col = mix(uInk, uFog, fogF);
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}
`;

export function hatchMaterial({ a, b, mix = 0, flash = null, style = 0, light = 1, flat = 0 }) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(a) },
      uColorB: { value: new THREE.Color(b) },
      uInk: { value: INK },
      uRust: { value: RUST },
      uFog: { value: FOG },
      uFogNear: { value: FOG_NEAR },
      uFogFar: { value: FOG_FAR },
      uCamo: { value: mix },
      uStyle: { value: style },
      uLight: { value: light },
      uFlat: { value: flat },
      uFlash: flash || { value: 0 },
      uTime: TIME,
    },
    vertexShader: HATCH_VERT,
    fragmentShader: HATCH_FRAG,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
}

export function outlineMaterial(weight) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: TIME,
      uWeight: { value: weight },
      uInk: { value: INK },
      uFog: { value: FOG },
      uFogNear: { value: FOG_NEAR },
      uFogFar: { value: FOG_FAR },
    },
    vertexShader: OUT_VERT,
    fragmentShader: OUT_FRAG,
    side: THREE.BackSide,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
}

export function terrainMaterial(grass, soil) {
  return hatchMaterial({ a: grass, b: soil, mix: 0, style: 2, light: 1, flat: 0 });
}

export function makePaint(a, b, mix) {
  const flash = { value: 0 };
  return {
    flash,
    body: hatchMaterial({ a, b, mix, flash, style: 0 }),
    track: hatchMaterial({ a: TRACK, b: TRACK, mix: 0, flash, style: 1, light: 0.75 }),
    steel: hatchMaterial({ a: STEEL, b: STEEL, mix: 0, flash, style: 0, light: 0.8 }),
  };
}

export function makeStripe(color, flash) {
  return hatchMaterial({ a: color, b: color, mix: 0, flash, style: 0, light: 1.05 });
}

function edgesFor(geometry, threshold) {
  const key = geometry.uuid + ":" + threshold;
  let cached = edgeCache.get(key);
  if (!cached) {
    cached = new THREE.EdgesGeometry(geometry, threshold);
    edgeCache.set(key, cached);
  }
  return cached;
}

export function addOutlined(parent, geometry, material, opts = {}) {
  const mesh = new THREE.Mesh(geometry, material);
  if (opts.position) mesh.position.set(opts.position[0], opts.position[1], opts.position[2]);
  if (opts.rotation) mesh.rotation.set(opts.rotation[0], opts.rotation[1], opts.rotation[2]);
  parent.add(mesh);
  mesh.add(new THREE.Mesh(geometry, outlineMaterial(opts.weight ?? 0.026)));
  if (opts.edges !== false) {
    mesh.add(new THREE.LineSegments(edgesFor(geometry, opts.threshold ?? 28), EDGE));
  }
  return mesh;
}

export function edgeMaterial() {
  return EDGE;
}

export function blotchTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const g = canvas.getContext("2d");
  g.clearRect(0, 0, 128, 128);
  g.fillStyle = "#2a2420";
  g.strokeStyle = "#2a2420";
  g.lineWidth = 3;
  g.lineCap = "round";
  g.globalAlpha = 0.85;
  g.beginPath();
  g.ellipse(62, 68, 26, 18, 0.4, 0, Math.PI * 2);
  g.fill();
  g.globalAlpha = 0.55;
  g.beginPath();
  g.ellipse(82, 54, 14, 11, -0.5, 0, Math.PI * 2);
  g.fill();
  g.globalAlpha = 0.9;
  const marks = [[40, 70, 78, 60], [70, 48, 96, 66], [36, 84, 58, 96], [88, 78, 110, 70], [52, 58, 48, 40]];
  for (const [x, y, x2, y2] of marks) {
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x2, y2);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function chalkTexture(label) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const g = canvas.getContext("2d");
  g.clearRect(0, 0, 256, 256);
  g.fillStyle = "#f3e6c8";
  g.font = "168px Patrick Hand, cursive";
  g.textAlign = "center";
  g.translate(128, 168);
  g.rotate(-0.06);
  g.fillText(String(label), 0, 0);
  g.globalAlpha = 0.4;
  g.fillText(String(label), 5, 4);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function serialTexture(name) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 256;
  const g = canvas.getContext("2d");
  g.fillStyle = "#e7d3ae";
  g.fillRect(0, 0, 512, 256);
  g.strokeStyle = "#2a2420";
  g.lineWidth = 10;
  g.strokeRect(16, 16, 480, 224);
  g.lineWidth = 3;
  for (let i = 0; i < 9; i++) {
    g.beginPath();
    g.moveTo(40, 48 + i * 20);
    g.lineTo(200, 54 + i * 18);
    g.stroke();
  }
  g.fillStyle = "#2a2420";
  g.font = "64px Allerta Stencil, sans-serif";
  g.fillText("CUDGEL", 230, 110);
  g.font = "48px Patrick Hand, cursive";
  g.fillText((name || "MARLOW").toUpperCase().slice(0, 12), 230, 180);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function sunTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const g = canvas.getContext("2d");
  g.clearRect(0, 0, 256, 256);
  g.fillStyle = "#f4ead2";
  g.beginPath();
  g.ellipse(128, 132, 74, 70, 0.15, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = "#2a2420";
  g.lineWidth = 7;
  g.beginPath();
  g.ellipse(128, 132, 78, 73, 0.12, 0.1, 6.05);
  g.stroke();
  g.lineWidth = 3;
  g.beginPath();
  g.ellipse(126, 128, 96, 90, -0.2, 0.4, 5.4);
  g.stroke();
  const ticks = [[128, 28, 128, 48], [128, 214, 128, 232], [30, 132, 50, 132], [206, 130, 228, 136], [52, 58, 68, 72], [196, 64, 180, 78]];
  g.lineWidth = 4;
  g.lineCap = "round";
  for (const [x, y, x2, y2] of ticks) {
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x2, y2);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
