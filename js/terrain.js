/** Red Acre: a dry fold of ground and the cover placed on it. */

function gauss(x, z, cx, cz, amp, spread) {
  return amp * Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / spread);
}

export function heightAt(x, z) {
  let h = 0;
  h += Math.sin(x * 0.031 + 0.6) * Math.cos(z * 0.027 - 0.2) * 1.35;
  h += Math.sin(x * 0.07 + z * 0.02) * 0.55;
  h += gauss(x, z, 28, -38, 7.2, 170);
  h += gauss(x, z, -36, -8, 5.6, 150);
  h += gauss(x, z, 34, 14, 4.4, 120);
  h += gauss(x, z, -12, 28, 3.2, 90);
  h += gauss(x, z, 6, -46, 3.8, 80);
  // Keep the opening lane from turning into a wall.
  const lane = Math.exp(-(x * x) / 70 - ((z - 2) * (z - 2)) / 220);
  h *= 1 - 0.62 * lane;
  const rim = Math.max(0, Math.hypot(x, z) - 86);
  h += rim * rim * 0.02;
  return h;
}

export const PLAY_RADIUS = 76;

/**
 * Hand-placed cover. The opening view looks toward -Z from about (0, 10):
 * a low wall on the left, a rock on the right, ruins and a rook ahead.
 */
export const SCENERY = [
  { kind: "wall", x: -7.2, z: 0.6, rot: 0.18, w: 3.4, h: 1.15, d: 0.55 },
  { kind: "rock", x: 6.4, z: 1.4, s: 1.2, rot: 0.4 },
  { kind: "tree", x: -14, z: 5.5, s: 1.15, rot: 0.2 },
  { kind: "tree", x: 13, z: 11, s: 1.05, rot: 1.1 },

  { kind: "wall", x: -10.5, z: -12, rot: 0.22, w: 5.2, h: 2.5, d: 0.72 },
  { kind: "wall", x: -6.2, z: -13.6, rot: -0.35, w: 2.2, h: 1.35, d: 0.5 },
  { kind: "rock", x: -2.6, z: -17, s: 0.85, rot: 0.7 },
  { kind: "rock", x: 4.2, z: -9.5, s: 1.25, rot: 0.2 },
  { kind: "tree", x: 9.2, z: -14, s: 1.2, rot: 0.5 },
  { kind: "tree", x: 15, z: -21, s: 1.45, rot: 1.4 },
  { kind: "tree", x: 6.5, z: -25, s: 0.82, rot: 0.3 },
  { kind: "tree", x: -18, z: -19, s: 1.28, rot: 0.9 },

  { kind: "tower", x: -27, z: -36, rot: 0.15 },
  { kind: "wall", x: 21, z: -31, rot: 0.7, w: 4.6, h: 2.9, d: 0.75 },
  { kind: "tree", x: -8, z: -33, s: 1.35, rot: 0.4 },
  { kind: "tree", x: 3, z: -40, s: 1.15, rot: 2.1 },
  { kind: "rock", x: 17, z: -16, s: 1.55, rot: 0.6 },
  { kind: "rubble", x: -15, z: -28, s: 1 },

  { kind: "tree", x: 25, z: -6, s: 1.22, rot: 0.8 },
  { kind: "rock", x: 23, z: 5, s: 1.05, rot: 1.2 },
  { kind: "wall", x: 16, z: 18, rot: 1.05, w: 3.2, h: 1.7, d: 0.55 },

  { kind: "tree", x: -11, z: 18, s: 1.4, rot: 0.3 },
  { kind: "tree", x: -19, z: 9, s: 1.0, rot: 1.7 },
  { kind: "rock", x: 1.5, z: 20, s: 0.75, rot: 0.5 },
  { kind: "wall", x: 9, z: 22, rot: 0.45, w: 4.1, h: 2.05, d: 0.6 },

  { kind: "tree", x: 32, z: -22, s: 1.55, rot: 0.2 },
  { kind: "tree", x: -33, z: -16, s: 1.4, rot: 1.3 },
  { kind: "tree", x: 10, z: -50, s: 1.6, rot: 0.6 },
  { kind: "rock", x: -24, z: 6, s: 1.35, rot: 0.9 },
  { kind: "tree", x: -4, z: -8, s: 0.7, rot: 0.4 },
];

export function coverList() {
  return SCENERY.map((item) => {
    const base = heightAt(item.x, item.z);
    if (item.kind === "tree") {
      return { ...item, r: 0.42 * item.s, blocksShell: false, blocksMove: true, base, top: base + 2.2 * item.s };
    }
    if (item.kind === "rock") {
      return { ...item, r: 0.95 * item.s, blocksShell: true, blocksMove: true, base, top: base + 1.15 * item.s };
    }
    if (item.kind === "rubble") {
      return { ...item, r: 1.1 * item.s, blocksShell: true, blocksMove: true, base, top: base + 0.7 * item.s };
    }
    if (item.kind === "tower") {
      return { ...item, r: 1.7, blocksShell: true, blocksMove: true, base, top: base + 8 };
    }
    const r = Math.max(item.w, item.d) * 0.42;
    return { ...item, r, blocksShell: true, blocksMove: true, base, top: base + item.h };
  });
}
