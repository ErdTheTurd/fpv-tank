import * as THREE from "../vendor/three.module.js";
import {
  beamTexture,
  brickTexture,
  canopyTexture,
  cloudTexture,
  fieldTexture,
  groundMaterial,
  sackTexture,
  smokeTexture,
  washTexture,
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
  const uvs = new Float32Array(count * 2);
  let vertex = 0;
  for (const chunk of chunks) {
    const p = chunk.geo.attributes.position;
    const n = chunk.geo.attributes.normal;
    const uv = chunk.geo.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      positions.set([p.getX(i), p.getY(i), p.getZ(i)], vertex * 3);
      normals.set([n.getX(i), n.getY(i), n.getZ(i)], vertex * 3);
      colors.set([chunk.color.r, chunk.color.g, chunk.color.b], vertex * 3);
      if (uv) uvs.set([uv.getX(i), uv.getY(i)], vertex * 2);
      vertex += 1;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  return geo;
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

  const paper = new THREE.Color(palette.paper);
  const brickMat = new THREE.MeshBasicMaterial({
    map: brickTexture(),
    alphaTest: 0.4,
    side: THREE.DoubleSide,
  });
  const sackMat = new THREE.MeshBasicMaterial({ map: sackTexture() });
  const beamMat = new THREE.MeshBasicMaterial({ map: beamTexture() });
  const canopyMat = new THREE.MeshBasicMaterial({
    map: canopyTexture(),
    transparent: true,
    alphaTest: 0.2,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const card = new THREE.PlaneGeometry(4.2, 5.0);
  const trees = [];
  const bricks = [];
  const sacks = [];
  const beams = [];

  const pushBeam = (geo, x, y, z, rotY = 0, rotZ = 0) => {
    beams.push(placed(geo, x, y, z, rotY, 0, rotZ));
  };

  for (const item of SCENERY) {
    const y = heightAt(item.x, item.z);
    if (item.kind === "tree") {
      trees.push([item.x, y + 1.7 * item.s, item.z, item.s]);
    } else if (item.kind === "rock") {
      const bag = new THREE.BoxGeometry(1.5 * item.s, 0.7 * item.s, 1.1 * item.s);
      bag.translate(0, 0.35 * item.s, 0);
      sacks.push(placed(bag, item.x, y, item.z, item.rot || 0));
    } else if (item.kind === "rubble") {
      const beam = new THREE.CylinderGeometry(0.08, 0.08, 2.2 * item.s, 5);
      pushBeam(beam, item.x, y + 0.7, item.z, 0.4, 0.9);
      pushBeam(beam, item.x, y + 0.7, item.z, -0.6, -0.8);
      pushBeam(beam, item.x, y + 0.85, item.z, 1.2, 0.15);
    } else if (item.kind === "tower") {
      const shaft = new THREE.BoxGeometry(1.5, 5.5, 1.5);
      shaft.translate(0, 2.6, 0);
      bricks.push(placed(shaft, item.x, y, item.z, item.rot || 0));
    } else {
      const wall = new THREE.BoxGeometry(item.w, item.h, item.d);
      wall.translate(0, item.h * 0.5, 0);
      bricks.push(placed(wall, item.x, y, item.z, item.rot || 0));
    }
  }

  const truck = new THREE.Group();
  const cab = new THREE.BoxGeometry(1.5, 1.3, 1.6);
  const bed = new THREE.BoxGeometry(2.4, 0.7, 1.5);
  bed.translate(0, 0.5, 1.6);
  cab.translate(0, 0.9, 0);
  const truckMat = new THREE.MeshBasicMaterial({ map: brickTexture(), color: palette.paper });
  truck.add(new THREE.Mesh(cab, sackMat));
  truck.add(new THREE.Mesh(bed, truckMat));
  const wheel = new THREE.CylinderGeometry(0.38, 0.38, 0.22, 8);
  wheel.rotateZ(Math.PI / 2);
  for (const z of [0.2, 1.7]) {
    const w = new THREE.Mesh(wheel, beamMat);
    w.position.set(0.85, 0.38, z);
    truck.add(w);
  }
  truck.position.set(11, heightAt(11, -6), -6);
  truck.rotation.y = 0.5;
  truck.rotation.z = 0.18;
  scene.add(truck);

  if (bricks.length) scene.add(new THREE.Mesh(mergeColored(bricks.map((geo) => ({ geo, color: paper }))), brickMat));
  if (sacks.length) scene.add(new THREE.Mesh(mergeColored(sacks.map((geo) => ({ geo, color: paper }))), sackMat));
  if (beams.length) {
    const hedgehog = new THREE.Mesh(
      mergeColored(beams.map((geo) => ({ geo, color: paper }))),
      beamMat,
    );
    scene.add(hedgehog);
  }

  const treeMesh = new THREE.InstancedMesh(card, canopyMat, Math.max(trees.length, 1));
  treeMesh.layers.set(DECOR);
  treeMesh.count = trees.length;
  treeMesh.userData.spots = trees;
  const m = new THREE.Matrix4();
  trees.forEach((spot, index) => {
    const [x, y, z, scale] = spot;
    m.compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion(),
      new THREE.Vector3(scale, scale * 1.05, scale),
    );
    treeMesh.setMatrixAt(index, m);
  });
  treeMesh.instanceMatrix.needsUpdate = true;
  scene.add(treeMesh);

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

  const washes = new THREE.Group();
  washes.layers.set(DECOR);
  const washSpots = [
    [-22, 24, -40, "#5a6a38", 26, 10],
    [16, 28, -55, "#8d4a30", 22, 8],
    [6, 20, -24, "#5a6a38", 18, 7],
  ];
  for (const [x, y, z, hex, w, h] of washSpots) {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: washTexture(hex),
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
    }));
    sprite.position.set(x, y, z);
    sprite.scale.set(w, h, 1);
    sprite.layers.set(DECOR);
    washes.add(sprite);
  }
  scene.add(washes);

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

  return { clouds, smoke, trees: treeMesh };
}
