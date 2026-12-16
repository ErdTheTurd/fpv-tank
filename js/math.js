export function wrapAngle(a) {
  const t = Math.PI * 2;
  a = (a + Math.PI) % t;
  if (a < 0) a += t;
  return a - Math.PI;
}

export function dampAngle(current, target, dt, speed) {
  const delta = wrapAngle(target - current);
  const max = speed * dt;
  if (Math.abs(delta) <= max) return wrapAngle(current + delta);
  return wrapAngle(current + Math.sign(delta) * max);
}

export function approach(current, target, maxDelta) {
  const delta = target - current;
  if (Math.abs(delta) <= maxDelta) return target;
  return current + Math.sign(delta) * maxDelta;
}

/** Hull yaw 0 faces world -Z, matching a Three.js object with rotation.y = yaw. */
export function hullForward(yaw) {
  return { x: -Math.sin(yaw), y: 0, z: -Math.cos(yaw) };
}

export function hullRight(yaw) {
  return { x: Math.cos(yaw), y: 0, z: -Math.sin(yaw) };
}
