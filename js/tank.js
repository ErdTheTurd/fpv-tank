import * as THREE from "../vendor/three.module.js";
import { addOutlined, edgeMaterial } from "./sketch.js";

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

function cyl(radiusTop, radiusBottom, height, segments = 8) {
  const key = `c${radiusTop}_${radiusBottom}_${height}_${segments}`;
  let geo = geos.get(key);
  if (!geo) {
    geo = new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments);
    geos.set(key, geo);
  }
  return geo;
}

/** Fictional Cudgel: short hull, fat barrel, open sight slot. Not a copy of a service vehicle. */
export function createTank({ mats, number = 0, chalk = null }) {
  const root = new THREE.Group();
  const tilt = new THREE.Group();
  const yawPivot = new THREE.Group();
  root.add(tilt);
  tilt.add(yawPivot);

  const { body, track, steel } = mats;

  addOutlined(yawPivot, box(0.46, 0.62, 4.2), track, { position: [-1.05, 0.42, 0.05], weight: 0.02 });
  addOutlined(yawPivot, box(0.46, 0.62, 4.2), track, { position: [1.05, 0.42, 0.05], weight: 0.02 });

  const wheels = [];
  const wheelGeo = cyl(0.3, 0.3, 0.2, 8);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const pivot = new THREE.Group();
      pivot.position.set(side * 1.05, 0.36, -1.25 + i * 0.86);
      addOutlined(pivot, wheelGeo, steel, { rotation: [0, 0, Math.PI / 2], weight: 0.014, edges: false });
      yawPivot.add(pivot);
      wheels.push(pivot);
    }
    const sprocket = new THREE.Group();
    sprocket.position.set(side * 1.05, 0.42, 1.72);
    addOutlined(sprocket, cyl(0.38, 0.38, 0.22, 7), steel, {
      rotation: [0, 0, Math.PI / 2],
      weight: 0.016,
      edges: false,
    });
    yawPivot.add(sprocket);
    wheels.push(sprocket);
  }

  addOutlined(yawPivot, box(0.08, 0.38, 3.35), body, { position: [-1.28, 0.66, -0.05], weight: 0.014 });
  addOutlined(yawPivot, box(0.08, 0.38, 3.35), body, { position: [1.28, 0.66, -0.05], weight: 0.014 });
  addOutlined(yawPivot, box(1.72, 0.5, 3.35), body, { position: [0, 0.82, 0.08], weight: 0.026 });
  addOutlined(yawPivot, box(1.72, 0.22, 1.2), body, {
    position: [0, 0.96, -1.42],
    rotation: [-0.46, 0, 0],
    weight: 0.02,
  });
  addOutlined(yawPivot, box(1.55, 0.26, 0.72), body, { position: [0, 1.05, 1.4], weight: 0.018 });
  addOutlined(yawPivot, box(0.62, 0.36, 0.4), steel, { position: [-0.55, 1.24, 1.5], weight: 0.014 });
  addOutlined(yawPivot, cyl(0.15, 0.15, 0.72, 8), body, {
    position: [0.48, 1.24, 1.42],
    rotation: [0, 0, Math.PI / 2],
    weight: 0.012,
    edges: false,
  });

  const turret = new THREE.Group();
  turret.position.set(0, 1.16, -0.12);
  yawPivot.add(turret);

  // Walls stay behind the eye so the near plane never slices them.
  addOutlined(turret, box(0.14, 0.58, 1.05), body, { position: [-0.8, 0.32, 0.28], weight: 0.02 });
  addOutlined(turret, box(0.14, 0.58, 1.05), body, { position: [0.8, 0.32, 0.28], weight: 0.02 });
  addOutlined(turret, box(1.74, 0.58, 0.14), body, { position: [0, 0.32, 0.78], weight: 0.02 });
  addOutlined(turret, box(1.72, 0.08, 0.7), body, { position: [0, 0.64, 0.48], weight: 0.016 });
  addOutlined(turret, box(0.48, 0.06, 0.42), steel, {
    position: [0.18, 0.74, 0.55],
    rotation: [0.85, 0.25, 0],
    weight: 0.01,
    edges: false,
  });

  const antennaGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.08, 1.45, 0.05),
  ]);
  const antenna = new THREE.Line(antennaGeo, edgeMaterial());
  antenna.position.set(-0.5, 0.72, 0.4);
  turret.add(antenna);

  if (chalk && number) {
    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(0.62, 0.62),
      new THREE.MeshBasicMaterial({ map: chalk, transparent: true, depthWrite: false }),
    );
    plate.position.set(0.92, 0.36, 0.02);
    plate.rotation.y = Math.PI / 2;
    turret.add(plate);
  }

  const gun = new THREE.Group();
  gun.position.set(0, 0.28, -0.35);
  turret.add(gun);
  addOutlined(gun, box(0.72, 0.3, 0.28), steel, { position: [0, -0.04, -0.06], weight: 0.016 });

  const barrelPivot = new THREE.Group();
  gun.add(barrelPivot);
  addOutlined(barrelPivot, cyl(0.07, 0.1, 2.4, 7), steel, {
    position: [0, 0, -1.2],
    rotation: [Math.PI / 2, 0, 0],
    weight: 0.015,
  });
  addOutlined(barrelPivot, cyl(0.12, 0.12, 0.18, 6), steel, {
    position: [0, 0, -2.46],
    rotation: [Math.PI / 2, 0, 0],
    weight: 0.012,
    edges: false,
  });
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0, -2.58);
  barrelPivot.add(muzzle);

  const camMount = new THREE.Group();
  camMount.position.set(0, 0.34, 0.22);
  gun.add(camMount);

  return { root, tilt, yawPivot, turret, gun, barrelPivot, muzzle, camMount, wheels };
}

export function createCockpit(steel) {
  const group = new THREE.Group();
  // A lip just inside the hatch mask. Kept off the near plane.
  const z = -0.74;
  addOutlined(group, box(1.7, 0.1, 0.04), steel, { position: [0, 0.46, z], weight: 0.004, edges: false });
  addOutlined(group, box(0.12, 0.84, 0.04), steel, { position: [-0.74, 0.02, z], weight: 0.004, edges: false });
  addOutlined(group, box(0.12, 0.84, 0.04), steel, { position: [0.74, 0.02, z], weight: 0.004, edges: false });
  addOutlined(group, box(1.55, 0.1, 0.04), steel, { position: [0, -0.42, z], weight: 0.004, edges: false });
  addOutlined(group, box(0.2, 0.08, 0.14), steel, { position: [0, -0.3, -0.5], weight: 0.004, edges: false });
  const rivet = new THREE.SphereGeometry(0.012, 5, 4);
  for (const x of [-0.46, -0.2, 0.2, 0.46]) {
    addOutlined(group, rivet, steel, { position: [x, 0.4, z + 0.02], weight: 0.002, edges: false });
  }
  return group;
}
