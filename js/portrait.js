import { CAMO, HAIR, SKIN, UNIFORM } from "./palette.js";

export const DEFAULT_CARD = {
  name: "Marlow",
  face: "long",
  skin: "warm",
  hair: "crop",
  hairColor: "brown",
  helmet: "tanker",
  uniform: "olive",
  insignia: "chevron",
  camo: "field",
  sensitivity: 0.0024,
  sound: true,
};

export const FIELDS = [
  { key: "face", label: "Face", options: [["oval", "Oval"], ["square", "Square"], ["long", "Long"], ["round", "Round"], ["gaunt", "Gaunt"]] },
  { key: "skin", label: "Skin", options: [["paper", "Paper"], ["warm", "Warm"], ["bronze", "Bronze"], ["deep", "Deep"], ["umber", "Umber"]] },
  { key: "hair", label: "Hair", options: [["crop", "Crop"], ["part", "Part"], ["buzz", "Buzz"], ["wave", "Wave"], ["thin", "Thin"]] },
  { key: "hairColor", label: "Hair ink", options: [["ink", "Ink"], ["brown", "Brown"], ["rust", "Rust"], ["straw", "Straw"], ["ash", "Ash"]] },
  { key: "helmet", label: "Cover", options: [["tanker", "Tanker"], ["cap", "Cap"], ["beret", "Beret"], ["bare", "Bare"]] },
  { key: "uniform", label: "Wool", options: [["olive", "Olive"], ["khaki", "Khaki"], ["rust", "Rust"], ["charcoal", "Char"], ["deep", "Deep"]] },
  { key: "insignia", label: "Mark", options: [["chevron", "Chevrons"], ["star", "Star"], ["bar", "Bar"], ["roundel", "Roundel"]] },
  { key: "camo", label: "Paint", options: [["olive", "Olive"], ["dust", "Dust"], ["band", "Banded"], ["night", "Night"], ["field", "Field"]] },
];

const FACES = {
  oval: {
    d: "M122 72 C96 66 74 86 70 116 C66 146 80 170 100 184 C118 196 148 194 166 180 C186 164 192 132 186 106 C178 78 152 66 122 72 Z",
    eyeL: [98, 122], eyeR: [150, 119],
    nose: [120, 146], mouth: [122, 166], mouthW: 13,
    earL: [66, 126], earR: [190, 124],
    mole: [158, 148], stubble: false,
  },
  square: {
    d: "M118 76 C94 72 76 84 72 106 L68 142 C68 164 82 178 104 184 L124 188 L146 186 C170 180 188 164 190 140 L194 108 C192 84 168 72 142 76 C130 74 122 75 118 76 Z",
    eyeL: [96, 126], eyeR: [154, 124],
    nose: [122, 150], mouth: [124, 170], mouthW: 15,
    earL: [64, 130], earR: [196, 128],
    mole: null, stubble: true,
  },
  long: {
    d: "M124 52 C102 48 86 68 84 98 C82 128 88 158 102 178 C114 194 142 198 156 180 C172 160 176 128 174 98 C170 66 150 50 124 52 Z",
    eyeL: [104, 118], eyeR: [148, 116],
    nose: [122, 142], mouth: [124, 168], mouthW: 11,
    earL: [78, 124], earR: [176, 122],
    mole: null, stubble: false,
  },
  round: {
    d: "M120 82 C90 76 66 98 64 128 C62 158 82 184 114 192 C150 200 188 176 192 142 C196 108 172 78 140 80 C130 78 124 80 120 82 Z",
    eyeL: [96, 132], eyeR: [152, 130],
    nose: [120, 154], mouth: [122, 174], mouthW: 14,
    earL: [60, 136], earR: [196, 134],
    mole: [90, 156], stubble: false,
  },
  gaunt: {
    d: "M124 56 C106 52 92 70 90 94 C88 108 100 112 94 126 C88 144 98 162 112 180 C124 194 146 192 158 174 C170 156 162 140 170 124 C178 106 172 78 150 60 C138 52 130 54 124 56 Z",
    eyeL: [104, 116], eyeR: [146, 114],
    nose: [122, 140], mouth: [124, 168], mouthW: 10,
    earL: [82, 122], earR: [178, 118],
    mole: null, stubble: true,
  },
};

const FIT = {
  oval: "",
  square: "translate(120 128) scale(1.07 0.98) translate(-120 -128)",
  long: "translate(124 116) scale(0.9 1.07) translate(-124 -116)",
  round: "translate(122 136) scale(1.12 1.02) translate(-122 -136)",
  gaunt: "translate(124 118) scale(0.88 1.05) translate(-124 -118)",
};

function esc(value) {
  return String(value).replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;",
  }[ch]));
}

function hashName(name) {
  let h = 2166136261;
  const text = name || "x";
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function eye(x, y, ink) {
  return `
    <path d="M ${x - 13} ${y + 1} Q ${x - 2} ${y - 7} ${x + 12} ${y}" fill="none" stroke="${ink}" stroke-width="1.8"/>
    <path d="M ${x - 11} ${y + 1} Q ${x} ${y + 6} ${x + 10} ${y + 2}" fill="none" stroke="${ink}" stroke-width="1.3"/>
    <path d="M ${x - 1} ${y - 1} C ${x + 3} ${y - 3.2} ${x + 5.2} ${y + 1} ${x + 3} ${y + 3.4} C ${x + 1} ${y + 5.4} ${x - 2.4} ${y + 4} ${x - 2.6} ${y + 1.2} C ${x - 2.8} ${y - 1} ${x - 2} ${y - 2} ${x - 1} ${y - 1} Z" fill="${ink}" stroke="none"/>
  `;
}

function brows(face, ink) {
  const [lx, ly] = face.eyeL;
  const [rx, ry] = face.eyeR;
  return `
    <path d="M ${lx - 14} ${ly - 12} Q ${lx - 2} ${ly - 20} ${lx + 12} ${ly - 8}" fill="none" stroke="${ink}" stroke-width="2.4"/>
    <path d="M ${rx - 11} ${ry - 9} Q ${rx + 1} ${ry - 18} ${rx + 15} ${ry - 13}" fill="none" stroke="${ink}" stroke-width="1.8"/>
  `;
}

function nose(x, y, ink) {
  return `
    <path d="M ${x - 4} ${y - 26} C ${x - 10} ${y - 14} ${x - 12} ${y - 4} ${x - 7} ${y}" fill="none" stroke="${ink}" stroke-width="1.6"/>
    <path d="M ${x - 7} ${y} Q ${x - 1} ${y + 8} ${x + 9} ${y + 2}" fill="none" stroke="${ink}" stroke-width="1.6"/>
    <path d="M ${x + 5} ${y + 1} Q ${x + 12} ${y - 2} ${x + 9} ${y - 8}" fill="none" stroke="${ink}" stroke-width="1.3"/>
  `;
}

function mouth(x, y, w, ink) {
  return `
    <path d="M ${x - w} ${y} Q ${x - 1} ${y + 4} ${x + w} ${y + 1}" fill="none" stroke="${ink}" stroke-width="1.7"/>
    <path d="M ${x - w + 4} ${y + 2} Q ${x + 2} ${y + 7} ${x + w - 5} ${y + 2}" fill="none" stroke="${ink}" stroke-width="1.15"/>
  `;
}

function ear(x, y, dir, ink) {
  const d = dir;
  return `
    <path d="M ${x} ${y - 16} C ${x + d * 16} ${y - 12} ${x + d * 18} ${y + 10} ${x + d * 5} ${y + 18} C ${x - d * 2} ${y + 8} ${x + d * 8} ${y + 2} ${x + d * 3} ${y - 4}" fill="none" stroke="${ink}" stroke-width="1.7"/>
    <path d="M ${x + d * 3} ${y - 6} C ${x + d * 10} ${y - 1} ${x + d * 8} ${y + 8} ${x + d * 2} ${y + 7}" fill="none" stroke="${ink}" stroke-width="1.1"/>
  `;
}

function hatch(face, ink, rand) {
  const lines = [];
  const [lx] = face.eyeL;
  const startX = lx + 36;
  for (let i = 0; i < 14; i++) {
    const jx = (rand() - 0.5) * 2.2;
    const jy = (rand() - 0.5) * 2.2;
    const y = face.eyeL[1] - 6 + i * 5.2;
    const x0 = startX + (i % 3) + jx;
    const x1 = startX + 28 - (i % 4) + jx;
    lines.push(`<path d="M ${x0.toFixed(1)} ${y.toFixed(1)} L ${x1.toFixed(1)} ${(y + 7 + jy).toFixed(1)}" />`);
  }
  return `<g clip-path="url(#clip)" fill="none" stroke="${ink}" stroke-width="0.85" opacity="0.55">${lines.join("")}</g>`;
}

function hair(style, color, ink, mode) {
  if (mode === "none") return "";
  const strands = {
    crop: `
      <path d="M78 120 C76 88 94 62 124 58 C156 54 184 80 186 116 C168 104 146 98 122 100 C98 102 86 110 78 120 Z" fill="${color}" stroke="${ink}" stroke-width="1.6"/>
      <path d="M88 96 V78 M100 90 V66 M114 88 V60 M128 86 V58 M142 88 V64 M156 94 V72 M170 102 V82" fill="none" stroke="${ink}" stroke-width="1.15"/>
    `,
    part: `
      <path d="M80 122 C78 90 98 64 120 60 C148 70 176 78 188 114 C166 108 140 114 120 108 C100 118 86 116 80 122 Z" fill="${color}" stroke="${ink}" stroke-width="1.6"/>
      <path d="M118 62 C116 84 112 100 108 112" fill="none" stroke="${ink}" stroke-width="1.3"/>
      <path d="M124 70 C140 78 158 84 176 96" fill="none" stroke="${ink}" stroke-width="1.2"/>
      <path d="M130 64 C150 74 166 86 182 104" fill="none" stroke="${ink}" stroke-width="1.15"/>
      <path d="M96 100 C90 112 86 120 84 128" fill="none" stroke="${ink}" stroke-width="1.2"/>
    `,
    buzz: `
      <g fill="none" stroke="${ink}" stroke-width="1">
        ${Array.from({ length: 18 }, (_, i) => {
          const x = 86 + (i % 9) * 10;
          const y = 78 + Math.floor(i / 9) * 12;
          return `<path d="M ${x} ${y} l 1.2 5"/>`;
        }).join("")}
      </g>
    `,
    wave: `
      <path d="M70 128 C64 92 88 60 122 56 C160 52 196 84 192 122 C176 112 150 120 124 112 C100 122 82 120 70 128 Z" fill="${color}" stroke="${ink}" stroke-width="1.6"/>
      <path d="M86 100 C98 86 108 96 116 84 C126 70 136 90 150 76 C162 64 172 86 184 78" fill="none" stroke="${ink}" stroke-width="1.35"/>
      <path d="M78 116 C96 104 110 118 128 106 C146 94 160 112 182 104" fill="none" stroke="${ink}" stroke-width="1.2"/>
      <path d="M74 132 C90 122 84 140 98 134" fill="none" stroke="${ink}" stroke-width="1.2"/>
      <path d="M168 124 C180 116 186 132 196 126" fill="none" stroke="${ink}" stroke-width="1.2"/>
    `,
    thin: `
      <path d="M86 108 C84 92 96 82 108 86 C100 98 90 104 86 108 Z" fill="${color}" stroke="${ink}" stroke-width="1.3"/>
      <path d="M156 84 C168 78 182 90 180 106 C170 98 160 96 156 84 Z" fill="${color}" stroke="${ink}" stroke-width="1.3"/>
      <path d="M96 96 C94 108 92 116 90 122" fill="none" stroke="${ink}" stroke-width="1.1"/>
      <path d="M170 96 C174 108 176 116 174 124" fill="none" stroke="${ink}" stroke-width="1.1"/>
    `,
  };
  const sideburns = `
    <path d="M76 112 C70 124 68 140 74 150" fill="none" stroke="${ink}" stroke-width="1.5"/>
    <path d="M186 110 C192 124 194 140 186 152" fill="none" stroke="${ink}" stroke-width="1.4"/>
  `;
  if (mode === "sides") {
    if (style === "buzz" || style === "thin") return sideburns;
    return sideburns;
  }
  return strands[style] || strands.crop;
}

function helmet(kind, palette, ink) {
  if (kind === "bare") return "";
  if (kind === "tanker") {
    const metal = palette.metal;
    return `
      <path d="M62 124 C60 86 82 52 122 46 C164 40 196 72 198 116 C190 128 176 120 168 108 C158 84 140 74 118 76 C96 78 82 96 76 118 C70 128 58 132 62 124 Z" fill="${metal}" stroke="${ink}" stroke-width="2.2"/>
      <path d="M66 118 C52 128 48 156 62 168 C76 160 82 140 78 124 Z" fill="${metal}" stroke="${ink}" stroke-width="1.8"/>
      <path d="M184 116 C198 126 204 154 188 168 C174 160 168 140 174 124 Z" fill="${metal}" stroke="${ink}" stroke-width="1.8"/>
      <path d="M78 96 C100 86 146 84 176 98" fill="none" stroke="${ink}" stroke-width="1.5"/>
      <path d="M64 156 Q122 198 188 152" fill="none" stroke="${ink}" stroke-width="1.6"/>
      <path d="M112 186 h12 v8 h-12 Z" fill="${palette.khaki}" stroke="${ink}" stroke-width="1"/>
      <path d="M96 70 l2 3 M132 60 l1 3 M160 68 l2 2" fill="none" stroke="${ink}" stroke-width="1.4"/>
      <g fill="none" stroke="${ink}" stroke-width="0.8" opacity="0.55">
        <path d="M150 70 l16 10 M154 84 l18 8 M148 98 l16 6"/>
      </g>
    `;
  }
  if (kind === "cap") {
    const cloth = palette.khaki;
    return `
      <path d="M84 104 L96 62 L152 56 L176 70 L182 104 L158 98 L110 102 Z" fill="${cloth}" stroke="${ink}" stroke-width="2"/>
      <path d="M70 106 C112 98 156 102 194 92 L200 108 C154 122 104 120 66 114 Z" fill="${palette.oliveDeep}" stroke="${ink}" stroke-width="1.8"/>
      <path d="M100 112 C108 96 130 92 156 100" fill="none" stroke="${ink}" stroke-width="1.2"/>
      <g fill="none" stroke="${ink}" stroke-width="0.8" opacity="0.45">
        <path d="M86 100 l10 8 M100 92 l8 10 M168 88 l6 12"/>
      </g>
    `;
  }
  const beret = palette.beret;
  return `
    <path d="M78 102 C74 70 104 50 134 52 C168 54 180 72 210 82 C196 98 162 96 140 104 C110 112 86 112 78 102 Z" fill="${beret}" stroke="${ink}" stroke-width="2.1"/>
    <path d="M80 100 Q122 112 168 98" fill="none" stroke="${ink}" stroke-width="1.7"/>
    <path d="M126 56 L130 44" fill="none" stroke="${ink}" stroke-width="1.6"/>
    <path d="M120 78 l6 4 l-2 6 l-7 -2 Z" fill="${palette.khaki}" stroke="${ink}" stroke-width="1"/>
    <g fill="none" stroke="${ink}" stroke-width="0.85" opacity="0.5">
      <path d="M150 78 l20 8 M160 92 l22 6 M96 96 l10 8"/>
    </g>
  `;
}

function mark(kind, ink, paper) {
  if (kind === "star") {
    return `<path d="M0 -11 L2.2 -3.2 L10 -2.4 L4 2.6 L6.2 10.4 L0 5.6 L-5.4 10.8 L-3.2 2.8 L-10.2 -1.6 L-2.4 -3.4 Z" fill="${paper}" stroke="${ink}" stroke-width="1.4"/>`;
  }
  if (kind === "bar") {
    return `<path d="M -12 -3 L 13 -5 L 12 4 L -11 6 Z" fill="${ink}"/>`;
  }
  if (kind === "roundel") {
    return `
      <path d="M0 -9 C6 -8 9 -3 8 2 C7 8 1 10 -4 8 C-10 6 -11 -2 -7 -7 C-4 -10 -2 -10 0 -9 Z" fill="none" stroke="${ink}" stroke-width="1.6"/>
      <path d="M0 -3.5 C2 -3 3.2 -1 3 1 C2.6 3 0.4 4 -1.2 3.2 C-3.2 2.2 -3.6 -0.4 -2.4 -2.2 C-1.6 -3.2 -0.6 -3.6 0 -3.5 Z" fill="none" stroke="${ink}" stroke-width="1.3"/>
    `;
  }
  return `
    <path d="M -9 2 L 0 -7 L 9 2" fill="none" stroke="${ink}" stroke-width="1.8"/>
    <path d="M -9 8 L 0 -1 L 9 8" fill="none" stroke="${ink}" stroke-width="1.8"/>
  `;
}

function scratches(hp, ink, accent) {
  if (hp == null || hp > 68) return "";
  let out = `<path d="M 28 64 L 208 132" fill="none" stroke="${ink}" stroke-width="1.5" opacity="0.8"/>`;
  if (hp < 36) out += `<path d="M 40 250 L 196 78" fill="none" stroke="${ink}" stroke-width="1.3" opacity="0.75"/>`;
  if (hp < 18) out += `<path d="M 18 168 L 224 196" fill="none" stroke="${accent}" stroke-width="1.7" opacity="0.85"/>`;
  return out;
}

export function portraitMarkup(card, palette, opts = {}) {
  const face = FACES[card.face] || FACES.oval;
  const skin = palette[SKIN[card.skin] || "skinWarm"];
  const hairColor = palette[HAIR[card.hairColor] || "hairBrown"];
  const wool = palette[UNIFORM[card.uniform] || "olive"];
  const ink = palette.ink;
  const pencil = palette.pencil;
  const paper = palette.paper;
  const uid = opts.uid || "fig";
  const rand = rng(hashName(card.name) ^ (card.face.length * 97));
  const hairMode = card.helmet === "bare" ? "full" : card.helmet === "tanker" ? "none" : "sides";
  const name = card.name || "Unnamed";

  return `<svg viewBox="0 0 240 336" role="img" aria-label="Field sketch of ${esc(name)}" xmlns="http://www.w3.org/2000/svg">
    <rect x="6" y="6" width="228" height="324" fill="${paper}"/>
    <ellipse cx="36" cy="300" rx="16" ry="7" fill="${palette.rust}" opacity="0.12"/>
    <ellipse cx="198" cy="46" rx="20" ry="8" fill="${pencil}" opacity="0.1"/>
    <path d="M16 18 H224 L226 318 H14 Z" fill="none" stroke="${pencil}" stroke-width="1.2"/>
    <path d="M13 15 H228 L225 322 H15 Z" fill="none" stroke="${ink}" stroke-width="2"/>
    <g fill="none" stroke="${pencil}" stroke-width="1" opacity="0.18">
      <path d="M122 48 C120 100 118 150 121 186"/>
      <path d="M70 122 H190"/>
    </g>
    <g fill="none" stroke="${pencil}" stroke-width="1.3" opacity="0.35" transform="translate(1.7 2.2)">
      <path d="${face.d}"/>
      <path d="M40 210 C62 186 86 176 108 176 L120 196 L132 176 C158 178 186 190 206 214 L214 324 H30 Z"/>
    </g>
    <path d="M102 178 C98 196 94 214 92 230 L150 232 C152 214 146 196 140 176 Z" fill="${skin}" stroke="${ink}" stroke-width="1.4"/>
    <path d="M38 214 C60 188 86 174 108 174 L120 198 L132 174 C160 176 188 192 208 218 L216 328 H28 Z" fill="${wool}" stroke="${ink}" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M108 176 L120 204 L134 176" fill="none" stroke="${ink}" stroke-width="1.7"/>
    <path d="M122 204 C118 236 124 270 120 326" fill="none" stroke="${ink}" stroke-width="1.25"/>
    <path d="M62 230 h32 l-1 24 h-30 Z" fill="none" stroke="${ink}" stroke-width="1.4"/>
    <path d="M70 230 v6 M86 231 v5" fill="none" stroke="${ink}" stroke-width="1.1"/>
    <g fill="none" stroke="${ink}" stroke-width="0.9" opacity="0.45">
      <path d="M168 214 l22 10 M166 228 l24 8 M164 242 l22 6 M170 258 l18 8"/>
      <path d="M48 250 l14 8 M46 268 l16 6"/>
    </g>
    <path d="M118 214 h5 v5 h-5 Z M117 246 h6 v6 h-6 Z M119 286 h5 v5 h-5 Z" fill="${ink}"/>
    ${ear(face.earL[0], face.earL[1], -1, ink)}
    ${ear(face.earR[0], face.earR[1], 1, ink)}
    <defs><clipPath id="${uid}-face"><path d="${face.d}"/></clipPath></defs>
    <path d="${face.d}" fill="${skin}" stroke="${ink}" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="${face.d}" fill="none" stroke="${pencil}" stroke-width="1.3" transform="translate(2.1 1.6)" opacity="0.8"/>
    <path d="${face.d}" fill="none" stroke="${ink}" stroke-width="1.7" stroke-dasharray="14 4 22 3 9 6" opacity="0.75"/>
    ${hatch(face, ink, rand).replace('url(#clip)', `url(#${uid}-face)`)}
    ${eye(face.eyeL[0], face.eyeL[1], ink)}
    ${eye(face.eyeR[0], face.eyeR[1], ink)}
    ${brows(face, ink)}
    ${nose(face.nose[0], face.nose[1], ink)}
    ${mouth(face.mouth[0], face.mouth[1], face.mouthW, ink)}
    ${face.mole ? `<ellipse cx="${face.mole[0]}" cy="${face.mole[1]}" rx="1.3" ry="1.6" fill="${ink}"/>` : ""}
    ${face.stubble ? `<g fill="none" stroke="${ink}" stroke-width="0.7" opacity="0.55">
      <path d="M${face.mouth[0] - 8} ${face.mouth[1] - 8} l2 4 M${face.mouth[0]} ${face.mouth[1] - 9} l1 4 M${face.mouth[0] + 8} ${face.mouth[1] - 7} l2 4"/>
    </g>` : ""}
    <g transform="${FIT[card.face] || ""}">${hair(card.hair, hairColor, ink, hairMode)}</g>
    <g transform="${FIT[card.face] || ""}">${helmet(card.helmet, palette, ink)}</g>
    <g transform="translate(168 238)">${mark(card.insignia, ink, paper)}</g>
    <path d="M18 300 C40 292 36 310 22 312" fill="none" stroke="${pencil}" stroke-width="1" opacity="0.7"/>
    ${scratches(opts.hp, ink, palette.accent)}
  </svg>`;
}

const TANK_BODY = "M34 78 C34 68 48 64 62 66 L176 64 L198 76 L214 76 L206 96 L52 98 C38 98 30 90 34 78 Z";

export function tankSketchMarkup(camoId, palette) {
  const spec = CAMO[camoId] || CAMO.field;
  const a = palette[spec.a];
  const b = palette[spec.b];
  const ink = palette.ink;
  const patches = spec.mix
    ? `<g clip-path="url(#tank-clip)" fill="${b}" stroke="none">
        <ellipse cx="92" cy="78" rx="28" ry="14"/>
        <ellipse cx="150" cy="70" rx="22" ry="12"/>
        <path d="M120 60 h46 v16 h-40 Z"/>
      </g>`
    : "";
  return `<svg viewBox="0 0 280 120" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
    <defs><clipPath id="tank-clip"><path d="${TANK_BODY}"/>
      <path d="M118 66 L112 42 L168 38 L186 52 L176 66 Z"/>
      <path d="M176 48 L246 44 L248 54 L178 58 Z"/>
    </clipPath></defs>
    <path d="${TANK_BODY}" fill="${a}" stroke="${ink}" stroke-width="2"/>
    <path d="M118 66 L112 42 L168 38 L186 52 L176 66 Z" fill="${a}" stroke="${ink}" stroke-width="2"/>
    <path d="M176 48 L246 44 L248 54 L178 58 Z" fill="${a}" stroke="${ink}" stroke-width="2"/>
    ${patches}
    <g fill="none" stroke="${ink}" stroke-width="1.6">
      <circle cx="78" cy="88" r="10"/>
      <circle cx="112" cy="88" r="10"/>
      <circle cx="146" cy="88" r="10"/>
      <circle cx="178" cy="86" r="11"/>
      <path d="M128 42 L126 30 L148 28 L152 42"/>
      <path d="M70 78 H190"/>
    </g>
    <g fill="none" stroke="${ink}" stroke-width="0.8" opacity="0.55">
      <path d="M48 84 l10 6 M64 82 l8 7 M96 80 l8 6 M160 78 l10 5"/>
    </g>
  </svg>`;
}
