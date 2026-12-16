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
  vec3 L = normalize(vec3(0.28, 0.9, 0.18));
  float lit = clamp(dot(N, L), 0.0, 1.0);
  lit = mix(lit, lit * 0.35, clamp(1.0 - uLight, 0.0, 1.0));
  float shadow = smoothstep(0.72, 0.08, lit);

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
  float pencil = h1 * (0.22 + shadow * 0.9)
    + h2 * step(0.28, shadow)
    + h3 * step(0.55, shadow);
  pencil = clamp(pencil, 0.0, 1.0);

  float grain = hash(floor(vW.xz * 28.0) + floor(vW.y * 9.0));
  vec3 col = mix(base, base * (0.86 + grain * 0.18), 0.65);
  col = mix(col, uInk, pencil * 0.92);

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
  g.strokeStyle = "#241e1a";
  g.lineCap = "round";
  const marks = [
    [28, 70, 62, 58, 3], [58, 48, 96, 66, 2], [34, 86, 70, 98, 4],
    [72, 78, 110, 70, 2], [46, 60, 40, 38, 2], [80, 40, 100, 52, 3],
    [22, 50, 48, 44, 2], [60, 90, 88, 104, 3], [90, 88, 112, 96, 2],
  ];
  for (const [x, y, x2, y2, w] of marks) {
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo((x + x2) / 2 + 4, (y + y2) / 2 - 6, x2, y2);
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
