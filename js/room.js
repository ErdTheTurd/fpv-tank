import { wrapAngle } from "./math.js";
import { DEFAULT_CARD, FIELDS } from "./portrait.js";

/** Realtime topics are always this prefix plus a 4-mark room code. */
export const CHANNEL_PREFIX = "fpv-tank:";

export const POSE_DT = 1 / 18;
export const INTERP_DELAY_MS = 100;
export const EXTRAP_MS = 80;
export const SNAP_DISTANCE = 14;

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const ALLOWED = new Set(ALPHABET);
const BUFFER = 8;

export const SPAWNS = [
  { x: 0, z: 16, yaw: 0 },
  { x: -18, z: -14, yaw: 0.7 },
  { x: 20, z: -12, yaw: -0.6 },
  { x: 12, z: 18, yaw: 2.4 },
  { x: -16, z: 12, yaw: -2.2 },
  { x: 4, z: -34, yaw: 2.8 },
  { x: -6, z: -32, yaw: 2.5 },
  { x: 26, z: 4, yaw: -1.4 },
];

export function cleanRoomInput(raw) {
  let text = String(raw || "").trim();
  const fromQuery = text.match(/[?&]room=([^&#\s]+)/i);
  if (fromQuery) {
    try {
      text = decodeURIComponent(fromQuery[1]);
    } catch {
      text = fromQuery[1];
    }
  } else if (/[?=&]/.test(text) || text.includes("://")) {
    text = "";
  }
  text = text.toUpperCase();
  let out = "";
  for (let i = 0; i < text.length && out.length < 4; i++) {
    const ch = text[i];
    if (ALLOWED.has(ch)) out += ch;
  }
  return out;
}

/** A room code is exactly four marks from the unambiguous alphabet, or empty. */
export function normalizeRoom(raw) {
  const cleaned = cleanRoomInput(raw);
  return cleaned.length === 4 ? cleaned : "";
}

export function channelTopic(code) {
  const room = normalizeRoom(code);
  if (!room) return "";
  return CHANNEL_PREFIX + room;
}

export function makeRoomCode() {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  let out = "";
  for (let i = 0; i < 4; i++) out += ALPHABET[bytes[i] % ALPHABET.length];
  return out;
}

export function cardWire(card) {
  const source = card && typeof card === "object" ? card : {};
  const name = String(source.name || "Unnamed").replace(/[^\p{L}\p{N} '\-]/gu, "").slice(0, 18) || "Unnamed";
  const out = { name };
  for (const field of FIELDS) {
    const value = source[field.key];
    out[field.key] = field.options.some(([id]) => id === value) ? value : DEFAULT_CARD[field.key];
  }
  return out;
}

function asNumber(value) {
  if (value !== null && typeof value === "object") return NaN;
  const n = Number(value);
  return Number.isFinite(n) ? n : NaN;
}

export function clampDamage(value) {
  const n = asNumber(value);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(64, Math.round(n)));
}

export function finite(value, min, max, fallback) {
  const n = asNumber(value);
  if (!Number.isFinite(n)) return fallback;
  if (n < min) return min;
  if (n > max) return max;
  return n;
}

export function asInt(value) {
  const n = asNumber(value);
  return Number.isFinite(n) ? n | 0 : 0;
}

function hashId(id) {
  let h = 2166136261;
  const text = String(id || "x");
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function spawnIndex(id) {
  return hashId(id) % SPAWNS.length;
}

/** Initial spots are a pure function of id. Respawn passes occupied tanks and picks the farthest. */
export function pickSpawn(id, occupied) {
  const start = spawnIndex(id);
  if (!occupied || occupied.length === 0) return SPAWNS[start];
  let best = start;
  let bestD = -1;
  for (let i = 0; i < SPAWNS.length; i++) {
    const index = (start + i) % SPAWNS.length;
    const spot = SPAWNS[index];
    let near = Infinity;
    for (let j = 0; j < occupied.length; j++) {
      const dx = occupied[j].x - spot.x;
      const dz = occupied[j].z - spot.z;
      const d = dx * dx + dz * dz;
      if (d < near) near = d;
    }
    if (near > bestD) {
      bestD = near;
      best = index;
    }
  }
  return SPAWNS[best];
}

export function orderRoster(list, selfId) {
  const next = list.slice();
  next.sort((a, b) => {
    if (a.id === selfId) return -1;
    if (b.id === selfId) return 1;
    if (a.name !== b.name) return a.name < b.name ? -1 : 1;
    return a.id < b.id ? -1 : 1;
  });
  return next;
}

export function createPoseBuffer() {
  const samples = [];
  for (let i = 0; i < BUFFER; i++) {
    samples.push({ t: 0, x: 0, z: 0, yaw: 0, turret: 0, pitch: 0, speed: 0 });
  }
  return { samples, head: 0, count: 0 };
}

export function resetPoseBuffer(buf) {
  buf.head = 0;
  buf.count = 0;
}

export function pushPose(buf, sample) {
  if (buf.count > 0) {
    const newest = buf.samples[(buf.head + BUFFER - 1) % BUFFER];
    if (sample.t < newest.t) return;
    if (sample.t === newest.t) {
      writeSample(newest, sample);
      return;
    }
  }
  writeSample(buf.samples[buf.head], sample);
  buf.head = (buf.head + 1) % BUFFER;
  if (buf.count < BUFFER) buf.count += 1;
}

function writeSample(slot, sample) {
  slot.t = sample.t;
  slot.x = sample.x;
  slot.z = sample.z;
  slot.yaw = sample.yaw;
  slot.turret = sample.turret;
  slot.pitch = sample.pitch;
  slot.speed = sample.speed;
}

function copySample(out, sample) {
  out.x = sample.x;
  out.z = sample.z;
  out.yaw = sample.yaw;
  out.turret = sample.turret;
  out.pitch = sample.pitch;
  out.speed = sample.speed;
}

/** Interpolate a pose buffer. `time` is the render clock in the same units as sample.t. */
export function readPose(buf, time, out) {
  const n = buf.count;
  if (n <= 0) return false;
  const start = (buf.head - n + BUFFER) % BUFFER;
  let prev = null;
  let next = null;
  for (let i = 0; i < n; i++) {
    const sample = buf.samples[(start + i) % BUFFER];
    if (sample.t <= time) prev = sample;
    else {
      next = sample;
      break;
    }
  }
  if (!prev) {
    copySample(out, buf.samples[start]);
    return true;
  }
  if (!next) {
    copySample(out, prev);
    const extra = time - prev.t;
    if (extra > 0 && prev.speed) {
      const step = Math.min(extra, EXTRAP_MS) / 1000;
      out.x += -Math.sin(prev.yaw) * prev.speed * step;
      out.z += -Math.cos(prev.yaw) * prev.speed * step;
    }
    return true;
  }
  const dx = next.x - prev.x;
  const dz = next.z - prev.z;
  if (dx * dx + dz * dz > SNAP_DISTANCE * SNAP_DISTANCE) {
    copySample(out, next);
    return true;
  }
  const span = next.t - prev.t || 1;
  const u = (time - prev.t) / span;
  out.x = prev.x + dx * u;
  out.z = prev.z + dz * u;
  out.yaw = prev.yaw + wrapAngle(next.yaw - prev.yaw) * u;
  out.turret = prev.turret + wrapAngle(next.turret - prev.turret) * u;
  out.pitch = prev.pitch + (next.pitch - prev.pitch) * u;
  out.speed = prev.speed + (next.speed - prev.speed) * u;
  return true;
}
