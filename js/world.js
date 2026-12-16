import * as THREE from "../vendor/three.module.js";
import { addOutlined, skyMaterial, sunTexture, terrainMaterial } from "./sketch.js";
import { SCENERY, heightAt } from "./terrain.js";

const boxes = new Map();

function box(w, h, d) {
  const key = `${w.toFixed(3)}|${h.toFixed(3)}|${d.toFixed(3)}`;
  let geo = boxes.get(key);
  if (!geo) {
    geo = new THREE.BoxGeometry(w, h, d);
    boxes.set(key, geo);
  }
  return geo;
}

function wobble(geometry, amount, seed) {
  const position = geometry.attributes.position;
  let s = seed | 0;
  const rand = () => {
    s = (s * 16807 + 11) % 2147483647;
    return (s & 65535) / 65535;
  };
  for (let i = 0; i < position.count; i++) {
    position.setXYZ(
      i,
      position.getX(i) + (rand() - 0.5) * amount,
      position.getY(i) + (rand() - 0.5) * amount,
      position.getZ(i) + (rand() - 0.5) * amount,
    );
  }
  geometry.computeVertexNormals();
  return geometry;
}

export function buildWorld(scene, palette) {
  const ground = new THREE.PlaneGeometry(230, 230, 72, 72);
  ground.rotateX(-Math.PI / 2);
  const position = ground.attributes.position;
  for (let i = 0; i < position.count; i++) {
    position.setY(i, heightAt(position.getX(i), position.getZ(i)));
  }
  ground.computeVertexNormals();
  const groundMat = terrainMaterial(palette.grass, palette.soil);
  groundMat.polygonOffset = false;
  scene.add(new THREE.Mesh(ground, groundMat));
  const sky = new THREE.Mesh(new THREE.SphereGeometry(168, 28, 18), skyMaterial(palette));
  sky.frustumCulled = false;
  sky.renderOrder = -1;
  scene.add(sky);

  const trunk = terrainMaterial(palette.soil, palette.soil);
  trunk.uniforms.uStyle.value = 0;
  const leaf = terrainMaterial(palette.oliveDeep, palette.olive);
  leaf.uniforms.uStyle.value = 0;
  const rockMat = terrainMaterial(palette.metal, palette.pencil);
  rockMat.uniforms.uFlat.value = 1;
  rockMat.uniforms.uStyle.value = 0;
  const ruin = terrainMaterial(palette.khaki, palette.rust);
  ruin.uniforms.uCamo.value = 1;
  ruin.uniforms.uStyle.value = 0;
  const hillMat = terrainMaterial(palette.oliveDeep, palette.oliveDeep);

  const props = new THREE.Group();
  scene.add(props);

  for (const item of SCENERY) {
    const y = heightAt(item.x, item.z);
    if (item.kind === "tree") {
      const s = item.s;
      const group = new THREE.Group();
      group.position.set(item.x, y, item.z);
      group.rotation.y = item.rot || 0;
      const trunkMesh = addOutlined(group, new THREE.CylinderGeometry(0.09 * s, 0.16 * s, 1.3 * s, 6), trunk, {
        weight: 0.02,
        edges: false,
      });
      trunkMesh.position.y = 0.65 * s;
      const crown = wobble(new THREE.IcosahedronGeometry(0.95 * s, 1), 0.18 * s, (item.x * 13 + item.z * 7) | 0);
      const c1 = addOutlined(group, crown, leaf, { weight: 0.04, edges: false });
      c1.position.y = 1.7 * s;
      const crownB = wobble(new THREE.IcosahedronGeometry(0.68 * s, 1), 0.14 * s, (item.z * 19) | 0);
      const c2 = addOutlined(group, crownB, leaf, { weight: 0.032, edges: false });
      c2.position.set(0.26 * s, 2.2 * s, -0.12 * s);
      props.add(group);
    } else if (item.kind === "rock") {
      const geo = wobble(new THREE.DodecahedronGeometry(1, 0), 0.22, (item.x * 3 + item.z) | 0);
      const mesh = addOutlined(props, geo, rockMat, { weight: 0.045, edges: false });
      mesh.scale.setScalar(item.s);
      mesh.position.set(item.x, y + 0.45 * item.s, item.z);
      mesh.rotation.set(item.rot || 0, (item.rot || 0) * 1.7, 0.2);
    } else if (item.kind === "rubble") {
      for (let i = 0; i < 3; i++) {
        const geo = wobble(new THREE.DodecahedronGeometry(0.55 * item.s, 0), 0.12, i * 19 + 3);
        const mesh = addOutlined(props, geo, rockMat, { weight: 0.03 });
        mesh.position.set(item.x + (i - 1) * 0.55, y + 0.25, item.z + i * 0.15);
      }
    } else if (item.kind === "tower") {
      const stages = [[2.5, 2.1, 2.5, 1.05], [1.8, 2.5, 1.8, 3.2], [1.25, 1.7, 1.25, 5.15]];
      for (const [w, h, d, cy] of stages) {
        const mesh = addOutlined(props, box(w, h, d), ruin, { weight: 0.04 });
        mesh.position.set(item.x, y + cy, item.z);
        mesh.rotation.y = item.rot || 0;
      }
      const beam = addOutlined(props, box(0.22, 2.6, 0.22), trunk, { weight: 0.02, edges: false });
      beam.position.set(item.x + 0.85, y + 6.1, item.z + 0.3);
      beam.rotation.z = 0.55;
    } else {
      const mesh = addOutlined(props, box(item.w, item.h, item.d), ruin, { weight: 0.03 });
      mesh.position.set(item.x, y + item.h * 0.5, item.z);
      mesh.rotation.y = item.rot || 0;
      const cap = addOutlined(props, box(item.w * 0.48, Math.max(0.18, item.h * 0.18), item.d * 1.05), ruin, { weight: 0.02 });
      cap.position.set(item.x + item.w * 0.18, y + item.h + 0.05, item.z);
      cap.rotation.set(0.55, (item.rot || 0) + 0.4, 0.18);
    }
  }

  const hills = [[-62, -78, 36, 12], [74, -64, 42, 11], [8, -96, 38, 13]];
  for (const [x, z, radius, height] of hills) {
    const mesh = addOutlined(scene, new THREE.ConeGeometry(radius, height, 6), hillMat, { weight: 0.2, edges: false });
    mesh.position.set(x, height * 0.35, z);
  }

  const sun = new THREE.Sprite(new THREE.SpriteMaterial({
    map: sunTexture(),
    transparent: true,
    depthWrite: false,
    fog: false,
  }));
  sun.position.set(-18, 23, -46);
  sun.scale.set(9, 9, 1);
  scene.add(sun);

  const post = box(0.12, 1.6, 0.12);
  const board = box(1.15, 0.55, 0.08);
  const sign = new THREE.Group();
  sign.position.set(8.5, heightAt(8.5, 4.2), 4.2);
  sign.rotation.y = -0.4;
  const postMesh = addOutlined(sign, post, trunk, { weight: 0.02, edges: false });
  postMesh.position.y = 0.8;
  postMesh.rotation.z = 0.08;
  const boardMesh = addOutlined(sign, board, ruin, { weight: 0.02 });
  boardMesh.position.set(0.05, 1.45, 0);
  boardMesh.rotation.z = -0.06;
  props.add(sign);

  for (let i = 0; i < 5; i++) {
    const x = -12 + i * 1.15;
    const z = 7.5 + (i % 2) * 0.35;
    const picket = addOutlined(props, box(0.1, 0.7 + (i % 3) * 0.18, 0.08), trunk, { weight: 0.015, edges: false });
    picket.position.set(x, heightAt(x, z) + 0.4, z);
    picket.rotation.z = (i - 2) * 0.05;
    picket.rotation.y = 0.2;
  }
}
