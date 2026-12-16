import * as THREE from "../vendor/three.module.js";
import { updateRook } from "./ai.js";
import { createAudio } from "./audio.js";
import {
  GUN,
  ROOK_GUN,
  armorFactor,
  integrateShell,
  segmentHitSphere,
  segmentHitsDisk,
} from "./combat.js";
import { hullForward, hullRight } from "./math.js";
import { CAMO } from "./palette.js";
import {
  addOutlined,
  blotchTexture,
  chalkTexture,
  createInkPass,
  createRenderer,
  fogColor,
  initSketch,
  makePaint,
  makeStripe,
  serialTexture,
  updateTime,
} from "./sketch.js";
import { createCockpit, createTank } from "./tank.js";
import { PLAY_RADIUS, coverList, heightAt } from "./terrain.js";
import { buildWorld } from "./world.js";

const BASE_FOV = 68;
const WAVE_SPOTS = [
  [{ x: 1.4, z: -16 }, { x: -17, z: -22 }],
  [{ x: 18, z: -16 }, { x: -6, z: -38 }, { x: 12, z: -34 }],
  [{ x: -22, z: -26 }, { x: 22, z: -24 }, { x: 0.5, z: -44 }, { x: 16, z: -10 }],
];

const ROMAN = ["", "I", "II", "III"];

export function createGame(canvas, palette, hooks) {
  let renderer = null;
  let ink = null;
  let motion = null;
  const treeCam = new THREE.Vector3();
  const treeP = new THREE.Vector3();
  const treeS = new THREE.Vector3();
  const treeQ = new THREE.Quaternion();
  const treeM = new THREE.Matrix4();
  const treeUp = new THREE.Vector3(0, 1, 0);
  let showFps = false;
  let draws = 0;
  let scene = null;
  let camera = null;
  let audio = null;
  let obstacles = [];
  let player = null;
  let cockpit = null;
  let cockpitMats = null;
  let serial = null;
  let booted = false;
  let looping = false;
  let last = 0;
  let phase = "menu";
  let suppressLock = false;
  let sensitivity = 0.0024;
  let lookDx = 0;
  let lookDy = 0;
  let shake = 0;
  let zoomHold = false;
  let recoil = 0;
  let score = 0;
  let wave = 1;
  let banner = "";
  let bannerT = 0;
  let spawnT = 0;
  let calloutText = "";
  let calloutT = 0;
  let hintT = 0;
  let markedT = 0;
  let dustT = 0;
  let idSeq = 1;
  let fps = 60;
  let fpsFrames = 0;
  let fpsStamp = 0;
  const enemies = [];
  const shells = [];
  const pings = [];
  const keys = new Set();
  let puffPool = [];
  let decals = [];
  let shellHead = null;
  let shellTail = null;
  let playerShellMat = null;
  let rookShellMat = null;
  const chalks = new Map();

  function ensureWorld() {
    if (booted) return;
    booted = true;
    initSketch(palette);
    renderer = createRenderer(canvas);
    scene = new THREE.Scene();
    const fog = fogColor();
    const paper = new THREE.Color(palette.paper);
    scene.background = paper;
    scene.fog = new THREE.Fog(paper, 36, 120);
    camera = new THREE.PerspectiveCamera(BASE_FOV, aspect(), 0.05, 280);
    camera.position.set(0, 3.4, 18);
    camera.lookAt(0, 1.4, -4);
    camera.layers.enable(1);
    scene.add(camera);
    motion = buildWorld(scene, palette);
    ink = createInkPass(renderer);
    obstacles = coverList();
    audio = createAudio();
    shellHead = new THREE.SphereGeometry(0.11, 6, 5);
    shellTail = new THREE.CylinderGeometry(0.02, 0.06, 0.7, 4);
    shellTail.rotateX(Math.PI / 2);
    shellTail.translate(0, 0, -0.42);
    playerShellMat = new THREE.MeshBasicMaterial({ color: palette.accent });
    rookShellMat = new THREE.MeshBasicMaterial({ color: palette.ink });
    const puffGeo = new THREE.PlaneGeometry(1, 1);
    const puffMap = blotchTexture();
    for (let i = 0; i < 10; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: puffMap,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        color: 0xffffff,
        opacity: 0,
      });
      const mesh = new THREE.Mesh(puffGeo, mat);
      mesh.visible = false;
      mesh.layers.set(1);
      scene.add(mesh);
      puffPool.push({ mesh, mat, life: 0, max: 1 });
    }
    const decalGeo = new THREE.PlaneGeometry(1, 1);
    for (let i = 0; i < 8; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: puffMap,
        transparent: true,
        depthWrite: false,
        color: 0xffffff,
        opacity: 0,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const mesh = new THREE.Mesh(decalGeo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      mesh.layers.set(1);
      scene.add(mesh);
      decals.push({ mesh, mat, life: 0 });
    }
    window.addEventListener("resize", onResize);
    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("mousedown", onMouseDown);
    window.addEventListener("mouseup", onMouseUp);
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("keyup", onKeyUp);
    document.addEventListener("pointerlockchange", onLock);
    canvas.addEventListener("contextmenu", (event) => event.preventDefault());
  }

  function aspect() {
    return window.innerWidth / Math.max(1, window.innerHeight);
  }

  function onResize() {
    if (!renderer || !camera) return;
    camera.aspect = aspect();
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  }

  function typing(event) {
    const tag = event.target && event.target.tagName;
    return tag === "INPUT" || tag === "TEXTAREA";
  }

  function onKeyDown(event) {
    if (typing(event)) return;
    if (event.code === "KeyF" && !event.repeat) showFps = !showFps;
    keys.add(event.code);
  }

  function onKeyUp(event) {
    keys.delete(event.code);
  }

  function onMouseMove(event) {
    if (!player || phase !== "playing") return;
    if (document.pointerLockElement !== canvas) return;
    // Same raw accumulation as RedHot: pixel deltas, no smoothing, applied once a frame.
    lookDx += event.movementX || 0;
    lookDy += event.movementY || 0;
  }

  function applyLook() {
    if (!player) return;
    const zoom = camera.fov / BASE_FOV;
    const sens = sensitivity * zoom;
    player.turretYaw -= lookDx * sens;
    player.gunPitch += lookDy * sens;
    player.gunPitch = Math.max(-0.52, Math.min(0.24, player.gunPitch));
    lookDx = 0;
    lookDy = 0;
  }

  function kick(amount) {
    shake = Math.min(1.4, shake + amount);
  }

  function onMouseDown(event) {
    if (phase !== "playing") return;
    if (document.pointerLockElement !== canvas) {
      if (event.button === 0 && event.target === canvas) {
        const pending = canvas.requestPointerLock();
        if (pending && pending.catch) pending.catch(() => {});
      }
      return;
    }
    if (event.button === 0) tryFirePlayer();
    if (event.button === 2) zoomHold = true;
  }

  function onMouseUp(event) {
    if (event.button === 2) zoomHold = false;
  }

  function onLock() {
    if (suppressLock) {
      suppressLock = false;
      return;
    }
    if (document.pointerLockElement !== canvas && phase === "playing") {
      phase = "paused";
      zoomHold = false;
      lookDx = 0;
      lookDy = 0;
      audio.engine(0);
      hooks.onPhase("paused", summary());
    }
  }

  function chalkFor(n) {
    if (!chalks.has(n)) chalks.set(n, chalkTexture(String(n)));
    return chalks.get(n);
  }

  function disposeMats(mats) {
    mats.body.dispose();
    mats.track.dispose();
    mats.steel.dispose();
  }

  function ensureCockpit() {
    if (cockpit) return;
    cockpitMats = makePaint(palette.charcoal, palette.charcoal, 0);
    cockpit = createCockpit(cockpitMats.steel);
    cockpit.traverse((obj) => { obj.frustumCulled = false; });
    cockpitMats.steel.uniforms.uColor.value.set(palette.paper);
    cockpitMats.steel.uniforms.uColorB.value.set(palette.paper);
    camera.add(cockpit);
  }

  function ensureSerial(name) {
    if (serial) {
      camera.remove(serial);
      serial.material.map.dispose();
      serial.material.dispose();
    }
    serial = new THREE.Mesh(
      new THREE.PlaneGeometry(0.15, 0.075),
      new THREE.MeshBasicMaterial({ map: serialTexture(name) }),
    );
    serial.position.set(-0.62, -0.36, -0.82);
    serial.frustumCulled = false;
    camera.add(serial);
  }

  function rebuildPlayer(card) {
    if (player) {
      scene.remove(player.root);
      disposeMats(player.mats);
    }
    const spec = CAMO[card.camo] || CAMO.field;
    const mats = makePaint(palette[spec.a], palette[spec.b], spec.mix);
    const parts = createTank({ mats });
    parts.root.traverse((obj) => { obj.frustumCulled = false; });
    scene.add(parts.root);
    player = {
      ...parts,
      mats,
      id: "player",
      x: 0,
      z: 10,
      yaw: 0,
      vx: 0,
      vz: 0,
      speed: 0,
      turretYaw: 0,
      gunPitch: 0,
      hp: 100,
      ammo: 18,
      reload: 0,
      dist: 0,
      shots: 0,
      hits: 0,
      kills: 0,
      flash: mats.flash,
    };
    parts.camMount.add(camera);
    camera.position.set(0, 0, 0);
    camera.rotation.set(0, 0, 0);
    ensureCockpit();
    ensureSerial(card.name);
  }

  function clearEnemies() {
    for (const rook of enemies) {
      scene.remove(rook.root);
      disposeMats(rook.mats);
      if (rook.extra) rook.extra.dispose();
    }
    enemies.length = 0;
  }

  function clearShells() {
    for (const shell of shells) scene.remove(shell.group);
    shells.length = 0;
  }

  function clearSpot(x, z) {
    let px = x;
    let pz = z;
    for (let n = 0; n < 8; n++) {
      let blocked = false;
      for (const item of obstacles) {
        if (!item.blocksMove) continue;
        if (Math.hypot(item.x - px, item.z - pz) < item.r + 2.3) blocked = true;
      }
      if (!blocked && (!player || Math.hypot(px - player.x, pz - player.z) > 14)) return { x: px, z: pz };
      px += 2.4;
      pz -= 1.6;
    }
    return { x: px, z: pz };
  }

  function spawnRook(spot, number) {
    const mats = makePaint(palette.accent, palette.rust, 0.4);
    const parts = createTank({ mats, number, chalk: chalkFor(number) });
    const stripe = makeStripe(palette.khaki, mats.flash);
    addOutlined(parts.turret, new THREE.BoxGeometry(0.1, 0.12, 1.15), stripe, {
      position: [0.92, 0.2, 0.02],
      weight: 0.01,
      edges: false,
    });
    scene.add(parts.root);
    const placed = clearSpot(spot.x, spot.z);
    const dx = player.x - placed.x;
    const dz = player.z - placed.z;
    const yaw = Math.atan2(-dx, -dz);
    const rook = {
      ...parts,
      mats,
      extra: stripe,
      id: "r" + (idSeq++),
      x: placed.x,
      z: placed.z,
      yaw,
      turretYaw: yaw,
      gunPitch: 0,
      speed: 0,
      dist: 0,
      hp: 100,
      reload: 1.1 + Math.random() * 0.7,
      think: 1.15,
      wishX: placed.x,
      wishZ: placed.z,
      flank: Math.random() < 0.5 ? -1 : 1,
      flash: mats.flash,
    };
    enemies.push(rook);
    plant(rook);
  }

  function spawnWave(n) {
    const spots = WAVE_SPOTS[n - 1] || WAVE_SPOTS[2];
    spots.forEach((spot, index) => spawnRook(spot, index + 1));
  }

  function resetMatch() {
    clearEnemies();
    clearShells();
    score = 0;
    wave = 1;
    idSeq = 1;
    player.x = 0;
    player.z = 10;
    player.yaw = 0;
    player.turretYaw = 0;
    player.gunPitch = 0;
    player.speed = 0;
    player.vx = 0;
    player.vz = 0;
    player.hp = 100;
    player.ammo = 18;
    player.reload = 0;
    player.dist = 0;
    player.shots = 0;
    player.hits = 0;
    player.kills = 0;
    player.flash.value = 0;
    recoil = 0;
    pings.length = 0;
    banner = "WAVE I";
    bannerT = 1.8;
    spawnT = 0;
    calloutText = "";
    calloutT = 0;
    hintT = 5.5;
    markedT = 0;
    spawnWave(1);
    plant(player);
  }

  function livingRooks() {
    return enemies.filter((rook) => rook.hp > 0).length;
  }

  function plateWords(plate) {
    if (plate === "front") return "front plate";
    if (plate === "rear") return "engine deck";
    return "side hull";
  }

  function say(text) {
    calloutText = text;
    calloutT = 1.15;
  }

  function summary() {
    return {
      score,
      kills: player ? player.kills : 0,
      wave,
      shots: player ? player.shots : 0,
      hits: player ? player.hits : 0,
    };
  }

  function releaseLock() {
    if (document.pointerLockElement) {
      suppressLock = true;
      document.exitPointerLock();
    }
  }

  function lose() {
    if (phase !== "playing") return;
    phase = "lost";
    bannerT = 0;
    zoomHold = false;
    audio.engine(0);
    audio.boom();
    releaseLock();
    hooks.onPhase("lost", summary());
  }

  function win() {
    if (phase !== "playing") return;
    score += 300;
    phase = "won";
    bannerT = 0;
    zoomHold = false;
    audio.engine(0);
    releaseLock();
    hooks.onPhase("won", summary());
  }

  function checkWave() {
    if (livingRooks() > 0 || phase !== "playing") return;
    if (wave >= 3) {
      win();
      return;
    }
    wave += 1;
    score += 200;
    player.ammo = Math.min(24, player.ammo + 6);
    banner = "WAVE " + ROMAN[wave];
    bannerT = 1.8;
    spawnT = 1.2;
  }

  function wreck(rook, scored) {
    if (rook.hp <= 0) return;
    rook.hp = 0;
    rook.speed = 0;
    rook.flash.value = 0.65;
    rook.turret.rotation.z = (rook.flank || 1) * 0.22;
    rook.mats.body.uniforms.uColor.value.set(palette.charcoal);
    rook.mats.body.uniforms.uColorB.value.set(palette.rust);
    if (scored) {
      score += 100;
      player.kills += 1;
      markedT = 0.18;
      say("Rook down");
      audio.boom();
    }
    checkWave();
  }

  function resolveMove(body, radius) {
    const bodies = [player, ...enemies];
    for (let pass = 0; pass < 2; pass++) {
      for (const item of obstacles) {
        if (!item.blocksMove) continue;
        const dx = body.x - item.x;
        const dz = body.z - item.z;
        const dist = Math.hypot(dx, dz) || 0.0001;
        const min = radius + item.r;
        if (dist < min) {
          body.x += (dx / dist) * (min - dist);
          body.z += (dz / dist) * (min - dist);
        }
      }
      for (const other of bodies) {
        if (other === body) continue;
        const dx = body.x - other.x;
        const dz = body.z - other.z;
        const dist = Math.hypot(dx, dz) || 0.0001;
        const min = radius + 1.65;
        if (dist < min) {
          body.x += (dx / dist) * (min - dist);
          body.z += (dz / dist) * (min - dist);
        }
      }
    }
    const dist = Math.hypot(body.x, body.z);
    if (dist > PLAY_RADIUS) {
      body.x *= PLAY_RADIUS / dist;
      body.z *= PLAY_RADIUS / dist;
    }
  }

  function plant(body) {
    const h = heightAt(body.x, body.z);
    body.root.position.set(body.x, h + 0.08, body.z);
    const forward = hullForward(body.yaw);
    const right = hullRight(body.yaw);
    const hF = heightAt(body.x + forward.x * 1.5, body.z + forward.z * 1.5);
    const hB = heightAt(body.x - forward.x * 1.5, body.z - forward.z * 1.5);
    const hR = heightAt(body.x + right.x * 1.05, body.z + right.z * 1.05);
    const hL = heightAt(body.x - right.x * 1.05, body.z - right.z * 1.05);
    body.tilt.rotation.x = THREE.MathUtils.clamp((hB - hF) / 3.2, -0.28, 0.28);
    body.tilt.rotation.z = THREE.MathUtils.clamp((hL - hR) / 2.3, -0.22, 0.22);
    body.yawPivot.rotation.y = body.yaw;
    body.turret.rotation.y = wrapTurret(body.turretYaw - body.yaw);
    body.gun.rotation.x = body.gunPitch;
    if (body.spinWheels) body.spinWheels(body.dist);
  }

  function wrapTurret(angle) {
    const turn = Math.PI * 2;
    angle = (angle + Math.PI) % turn;
    if (angle < 0) angle += turn;
    return angle - Math.PI;
  }

  function lineOfSight(x0, z0, x1, z1) {
    const y0 = heightAt(x0, z0) + 1.55;
    const y1 = heightAt(x1, z1) + 1.15;
    const steps = 10;
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const x = x0 + (x1 - x0) * t;
      const z = z0 + (z1 - z0) * t;
      const y = y0 + (y1 - y0) * t;
      if (heightAt(x, z) + 0.3 > y) return false;
      for (const item of obstacles) {
        if (!item.blocksShell) continue;
        const dx = x - item.x;
        const dz = z - item.z;
        if (dx * dx + dz * dz < item.r * item.r && y < item.top && y > item.base - 0.2) return false;
      }
    }
    return true;
  }

  function spawnPuff(point, scale) {
    const puff = puffPool.find((item) => item.life <= 0);
    if (!puff) return;
    puff.life = 0.75;
    puff.max = scale;
    puff.mesh.visible = true;
    puff.mesh.position.set(point.x, point.y, point.z);
    puff.mesh.scale.setScalar(0.25);
    puff.mat.opacity = 0.85;
  }

  function spawnDecal(point) {
    const decal = decals.find((item) => item.life <= 0);
    if (!decal) return;
    decal.life = 14;
    decal.mesh.visible = true;
    decal.mesh.position.set(point.x, heightAt(point.x, point.z) + 0.07, point.z);
    decal.mesh.rotation.z = Math.random() * Math.PI;
    decal.mesh.scale.setScalar(0.7 + Math.random() * 0.7);
    decal.mat.opacity = 0.7;
  }

  function makeShellGroup(owner) {
    const mat = owner === "player" ? playerShellMat : rookShellMat;
    const group = new THREE.Group();
    group.add(new THREE.Mesh(shellHead, mat));
    group.add(new THREE.Mesh(shellTail, mat));
    group.layers.set(1);
    group.traverse((obj) => obj.layers.set(1));
    scene.add(group);
    return group;
  }

  function fireFrom(body, spec, owner, jitter) {
    body.root.updateWorldMatrix(true, true);
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    body.muzzle.getWorldPosition(pos);
    body.muzzle.getWorldQuaternion(quat);
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(quat).normalize();
    if (jitter) {
      const c = Math.cos(jitter);
      const s = Math.sin(jitter);
      const x = dir.x * c + dir.z * s;
      const z = -dir.x * s + dir.z * c;
      dir.x = x;
      dir.z = z;
    }
    pos.addScaledVector(dir, 0.45);
    spawnPuff({ x: pos.x, y: pos.y, z: pos.z }, owner === "player" ? 1.7 : 1.15);
    if (owner === "player") {
      spawnPuff({
        x: pos.x - dir.x * 1.4,
        y: pos.y - dir.y * 1.4 + 0.2,
        z: pos.z - dir.z * 1.4,
      }, 1.8);
    }
    const inherit = owner === "player" ? { x: player.vx, z: player.vz } : { x: 0, z: 0 };
    shells.push({
      pos: { x: pos.x, y: pos.y, z: pos.z },
      vel: {
        x: dir.x * spec.speed + inherit.x,
        y: dir.y * spec.speed,
        z: dir.z * spec.speed + inherit.z,
      },
      life: spec.life,
      owner,
      spec,
      group: makeShellGroup(owner),
      whistled: false,
    });
  }

  function tryFirePlayer() {
    if (!player || phase !== "playing" || player.hp <= 0) return;
    if (player.reload > 0 || player.ammo <= 0) {
      audio.dry();
      return;
    }
    player.ammo -= 1;
    player.reload = GUN.reload;
    player.shots += 1;
    recoil = 1;
    fireFrom(player, GUN, "player", 0);
    kick(0.7);
    audio.shot();
  }

  function queryHit(p0, p1, owner) {
    let best = null;
    const consider = (t, kind, ref) => {
      if (t == null || t < 0) return;
      if (!best || t < best.t) best = { t, kind, ref };
    };
    const tanks = [player, ...enemies];
    for (const tank of tanks) {
      if (!tank || tank.id === owner) continue;
      const h = heightAt(tank.x, tank.z);
      const hull = segmentHitSphere(p0, p1, { x: tank.x, y: h + 0.9, z: tank.z }, 1.32);
      const top = segmentHitSphere(p0, p1, { x: tank.x, y: h + 1.65, z: tank.z }, 0.78);
      if (hull) consider(hull.t, "tank", tank);
      if (top) consider(top.t, "tank", tank);
    }
    for (const item of obstacles) {
      if (!item.blocksShell) continue;
      const t = segmentHitsDisk(p0, p1, item.x, item.z, item.r);
      if (t == null) continue;
      const y = p0.y + (p1.y - p0.y) * t;
      if (y >= item.base - 0.25 && y <= item.top + 0.35) consider(t, "cover", item);
    }
    if (p1.y <= heightAt(p1.x, p1.z) + 0.2) {
      let lo = 0;
      let hi = 1;
      for (let i = 0; i < 6; i++) {
        const mid = (lo + hi) / 2;
        const x = p0.x + (p1.x - p0.x) * mid;
        const y = p0.y + (p1.y - p0.y) * mid;
        const z = p0.z + (p1.z - p0.z) * mid;
        if (y <= heightAt(x, z) + 0.16) hi = mid;
        else lo = mid;
      }
      consider(hi, "ground", null);
    }
    return best;
  }

  function pointOn(p0, p1, t) {
    return {
      x: p0.x + (p1.x - p0.x) * t,
      y: p0.y + (p1.y - p0.y) * t,
      z: p0.z + (p1.z - p0.z) * t,
    };
  }

  function resolveHit(hit, shell, p0) {
    const point = pointOn(p0, shell.pos, hit.t);
    spawnPuff(point, hit.kind === "tank" ? 1.6 : 1.15);
    if (hit.kind !== "tank") {
      spawnDecal(point);
      audio.boom();
      return;
    }
    const tank = hit.ref;
    if (tank.hp <= 0) {
      spawnDecal(point);
      return;
    }
    const armor = armorFactor(hullForward(tank.yaw), shell.vel);
    const dmg = Math.max(1, Math.round(shell.spec.damage * armor.mul));
    tank.hp -= dmg;
    tank.flash.value = 1;
    if (tank.id === "player") {
      hooks.onHit();
      kick(1);
      audio.clank();
      say("Hull " + plateWords(armor.plate));
      if (tank.hp <= 0) {
        tank.hp = 0;
        lose();
      }
      return;
    }
    if (shell.owner === "player") {
      player.hits += 1;
      markedT = 0.14;
    }
    say("Rook " + plateWords(armor.plate));
    if (tank.hp <= 0) wreck(tank, shell.owner === "player");
    else audio.clank();
  }

  function update(dt) {
    if (bannerT > 0) bannerT -= dt;
    if (calloutT > 0) calloutT -= dt;
    if (hintT > 0) hintT -= dt;
    if (markedT > 0) markedT -= dt;
    for (let i = pings.length - 1; i >= 0; i--) {
      pings[i].life -= dt;
      if (pings[i].life <= 0) pings.splice(i, 1);
    }
    if (spawnT > 0) {
      spawnT -= dt;
      if (spawnT <= 0) spawnWave(wave);
    }

    applyLook();
    const prevReload = player.reload;
    player.reload = Math.max(0, player.reload - dt);
    if (prevReload > 0 && player.reload === 0) audio.clank();
    const turn = (keys.has("KeyA") ? 1 : 0) - (keys.has("KeyD") ? 1 : 0);
    const rate = 1.32 * (0.4 + 0.6 * (1 - Math.min(1, Math.abs(player.speed) / 9)));
    player.yaw += turn * rate * dt;
    if (keys.has("KeyW")) player.speed = Math.min(9, player.speed + 16 * dt);
    else if (keys.has("KeyS")) player.speed = Math.max(-5.2, player.speed - 18 * dt);
    else player.speed *= Math.max(0, 1 - dt * 3.5);
    const moved = hullForward(player.yaw);
    player.x += moved.x * player.speed * dt;
    player.z += moved.z * player.speed * dt;
    player.dist += Math.abs(player.speed) * dt;
    player.vx = moved.x * player.speed;
    player.vz = moved.z * player.speed;
    resolveMove(player, 1.7);
    if (Math.abs(player.speed) > 2.4) {
      dustT -= dt;
      if (dustT <= 0) {
        dustT = 0.16;
        spawnPuff({
          x: player.x - moved.x * 1.7,
          y: heightAt(player.x, player.z) + 0.25,
          z: player.z - moved.z * 1.7,
        }, 0.7);
      }
    }
    player.barrelPivot.position.z = recoil * 0.16;
    recoil = Math.max(0, recoil - dt * 3.5);

    const ctx = {
      player,
      shellSpeed: ROOK_GUN.speed,
      gravity: ROOK_GUN.gravity,
      reload: ROOK_GUN.reload,
      lineOfSight,
      resolve: resolveMove,
    };
    for (const rook of enemies) {
      if (rook.hp <= 0) continue;
      const result = updateRook(rook, dt, ctx);
      if (result.fire && phase === "playing") {
        const jitter = (Math.random() - 0.5) * (0.025 + result.dist * 0.0015);
        fireFrom(rook, ROOK_GUN, rook.id, jitter);
        pings.push({ x: rook.x, z: rook.z, life: 1.2 });
        audio.shot();
      }
    }

    for (let i = shells.length - 1; i >= 0; i--) {
      const shell = shells[i];
      const prev = { x: shell.pos.x, y: shell.pos.y, z: shell.pos.z };
      integrateShell(shell, dt, shell.spec.gravity);
      const hit = queryHit(prev, shell.pos, shell.owner);
      if (hit || shell.life <= 0) {
        if (hit) resolveHit(hit, shell, prev);
        scene.remove(shell.group);
        shells.splice(i, 1);
        continue;
      }
      if (shell.owner !== "player" && !shell.whistled && player.hp > 0) {
        const dx = shell.pos.x - player.x;
        const dz = shell.pos.z - player.z;
        const dy = shell.pos.y - (heightAt(player.x, player.z) + 1.4);
        if (dx * dx + dz * dz < 14 && Math.abs(dy) < 2.2) {
          shell.whistled = true;
          audio.whistle();
        }
      }
      shell.group.position.set(shell.pos.x, shell.pos.y, shell.pos.z);
      const speed2 = shell.vel.x ** 2 + shell.vel.y ** 2 + shell.vel.z ** 2;
      if (speed2 > 1) {
        shell.group.lookAt(
          shell.pos.x + shell.vel.x,
          shell.pos.y + shell.vel.y,
          shell.pos.z + shell.vel.z,
        );
      }
    }

    if (phase !== "playing") return;
    plant(player);
    for (const rook of enemies) plant(rook);
    for (const body of [player, ...enemies]) {
      body.flash.value = Math.max(0, body.flash.value - dt * 3.2);
    }
    const cam = camera.position;
    for (const puff of puffPool) {
      if (puff.life <= 0) continue;
      puff.life -= dt;
      const k = Math.max(0, puff.life / 0.75);
      const eased = 1 - k * k;
      puff.mesh.position.y += dt * 1.1;
      puff.mesh.scale.setScalar(puff.max * (0.4 + eased * 1.5));
      puff.mat.opacity = k * 0.9;
      puff.mesh.lookAt(cam);
      if (puff.life <= 0) puff.mesh.visible = false;
    }
    for (const decal of decals) {
      if (decal.life <= 0) continue;
      decal.life -= dt;
      decal.mat.opacity = Math.min(0.7, decal.life / 3);
      if (decal.life <= 0) decal.mesh.visible = false;
    }
    const zoomed = zoomHold;
    camera.fov = THREE.MathUtils.damp(camera.fov, zoomed ? 26 : BASE_FOV, 12, dt);
    camera.updateProjectionMatrix();
    shake *= Math.exp(-dt * 8);
    const step = Math.floor(performance.now() / 40);
    const frac = (n) => n - Math.floor(n);
    const jx = frac(Math.sin(step * 12.9898) * 43758.5453);
    const jy = frac(Math.sin(step * 78.233) * 24634.6345);
    const kickAmt = shake * shake;
    camera.position.set((jx - 0.5) * kickAmt * 0.055, (jy - 0.5) * kickAmt * 0.04, 0);
    audio.engine(Math.min(1, Math.abs(player.speed) / 9));
    if (motion) {
      const t = performance.now() / 1000;
      motion.clouds.position.x = Math.sin(t * 0.04) * 6;
      if (motion.trees && motion.trees.userData.spots) {
        camera.getWorldPosition(treeCam);
        const spots = motion.trees.userData.spots;
        for (let i = 0; i < spots.length; i++) {
          const [x, y, z, scale] = spots[i];
          const yaw = Math.atan2(treeCam.x - x, treeCam.z - z);
          treeQ.setFromAxisAngle(treeUp, yaw);
          treeP.set(x, y, z);
          treeS.set(scale, scale * 1.05, scale);
          treeM.compose(treeP, treeQ, treeS);
          motion.trees.setMatrixAt(i, treeM);
        }
        motion.trees.instanceMatrix.needsUpdate = true;
      }
      for (const puff of motion.smoke.children) {
        puff.position.y = puff.userData.base + ((t * 0.35) % 2.5);
      }
    }
  }

  function hudState() {
    const blips = [];
    for (const item of obstacles) {
      if (!item.blocksShell) continue;
      blips.push({ x: item.x, z: item.z, kind: "cover" });
    }
    for (const rook of enemies) {
      blips.push({ x: rook.x, z: rook.z, kind: rook.hp > 0 ? "rook" : "wreck" });
    }
    return {
      hp: player ? player.hp : 0,
      ammo: player ? player.ammo : 0,
      reload: player ? player.reload : 0,
      reloadTime: GUN.reload,
      wave,
      score,
      zoomed: zoomHold && phase === "playing",
      banner: bannerT > 0 ? banner : "",
      callout: calloutT > 0 ? calloutText : "",
      hint: hintT > 0,
      marked: markedT > 0,
      name: player ? (hooks.name || "") : "",
      card: hooks.card || null,
      px: player ? player.x : 0,
      pz: player ? player.z : 0,
      viewYaw: player ? player.turretYaw : 0,
      blips,
      pings: pings.map((ping) => ({ x: ping.x, z: ping.z, life: ping.life })),
      fps,
      draws,
      showFps,
    };
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
    last = now;
    updateTime(now / 1000);
    fpsFrames += 1;
    if (now - fpsStamp > 500) {
      fps = fpsFrames / ((now - fpsStamp) / 1000);
      fpsFrames = 0;
      fpsStamp = now;
    }
    if (phase === "playing" && player) update(dt);
    else if (audio) audio.engine(0);
    if (phase !== "menu" && renderer && player && ink) {
      const stats = ink.render(scene, camera);
      draws = stats.draws;
      hooks.onHud(hudState());
    }
  }

  let raf = 0;

  function loop() {
    if (looping) return;
    looping = true;
    last = performance.now();
    fpsStamp = last;
    raf = requestAnimationFrame(frame);
  }

  return {
    warmup() {
      ensureWorld();
      if (ink) ink.render(scene, camera);
    },
    start(card) {
      ensureWorld();
      audio.unlock();
      audio.setEnabled(card.sound !== false);
      sensitivity = card.sensitivity;
      hooks.card = card;
      hooks.name = card.name || "Unnamed";
      rebuildPlayer(card);
      resetMatch();
      phase = "playing";
      loop();
      hooks.onPhase("playing", summary());
    },
    restart() {
      if (!player) return;
      resetMatch();
      phase = "playing";
      hooks.onPhase("playing", summary());
    },
    resume() {
      if (phase !== "paused") return;
      phase = "playing";
      hooks.onPhase("playing", summary());
    },
    stopToMenu() {
      phase = "menu";
      zoomHold = false;
      releaseLock();
      if (audio) audio.engine(0);
      hooks.onPhase("menu");
    },
    setSensitivity(value) {
      sensitivity = value;
    },
    setSound(on) {
      if (audio) audio.setEnabled(on);
    },
    unlock() {
      if (audio) audio.unlock();
    },
    damagePlayer(amount) {
      if (!player || phase !== "playing") return;
      player.hp = Math.max(0, player.hp - amount);
      player.flash.value = 1;
      hooks.onHit();
      if (player.hp <= 0) lose();
    },
    killRooks() {
      for (const rook of [...enemies]) {
        if (rook.hp > 0) wreck(rook, true);
      }
    },
    getState() {
      return {
        phase,
        wave,
        hp: player ? player.hp : 0,
        score,
        ammo: player ? player.ammo : 0,
        px: player ? player.x : 0,
        pz: player ? player.z : 0,
        aim: player ? player.turretYaw : 0,
        living: livingRooks(),
        fps,
        draws,
        showFps,
        calls: renderer ? renderer.info.render.calls : 0,
        tris: renderer ? renderer.info.render.triangles : 0,
      };
    },
  };
}
