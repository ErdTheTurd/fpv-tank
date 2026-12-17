import * as THREE from "../vendor/three.module.js";

/** Shared clock for the ink outline's slow boil. Fills stay still so aiming does not swim. */
export const TIME = { value: 0 };

const REDUCE = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

let INK, FOG, RUST;
let TRACK = "#2c2824";
let STEEL = "#5c564c";
let EDGE;
const edgeCache = new Map();

export const FOG_NEAR = 52;
export const FOG_FAR = 150;

export function updateTime(seconds) {
  TIME.value = REDUCE ? 0 : seconds;
}

export function initSketch(palette) {
  INK = new THREE.Color(palette.ink);
  FOG = new THREE.Color(palette.sky);
  RUST = new THREE.Color(palette.rust);
  TRACK = palette.charcoal;
  STEEL = palette.khaki;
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
  vec3 N = normalize(vN);
  if (uFlat > 0.5) {
    vec3 flatN = normalize(cross(dFdx(vW), dFdy(vW)));
    if (dot(flatN, N) < 0.0) flatN = -flatN;
    N = flatN;
  }
  vec3 L = normalize(vec3(0.42, 0.82, 0.22));
  float lit = clamp(dot(N, L), 0.0, 1.0);
  lit = mix(lit, lit * 0.45, clamp(1.0 - uLight, 0.0, 1.0));
  float shadow = smoothstep(0.72, 0.18, lit);

  float frame = floor(uTime * 8.0);
  vec2 boil = vec2(
    hash(vec2(frame, 2.3)) - 0.5,
    hash(vec2(frame, 8.1)) - 0.5
  ) * 0.08;

  vec3 base = uColor;
  float pigment = hash(floor(vW.xz * 0.55 + vW.y * 0.2));
  base = mix(base, uColorB, step(0.62, pigment) * max(uCamo, 0.35));
  float nick = step(0.9, hash(floor(vW.xz * 1.7 + 4.0)));
  base = mix(base, mix(base, uInk, 0.45), nick * 0.65);

  if (uStyle > 1.5) {
    float slope = smoothstep(0.12, 0.5, 1.0 - clamp(N.y, 0.0, 1.0));
    float field = vnoise(vW.xz * 0.045);
    base = mix(uColor, uColorB, slope);
    base = mix(base, uRust, step(0.72, field) * (1.0 - slope));
    float rim = smoothstep(66.0, 86.0, length(vW.xz));
    base = mix(base, uInk, rim * 0.35);
  }

  vec2 p = vW.xz * 2.4 + vW.xy * 0.55 + boil;
  float h1 = stroke(vec2(p.x + p.y, 0.0), 0.045);
  float h2 = stroke(vec2(p.x * 0.85 - p.y * 1.15, 0.0), 0.04);
  float h3 = stroke(vec2(p.y * 1.35, 0.0), 0.035);
  float pencil = h1 * shadow * 0.55
    + h2 * step(0.42, shadow) * 0.4
    + h3 * step(0.7, shadow) * 0.35;
  pencil = clamp(pencil, 0.0, 1.0);

  float grain = hash(floor(vW.xz * 28.0) + floor(vW.y * 9.0));
  vec3 warm = mix(base, uRust, 0.07 * (1.0 - shadow));
  vec3 cool = mix(base, uInk, 0.2);
  vec3 col = mix(warm, cool, shadow * 0.85);
  col *= 0.96 + grain * 0.1;
  col = mix(col, uInk, pencil * 0.42);

  if (uStyle > 1.5) {
    float contour = smoothstep(0.04, 0.0, abs(fract(vW.y * 0.85) - 0.5));
    float furrow = smoothstep(0.018, 0.0, abs(fract(vW.x * 0.15 + vW.z * 0.09) - 0.5));
    col = mix(col, uInk, contour * 0.8 + furrow * 0.35);
  }

  if (uStyle > 0.5 && uStyle < 1.5) {
    float tread = smoothstep(0.12, 0.02, abs(fract(vUv.y * 8.0) - 0.5));
    col = mix(col, uInk, tread * 0.8);
  }

  float scratch = smoothstep(0.012, 0.0, abs(fract(vW.x * 0.7 + vW.z * 0.2 + vW.y) - 0.08));
  col = mix(col, uInk, scratch * 0.35 * step(0.84, hash(floor(vW.xz * 0.8))));

  col = mix(col, uRust, clamp(uFlash, 0.0, 1.0) * 0.45);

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
  let offset = 0;
  for (const geo of chunks) {
    const p = geo.attributes.position;
    const n = geo.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      positions.set([p.getX(i), p.getY(i), p.getZ(i)], offset);
      normals.set([n.getX(i), n.getY(i), n.getZ(i)], offset);
      offset += 3;
    }
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  merged.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  return merged;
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
  g.fillStyle = "#8d4a30";
  g.globalAlpha = 0.55;
  g.beginPath();
  g.ellipse(64, 68, 18, 10, 0.3, 0, Math.PI * 2);
  g.fill();
  g.globalAlpha = 1;
  g.strokeStyle = "#241e1a";
  g.lineCap = "round";
  g.lineWidth = 2.4;
  const marks = [
    [52, 64, 40, 48], [70, 60, 88, 50], [58, 74, 46, 90],
    [74, 72, 96, 84], [48, 58, 36, 70],
  ];
  for (const [x, y, x2, y2] of marks) {
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo((x + x2) / 2 + 3, (y + y2) / 2 - 4, x2, y2);
    g.stroke();
  }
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
  g.fillStyle = "#f3e6c8";
  g.font = "150px Allerta Stencil, sans-serif";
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

export function callsignTexture(name, ink, paper, border) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 128;
  const g = canvas.getContext("2d");
  g.fillStyle = paper;
  g.fillRect(0, 0, 512, 128);
  g.strokeStyle = border || ink;
  g.lineWidth = 10;
  g.strokeRect(10, 10, 492, 108);
  g.strokeStyle = ink;
  g.lineWidth = 3;
  g.strokeRect(18, 18, 476, 92);
  g.fillStyle = ink;
  g.font = "64px Allerta Stencil, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText((name || "UNNAMED").toUpperCase().slice(0, 12), 256, 68);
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

function paintRand(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s & 2147483647) / 2147483647;
  };
}

/** Painted field, generated once. Lighter dry grass, dirt, ruts, craters. */
export function fieldTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 1024;
  const g = canvas.getContext("2d");
  const rnd = paintRand(12011);
  g.fillStyle = "#d7c7a4";
  g.fillRect(0, 0, 1024, 1024);
  const patches = [
    ["#d8c7a2", 140, 180, 160, 70],
    ["#8d9a62", 480, 220, 200, 80],
    ["#715b34", 760, 140, 150, 60],
    ["#b2b08a", 220, 640, 180, 70],
    ["#8d4a30", 620, 700, 120, 48],
    ["#5a6a38", 860, 820, 140, 50],
    ["#e4d3b0", 400, 480, 90, 36],
    ["#9a7a48", 120, 860, 110, 40],
  ];
  for (const [hex, x, y, rx, ry] of patches) {
    g.fillStyle = hex;
    g.globalAlpha = 0.55;
    g.beginPath();
    g.ellipse(x, y, rx, ry, rnd() * 0.6 - 0.2, 0.2, 5.8);
    g.fill();
  }
  g.globalAlpha = 0.45;
  g.strokeStyle = "#5a6a38";
  g.lineCap = "round";
  for (let n = 0; n < 80; n++) {
    const x = rnd() * 1024;
    const y = rnd() * 1024;
    g.lineWidth = 3 + rnd() * 5;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + 30, y - 8, x + 70 + rnd() * 40, y + (rnd() - 0.5) * 16);
    g.stroke();
  }
  g.strokeStyle = "#3e4228";
  g.globalAlpha = 0.35;
  g.lineWidth = 1.4;
  for (let n = 0; n < 90; n++) {
    const x = rnd() * 1024;
    const y = rnd() * 1024;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + rnd() * 3, y - 8 - rnd() * 6);
    g.stroke();
  }
  g.strokeStyle = "#715b34";
  g.globalAlpha = 0.55;
  g.lineWidth = 6;
  for (const [x, y, len] of [[180, 300, 220], [640, 120, 160], [400, 780, 200]]) {
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + 10, y + len * 0.5, x - 8, y + len);
    g.stroke();
  }
  g.strokeStyle = "#241e1a";
  g.globalAlpha = 0.4;
  g.lineWidth = 2;
  for (const [x, y, r] of [[240, 420, 34], [700, 560, 28], [480, 200, 18]]) {
    g.beginPath();
    g.ellipse(x, y, r, r * 0.55, 0.4, 0.4, 5.6);
    g.stroke();
    g.beginPath();
    g.ellipse(x + 3, y + 2, r * 0.45, r * 0.25, -0.2, 0.6, 5.2);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Flat painted sky. Used as the scene background so there is no dome edge. */
export function skyBackdrop() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 512;
  const g = canvas.getContext("2d");
  const rnd = paintRand(9001);
  g.fillStyle = "#d1c8a5";
  g.fillRect(0, 0, 1024, 512);
  const bands = [
    ["#f2e2c4", 0, 70],
    ["#e7dcc0", 60, 90],
    ["#d1c8a5", 140, 120],
    ["#c3ad8d", 250, 140],
    ["#d2b195", 360, 160],
  ];
  for (const [hex, y, h] of bands) {
    g.fillStyle = hex;
    g.globalAlpha = 0.85;
    g.beginPath();
    g.moveTo(0, y + 20);
    for (let x = 0; x <= 1024; x += 64) {
      g.lineTo(x, y + Math.sin(x * 0.02) * 10 + (rnd() - 0.5) * 14);
    }
    g.lineTo(1024, y + h + 30);
    g.lineTo(0, y + h + 10);
    g.fill();
  }
  g.globalAlpha = 0.35;
  g.strokeStyle = "#c3ad8d";
  g.lineCap = "round";
  for (let n = 0; n < 18; n++) {
    const y = 40 + rnd() * 300;
    g.lineWidth = 8 + rnd() * 14;
    g.beginPath();
    g.moveTo(rnd() * 200, y);
    g.quadraticCurveTo(400, y + (rnd() - 0.5) * 24, 700 + rnd() * 300, y + (rnd() - 0.5) * 18);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Brick, sandbag, timber, and rusted plate. One atlas, generated once. */
export function propAtlas() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const g = canvas.getContext("2d");
  g.fillStyle = "#c6b48a";
  g.fillRect(0, 0, 512, 512);

  g.save();
  g.beginPath();
  g.rect(0, 256, 256, 256);
  g.clip();
  g.fillStyle = "#d2b195";
  g.fillRect(0, 256, 256, 256);
  g.fillStyle = "#8d4a30";
  g.globalAlpha = 0.35;
  g.fillRect(20, 300, 140, 80);
  g.globalAlpha = 0.9;
  g.strokeStyle = "#241e1a";
  g.lineWidth = 3;
  for (let row = 0; row < 8; row++) {
    const y = 264 + row * 30;
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(256, y + (row % 2) * 2);
    g.stroke();
    const shift = row % 2 ? 36 : 0;
    for (let x = shift; x < 256; x += 72) {
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + (row % 3) - 1, y + 30);
      g.stroke();
    }
  }
  g.restore();

  g.save();
  g.beginPath();
  g.rect(256, 256, 256, 256);
  g.clip();
  g.fillStyle = "#b2b08a";
  g.globalAlpha = 1;
  g.fillRect(256, 256, 256, 256);
  g.fillStyle = "#c6b48a";
  g.strokeStyle = "#241e1a";
  g.lineWidth = 3;
  const sacks = [[310, 340], [400, 360], [340, 430], [430, 450], [300, 470]];
  for (const [x, y] of sacks) {
    g.globalAlpha = 0.9;
    g.beginPath();
    g.ellipse(x, y, 52, 28, 0.15, 0, Math.PI * 2);
    g.fill();
    g.globalAlpha = 1;
    g.stroke();
    g.beginPath();
    g.moveTo(x - 24, y);
    g.lineTo(x + 22, y + 2);
    g.stroke();
  }
  g.restore();

  g.save();
  g.beginPath();
  g.rect(0, 0, 256, 256);
  g.clip();
  g.fillStyle = "#8d6a42";
  g.globalAlpha = 1;
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = "#241e1a";
  g.lineWidth = 3;
  for (let x = 16; x < 256; x += 42) {
    g.beginPath();
    g.moveTo(x, 0);
    g.quadraticCurveTo(x + 4, 128, x - 2, 256);
    g.stroke();
  }
  g.lineWidth = 2;
  g.globalAlpha = 0.7;
  for (let y = 20; y < 256; y += 36) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(256, y + 3);
    g.stroke();
  }
  g.restore();

  g.save();
  g.beginPath();
  g.rect(256, 0, 256, 256);
  g.clip();
  g.fillStyle = "#8a7a62";
  g.globalAlpha = 1;
  g.fillRect(256, 0, 256, 256);
  g.fillStyle = "#8d4a30";
  g.globalAlpha = 0.45;
  g.beginPath();
  g.ellipse(360, 80, 70, 36, 0.3, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.ellipse(430, 160, 50, 28, -0.4, 0, Math.PI * 2);
  g.fill();
  g.globalAlpha = 0.85;
  g.strokeStyle = "#241e1a";
  g.lineWidth = 2;
  for (let i = 0; i < 6; i++) {
    g.beginPath();
    g.moveTo(270 + i * 8, 20);
    g.quadraticCurveTo(300, 120, 280 + i * 6, 240);
    g.stroke();
  }
  g.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function cloudTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const g = canvas.getContext("2d");
  g.clearRect(0, 0, 256, 128);
  g.lineWidth = 3;
  g.lineJoin = "round";
  g.lineCap = "round";
  const clouds = [
    [70, 78],
    [150, 64],
  ];
  for (const [x, y] of clouds) {
    g.fillStyle = "#d1c8a5";
    g.globalAlpha = 0.95;
    g.beginPath();
    g.moveTo(x - 46, y + 8);
    g.quadraticCurveTo(x - 36, y - 16, x - 12, y - 6);
    g.quadraticCurveTo(x + 2, y - 26, x + 22, y - 4);
    g.quadraticCurveTo(x + 48, y - 14, x + 44, y + 10);
    g.quadraticCurveTo(x + 8, y + 18, x - 46, y + 8);
    g.fill();
    g.fillStyle = "#f2e2c4";
    g.beginPath();
    g.moveTo(x - 40, y + 2);
    g.quadraticCurveTo(x - 28, y - 14, x - 6, y - 2);
    g.quadraticCurveTo(x + 8, y - 18, x + 24, y);
    g.quadraticCurveTo(x + 18, y + 12, x - 40, y + 2);
    g.fill();
    g.globalAlpha = 1;
    g.strokeStyle = "#241e1a";
    g.beginPath();
    g.moveTo(x - 44, y + 6);
    g.quadraticCurveTo(x - 34, y - 14, x - 10, y - 4);
    g.quadraticCurveTo(x + 4, y - 22, x + 24, y - 2);
    g.quadraticCurveTo(x + 46, y - 10, x + 40, y + 8);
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
  g.lineWidth = 2.4;
  g.lineCap = "round";
  for (let i = 0; i < 6; i++) {
    const y = 220 - i * 32;
    const rx = 16 + i * 5;
    g.fillStyle = i % 2 ? "#c3ad8d" : "#d2b195";
    g.globalAlpha = 0.55;
    g.beginPath();
    g.ellipse(64 + (i % 2 ? 8 : -6), y, rx, 18, 0.15, 0.4, 5.6);
    g.fill();
    g.globalAlpha = 0.9;
    g.beginPath();
    g.ellipse(64 + (i % 2 ? 8 : -6), y, rx, 18, 0.1, 0.5, 5.4);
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
  vec3 paint = texture2D(uMap, vW.xz * 0.04).rgb;
  float slope = smoothstep(0.2, 0.7, 1.0 - clamp(N.y, 0.0, 1.0));
  float h1 = stroke(vW.x * 0.35 + vW.z * 0.22, 0.035);
  float pencil = h1 * slope * 0.45;
  vec3 col = mix(paint, uInk, pencil);
  col = mix(col, uInk, slope * 0.12);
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

      void main() {
        vec2 texel = (1.0 / uRes) * (1.15 + uJitter);
        vec3 col = texture2D(tColor, vUv).rgb;
        float z0 = viewZ(texture2D(tDepth, vUv).r);
        float zx = viewZ(texture2D(tDepth, vUv + vec2(texel.x, 0.0)).r);
        float zy = viewZ(texture2D(tDepth, vUv + vec2(0.0, texel.y)).r);
        float depthEdge = max(abs(z0 - zx), abs(z0 - zy)) / max(abs(z0), 1.0);
        vec3 n0 = texture2D(tNormal, vUv).rgb;
        vec3 nx = texture2D(tNormal, vUv + vec2(texel.x, 0.0)).rgb;
        vec3 ny = texture2D(tNormal, vUv + vec2(0.0, texel.y)).rgb;
        float normalEdge = max(distance(n0, nx), distance(n0, ny));
        float skyCut = smoothstep(90.0, 150.0, max(abs(z0), max(abs(zx), abs(zy))));
        depthEdge *= 1.0 - skyCut;
        normalEdge *= 1.0 - skyCut;
        float edge = max(smoothstep(0.012, 0.055, depthEdge), smoothstep(0.1, 0.36, normalEdge));
        float fade = smoothstep(40.0, 130.0, abs(z0));
        edge *= 1.0 - fade * 0.8;
        float grain = texture2D(uGrain, gl_FragCoord.xy / 180.0).r;
        col *= 0.97 + grain * 0.06;
        col = mix(col, uInk, clamp(edge, 0.0, 1.0) * 0.9);
        gl_FragColor = vec4(col, 1.0);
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
