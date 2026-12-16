import * as THREE from "../vendor/three.module.js";
import {
  cloudTexture,
  fieldTexture,
  groundMaterial,
  skyMaterial,
  smokeTexture,
  sunTexture,
} from "./sketch.js";
import { SCENERY, heightAt } from "./terrain.js";

const DECOR = 1;

function placed(geo, x, y, z, rotY = 0, rotX = 0, rotZ = 0) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rotX, rotY, rotZ));
  m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(1, 1, 1));
  g.applyMatrix4(m);
  return g;
}

function mergeColored(chunks) {
  let count = 0;
  for (const chunk of chunks) count += chunk.geo.attributes.position.count;
  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  let offset = 0;
  for (const chunk of chunks) {
    const p = chunk.geo.attributes.position;
    const n = chunk.geo.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      positions.set([p.getX(i), p.getY(i), p.getZ(i)], offset);
      normals.set([n.getX(i), n.getY(i), n.getZ(i)], offset);
      colors.set([chunk.color.r, chunk.color.g, chunk.color.b], offset);
      offset += 3;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return geo;
}

function pine(scale) {
  const trunk = new THREE.CylinderGeometry(0.1 * scale, 0.16 * scale, 1.35 * scale, 5);
  trunk.translate(0, 0.68 * scale, 0);
  const mid = new THREE.ConeGeometry(0.85 * scale, 1.35 * scale, 6);
  mid.translate(0, 1.7 * scale, 0);
  const top = new THREE.ConeGeometry(0.5 * scale, 1.05 * scale, 6);
  top.translate(0, 2.55 * scale, 0);
  return [trunk, mid, top];
}

function boulder(scale) {
  const base = new THREE.BoxGeometry(1.35 * scale, 0.62 * scale, 0.95 * scale);
  base.translate(0, 0.28 * scale, 0);
  const cap = new THREE.BoxGeometry(0.72 * scale, 0.48 * scale, 0.62 * scale);
  cap.translate(0.22 * scale, 0.62 * scale, 0.08 * scale);
  cap.rotateY(0.5);
  return [base, cap];
}

export function buildWorld(scene, palette) {
  const groundGeo = new THREE.PlaneGeometry(230, 230, 48, 48);
  groundGeo.rotateX(-Math.PI / 2);
  const position = groundGeo.attributes.position;
  for (let i = 0; i < position.count; i++) {
    position.setY(i, heightAt(position.getX(i), position.getZ(i)));
  }
  groundGeo.computeVertexNormals();
  scene.add(new THREE.Mesh(groundGeo, groundMaterial(fieldTexture())));

  const sky = new THREE.Mesh(new THREE.SphereGeometry(160, 20, 12), skyMaterial(palette));
  sky.frustumCulled = false;
  sky.renderOrder = -1;
  sky.layers.set(DECOR);
  scene.add(sky);

  const sun = new THREE.Sprite(new THREE.SpriteMaterial({
    map: sunTexture(),
    transparent: true,
    depthWrite: false,
    fog: false,
  }));
  sun.position.set(-22, 26, -50);
  sun.scale.set(10, 10, 1);
  sun.layers.set(DECOR);
  scene.add(sun);

  const olive = new THREE.Color(palette.olive);
  const oliveDeep = new THREE.Color(palette.oliveDeep);
  const rust = new THREE.Color(palette.rust);
  const khaki = new THREE.Color(palette.khaki);
  const ink = new THREE.Color(palette.ink);
  const chunks = [];

  const push = (geo, color) => chunks.push({ geo, color });

  for (const item of SCENERY) {
    const y = heightAt(item.x, item.z);
    if (item.kind === "tree") {
      const parts = pine(item.s);
      push(placed(parts[0], item.x, y, item.z, item.rot || 0), ink);
      push(placed(parts[1], item.x, y, item.z, item.rot || 0), oliveDeep);
      push(placed(parts[2], item.x, y, item.z, (item.rot || 0) + 0.4), olive);
    } else if (item.kind === "rock" || item.kind === "rubble") {
      const scale = item.kind === "rubble" ? item.s * 0.7 : item.s;
      const parts = boulder(scale);
      push(placed(parts[0], item.x, y, item.z, item.rot || 0), khaki);
      push(placed(parts[1], item.x, y, item.z, item.rot || 0), ink);
    } else if (item.kind === "tower") {
      const shaft = new THREE.BoxGeometry(1.6, 6.2, 1.6);
      shaft.translate(0, 3.1, 0);
      const cap = new THREE.BoxGeometry(2.1, 0.7, 2.1);
      cap.translate(0.15, 6.4, 0);
      push(placed(shaft, item.x, y, item.z, item.rot || 0), khaki);
      push(placed(cap, item.x, y, item.z, item.rot || 0), rust);
    } else {
      const wall = new THREE.BoxGeometry(item.w, item.h, item.d);
      wall.translate(0, item.h * 0.5, 0);
      push(placed(wall, item.x, y, item.z, item.rot || 0), item.h > 2 ? khaki : rust);
    }
  }

  for (let i = 0; i < 6; i++) {
    const x = -16 + i * 8;
    const z = -58 - (i % 2) * 4;
    const y = heightAt(x, z);
    const body = new THREE.BoxGeometry(3.2, 2.2, 2.4);
    body.translate(0, 1.1, 0);
    const roof = new THREE.BoxGeometry(3.6, 0.5, 2.8);
    roof.translate(0, 2.45, 0);
    roof.rotateZ(0.18 * (i % 2 ? 1 : -1));
    push(placed(body, x, y, z, i * 0.15), i % 2 ? khaki : rust);
    push(placed(roof, x, y, z, i * 0.15), ink);
  }

  for (let i = 0; i < 7; i++) {
    const x = 26;
    const z = 12 - i * 8;
    const y = heightAt(x, z);
    const post = new THREE.CylinderGeometry(0.08, 0.1, 4.2, 5);
    post.translate(0, 2.1, 0);
    const arm = new THREE.BoxGeometry(1.3, 0.08, 0.08);
    arm.translate(0, 3.9, 0);
    push(placed(post, x, y, z), ink);
    push(placed(arm, x, y, z, 0.2), ink);
  }

  const props = new THREE.Mesh(mergeColored(chunks), new THREE.MeshBasicMaterial({ vertexColors: true }));
  scene.add(props);

  const cloudMap = cloudTexture();
  const clouds = new THREE.Group();
  clouds.layers.set(DECOR);
  const cloudMat = new THREE.SpriteMaterial({ map: cloudMap, transparent: true, depthWrite: false, fog: true });
  const cloudSpots = [[-18, 18, -30], [8, 22, -48], [24, 16, -18], [-30, 20, -60], [4, 26, -70]];
  for (const [x, y, z] of cloudSpots) {
    const sprite = new THREE.Sprite(cloudMat);
    sprite.position.set(x, y, z);
    sprite.scale.set(14, 7, 1);
    sprite.layers.set(DECOR);
    clouds.add(sprite);
  }
  scene.add(clouds);

  const smokeMap = smokeTexture();
  const smokeMat = new THREE.SpriteMaterial({ map: smokeMap, transparent: true, depthWrite: false, opacity: 0.75 });
  const smoke = new THREE.Group();
  for (const [x, z] of [[-8, -60], [12, -66]]) {
    const sprite = new THREE.Sprite(smokeMat.clone());
    sprite.position.set(x, heightAt(x, z) + 6, z);
    sprite.scale.set(4, 9, 1);
    sprite.userData.base = sprite.position.y;
    sprite.layers.set(DECOR);
    smoke.add(sprite);
  }
  scene.add(smoke);

  return { clouds, smoke };
}
