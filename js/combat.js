/** Shell flight and the simple plate rule: front holds, rear doesn't. */

export const GUN = {
  speed: 54,
  gravity: 8,
  life: 4.2,
  radius: 0.16,
  damage: 46,
  reload: 1.7,
};

export const ROOK_GUN = {
  speed: 48,
  gravity: 8,
  life: 4.2,
  radius: 0.16,
  damage: 18,
  reload: 2.7,
};

/**
 * @param {{x:number,y:number,z:number}} forward unit facing of the hull
 * @param {{x:number,y:number,z:number}} travel shell velocity
 * @returns {{mul:number, plate:'front'|'side'|'rear'}}
 */
export function armorFactor(forward, travel) {
  const fl = Math.hypot(forward.x, forward.y, forward.z) || 1;
  const tl = Math.hypot(travel.x, travel.y, travel.z) || 1;
  const dot = (forward.x * travel.x + forward.y * travel.y + forward.z * travel.z) / (fl * tl);
  if (dot < -0.5) return { mul: 0.55, plate: "front" };
  if (dot > 0.35) return { mul: 1.4, plate: "rear" };
  return { mul: 1, plate: "side" };
}

/** Radians above the horizontal for the low arc. Positive means elevate the gun. */
export function ballisticPitch(distance, dy, speed, gravity) {
  const x = Math.max(0.75, distance);
  const v2 = speed * speed;
  const disc = v2 * v2 - gravity * (gravity * x * x + 2 * dy * v2);
  if (disc <= 0) return 0.42;
  return Math.atan((v2 - Math.sqrt(disc)) / (gravity * x));
}

export function integrateShell(shell, dt, gravity) {
  shell.vel.y -= gravity * dt;
  shell.pos.x += shell.vel.x * dt;
  shell.pos.y += shell.vel.y * dt;
  shell.pos.z += shell.vel.z * dt;
  shell.life -= dt;
}

/** First intersection of segment p0→p1 with a sphere, or null. */
export function segmentHitSphere(p0, p1, center, radius) {
  const dx = p1.x - p0.x;
  const dy = p1.y - p0.y;
  const dz = p1.z - p0.z;
  const fx = p0.x - center.x;
  const fy = p0.y - center.y;
  const fz = p0.z - center.z;
  const a = dx * dx + dy * dy + dz * dz;
  if (a < 1e-8) return null;
  const b = 2 * (fx * dx + fy * dy + fz * dz);
  const c = fx * fx + fy * fy + fz * fz - radius * radius;
  let disc = b * b - 4 * a * c;
  if (disc < 0) return null;
  disc = Math.sqrt(disc);
  const t = (-b - disc) / (2 * a);
  if (t < 0 || t > 1) return null;
  return {
    t,
    x: p0.x + dx * t,
    y: p0.y + dy * t,
    z: p0.z + dz * t,
  };
}

/** First intersection with a vertical disk in the xz plane. Returns t or null. */
export function segmentHitsDisk(p0, p1, cx, cz, radius) {
  const dx = p1.x - p0.x;
  const dz = p1.z - p0.z;
  const fx = p0.x - cx;
  const fz = p0.z - cz;
  const a = dx * dx + dz * dz;
  if (a < 1e-8) return fx * fx + fz * fz <= radius * radius ? 0 : null;
  const b = 2 * (fx * dx + fz * dz);
  const c = fx * fx + fz * fz - radius * radius;
  let disc = b * b - 4 * a * c;
  if (disc < 0) return null;
  disc = Math.sqrt(disc);
  const t = (-b - disc) / (2 * a);
  if (t < 0 || t > 1) return null;
  return t;
}
