import assert from "node:assert/strict";
import {
  CHANNEL_PREFIX,
  EXTRAP_MS,
  asInt,
  channelTopic,
  clampDamage,
  cleanRoomInput,
  createPoseBuffer,
  finite,
  makeRoomCode,
  normalizeRoom,
  orderRoster,
  pickSpawn,
  pushPose,
  readPose,
  resetPoseBuffer,
  spawnIndex,
} from "../js/room.js";

assert.equal(normalizeRoom("k7np"), "K7NP");
assert.equal(normalizeRoom("  k7 np "), "K7NP");
assert.equal(normalizeRoom("http://localhost:8080/?room=H4KL"), "H4KL");
assert.equal(normalizeRoom("?room=m3qr&x=1"), "M3QR");
assert.equal(cleanRoomInput("k7"), "K7");
assert.equal(normalizeRoom("k7"), "");
assert.equal(normalizeRoom("?drill"), "");
assert.equal(normalizeRoom("?drill=1"), "");
assert.equal(normalizeRoom("IO01"), "");
assert.equal(normalizeRoom("K7NPIO"), "K7NP");
assert.equal(channelTopic("abcd"), CHANNEL_PREFIX + "ABCD");
assert.equal(channelTopic("no"), "");
assert.ok(channelTopic("ZZZZ").startsWith("fpv-tank:"));
assert.equal(channelTopic("fpv-other:ABCD"), "fpv-tank:FPVT");
assert.ok(!channelTopic("abcd").startsWith("fpv-other"));

for (let i = 0; i < 20; i++) {
  const code = makeRoomCode();
  assert.equal(code, normalizeRoom(code));
  assert.equal(channelTopic(code), "fpv-tank:" + code);
}

assert.equal(clampDamage(80), 64);
assert.equal(clampDamage(-3), 0);
assert.equal(clampDamage("nope"), 0);
assert.equal(finite("x", 0, 1, 0.2), 0.2);
assert.equal(finite(4, 0, 1, 0), 1);
const badNumber = { toString: null, valueOf: null };
assert.equal(finite(badNumber, 0, 1, 0.2), 0.2);
assert.equal(asInt(badNumber), 0);
assert.equal(clampDamage(badNumber), 0);
assert.equal(asInt(3.9), 3);

const a = pickSpawn("alpha", []);
const b = pickSpawn("alpha", []);
assert.equal(a, b);
assert.equal(spawnIndex("alpha"), spawnIndex("alpha"));
const far = pickSpawn("alpha", [{ x: a.x, z: a.z }]);
const nearA = (far.x - a.x) ** 2 + (far.z - a.z) ** 2;
assert.ok(nearA > 1, "respawn leaves the occupied spot");

const roster = orderRoster(
  [
    { id: "b", name: "Zed" },
    { id: "a", name: "Ann" },
    { id: "me", name: "Marlow" },
  ],
  "me",
);
assert.deepEqual(roster.map((item) => item.id), ["me", "a", "b"]);

const buf = createPoseBuffer();
const out = { x: 0, z: 0, yaw: 0, turret: 0, pitch: 0, speed: 0 };
pushPose(buf, { t: 0, x: 0, z: 0, yaw: 0, turret: 0, pitch: 0, speed: 0 });
pushPose(buf, { t: 100, x: 10, z: -4, yaw: 0.4, turret: 1, pitch: 0.1, speed: 2 });
assert.equal(readPose(buf, 50, out), true);
assert.ok(Math.abs(out.x - 5) < 1e-6);
assert.ok(Math.abs(out.z + 2) < 1e-6);
assert.ok(Math.abs(out.yaw - 0.2) < 1e-6);
assert.ok(Math.abs(out.turret - 0.5) < 1e-6);

pushPose(buf, { t: 200, x: 10, z: -4, yaw: 3.1, turret: 3.1, pitch: 0, speed: 0 });
pushPose(buf, { t: 300, x: 10, z: -4, yaw: -3.1, turret: -3.0, pitch: 0, speed: 0 });
readPose(buf, 250, out);
assert.ok(Math.abs(out.yaw) > 3, `yaw should cross the wrap, got ${out.yaw}`);

resetPoseBuffer(buf);
pushPose(buf, { t: 0, x: 0, z: 0, yaw: 0, turret: 0, pitch: 0, speed: 10 });
readPose(buf, EXTRAP_MS + 500, out);
assert.ok(Math.abs(out.z - (-10 * EXTRAP_MS / 1000)) < 1e-6, `extrapolated z ${out.z}`);

resetPoseBuffer(buf);
pushPose(buf, { t: 0, x: 0, z: 0, yaw: 0, turret: 0, pitch: 0, speed: 0 });
pushPose(buf, { t: 50, x: 40, z: 0, yaw: 0, turret: 0, pitch: 0, speed: 0 });
readPose(buf, 25, out);
assert.equal(out.x, 40);

console.log("room wire ok");
