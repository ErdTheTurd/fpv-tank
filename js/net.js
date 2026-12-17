import { createClient } from "../vendor/supabase.js";
import { CHANNEL_PREFIX, cardWire, channelTopic, clampDamage } from "./room.js";

const SUPABASE_URL = "https://vlubgmlvelzqghlotiex.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_nRs2SxPif7sDkQE3kk0tcA_OW2QTHQG";

/**
 * One public Realtime channel per room. Broadcast carries poses and shots.
 * Presence carries who is here. Nothing is written to a table.
 */
export function createNet(handlers) {
  let client = null;
  let channel = null;
  let epoch = 0;
  let live = false;
  let selfId = "";
  let teardown = Promise.resolve();

  function supabase() {
    if (!client) {
      client = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
          skipAutoInitialize: true,
        },
        realtime: {
          params: { eventsPerSecond: 24 },
        },
      });
    }
    return client;
  }

  function rosterFrom(state) {
    const list = [];
    const ids = Object.keys(state);
    for (let i = 0; i < ids.length; i++) {
      const id = ids[i];
      const metas = state[id];
      if (!metas || !metas.length) continue;
      const card = cardWire(metas[0]);
      list.push({ id, name: card.name, card });
    }
    return list;
  }

  async function join(code, id, card) {
    const topic = channelTopic(code);
    if (!topic.startsWith(CHANNEL_PREFIX) || topic.length !== CHANNEL_PREFIX.length + 4) {
      throw new Error("bad room");
    }
    await leave();
    const token = epoch;
    selfId = id;
    const sb = supabase();
    const next = sb.channel(topic, {
      config: {
        private: false,
        broadcast: { self: false, ack: false },
        presence: { key: id, enabled: true },
      },
    });
    if (token !== epoch) {
      sb.removeChannel(next);
      throw new Error("cancelled");
    }
    channel = next;
    next
      .on("broadcast", { event: "pose" }, ({ payload }) => {
        if (token !== epoch || !payload || payload.id === selfId) return;
        handlers.onPose(payload);
      })
      .on("broadcast", { event: "evt" }, ({ payload }) => {
        if (token !== epoch || !payload || payload.id === selfId) return;
        handlers.onEvt(payload);
      })
      .on("presence", { event: "sync" }, () => {
        if (token !== epoch) return;
        handlers.onRoster(rosterFrom(next.presenceState()));
      });

    const body = cardWire(card);
    await new Promise((resolve, reject) => {
      let settled = false;
      let opened = false;
      const timer = setTimeout(() => {
        if (settled || token !== epoch) return;
        settled = true;
        reject(new Error("timeout"));
      }, 8000);
      next.subscribe((status) => {
        if (token !== epoch) return;
        if (status === "SUBSCRIBED") {
          next.track(body).then((result) => {
            if (token !== epoch) return;
            if (result !== "ok") {
              live = false;
              if (!settled) {
                settled = true;
                clearTimeout(timer);
                reject(new Error(typeof result === "string" ? result : "track"));
              } else if (opened) {
                handlers.onStatus("down");
              }
              return;
            }
            if (!settled) {
              live = true;
              settled = true;
              opened = true;
              clearTimeout(timer);
              handlers.onStatus("live");
              resolve();
            } else if (opened) {
              live = true;
              handlers.onStatus("live");
            }
          }).catch((err) => {
            live = false;
            if (settled || token !== epoch) return;
            settled = true;
            clearTimeout(timer);
            reject(err instanceof Error ? err : new Error("track"));
          });
          return;
        }
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          live = false;
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            reject(new Error(status));
          } else {
            handlers.onStatus("down");
          }
        }
      });
    });
  }

  function sendPose(pose) {
    if (!live || !channel || !pose || pose.id !== selfId) return;
    channel.send({
      type: "broadcast",
      event: "pose",
      payload: {
        id: selfId,
        n: pose.n | 0,
        x: pose.x,
        z: pose.z,
        w: pose.w,
        t: pose.t,
        p: pose.p,
        s: pose.s,
        h: pose.h | 0,
        g: pose.g ? 1 : 0,
      },
    });
  }

  function sendEvt(evt) {
    if (!live || !channel || !evt || !evt.k) return;
    const payload = { id: selfId, k: evt.k };
    if (evt.shell != null) payload.shell = evt.shell | 0;
    if (evt.to) payload.to = String(evt.to).slice(0, 64);
    if (evt.by) payload.by = String(evt.by).slice(0, 64);
    if (evt.plate === "front" || evt.plate === "side" || evt.plate === "rear") payload.plate = evt.plate;
    if (evt.n != null) payload.n = evt.n | 0;
    if (evt.dmg != null) payload.dmg = clampDamage(evt.dmg);
    if (evt.x != null) payload.x = evt.x;
    if (evt.y != null) payload.y = evt.y;
    if (evt.z != null) payload.z = evt.z;
    if (evt.w != null) payload.w = evt.w;
    if (evt.vx != null) payload.vx = evt.vx;
    if (evt.vy != null) payload.vy = evt.vy;
    if (evt.vz != null) payload.vz = evt.vz;
    channel.send({ type: "broadcast", event: "evt", payload });
  }

  async function leave() {
    const run = teardown.catch(() => {}).then(async () => {
      epoch += 1;
      live = false;
      selfId = "";
      const current = channel;
      channel = null;
      if (!current) return;
      try {
        await current.untrack();
      } catch {
        /* already gone */
      }
      try {
        if (client) await client.removeChannel(current);
      } catch {
        /* already gone */
      }
    });
    teardown = run.catch(() => {});
    return run;
  }

  return { join, leave, sendPose, sendEvt };
}
