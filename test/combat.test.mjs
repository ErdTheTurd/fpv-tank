import assert from "node:assert/strict";
import { armorFactor, ballisticPitch, integrateShell, segmentHitSphere, segmentHitsDisk } from "../js/combat.js";

const front = armorFactor({ x: 0, y: 0, z: -1 }, { x: 0, y: 0, z: 4 });
assert.equal(front.plate, "front");
assert.equal(front.mul, 0.55);

const rear = armorFactor({ x: 0, y: 0, z: -1 }, { x: 0, y: 0, z: -3 });
assert.equal(rear.plate, "rear");
assert.equal(rear.mul, 1.4);

const side = armorFactor({ x: 0, y: 0, z: -1 }, { x: 5, y: 0, z: 0.2 });
assert.equal(side.plate, "side");

const elev = ballisticPitch(40, 0, 54, 8);
assert.ok(elev > 0.03 && elev < 0.2, `elevation ${elev}`);

const shell = { pos: { x: 0, y: 10, z: 0 }, vel: { x: 10, y: 0, z: 0 }, life: 2 };
integrateShell(shell, 0.5, 8);
assert.ok(Math.abs(shell.pos.x - 5) < 1e-6);
assert.ok(shell.pos.y < 10);
assert.ok(shell.vel.y < 0);

const hit = segmentHitSphere({ x: 0, y: 0, z: 0 }, { x: 10, y: 0, z: 0 }, { x: 4, y: 0, z: 0 }, 1);
assert.ok(hit && hit.t > 0.2 && hit.t < 0.5);

const miss = segmentHitSphere({ x: 0, y: 0, z: 0 }, { x: 2, y: 0, z: 0 }, { x: 8, y: 0, z: 0 }, 1);
assert.equal(miss, null);

const disk = segmentHitsDisk({ x: 0, y: 2, z: 0 }, { x: 0, y: 2, z: 10 }, 0, 6, 1.2);
assert.ok(disk > 0.4 && disk < 0.7);

console.log("combat math ok");
