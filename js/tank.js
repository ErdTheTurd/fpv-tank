import * as THREE from "../vendor/three.module.js";
import { addOutlined, mergeParts } from "./sketch.js";

const geos = new Map();

function box(w, h, d) {
  const key = `b${w}_${h}_${d}`;
  let geo = geos.get(key);
  if (!geo) {
    geo = new THREE.BoxGeometry(w, h, d);
    geos.set(key, geo);
  }
  return geo;
}

function cyl(radiusTop, radiusBottom, height, segments = 6) {
  const key = `c${radiusTop}_${radiusBottom}_${height}_${segments}`;
  let geo = geos.get(key);
  if (!geo) {
    geo = new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments);
    geos.set(key, geo);
  }
  return geo;
}

function meshFrom(parent, parts, material) {
  const mesh = new THREE.Mesh(mergeParts(parts), material);
  parent.add(mesh);
  return mesh;
}

/** Fictional Cudgel. Hull, turret, and gun are each one mesh so the ink pass stays cheap. */
export function createTank({ mats, number = 0, chalk = null }) {
  const root = new THREE.Group();
  const tilt = new THREE.Group();
  const yawPivot = new THREE.Group();
  root.add(tilt);
  tilt.add(yawPivot);

  const { body, track, steel } = mats;

  meshFrom(yawPivot, [
    { geometry: box(0.46, 0.62, 4.2), position: [-1.05, 0.42, 0.05] },
    { geometry: box(0.46, 0.62, 4.2), position: [1.05, 0.42, 0.05] },
  ], track);

  meshFrom(yawPivot, [
    { geometry: box(0.08, 0.38, 3.35), position: [-1.28, 0.66, -0.05] },
    { geometry: box(0.08, 0.38, 3.35), position: [1.28, 0.66, -0.05] },
    { geometry: box(1.72, 0.5, 3.35), position: [0, 0.82, 0.08] },
    { geometry: box(1.72, 0.22, 1.2), position: [0, 0.96, -1.42], rotation: [-0.46, 0, 0] },
    { geometry: box(1.55, 0.26, 0.72), position: [0, 1.05, 1.4] },
  ], body);

  meshFrom(yawPivot, [
    { geometry: box(0.62, 0.36, 0.4), position: [-0.55, 1.24, 1.5] },
    { geometry: cyl(0.15, 0.15, 0.72, 6), position: [0.48, 1.24, 1.42], rotation: [0, 0, Math.PI / 2] },
  ], steel);

  const wheelGeo = cyl(0.3, 0.3, 0.2, 6).clone();
  wheelGeo.rotateZ(Math.PI / 2);
  const bases = [];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) bases.push(new THREE.Vector3(side * 1.05, 0.36, -1.25 + i * 0.86));
    bases.push(new THREE.Vector3(side * 1.05, 0.42, 1.72));
  }
  const wheelMesh = new THREE.InstancedMesh(wheelGeo, steel, bases.length);
  const spinQ = new THREE.Quaternion();
  const spinM = new THREE.Matrix4();
  const axle = new THREE.Vector3(1, 0, 0);
  const unit = new THREE.Vector3(1, 1, 1);
  const spinWheels = (distance) => {
    spinQ.setFromAxisAngle(axle, distance * 0.9);
    for (let i = 0; i < bases.length; i++) {
      spinM.compose(bases[i], spinQ, unit);
      wheelMesh.setMatrixAt(i, spinM);
    }
    wheelMesh.instanceMatrix.needsUpdate = true;
  };
  spinWheels(0);
  yawPivot.add(wheelMesh);

  const turret = new THREE.Group();
  turret.position.set(0, 1.16, -0.12);
  yawPivot.add(turret);

  meshFrom(turret, [
    { geometry: box(0.14, 0.58, 1.05), position: [-0.8, 0.32, 0.28] },
    { geometry: box(0.14, 0.58, 1.05), position: [0.8, 0.32, 0.28] },
    { geometry: box(1.74, 0.58, 0.14), position: [0, 0.32, 0.78] },
    { geometry: box(1.72, 0.08, 0.7), position: [0, 0.64, 0.48] },
    { geometry: box(0.08, 1.35, 0.08), position: [-0.5, 1.35, 0.4] },
  ], body);
  meshFrom(turret, [
    { geometry: box(0.48, 0.06, 0.42), position: [0.18, 0.74, 0.55], rotation: [0.85, 0.25, 0] },
  ], steel);

  if (chalk && number) {
    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(0.55, 0.55),
      new THREE.MeshBasicMaterial({ map: chalk, transparent: true, depthWrite: false }),
    );
    plate.position.set(0.62, 0.34, -0.42);
    plate.rotation.y = Math.PI;
    plate.layers.set(1);
    turret.add(plate);
  }

  const gun = new THREE.Group();
  gun.position.set(0, 0.28, -0.35);
  turret.add(gun);

  const barrelPivot = new THREE.Group();
  gun.add(barrelPivot);
  meshFrom(barrelPivot, [
    { geometry: box(0.72, 0.3, 0.28), position: [0, -0.04, -0.06] },
    { geometry: cyl(0.09, 0.1, 2.05, 8), position: [0, 0, -1.05], rotation: [Math.PI / 2, 0, 0] },
    { geometry: cyl(0.16, 0.16, 0.32, 8), position: [0, 0, -2.18], rotation: [Math.PI / 2, 0, 0] },
    { geometry: box(0.22, 0.05, 0.12), position: [0, 0.1, -2.18] },
    { geometry: box(0.05, 0.2, 0.1), position: [0.12, 0, -2.16] },
    { geometry: box(0.05, 0.2, 0.1), position: [-0.12, 0, -2.16] },
  ], steel);

  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0, -2.4);
  barrelPivot.add(muzzle);

  const camMount = new THREE.Group();
  camMount.position.set(0, 0.34, 0.22);
  gun.add(camMount);

  return { root, tilt, yawPivot, turret, gun, barrelPivot, muzzle, camMount, wheels: [], spinWheels };
}

export function createCockpit(steel) {
  const group = new THREE.Group();
  const z = -0.78;
  addOutlined(group, box(1.55, 0.08, 0.05), steel, { position: [0, 0.42, z] });
  addOutlined(group, box(0.1, 0.7, 0.05), steel, { position: [-0.7, 0.02, z] });
  addOutlined(group, box(0.1, 0.7, 0.05), steel, { position: [0.7, 0.02, z] });
  addOutlined(group, box(1.4, 0.1, 0.06), steel, { position: [0, -0.38, z] });
  return group;
}
