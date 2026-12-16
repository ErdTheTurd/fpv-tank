/** Read the single palette defined in css/fieldbook.css. */

const KEYS = {
  paper: "--paper",
  paperDeep: "--paper-deep",
  desk: "--desk",
  ink: "--ink",
  inkSoft: "--ink-soft",
  pencil: "--pencil",
  olive: "--olive",
  oliveDeep: "--olive-deep",
  khaki: "--khaki",
  rust: "--rust",
  accent: "--accent",
  charcoal: "--charcoal",
  metal: "--metal",
  soil: "--soil",
  grass: "--grass",
  sky: "--sky",
  fog: "--fog",
  skinPaper: "--skin-paper",
  skinWarm: "--skin-warm",
  skinBronze: "--skin-bronze",
  skinDeep: "--skin-deep",
  skinUmber: "--skin-umber",
  hairInk: "--hair-ink",
  hairBrown: "--hair-brown",
  hairRust: "--hair-rust",
  hairStraw: "--hair-straw",
  hairAsh: "--hair-ash",
  tape: "--tape",
  beret: "--beret",
};

export function readPalette() {
  const style = getComputedStyle(document.documentElement);
  const out = {};
  for (const [key, name] of Object.entries(KEYS)) {
    out[key] = style.getPropertyValue(name).trim();
  }
  return out;
}

export const SKIN = {
  paper: "skinPaper",
  warm: "skinWarm",
  bronze: "skinBronze",
  deep: "skinDeep",
  umber: "skinUmber",
};

export const HAIR = {
  ink: "hairInk",
  brown: "hairBrown",
  rust: "hairRust",
  straw: "hairStraw",
  ash: "hairAsh",
};

export const UNIFORM = {
  olive: "olive",
  khaki: "khaki",
  rust: "rust",
  charcoal: "charcoal",
  deep: "oliveDeep",
};

/** Body color, patch color, and whether the patch pattern is on. */
export const CAMO = {
  olive: { a: "olive", b: "olive", mix: 0 },
  dust: { a: "khaki", b: "paperDeep", mix: 0 },
  band: { a: "olive", b: "rust", mix: 1 },
  night: { a: "charcoal", b: "metal", mix: 1 },
  field: { a: "olive", b: "khaki", mix: 1 },
};
