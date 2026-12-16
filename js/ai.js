import { approach, dampAngle, hullForward, wrapAngle } from "./math.js";
import { ballisticPitch } from "./combat.js";
import { heightAt } from "./terrain.js";

/**
 * Rooks drive a short plan, then slew the turret and loose a shell
 * when the barrel is actually lined up. They miss more at range.
 */
export function updateRook(rook, dt, ctx) {
  if (rook.hp <= 0) return { fire: false };

  rook.reload = Math.max(0, rook.reload - dt);
  rook.think -= dt;

  const dx = ctx.player.x - rook.x;
  const dz = ctx.player.z - rook.z;
  const dist = Math.hypot(dx, dz) || 0.001;
  const see = ctx.lineOfSight(rook.x, rook.z, ctx.player.x, ctx.player.z);
  const sideX = -dz / dist;
  const sideZ = dx / dist;

  if (rook.think <= 0) {
    rook.think = 0.4 + Math.random() * 0.45;
    if (dist < 12) {
      rook.mode = "back";
      rook.wishX = rook.x - (dx / dist) * 12;
      rook.wishZ = rook.z - (dz / dist) * 12;
    } else if (see && dist < 62) {
      rook.mode = "engage";
      if (dist > 40) {
        rook.wishX = ctx.player.x - (dx / dist) * 26 + sideX * rook.flank * 7;
        rook.wishZ = ctx.player.z - (dz / dist) * 26 + sideZ * rook.flank * 7;
      } else if (Math.random() < 0.45) {
        rook.wishX = rook.x + sideX * rook.flank * 9;
        rook.wishZ = rook.z + sideZ * rook.flank * 9;
      } else {
        rook.wishX = rook.x;
        rook.wishZ = rook.z;
      }
    } else {
      rook.mode = "hunt";
      rook.wishX = ctx.player.x + sideX * rook.flank * 12;
      rook.wishZ = ctx.player.z + sideZ * rook.flank * 12;
    }
  }

  const wx = rook.wishX - rook.x;
  const wz = rook.wishZ - rook.z;
  const wishDist = Math.hypot(wx, wz);
  if (wishDist > 1.8) {
    const desired = Math.atan2(-wx, -wz);
    rook.yaw = dampAngle(rook.yaw, desired, dt, rook.mode === "back" ? 1.5 : 1.05);
    const err = Math.abs(wrapAngle(desired - rook.yaw));
    const cap = rook.mode === "back" ? 5.2 : 6.5;
    if (err < 0.5) rook.speed = Math.min(cap, rook.speed + 10 * dt);
    else rook.speed = Math.max(0, rook.speed - 12 * dt);
  } else {
    rook.speed = Math.max(0, rook.speed - 14 * dt);
  }

  const forward = hullForward(rook.yaw);
  rook.x += forward.x * rook.speed * dt;
  rook.z += forward.z * rook.speed * dt;
  rook.dist += Math.abs(rook.speed) * dt;
  ctx.resolve(rook, 1.65);

  const lead = dist / ctx.shellSpeed;
  const aimX = ctx.player.x + ctx.player.vx * lead;
  const aimZ = ctx.player.z + ctx.player.vz * lead;
  const adx = aimX - rook.x;
  const adz = aimZ - rook.z;
  const aimDist = Math.hypot(adx, adz) || 0.001;
  const desiredYaw = Math.atan2(-adx, -adz);
  const muzzleY = heightAt(rook.x, rook.z) + 1.65;
  const targetY = heightAt(ctx.player.x, ctx.player.z) + 1.15;
  const desiredPitch = -ballisticPitch(aimDist, targetY - muzzleY, ctx.shellSpeed, ctx.gravity);
  rook.turretYaw = dampAngle(rook.turretYaw, desiredYaw, dt, see ? 1.2 : 0.8);
  rook.gunPitch = approach(
    rook.gunPitch,
    Math.max(-0.55, Math.min(0.24, desiredPitch)),
    dt * 0.85,
  );

  const yawErr = Math.abs(wrapAngle(desiredYaw - rook.turretYaw));
  const pitchErr = Math.abs(desiredPitch - rook.gunPitch);
  const fire = see
    && ctx.player.hp > 0
    && dist > 12
    && dist < 64
    && rook.reload <= 0
    && yawErr < 0.08
    && pitchErr < 0.08;

  if (fire) rook.reload = ctx.reload + Math.random() * 0.5;
  return { fire, dist };
}
