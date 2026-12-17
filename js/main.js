import { createGame } from "./game.js";
import { readPalette } from "./palette.js";
import { DEFAULT_CARD, FIELDS, portraitMarkup, tankSketchMarkup } from "./portrait.js";
import { cleanRoomInput, makeRoomCode, normalizeRoom, orderRoster } from "./room.js";

const palette = readPalette();
const canvas = document.querySelector("#view");
const screen = document.querySelector("#screen");
const creator = document.querySelector("#creator");
const overlay = document.querySelector("#overlay");
const hud = document.querySelector("#hud");
const hatch = document.querySelector("#hatch-layer");
const fields = document.querySelector("#fields");
const nameInput = document.querySelector("#name");
const sensInput = document.querySelector("#sens");
const sensRead = document.querySelector("#sens-read");
const soundBtn = document.querySelector("#sound");
const plateFig = document.querySelector("#plate-fig");
const plateName = document.querySelector("#plate-name");
const plateTank = document.querySelector("#plate-tank");
const map = document.querySelector("#map");
const splat = document.querySelector("#splat");
const splatCtx = splat.getContext("2d");

const ROMAN = ["", "I", "II", "III"];
const playerId = crypto.randomUUID();
const hintEl = document.querySelector("#hint");
const hintSolo = hintEl.textContent;
const roomSlip = document.querySelector("#room-slip");
const roomCodeEl = document.querySelector("#room-code");
const roomStateEl = document.querySelector("#room-state");
const wireNote = document.querySelector("#wire-note");
const roomInput = document.querySelector("#room-code-input");
let card = loadCard();
let net = null;
let lastRoster = [];
let rosterSig = "";
let joining = false;
let splatAlpha = 0;
let portraitBucket = -1;
let portraitName = "";

const game = createGame(canvas, palette, {
  onHud: updateHud,
  onPhase: showPhase,
  onHit: splashInk,
  onPose(pose) {
    if (net) net.sendPose(pose);
  },
  onEvt(evt) {
    if (net) net.sendEvt(evt);
  },
  onLeave() {
    dropRoom();
  },
});

buildFields();
applyCard();
makeGrain();
game.warmup();

document.querySelector("#roll").addEventListener("click", () => {
  saveCard();
  game.unlock();
  game.setSound(card.sound);
  game.setSensitivity(card.sensitivity);
  hintEl.textContent = hintSolo;
  showBattle();
  game.start(card);
  const pending = canvas.requestPointerLock();
  if (pending && pending.catch) pending.catch(() => {});
});

document.querySelector("#create-room").addEventListener("click", () => {
  enterRoom(makeRoomCode());
});

document.querySelector("#join-room").addEventListener("click", () => {
  enterRoom(roomInput.value);
});

roomInput.addEventListener("input", () => {
  const cleaned = cleanRoomInput(roomInput.value);
  if (roomInput.value !== cleaned) roomInput.value = cleaned;
  document.querySelector("#join-room").textContent = cleaned.length === 4 ? "Join " + cleaned : "Join room";
});

roomInput.addEventListener("keydown", (event) => {
  if (event.key !== "Enter") return;
  event.preventDefault();
  enterRoom(roomInput.value);
});

const presetRoom = normalizeRoom(location.search);
if (presetRoom) {
  roomInput.value = presetRoom;
  document.querySelector("#join-room").textContent = "Join " + presetRoom;
}

overlay.addEventListener("click", (event) => {
  const act = event.target.closest("[data-act]");
  if (!act) return;
  if (act.dataset.act === "resume") {
    overlay.hidden = true;
    screen.hidden = true;
    screen.classList.remove("dim");
    game.resume();
    const pending = canvas.requestPointerLock();
    if (pending && pending.catch) pending.catch(() => {});
  } else if (act.dataset.act === "again") {
    overlay.hidden = true;
    screen.hidden = true;
    screen.classList.remove("dim");
    creator.hidden = false;
    game.restart();
    const pending = canvas.requestPointerLock();
    if (pending && pending.catch) pending.catch(() => {});
  } else if (act.dataset.act === "menu" || act.dataset.act === "leave") {
    game.stopToMenu();
  } else if (act.dataset.act === "copy") {
    copyRoomLink(game.roomCode()).then((ok) => {
      act.textContent = ok ? "Copied" : "Select the line";
    });
  }
});

overlay.addEventListener("input", (event) => {
  if (event.target.id !== "pause-sens") return;
  card.sensitivity = sliderToSens(Number(event.target.value));
  sensInput.value = String(event.target.value);
  sensRead.textContent = sensLabel(card.sensitivity);
  game.setSensitivity(card.sensitivity);
  saveCard();
});

nameInput.addEventListener("input", () => {
  card.name = nameInput.value.replace(/[^\p{L}\p{N} '\-]/gu, "").slice(0, 18);
  if (nameInput.value !== card.name) nameInput.value = card.name;
  plateName.textContent = card.name || "Unnamed";
  saveCard();
});

sensInput.addEventListener("input", () => {
  card.sensitivity = sliderToSens(Number(sensInput.value));
  sensRead.textContent = sensLabel(card.sensitivity);
  game.setSensitivity(card.sensitivity);
  saveCard();
});

soundBtn.addEventListener("click", () => {
  card.sound = !card.sound;
  soundBtn.setAttribute("aria-pressed", card.sound ? "true" : "false");
  soundBtn.textContent = card.sound ? "On" : "Off";
  game.setSound(card.sound);
  saveCard();
});

function showBattle() {
  screen.hidden = true;
  screen.classList.remove("dim");
  creator.hidden = false;
  overlay.hidden = true;
  hud.hidden = false;
  hatch.hidden = false;
  canvas.classList.remove("back");
  portraitBucket = -1;
}

function showPhase(phase, summary) {
  if (phase === "playing") {
    screen.hidden = true;
    return;
  }
  if (phase === "menu") {
    screen.hidden = false;
    screen.classList.remove("dim");
    creator.hidden = false;
    overlay.hidden = true;
    hud.hidden = true;
    hatch.hidden = true;
    roomSlip.hidden = true;
    hintEl.textContent = hintSolo;
    canvas.classList.add("back");
    document.body.classList.remove("zoomed", "reloading");
    applyCard();
    return;
  }
  screen.hidden = false;
  screen.classList.add("dim");
  creator.hidden = true;
  overlay.hidden = false;
  overlay.innerHTML = overlayMarkup(phase, summary || { score: 0, kills: 0, wave: 1, shots: 0, hits: 0 });
}

function overlayMarkup(phase, summary) {
  const wave = ROMAN[summary.wave] || String(summary.wave);
  const name = esc(card.name || "Unnamed");
  let result = "HATCH SHUT";
  let note = "The acre is still there.";
  if (phase === "won") {
    result = "ACRE CLEAR";
    note = "Three waves of Rooks are down.";
  } else if (phase === "lost") {
    result = "BREWED UP";
    note = "Hull failed on wave " + wave + ".";
  }
  const roomCard = game.isMultiplayer()
    ? `<p>Room ${esc(game.roomCode())}</p><p class="room-link">${esc(roomLink(game.roomCode()))}</p>`
    : "";
  const resume = phase === "paused" ? `<button class="go" type="button" data-act="resume">Open hatch</button>` : "";
  const copy = game.isMultiplayer() ? `<button class="alt" type="button" data-act="copy">Copy link</button>` : "";
  const leave = game.isMultiplayer() ? `<button class="alt" type="button" data-act="leave">Leave room</button>` : "";
  const sens = phase === "paused"
    ? `<p>Sight <input id="pause-sens" type="range" min="60" max="400" value="${sensToSlider(card.sensitivity)}"> <span class="sens-read">${sensLabel(card.sensitivity)}</span></p>`
    : "";
  return `<article class="report">
    <p class="kicker">After action</p>
    <h2>${result}</h2>
    <p>${note}</p>
    ${roomCard}
    <dl>
      <div><dt>Unit</dt><dd>Cudgel</dd></div>
      <div><dt>Name</dt><dd>${name}</dd></div>
      <div><dt>Wave</dt><dd>${wave}</dd></div>
      <div><dt>Tally</dt><dd>${summary.score}</dd></div>
      <div><dt>Rooks</dt><dd>${summary.kills}</dd></div>
      <div><dt>Hits</dt><dd>${summary.hits} / ${summary.shots}</dd></div>
    </dl>
    ${sens}
    <div class="actions">
      ${resume}
      ${copy}
      ${leave}
      <button class="alt" type="button" data-act="again">File again</button>
      <button class="go" type="button" data-act="menu">New card</button>
    </div>
  </article>`;
}

function esc(value) {
  return String(value).replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;",
  }[ch]));
}

function buildFields() {
  for (const field of FIELDS) {
    const row = document.createElement("div");
    row.className = "row";
    const label = document.createElement("div");
    label.className = "lbl";
    label.textContent = field.label;
    const choices = document.createElement("div");
    choices.className = "choices";
    for (const [id, text] of field.options) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "choice";
      button.textContent = text;
      button.dataset.key = field.key;
      button.dataset.val = id;
      button.addEventListener("click", () => {
        card[field.key] = id;
        for (const sib of choices.children) {
          sib.setAttribute("aria-pressed", sib === button ? "true" : "false");
        }
        refreshPlate();
        saveCard();
      });
      choices.appendChild(button);
    }
    row.append(label, choices);
    fields.appendChild(row);
  }
}

function applyCard() {
  nameInput.value = card.name;
  plateName.textContent = card.name || "Unnamed";
  sensInput.value = String(sensToSlider(card.sensitivity));
  sensRead.textContent = sensLabel(card.sensitivity);
  soundBtn.setAttribute("aria-pressed", card.sound ? "true" : "false");
  soundBtn.textContent = card.sound ? "On" : "Off";
  for (const button of fields.querySelectorAll(".choice")) {
    button.setAttribute("aria-pressed", card[button.dataset.key] === button.dataset.val ? "true" : "false");
  }
  refreshPlate();
}

function refreshPlate() {
  plateFig.innerHTML = portraitMarkup(card, palette, { uid: "edit", hp: 100 });
  plateTank.innerHTML = tankSketchMarkup(card.camo, palette);
  plateName.textContent = card.name || "Unnamed";
}

function updateHud(state) {
  const bucket = state.hp > 68 ? 2 : state.hp > 36 ? 1 : 0;
  if (bucket !== portraitBucket || state.name !== portraitName) {
    portraitBucket = bucket;
    portraitName = state.name;
    document.querySelector("#hud-fig").innerHTML = portraitMarkup(state.card, palette, { uid: "hud", hp: state.hp });
    document.querySelector("#hud-sig").textContent = state.name || "Unnamed";
  }
  const fill = document.querySelector("#hull-fill");
  fill.style.width = Math.max(0, Math.min(100, state.hp)) + "%";
  document.querySelector("#hull-meter").classList.toggle("low", state.hp <= 35);
  document.querySelector("#hull-num").textContent = String(Math.max(0, Math.ceil(state.hp)));
  document.querySelector("#rack-num").textContent = String(state.ammo).padStart(2, "0");
  document.querySelector("#rack-panel").classList.toggle("low", state.ammo <= 2);
  document.querySelector("#wave-line").textContent = state.room
    ? "ROOM " + state.room + "   TALLY " + state.score
    : "WAVE " + (ROMAN[state.wave] || state.wave) + "   TALLY " + state.score;
  const banner = document.querySelector("#banner");
  banner.textContent = state.banner;
  banner.classList.toggle("show", Boolean(state.banner));
  const callout = document.querySelector("#callout");
  callout.textContent = state.callout;
  callout.classList.toggle("show", Boolean(state.callout));
  document.querySelector("#hint").hidden = !state.hint;
  const fpsEl = document.querySelector("#fps");
  fpsEl.hidden = !state.showFps;
  if (state.showFps) fpsEl.textContent = "FPS " + Math.round(state.fps) + "  DRAWS " + state.draws;
  document.body.classList.toggle("zoomed", state.zoomed);
  document.body.classList.toggle("reloading", state.reload > 0.02);
  document.body.classList.toggle("marked", state.marked);
  const ring = document.querySelector("#reload-ring");
  ring.style.strokeDashoffset = String(163 * (state.reload > 0 ? state.reload / state.reloadTime : 1));
  drawMap(state);
  drawPings(state);
  if (splatAlpha > 0) {
    splatAlpha = Math.max(0, splatAlpha - 0.04);
    splat.style.opacity = String(splatAlpha);
  }
}

function drawMap(state) {
  const ctx = map.getContext("2d");
  const w = map.width;
  const h = map.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = palette.paper;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = palette.ink;
  ctx.lineWidth = 3;
  ctx.strokeRect(6, 6, w - 12, h - 12);
  ctx.font = "16px Allerta Stencil, sans-serif";
  ctx.fillStyle = palette.ink;
  ctx.fillText("acre", 12, 26);
  const scale = 1.45;
  const cx = w / 2;
  const cy = h / 2 + 8;
  const yaw = state.viewYaw;
  const fx = -Math.sin(yaw);
  const fz = -Math.cos(yaw);
  const rx = Math.cos(yaw);
  const rz = -Math.sin(yaw);
  const project = (x, z) => {
    const dx = x - state.px;
    const dz = z - state.pz;
    return [cx + (dx * rx + dz * rz) * scale, cy - (dx * fx + dz * fz) * scale];
  };
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = palette.pencil;
  for (const blip of state.blips) {
    if (blip.kind !== "cover") continue;
    const [x, y] = project(blip.x, blip.z);
    if (x < 10 || y < 10 || x > w - 10 || y > h - 10) continue;
    ctx.strokeRect(x - 3, y - 3, 6, 6);
  }
  for (const blip of state.blips) {
    if (blip.kind === "cover") continue;
    const [x, y] = project(blip.x, blip.z);
    if (x < 12 || y < 12 || x > w - 12 || y > h - 12) continue;
    ctx.fillStyle = blip.kind === "wreck" ? palette.pencil : palette.accent;
    ctx.beginPath();
    ctx.arc(x, y, blip.kind === "wreck" ? 3 : 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = palette.ink;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 8);
  ctx.lineTo(cx - 6, cy + 6);
  ctx.lineTo(cx + 6, cy + 6);
  ctx.closePath();
  ctx.fill();
}

function drawPings(state) {
  const host = document.querySelector("#pings");
  host.replaceChildren();
  const yaw = state.viewYaw;
  const fx = -Math.sin(yaw);
  const fz = -Math.cos(yaw);
  const rx = Math.cos(yaw);
  const rz = -Math.sin(yaw);
  for (const ping of state.pings) {
    const dx = ping.x - state.px;
    const dz = ping.z - state.pz;
    const side = dx * rx + dz * rz;
    const forward = dx * fx + dz * fz;
    const angle = Math.atan2(side, forward);
    const el = document.createElement("div");
    el.className = "ping";
    const radius = 150;
    el.style.transform = `translate(${Math.sin(angle) * radius}px, ${-Math.cos(angle) * radius}px) rotate(${angle}rad)`;
    el.style.opacity = String(Math.max(0.25, Math.min(1, ping.life)));
    host.appendChild(el);
  }
}

function splashInk() {
  const w = splat.width = window.innerWidth;
  const h = splat.height = window.innerHeight;
  splatCtx.clearRect(0, 0, w, h);
  splatCtx.fillStyle = palette.ink;
  const blobs = [
    [w * 0.08, h * 0.2, 70, 40],
    [w * 0.86, h * 0.72, 90, 36],
    [w * 0.2, h * 0.84, 50, 24],
    [w * 0.78, h * 0.16, 40, 28],
  ];
  for (const [x, y, rx, ry] of blobs) {
    splatCtx.globalAlpha = 0.35;
    splatCtx.beginPath();
    splatCtx.ellipse(x, y, rx, ry, 0.4, 0, Math.PI * 2);
    splatCtx.fill();
  }
  splatCtx.globalAlpha = 0.8;
  splatCtx.strokeStyle = palette.accent;
  splatCtx.lineWidth = 3;
  splatCtx.beginPath();
  splatCtx.moveTo(w * 0.12, h * 0.18);
  splatCtx.lineTo(w * 0.22, h * 0.28);
  splatCtx.moveTo(w * 0.84, h * 0.7);
  splatCtx.lineTo(w * 0.74, h * 0.8);
  splatCtx.stroke();
  splatAlpha = 1;
  splat.style.opacity = "1";
}

function makeGrain() {
  const c = document.createElement("canvas");
  c.width = 180;
  c.height = 180;
  const g = c.getContext("2d");
  const img = g.createImageData(180, 180);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = 214 + Math.random() * 41;
    img.data[i] = n;
    img.data[i + 1] = n - 6;
    img.data[i + 2] = n - 16;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  g.strokeStyle = "rgba(70, 50, 30, 0.35)";
  g.lineWidth = 1;
  for (let i = 0; i < 28; i++) {
    const x = Math.random() * 180;
    const y = Math.random() * 180;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.random() * 16 - 2, y + Math.random() * 4 - 2);
    g.stroke();
  }
  document.querySelector("#grain").style.backgroundImage = `url(${c.toDataURL()})`;
}

function sensToSlider(value) {
  const t = (value / 0.0024 - 0.45) / 1.7;
  return Math.round(60 + Math.max(0, Math.min(1, t)) * 340);
}

function sliderToSens(value) {
  return 0.0024 * (0.45 + ((value - 60) / 340) * 1.7);
}

function sensLabel(value) {
  return (value / 0.0024).toFixed(2) + "x";
}

function loadCard() {
  try {
    const raw = JSON.parse(localStorage.getItem("fpv-tank-card") || "null");
    return sanitize(raw);
  } catch {
    return { ...DEFAULT_CARD };
  }
}

function sanitize(raw) {
  const next = { ...DEFAULT_CARD };
  if (!raw || typeof raw !== "object") return next;
  if (typeof raw.name === "string") next.name = raw.name.replace(/[^\p{L}\p{N} '\-]/gu, "").slice(0, 18);
  for (const field of FIELDS) {
    if (field.options.some(([id]) => id === raw[field.key])) next[field.key] = raw[field.key];
  }
  const sens = Number(raw.sensitivity);
  if (sens >= 0.0008 && sens <= 0.006) next.sensitivity = sens;
  next.sound = raw.sound !== false;
  return next;
}

function saveCard() {
  localStorage.setItem("fpv-tank-card", JSON.stringify(card));
}

if (new URLSearchParams(location.search).has("drill")) {
  window.__fpv = {
    damage: (n) => game.damagePlayer(n),
    kill: () => game.killRooks(),
    state: () => game.getState(),
    start() { document.querySelector("#roll").click(); },
    aim: (yaw, pitch) => game.aim(yaw, pitch),
    fire: () => game.fire(),
    place: (x, z, yaw) => game.place(x, z, yaw),
    remotes: () => game.remotes(),
    roster() {
      return [...document.querySelectorAll("#room-roster li")].map((li) => li.textContent.trim());
    },
  };
}

function showWire(text) {
  if (!text) {
    wireNote.hidden = true;
    wireNote.textContent = "";
    return;
  }
  wireNote.hidden = false;
  wireNote.textContent = text;
}

function setBusy(on) {
  document.querySelector("#roll").disabled = on;
  document.querySelector("#create-room").disabled = on;
  document.querySelector("#join-room").disabled = on;
  roomInput.disabled = on;
}

function roomLink(code) {
  const url = new URL(location.href);
  url.searchParams.set("room", code);
  url.hash = "";
  return url.origin + url.pathname + url.search;
}

async function copyRoomLink(code) {
  try {
    await navigator.clipboard.writeText(roomLink(code));
    return true;
  } catch {
    return false;
  }
}

function paintRoster(list) {
  const ordered = orderRoster(list, playerId);
  let sig = "";
  for (let i = 0; i < ordered.length; i++) {
    const person = ordered[i];
    const drawn = person.card;
    sig += person.id + drawn.name + drawn.camo + drawn.face + drawn.skin + drawn.hair + drawn.hairColor + drawn.helmet + drawn.uniform + drawn.insignia + "|";
  }
  if (sig === rosterSig) return;
  rosterSig = sig;
  const host = document.querySelector("#room-roster");
  host.replaceChildren();
  for (let i = 0; i < ordered.length; i++) {
    const person = ordered[i];
    const li = document.createElement("li");
    const fig = document.createElement("div");
    fig.className = "room-fig";
    const uid = "r" + person.id.replace(/[^a-zA-Z0-9]/g, "").slice(0, 12);
    fig.innerHTML = portraitMarkup(person.card, palette, { uid, hp: 100 });
    const name = document.createElement("span");
    name.textContent = person.id === playerId ? person.name + " (you)" : person.name;
    li.append(fig, name);
    host.appendChild(li);
  }
}

function dropRoom() {
  roomSlip.hidden = true;
  roomStateEl.textContent = "On the wire";
  roomStateEl.classList.remove("down");
  hintEl.textContent = hintSolo;
  showWire("");
  rosterSig = "";
  const url = new URL(location.href);
  url.searchParams.delete("room");
  history.replaceState(null, "", url.pathname + url.search);
  const current = net;
  if (current) current.leave();
}

async function ensureNet() {
  if (net) return net;
  const mod = await import("./net.js");
  net = mod.createNet({
    onStatus(status) {
      if (status === "live") {
        roomStateEl.textContent = "On the wire";
        roomStateEl.classList.remove("down");
        return;
      }
      roomStateEl.textContent = "Wire down";
      roomStateEl.classList.add("down");
      game.noteWire();
    },
    onRoster(list) {
      lastRoster = list;
      paintRoster(list);
      game.syncRoster(list);
    },
    onPose(msg) {
      game.ingestPose(msg);
    },
    onEvt(msg) {
      game.ingestEvt(msg);
    },
  });
  return net;
}

async function enterRoom(raw) {
  const room = normalizeRoom(raw);
  if (!room) {
    showWire("Room codes are four marks, like K7NP.");
    return;
  }
  if (navigator.onLine === false) {
    showWire("You are offline. The acre is still here.");
    return;
  }
  if (joining) return;
  joining = true;
  setBusy(true);
  showWire("Calling the wire.");
  try {
    const wire = await ensureNet();
    saveCard();
    await wire.join(room, playerId, card);
    const url = new URL(location.href);
    url.searchParams.set("room", room);
    history.replaceState(null, "", url.pathname + url.search);
    game.unlock();
    game.setSound(card.sound);
    game.setSensitivity(card.sensitivity);
    hintEl.textContent = "W S drive. A D hull. Mouse lays the gun. Click fires. Esc shuts the hatch, where the room code can be copied.";
    roomCodeEl.textContent = room;
    roomStateEl.textContent = "On the wire";
    roomStateEl.classList.remove("down");
    game.start(card, { id: playerId, room });
    showBattle();
    roomSlip.hidden = false;
    paintRoster(lastRoster);
    showWire("");
    const pending = canvas.requestPointerLock();
    if (pending && pending.catch) pending.catch(() => {});
  } catch {
    showWire("The wire did not answer. The acre is still here.");
    if (net) await net.leave();
  } finally {
    joining = false;
    setBusy(false);
  }
}
