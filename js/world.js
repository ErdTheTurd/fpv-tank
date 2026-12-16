import * as THREE from "../vendor/three.module.js";
import {
  cloudTexture,
  fieldTexture,
  groundMaterial,
  propAtlas,
  skyBackdrop,
  smokeTexture,
} from "./sketch.js";
import { SCENERY, heightAt } from "./terrain.js";

const DECOR = 1;
const BRICK = [0, 0.5, 0.5, 1];
const SACK = [0.5, 0.5, 1, 1];
const WOOD = [0, 0, 0.5, 0.5];
const METAL = [0.5, 0, 1, 0.5];
const SUN = new THREE.Vector3(0.4, 0.84, 0.28).normalize();

function fitUV(geo, region) {
  const uv = geo.attributes.uv;
  if (!uv) return geo;
  const [u0, v0, u1, v1] = region;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
  }
  return geo;
}

function placed(geo, x, y, z, rotY = 0, rotX = 0, rotZ = 0) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rotX, rotY, rotZ));
  m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(1, 1, 1));
  g.applyMatrix4(m);
  return g;
}

function paintLit(geo, lit, shade) {
  const n = geo.attributes.normal;
  const col = new Float32Array(n.count * 3);
  for (let i = 0; i < n.count; i++) {
    const d = Math.max(0, n.getX(i) * SUN.x + n.getY(i) * SUN.y + n.getZ(i) * SUN.z);
    const t = Math.pow(d, 0.65);
    col[i * 3] = shade.r + (lit.r - shade.r) * t;
    col[i * 3 + 1] = shade.g + (lit.g - shade.g) * t;
    col[i * 3 + 2] = shade.b + (lit.b - shade.b) * t;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return geo;
}

function mergeAttrs(chunks, withColor) {
  let count = 0;
  for (const geo of chunks) count += geo.attributes.position.count;
  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const uvs = new Float32Array(count * 2);
  const colors = withColor ? new Float32Array(count * 3) : null;
  let vertex = 0;
  for (const geo of chunks) {
    const p = geo.attributes.position;
    const n = geo.attributes.normal;
    const uv = geo.attributes.uv;
    const c = geo.attributes.color;
    for (let i = 0; i < p.count; i++) {
      positions.set([p.getX(i), p.getY(i), p.getZ(i)], vertex * 3);
      normals.set([n.getX(i), n.getY(i), n.getZ(i)], vertex * 3);
      if (uv) uvs.set([uv.getX(i), uv.getY(i)], vertex * 2);
      if (colors && c) colors.set([c.getX(i), c.getY(i), c.getZ(i)], vertex * 3);
      vertex += 1;
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  out.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  out.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  if (colors) out.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return out;
}

function box(w, h, d, region) {
  return fitUV(new THREE.BoxGeometry(w, h, d), region);
}

function clump(scale, tall) {
  const parts = [];
  const trunk = new THREE.CylinderGeometry(0.11 * scale, 0.18 * scale, 1.35 * scale, 5);
  trunk.translate(0, 0.68 * scale, 0);
  parts.push(trunk);
  const blobs = tall
    ? [[0, 2.35, 0, 0.52], [0.05, 3.05, 0, 0.4], [0.12, 1.75, 0.05, 0.38]]
    : [[0, 2.05, 0, 0.92], [0.48, 2.25, 0.12, 0.58], [-0.42, 1.85, 0.1, 0.52], [0.08, 2.65, -0.12, 0.46]];
  for (const [x, y, z, r] of blobs) {
    const blob = new THREE.SphereGeometry(r * scale, 7, 5);
    blob.translate(x * scale, y * scale, z * scale);
    parts.push(blob);
  }
  return parts;
}

export function buildWorld(scene, palette) {
  scene.background = skyBackdrop();

  const groundGeo = new THREE.PlaneGeometry(230, 230, 48, 48);
  groundGeo.rotateX(-Math.PI / 2);
  const position = groundGeo.attributes.position;
  for (let i = 0; i < position.count; i++) {
    position.setY(i, heightAt(position.getX(i), position.getZ(i)));
  }
  groundGeo.computeVertexNormals();
  scene.add(new THREE.Mesh(groundGeo, groundMaterial(fieldTexture())));

  const litLeaf = new THREE.Color(palette.olive).lerp(new THREE.Color(palette.paper), 0.42);
  const shadeLeaf = new THREE.Color(palette.oliveDeep);
  const litTall = new THREE.Color(palette.olive).lerp(new THREE.Color(palette.khaki), 0.35);
  const trunkLit = new THREE.Color(palette.soil);
  const trunkShade = new THREE.Color(palette.inkSoft);
  const trees = [];
  const props = [];
  let treeIndex = 0;

  const pushProp = (geo, x, y, z, rotY = 0, rotX = 0, rotZ = 0) => {
    props.push(placed(geo, x, y, z, rotY, rotX, rotZ));
  };

  for (const item of SCENERY) {
    const y = heightAt(item.x, item.z);
    if (item.kind === "tree") {
      const tall = treeIndex % 3 === 1;
      treeIndex += 1;
      const parts = clump(item.s, tall);
      parts.forEach((geo, index) => {
        const placedGeo = placed(geo, item.x, y, item.z, item.rot || 0);
        const lit = index === 0 ? trunkLit : (tall ? litTall : litLeaf);
        const shade = index === 0 ? trunkShade : shadeLeaf;
        trees.push(paintLit(placedGeo, lit, shade));
      });
    } else if (item.kind === "rock") {
      const s = item.s;
      pushProp(box(1.35 * s, 0.42 * s, 0.85 * s, SACK), item.x, y + 0.2 * s, item.z, item.rot || 0);
      pushProp(box(1.1 * s, 0.38 * s, 0.7 * s, SACK), item.x + 0.15 * s, y + 0.55 * s, item.z, (item.rot || 0) + 0.4);
      pushProp(box(0.7 * s, 0.32 * s, 0.55 * s, SACK), item.x - 0.1 * s, y + 0.85 * s, item.z + 0.05, (item.rot || 0) - 0.2);
    } else if (item.kind === "rubble") {
      const beam = fitUV(new THREE.CylinderGeometry(0.09, 0.09, 2.1 * item.s, 5), WOOD);
      pushProp(beam, item.x, y + 0.7, item.z, 0.4, 0, 0.9);
      pushProp(beam, item.x, y + 0.7, item.z, -0.5, 0, -0.85);
      pushProp(beam, item.x, y + 0.85, item.z, 1.2, 0, 0.15);
    } else if (item.kind === "tower") {
      const shaft = box(1.7, 5.2, 1.7, BRICK);
      shaft.translate(0, 2.4, 0);
      pushProp(shaft, item.x, y, item.z, item.rot || 0);
      const broken = box(1.15, 1.4, 0.7, BRICK);
      broken.translate(0.2, 5.2, 0.15);
      pushProp(broken, item.x, y, item.z, item.rot || 0, 0, 0.08);
    } else {
      const wall = box(item.w, item.h, item.d, BRICK);
      wall.translate(0, item.h * 0.45, 0);
      pushProp(wall, item.x, y, item.z, item.rot || 0);
      if (item.h > 1.4) {
        const chip = box(item.w * 0.42, item.h * 0.35, item.d * 1.05, BRICK);
        chip.translate(item.w * 0.22, item.h * 0.95, 0);
        pushProp(chip, item.x, y, item.z, item.rot || 0, 0.05, 0.04);
      }
    }
  }

  for (let i = 0; i < 5; i++) {
    const x = -18 + i * 9;
    const z = -62 - (i % 2) * 3;
    const y = heightAt(x, z);
    const h = 1.6 + (i % 3) * 0.7;
    const body = box(3.4, h, 2.2, BRICK);
    body.translate(0, h * 0.45, 0);
    pushProp(body, x, y, z, i * 0.2);
    const stub = box(1.2, 0.8, 1.1, BRICK);
    stub.translate(0.6, h + 0.2, 0.2);
    pushProp(stub, x, y, z, i * 0.2);
  }

  for (let i = 0; i < 6; i++) {
    const x = 24;
    const z = 6 - i * 6;
    const y = heightAt(x, z);
    const post = fitUV(new THREE.CylinderGeometry(0.07, 0.09, 1.7, 5), WOOD);
    post.translate(0, 0.85, 0);
    pushProp(post, x, y, z);
    if (i < 5) {
      const rail = box(0.08, 0.08, 6.1, WOOD);
      rail.translate(0, 1.35, -3);
      pushProp(rail, x, y, z);
      const railLow = box(0.08, 0.08, 6.1, WOOD);
      railLow.translate(0, 0.7, -3);
      pushProp(railLow, x, y, z);
    }
  }

  const cab = box(1.6, 1.25, 1.5, METAL);
  cab.translate(0, 0.95, 0);
  const bed = box(2.3, 0.55, 1.45, METAL);
  bed.translate(0, 0.7, 1.55);
  const wheel = fitUV(new THREE.CylinderGeometry(0.38, 0.38, 0.2, 8), WOOD);
  wheel.rotateZ(Math.PI / 2);
  const tx = 11;
  const tz = -6;
  const ty = heightAt(tx, tz);
  pushProp(cab, tx, ty, tz, 0.45, 0, 0.12);
  pushProp(bed, tx, ty, tz, 0.45, 0, 0.12);
  pushProp(wheel, tx + 0.7, ty + 0.38, tz + 0.3, 0.45);
  pushProp(wheel, tx + 0.7, ty + 0.38, tz + 1.5, 0.45);

  scene.add(new THREE.Mesh(mergeAttrs(props, false), new THREE.MeshBasicMaterial({ map: propAtlas() })));
  scene.add(new THREE.Mesh(mergeAttrs(trees, true), new THREE.MeshBasicMaterial({ vertexColors: true })));

  const cloudMap = cloudTexture();
  const clouds = new THREE.Group();
  clouds.layers.set(DECOR);
  const cloudMat = new THREE.SpriteMaterial({ map: cloudMap, transparent: true, depthWrite: false, fog: false });
  const cloudSpots = [[-20, 16, -36], [6, 19, -52], [22, 14, -24], [-28, 18, -68], [2, 22, -78]];
  for (const [x, y, z] of cloudSpots) {
    const sprite = new THREE.Sprite(cloudMat);
    sprite.position.set(x, y, z);
    sprite.scale.set(16, 8, 1);
    sprite.layers.set(DECOR);
    clouds.add(sprite);
  }
  scene.add(clouds);

  const smokeMap = smokeTexture();
  const smokeMat = new THREE.SpriteMaterial({ map: smokeMap, transparent: true, depthWrite: false, opacity: 0.8, fog: true });
  const smoke = new THREE.Group();
  for (const [x, z] of [[-10, -58], [14, -64], [4, -72]]) {
    const sprite = new THREE.Sprite(smokeMat.clone());
    sprite.position.set(x, heightAt(x, z) + 5.5, z);
    sprite.scale.set(5, 11, 1);
    sprite.userData.base = sprite.position.y;
    sprite.layers.set(DECOR);
    smoke.add(sprite);
  }
  scene.add(smoke);

  return { clouds, smoke };
}
