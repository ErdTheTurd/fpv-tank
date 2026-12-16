/** Small synthesized thumps. No samples, nothing licensed as music. */

export function createAudio() {
  let ctx = null;
  let engine = null;
  let enabled = true;

  function context() {
    if (!ctx) ctx = new AudioContext();
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }

  function burst(duration, frequency, gainValue, kind) {
    if (!enabled || !ctx) return;
    const c = ctx;
    const count = Math.floor(c.sampleRate * duration);
    const buffer = c.createBuffer(1, count, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < count; i++) data[i] = Math.random() * 2 - 1;
    const source = c.createBufferSource();
    source.buffer = buffer;
    const filter = c.createBiquadFilter();
    filter.type = kind;
    filter.frequency.value = frequency;
    const gain = c.createGain();
    gain.gain.setValueAtTime(gainValue, c.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(c.destination);
    source.start();
  }

  function tone(frequency, duration, gainValue, type) {
    if (!enabled || !ctx) return;
    const c = ctx;
    const osc = c.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, c.currentTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, frequency * 0.4), c.currentTime + duration);
    const gain = c.createGain();
    gain.gain.setValueAtTime(gainValue, c.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + duration);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start();
    osc.stop(c.currentTime + duration);
  }

  return {
    unlock() {
      try { context(); } catch { /* autoplay can refuse until the next gesture */ }
    },
    setEnabled(value) {
      enabled = value;
      if (!value && engine) engine.gain.gain.value = 0;
    },
    engine(amount) {
      if (!ctx) return;
      if (!engine) {
        const c = ctx;
        const osc = c.createOscillator();
        osc.type = "sawtooth";
        osc.frequency.value = 36;
        const filter = c.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = 140;
        const gain = c.createGain();
        gain.gain.value = 0;
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(c.destination);
        osc.start();
        engine = { osc, filter, gain };
      }
      const level = enabled ? Math.max(0, Math.min(1, amount)) * 0.07 : 0;
      const c = ctx;
      engine.gain.gain.setTargetAtTime(level, c.currentTime, 0.08);
      engine.osc.frequency.setTargetAtTime(34 + amount * 26, c.currentTime, 0.08);
    },
    shot() {
      tone(70, 0.22, 0.34, "sine");
      tone(42, 0.28, 0.22, "triangle");
      burst(0.28, 180, 0.5, "lowpass");
    },
    boom() {
      tone(48, 0.36, 0.28, "triangle");
      burst(0.4, 140, 0.4, "lowpass");
    },
    clank() {
      burst(0.12, 1400, 0.22, "highpass");
      tone(180, 0.09, 0.12, "square");
      tone(90, 0.14, 0.1, "triangle");
    },
    dry() {
      tone(220, 0.04, 0.04, "square");
    },
    whistle() {
      if (!enabled || !ctx) return;
      const c = ctx;
      const osc = c.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(880, c.currentTime);
      osc.frequency.exponentialRampToValueAtTime(420, c.currentTime + 0.18);
      const gain = c.createGain();
      gain.gain.setValueAtTime(0.03, c.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.2);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start();
      osc.stop(c.currentTime + 0.2);
    },
  };
}
