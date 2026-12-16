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
  FOG = new THREE.Color(palette.paper);
  RUST = new THREE.Color(palette.rust);
  TRACK = palette.khaki;
  STEEL = palette.paper;
  EDGE = new THREE.ShaderMaterial({
    uniforms: {
      uTime: TIME,
      uInk: { value: INK },
      uFog: { value: FOG },
      uFogNear: { value: FOG_NEAR },
      uFogFar: { value: FOG_FAR },
    },
    vertexShader: `
      uniform float uTime;
      void main() {
        float frame = floor(uTime * 8.0);
        float j = fract(sin(position.x * 17.0 + position.y * 9.0 + frame * 3.0) * 43758.5453) - 0.5;
        float k = fract(sin(position.z * 13.0 + frame * 5.0) * 12543.2) - 0.5;
        vec4 clip = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        clip.xy += vec2(j, k) * clip.w * 0.0045;
        gl_Position = clip;
      }
    `,
    fragmentShader: `
      uniform vec3 uInk;
      void main() {
        gl_FragColor = vec4(uInk, 1.0);
        #include <colorspace_fragment>
      }
    `,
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
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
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
uniform float uTime;
uniform float uLineAmt;
uniform sampler2D uLines;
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

float stroke(vec2 p, float width) {
  return smoothstep(width, 0.0, abs(fract(p.x) - 0.5));
}

void main() {
  vec3 base = uColor;
  float blotch = hash(floor(vW.xz * 0.35 + vW.y * 0.15));
  base = mix(base, uColorB, step(0.55, blotch) * uCamo);
  float mark = 1.0 - texture2D(uLines, vUv * 1.6).r;
  float tread = 0.0;
  if (uStyle > 0.5) {
    float gap = min(abs(fract(vUv.y * 8.0) - 0.5), abs(fract(vUv.x * 8.0) - 0.5));
    tread = (1.0 - smoothstep(0.015, 0.07, gap)) * step(0.28, fract(vUv.x * 2.7 + vUv.y * 4.1));
  }
  base = mix(base, uInk, clamp(mark * uLineAmt + tread, 0.0, 1.0));
  base = mix(base, uRust, clamp(uFlash, 0.0, 1.0));
  float dist = distance(vW, cameraPosition);
  base = mix(base, uFog, smoothstep(uFogNear, uFogFar, dist));
  gl_FragColor = vec4(base, 1.0);
  #include <colorspace_fragment>
}
`;

const OUT_VERT = `
uniform float uTime;
uniform float uWeight;
varying vec3 vW;
float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
void main() {
  float frame = floor(uTime * 8.0);
  float n = hash(vec2(position.x * 4.7 + frame * 1.7, position.y * 3.1 + position.z));
  float wob = 0.42 + n * 1.25;
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vW = worldPos.xyz;
  vec4 clip = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  vec3 viewN = mat3(modelViewMatrix) * normal;
  vec2 off = viewN.xy;
  float len = length(off);
  off = len < 0.05 ? vec2(0.0) : off / len;
  off += (vec2(hash(vec2(frame, position.x)), n) - 0.5) * 0.2;
  off = normalize(off + vec2(0.0001));
  float px = clamp(uWeight * 0.48, 0.006, 0.014) * wob;
  clip.xy += off * clip.w * px;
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

export function hatchMaterial({ a, b, mix = 0, flash = null, style = 0, light = 1, flat = 0, line = 0.4 }) {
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
      uLineAmt: { value: line },
      uLines: { value: lineTexture() },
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
    body: hatchMaterial({ a, b, mix, flash, style: 0, line: 0.45 }),
    track: hatchMaterial({ a: TRACK, b: TRACK, mix: 0, flash, style: 1, light: 0.75, line: 0.85 }),
    steel: hatchMaterial({ a: STEEL, b: STEEL, mix: 0, flash, style: 0, light: 0.8, line: 1 }),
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
  return mesh;
}

/** Bake several parts that share a material into one geometry. */
export function mergeParts(parts) {
  const matrix = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const scale = new THREE.Vector3(1, 1, 1);
  const euler = new THREE.Euler();
  const chunks = [];
  let count = 0;
  for (const part of parts) {
    const geo = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry.clone();
    euler.set(part.rotation?.[0] || 0, part.rotation?.[1] || 0, part.rotation?.[2] || 0);
    quat.setFromEuler(euler);
    pos.set(part.position?.[0] || 0, part.position?.[1] || 0, part.position?.[2] || 0);
    matrix.compose(pos, quat, scale);
    geo.applyMatrix4(matrix);
    chunks.push(geo);
    count += geo.attributes.position.count;
  }
  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const uvs = new Float32Array(count * 2);
  let offset = 0;
  let uvOffset = 0;
  for (const geo of chunks) {
    const p = geo.attributes.position;
    const n = geo.attributes.normal;
    const uv = geo.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      positions.set([p.getX(i), p.getY(i), p.getZ(i)], offset);
      normals.set([n.getX(i), n.getY(i), n.getZ(i)], offset);
      if (uv) uvs.set([uv.getX(i), uv.getY(i)], uvOffset);
      offset += 3;
      uvOffset += 2;
    }
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  merged.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  merged.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  return merged;
}

export function edgeMaterial() {
  return EDGE;
}

export function blotchTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const g = canvas.getContext("2d");
  g.clearRect(0, 0, 256, 256);
  g.fillStyle = "#8d4a30";
  g.globalAlpha = 0.4;
  g.beginPath();
  g.ellipse(118, 132, 28, 14, 0.3, 0.4, 5.4);
  g.fill();
  g.beginPath();
  g.ellipse(146, 118, 16, 9, -0.4, 0.2, 4.8);
  g.fill();
  g.globalAlpha = 1;
  g.strokeStyle = "#241e1a";
  g.lineCap = "round";
  g.lineWidth = 2.6;
  const curls = [
    [108, 120, 96, 100, 124, 92],
    [140, 108, 168, 96, 176, 124],
    [150, 140, 172, 156, 148, 168],
    [100, 146, 86, 168, 112, 176],
    [116, 100, 132, 78, 154, 96],
    [96, 128, 78, 116, 88, 148],
  ];
  for (const [x, y, cx, cy, x2, y2] of curls) {
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(cx, cy, x2, y2);
    g.stroke();
  }
  g.lineWidth = 1.4;
  g.beginPath();
  g.ellipse(128, 128, 22, 12, 0.6, 0.5, 5.4);
  g.stroke();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function skyMaterial(palette) {
  const paper = new THREE.Color(palette.paper);
  const olive = new THREE.Color(palette.olive);
  const rust = new THREE.Color(palette.rust);
  const ink = new THREE.Color(palette.ink);
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uPaper: { value: paper },
      uOlive: { value: olive },
      uRust: { value: rust },
      uInk: { value: ink },
      uTime: TIME,
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uPaper;
      uniform vec3 uOlive;
      uniform vec3 uRust;
      uniform vec3 uInk;
      uniform float uTime;
      varying vec3 vDir;
      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float blob(vec3 d, vec3 c, float s) {
        return smoothstep(s, s * 0.25, length(d - c));
      }
      void main() {
        vec3 d = normalize(vDir);
        float up = clamp(d.y, 0.0, 1.0);
        vec3 col = mix(uRust, uPaper, smoothstep(0.0, 0.22, up));
        col = mix(col, uOlive, blob(d, vec3(-0.35, 0.45, -0.4), 0.55) * 0.35);
        col = mix(col, uPaper, blob(d, vec3(0.2, 0.7, -0.2), 0.4) * 0.4);
        float frame = floor(uTime * 6.0);
        vec2 h = vec2(atan(d.z, d.x), d.y * 6.0);
        h += (hash(vec2(frame, 1.0)) - 0.5) * 0.05;
        float pencil = smoothstep(0.045, 0.0, abs(fract(h.x * 2.2 + h.y) - 0.5));
        float pencil2 = smoothstep(0.04, 0.0, abs(fract(h.y * 1.4 - h.x) - 0.5));
        float shade = smoothstep(0.55, 0.05, up);
        col = mix(col, uInk, pencil * shade * 0.45 + pencil2 * shade * 0.25);
        float speck = step(0.97, hash(floor(h * 18.0)));
        col = mix(col, uInk, speck * 0.3);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
}

export function chalkTexture(label) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const g = canvas.getContext("2d");
  g.clearRect(0, 0, 256, 256);
  g.fillStyle = "#241e1a";
  g.strokeStyle = "#241e1a";
  g.lineWidth = 4;
  g.font = "150px Allerta Stencil, sans-serif";
  g.textAlign = "center";
  g.translate(128, 168);
  g.rotate(-0.08);
  g.globalAlpha = 0.35;
  g.fillText(String(label), 6, 5);
  g.globalAlpha = 1;
  g.fillText(String(label), 0, 0);
  g.strokeText(String(label), 0, 0);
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
  g.font = "42px Allerta Stencil, sans-serif";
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

function rndFactory(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s & 2147483647) / 2147483647;
  };
}

/** Field drawing, generated once. Tiled in world space by the ground shader. */
export function fieldTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 1024;
  const g = canvas.getContext("2d");
  const rnd = rndFactory(48271);
  g.fillStyle = "#f2e2c4";
  g.fillRect(0, 0, 1024, 1024);
  g.fillStyle = "#5a6a38";
  const washes = [[160, 240, 70, 26], [620, 180, 90, 22], [840, 760, 60, 20], [280, 820, 50, 16], [700, 520, 40, 14]];
  for (const [x, y, rx, ry] of washes) {
    g.globalAlpha = 0.16 + rnd() * 0.1;
    g.beginPath();
    g.ellipse(x, y, rx, ry, rnd() * 0.8 - 0.3, 0.4, 5.6);
    g.fill();
  }
  g.fillStyle = "#8d4a30";
  g.globalAlpha = 0.14;
  g.beginPath();
  g.ellipse(740, 340, 46, 16, -0.5, 0.2, 5.2);
  g.fill();
  g.globalAlpha = 0.72;
  g.strokeStyle = "#241e1a";
  g.lineCap = "round";
  g.lineWidth = 1.3;
  for (let n = 0; n < 46; n++) {
    const x = 40 + rnd() * 940;
    const y = 40 + rnd() * 940;
    const ang = rnd() * Math.PI;
    for (let k = 0; k < 4; k++) {
      const ox = Math.cos(ang) * k * 3.2;
      const oy = Math.sin(ang) * k * 3.2;
      g.beginPath();
      g.moveTo(x + ox, y + oy);
      g.lineTo(x + ox + Math.cos(ang + 1.2) * (7 + rnd() * 8), y + oy + Math.sin(ang + 1.2) * (7 + rnd() * 8));
      g.stroke();
    }
  }
  g.globalAlpha = 0.5;
  g.strokeStyle = "#3e4228";
  g.lineWidth = 1.1;
  for (let n = 0; n < 70; n++) {
    const x = rnd() * 1024;
    const y = rnd() * 1024;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + rnd() * 4 - 1, y - 6 - rnd() * 6);
    g.moveTo(x + 3, y + 1);
    g.lineTo(x + 4, y - 4 - rnd() * 4);
    g.stroke();
  }
  g.strokeStyle = "#241e1a";
  g.globalAlpha = 0.45;
  g.lineWidth = 1.6;
  for (const [x, y, len] of [[210, 300, 70], [760, 210, 50], [430, 640, 80]]) {
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + 8, y + len * 0.5, x - 6, y + len);
    g.stroke();
  }
  g.lineWidth = 1.8;
  for (const [x, y, r] of [[190, 280, 22], [800, 190, 16], [360, 800, 28]]) {
    g.beginPath();
    g.ellipse(x, y, r, r * 0.55, 0.4, 0.3, 5.5);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.LinearSRGBColorSpace;
  return tex;
}

/** Scratches, rivets, and short hatch clusters. Sampled by UV on metal and armour. */
let lineCache = null;
export function lineTexture() {
  if (lineCache) return lineCache;
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const g = canvas.getContext("2d");
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = "#1a1614";
  g.lineCap = "round";
  g.lineWidth = 2.2;
  const scratches = [
    [40, 8, 48, 120], [70, 20, 62, 150], [110, 4, 118, 90],
    [150, 30, 158, 200], [190, 10, 198, 140], [220, 40, 228, 180],
  ];
  for (const [x, y, x2, y2] of scratches) {
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + 6, (y + y2) / 2, x2, y2);
    g.stroke();
  }
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(8, 168);
  g.quadraticCurveTo(128, 176, 248, 160);
  g.stroke();
  g.lineWidth = 1.3;
  for (let i = 0; i < 5; i++) {
    const x = 24 + i * 14;
    g.beginPath();
    g.moveTo(x, 200);
    g.lineTo(x + 10, 214);
    g.moveTo(x + 2, 208);
    g.lineTo(x + 12, 222);
    g.stroke();
  }
  g.lineWidth = 2;
  for (const [x, y, r] of [[48, 60, 7], [130, 48, 5], [200, 80, 6], [90, 140, 4], [180, 210, 6]]) {
    g.beginPath();
    g.arc(x, y, r, 0.2, 6.0);
    g.stroke();
    g.beginPath();
    g.moveTo(x - 1, y - r + 1);
    g.lineTo(x + 2, y + 1);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.LinearSRGBColorSpace;
  lineCache = tex;
  return tex;
}

/** Broken pencil strokes for shadow hatching. One tile, sampled in the composite. */
export function hatchTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const g = canvas.getContext("2d");
  const rnd = rndFactory(7919);
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = "#1a1614";
  g.lineCap = "round";
  for (let n = 0; n < 28; n++) {
    const x = rnd() * 256;
    const y = rnd() * 256;
    const len = 10 + rnd() * 22;
    const ang = 0.55 + (rnd() - 0.5) * 0.35;
    g.lineWidth = rnd() > 0.7 ? 2.4 : 1.3;
    g.globalAlpha = 0.75 + rnd() * 0.25;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + Math.cos(ang) * len * 0.5 + 2, y + Math.sin(ang) * len * 0.5, x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    g.stroke();
    if (rnd() > 0.45) {
      g.beginPath();
      g.moveTo(x + 4, y + 3);
      g.lineTo(x + Math.cos(ang) * len * 0.7 + 4, y + Math.sin(ang) * len * 0.7 + 2);
      g.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.LinearSRGBColorSpace;
  return tex;
}

/** Loose sky wash. Irregular edge, no disc. */
export function washTexture(hex) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const g = canvas.getContext("2d");
  g.clearRect(0, 0, 256, 128);
  g.fillStyle = hex;
  g.globalAlpha = 0.45;
  g.beginPath();
  g.ellipse(118, 72, 78, 22, -0.25, 0.5, 5.8);
  g.fill();
  g.beginPath();
  g.ellipse(168, 60, 42, 14, 0.4, 0.2, 5.4);
  g.fill();
  g.globalAlpha = 0.3;
  g.beginPath();
  g.ellipse(80, 78, 36, 12, 0.6, 0, Math.PI * 2);
  g.fill();
  g.globalCompositeOperation = "destination-out";
  g.globalAlpha = 0.85;
  g.beginPath();
  g.ellipse(60, 84, 28, 14, 0.2, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.ellipse(190, 50, 22, 16, -0.4, 0, Math.PI * 2);
  g.fill();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function beamTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 256;
  const g = canvas.getContext("2d");
  g.fillStyle = "#f2e2c4";
  g.fillRect(0, 0, 128, 256);
  g.strokeStyle = "#241e1a";
  g.lineCap = "round";
  g.globalAlpha = 0.8;
  g.lineWidth = 2;
  for (const x of [28, 52, 78, 100]) {
    g.beginPath();
    g.moveTo(x, 6);
    g.quadraticCurveTo(x + 6, 120, x - 3, 250);
    g.stroke();
  }
  g.lineWidth = 1.2;
  g.globalAlpha = 0.6;
  for (let y = 30; y < 240; y += 38) {
    g.beginPath();
    g.moveTo(20, y);
    g.lineTo(108, y + 4);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function cloudTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const g = canvas.getContext("2d");
  g.clearRect(0, 0, 256, 128);
  g.strokeStyle = "#241e1a";
  g.lineWidth = 2;
  g.lineCap = "round";
  const arcs = [
    [30, 80, 70, 78], [68, 60, 120, 64], [110, 78, 170, 58], [160, 70, 220, 76],
    [48, 88, 100, 96], [130, 90, 190, 86],
  ];
  for (const [x, y, x2, y2] of arcs) {
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo((x + x2) / 2, y - 18, x2, y2);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function canopyTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const g = canvas.getContext("2d");
  g.clearRect(0, 0, 256, 256);
  g.fillStyle = "#5a6a38";
  g.globalAlpha = 0.2;
  g.beginPath();
  g.ellipse(128, 118, 36, 16, 0.2, 0.8, 5.2);
  g.fill();
  g.globalAlpha = 1;
  g.strokeStyle = "#241e1a";
  g.lineCap = "round";
  g.lineJoin = "round";
  g.lineWidth = 2.4;
  const scallops = [
    [62, 150, 88, 108, 118, 142],
    [112, 140, 128, 96, 158, 136],
    [150, 138, 186, 100, 204, 154],
    [78, 132, 108, 86, 146, 118],
    [140, 120, 168, 78, 196, 128],
    [70, 162, 110, 176, 150, 158],
    [148, 156, 176, 178, 198, 150],
  ];
  for (const [x, y, cx, cy, x2, y2] of scallops) {
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(cx, cy, x2, y2);
    g.stroke();
  }
  g.lineWidth = 1.15;
  for (let i = 0; i < 8; i++) {
    const x = 146 + (i % 3) * 11;
    const y = 124 + Math.floor(i / 3) * 12;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + 10, y + 4);
    g.stroke();
  }
  g.lineWidth = 2.6;
  g.beginPath();
  g.moveTo(124, 168);
  g.quadraticCurveTo(118, 210, 112, 248);
  g.moveTo(134, 172);
  g.quadraticCurveTo(140, 210, 146, 246);
  g.stroke();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function brickTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const g = canvas.getContext("2d");
  g.fillStyle = "#f2e2c4";
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = "#8d4a30";
  g.globalAlpha = 0.22;
  g.fillRect(20, 40, 140, 90);
  g.globalAlpha = 0.9;
  g.strokeStyle = "#241e1a";
  g.lineWidth = 2;
  for (let row = 0; row < 8; row++) {
    const y = 8 + row * 30;
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(256, y + (row % 2));
    g.stroke();
    const shift = row % 2 ? 40 : 0;
    for (let x = shift; x < 256; x += 80) {
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + (row % 3) - 1, y + 30);
      g.stroke();
    }
  }
  g.lineWidth = 1.4;
  g.beginPath();
  g.moveTo(40, 70);
  g.lineTo(90, 110);
  g.lineTo(70, 160);
  g.stroke();
  g.globalCompositeOperation = "destination-out";
  g.globalAlpha = 1;
  g.beginPath();
  g.moveTo(0, 0);
  const bite = [0, 22, 18, 8, 36, 28, 54, 6, 70, 24, 96, 4, 120, 30, 148, 10, 170, 26, 200, 6, 230, 22, 256, 8];
  for (let i = 0; i < bite.length; i += 2) g.lineTo(bite[i], bite[i + 1]);
  g.lineTo(256, 0);
  g.closePath();
  g.fill();
  g.globalCompositeOperation = "source-over";
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function sackTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const g = canvas.getContext("2d");
  g.fillStyle = "#f2e2c4";
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = "#b2b08a";
  g.globalAlpha = 0.45;
  for (const [x, y] of [[70, 150], [140, 160], [100, 90], [170, 100]]) {
    g.beginPath();
    g.ellipse(x, y, 48, 28, 0.1, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 0.9;
  g.strokeStyle = "#241e1a";
  g.lineWidth = 2;
  for (const [x, y] of [[70, 150], [140, 160], [100, 90], [170, 100]]) {
    g.beginPath();
    g.ellipse(x, y, 48, 28, 0.15, 0.2, 6.0);
    g.stroke();
    g.beginPath();
    g.moveTo(x - 20, y);
    g.lineTo(x + 18, y + 2);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function smokeTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 256;
  const g = canvas.getContext("2d");
  g.clearRect(0, 0, 128, 256);
  g.strokeStyle = "#241e1a";
  g.lineWidth = 1.5;
  g.lineCap = "round";
  for (let i = 0; i < 6; i++) {
    const y = 220 - i * 32;
    g.beginPath();
    g.moveTo(50, y);
    g.quadraticCurveTo(70, y - 16, 80, y);
    g.quadraticCurveTo(96, y + 14, 110, y - 4);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const GROUND_FRAG = `
uniform sampler2D uMap;
uniform vec3 uInk;
uniform vec3 uFog;
uniform float uFogNear;
uniform float uFogFar;
varying vec3 vN;
varying vec3 vW;

float stroke(float x, float w) {
  return smoothstep(w, 0.0, abs(fract(x) - 0.5));
}

void main() {
  vec3 N = normalize(vN);
  vec3 paint = texture2D(uMap, vW.xz * 0.045).rgb;
  paint = pow(max(paint, vec3(0.0)), vec3(2.2));
  float slope = smoothstep(0.25, 0.7, 1.0 - clamp(N.y, 0.0, 1.0));
  float h1 = stroke(vW.x * 0.55 + vW.z * 0.4, 0.04);
  float pencil = h1 * slope * 0.65;
  vec3 col = mix(paint, uInk, pencil);
  float dist = distance(vW, cameraPosition);
  col = mix(col, uFog, smoothstep(uFogNear, uFogFar, dist));
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}
`;

export function groundMaterial(map) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: map },
      uInk: { value: INK },
      uFog: { value: FOG },
      uFogNear: { value: FOG_NEAR },
      uFogFar: { value: FOG_FAR },
    },
    vertexShader: HATCH_VERT,
    fragmentShader: GROUND_FRAG,
  });
}

function paperTile() {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const g = canvas.getContext("2d");
  const img = g.createImageData(128, 128);
  for (let i = 0; i < 128 * 128; i++) {
    const n = 170 + ((i * 17) % 80);
    img.data[i * 4] = n;
    img.data[i * 4 + 1] = n;
    img.data[i * 4 + 2] = n;
    img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** Color pass, half-res normal pass, one fullscreen ink composite. */
export function createInkPass(renderer) {
  const normalMat = new THREE.MeshNormalMaterial();
  let colorRT = null;
  let normalRT = null;
  let bw = 0;
  let bh = 0;
  const jitter = { value: new THREE.Vector2(0.2, -0.15) };
  let boilFrame = -1;
  const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quadMat = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tColor: { value: null },
      tNormal: { value: null },
      tDepth: { value: null },
      uRes: { value: new THREE.Vector2(1, 1) },
      uNear: { value: 0.05 },
      uFar: { value: 280 },
      uJitter: jitter,
      uInk: { value: new THREE.Color("#241e1a") },
      uGrain: { value: paperTile() },
      uHatch: { value: hatchTexture() },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D tColor;
      uniform sampler2D tNormal;
      uniform sampler2D tDepth;
      uniform sampler2D uGrain;
      uniform sampler2D uHatch;
      uniform vec2 uRes;
      uniform vec2 uJitter;
      uniform float uNear;
      uniform float uFar;
      uniform vec3 uInk;
      varying vec2 vUv;

      float viewZ(float d) {
        float z = d * 2.0 - 1.0;
        return (2.0 * uNear * uFar) / (uFar + uNear - z * (uFar - uNear));
      }

      float washNoise(vec2 p) {
        float a = texture2D(uGrain, p * 0.37).r;
        float b = texture2D(uGrain, p * 0.13 + 0.37).r;
        return a * 0.65 + b * 0.35;
      }

      float satOf(vec3 c) {
        return max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
      }

      void main() {
        vec3 paper = vec3(0.949, 0.886, 0.769);
        vec2 texel = (1.0 / uRes) * (1.15 + uJitter * 0.25);
        vec2 skew = vec2(9.0, -6.0) / uRes;
        vec3 local = texture2D(tColor, vUv).rgb;
        vec3 pigment = texture2D(tColor, vUv + skew).rgb;
        float z0 = viewZ(texture2D(tDepth, vUv).r);
        float zx = viewZ(texture2D(tDepth, vUv + vec2(texel.x, 0.0)).r);
        float zy = viewZ(texture2D(tDepth, vUv + vec2(0.0, texel.y)).r);
        float depthEdge = max(abs(z0 - zx), abs(z0 - zy)) / max(abs(z0), 1.0);
        float skyCut = smoothstep(70.0, 130.0, max(abs(z0), max(abs(zx), abs(zy))));
        depthEdge *= 1.0 - skyCut;
        vec3 n0 = texture2D(tNormal, vUv).rgb;
        vec3 nx = texture2D(tNormal, vUv + vec2(texel.x, 0.0)).rgb;
        vec3 ny = texture2D(tNormal, vUv + vec2(0.0, texel.y)).rgb;
        float normalEdge = max(distance(n0, nx), distance(n0, ny));
        normalEdge *= 1.0 - skyCut * 0.85;
        float chroma = distance(local, paper);
        float subject = smoothstep(0.22, 0.48, chroma);
        float edge = max(
          smoothstep(mix(0.028, 0.012, subject), 0.08, depthEdge),
          smoothstep(mix(0.18, 0.08, subject), 0.45, normalEdge)
        );
        float fade = smoothstep(28.0, 100.0, abs(z0));
        edge *= 1.0 - fade * 0.85;

        float grain = washNoise(gl_FragCoord.xy / 170.0 + uJitter * 0.02);
        float blot = smoothstep(0.42, 0.74, grain);
        float washChroma = distance(pigment, paper);
        float wash = blot * smoothstep(0.05, 0.2, washChroma) * (0.55 + grain * 0.6);
        wash *= 1.0 - fade * 0.7;
        wash = mix(wash, max(wash, 0.5), smoothstep(0.26, 0.48, washChroma));
        vec3 page = mix(paper, pigment, clamp(wash, 0.0, 0.62));

        vec3 N = normalize(n0 * 2.0 - 1.0);
        float light = clamp(dot(N, normalize(vec3(-0.25, 0.85, 0.35))), 0.0, 1.0);
        float shadow = (1.0 - light) * (1.0 - fade * 0.5);
        vec2 hatchUv = gl_FragCoord.xy / 70.0;
        hatchUv += n0.xy * 0.08;
        float strokes = 1.0 - texture2D(uHatch, hatchUv).r;
        float strokes2 = 1.0 - texture2D(uHatch, vec2(hatchUv.y, -hatchUv.x) * 0.85 + 0.37).r;
        float h = step(0.72, shadow) * strokes + step(0.88, shadow) * strokes2;
        page = mix(page, uInk, h * 0.8);

        float lum = dot(local, vec3(0.299, 0.587, 0.114));
        float lumX = dot(texture2D(tColor, vUv + vec2(texel.x, 0.0)).rgb, vec3(0.299, 0.587, 0.114));
        float lumY = dot(texture2D(tColor, vUv + vec2(0.0, texel.y)).rgb, vec3(0.299, 0.587, 0.114));
        float detail = smoothstep(0.06, 0.18, max(abs(lum - lumX), abs(lum - lumY)));
        float darkness = 1.0 - lum;
        float inkMark = smoothstep(0.48, 0.7, darkness) * (1.0 - smoothstep(0.05, 0.14, satOf(local)));
        inkMark *= 1.0 - fade * 0.8;
        float ink = max(max(edge, detail * (1.0 - fade * 0.55)), inkMark);
        page = mix(page, uInk, ink * mix(0.9, 1.0, subject));
        float speckle = texture2D(uGrain, gl_FragCoord.xy / 96.0).r;
        page *= 0.93 + speckle * 0.1;
        gl_FragColor = vec4(page, 1.0);
      }
    `,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), quadMat);
  const quadScene = new THREE.Scene();
  quadScene.add(quad);

  function resize() {
    const w = renderer.domElement.width;
    const h = renderer.domElement.height;
    if (!w || !h || (w === bw && h === bh && colorRT)) return;
    bw = w;
    bh = h;
    if (colorRT) colorRT.dispose();
    if (normalRT) normalRT.dispose();
    const depthTexture = new THREE.DepthTexture(w, h);
    colorRT = new THREE.WebGLRenderTarget(w, h, { depthTexture });
    normalRT = new THREE.WebGLRenderTarget(Math.max(1, w >> 1), Math.max(1, h >> 1));
    quadMat.uniforms.tColor.value = colorRT.texture;
    quadMat.uniforms.tNormal.value = normalRT.texture;
    quadMat.uniforms.tDepth.value = depthTexture;
    quadMat.uniforms.uRes.value.set(w, h);
  }

  return {
    render(scene, camera) {
      resize();
      const frame = Math.floor((REDUCE ? 0 : TIME.value) * 8);
      if (frame !== boilFrame) {
        boilFrame = frame;
        const a = Math.sin(frame * 12.9898) * 43758.5453;
        const b = Math.sin(frame * 78.233) * 24634.6;
        jitter.value.set((a - Math.floor(a)) * 1.4 - 0.2, (b - Math.floor(b)) * 1.4 - 0.2);
      }
      quadMat.uniforms.uNear.value = camera.near;
      quadMat.uniforms.uFar.value = camera.far;
      renderer.setRenderTarget(colorRT);
      renderer.render(scene, camera);
      const draws = renderer.info.render.calls;
      const tris = renderer.info.render.triangles;
      const mask = camera.layers.mask;
      camera.layers.set(0);
      scene.overrideMaterial = normalMat;
      renderer.setRenderTarget(normalRT);
      renderer.render(scene, camera);
      scene.overrideMaterial = null;
      camera.layers.mask = mask;
      renderer.setRenderTarget(null);
      renderer.render(quadScene, quadCam);
      return { draws, tris };
    },
  };
}
