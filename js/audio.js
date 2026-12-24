"use strict";
/* 소리: 녹음 파일 없이 전부 즉석에서 합성한다 */
MUNG.audio = (() => {
  const { rand, clamp } = MUNG;
  let ctx = null, master = null, verb = null, buffers = {};
  let amb = null, timers = [], scene = "fire", rainLevel = 0.6;

  function makeNoise(kind) {
    const len = ctx.sampleRate * 4;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === "brown") {
        last = (last + 0.02 * w) / 1.02;
        d[i] = last * 3.2;
      } else if (kind === "pink") {
        b0 = 0.997 * b0 + w * 0.029591;
        b1 = 0.985 * b1 + w * 0.032534;
        b2 = 0.95 * b2 + w * 0.048056;
        d[i] = (b0 + b1 + b2 + w * 0.05) * 1.6;
      } else d[i] = w * 0.5;
    }
    return buf;
  }

  /* 잔향: 잦아드는 노이즈를 방 울림으로 쓴다 */
  function impulse(seconds) {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
    }
    return buf;
  }

  function filter(type, freq, q) {
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    if (q) f.Q.value = q;
    return f;
  }

  /* 한 번 나는 소리의 출구: 좌우 위치와 잔향 양 */
  function out(pan = 0, send = 0.25) {
    const g = ctx.createGain();
    let node = g;
    if (ctx.createStereoPanner) {
      node = ctx.createStereoPanner();
      node.pan.value = clamp(pan, -1, 1);
      g.connect(node);
    }
    node.connect(master);
    if (send) {
      const s = ctx.createGain();
      s.gain.value = send;
      node.connect(s).connect(verb);
    }
    return g;
  }

  function envelope(peak, attack, decay, t) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    return g;
  }

  function burst(kind, o) {
    const t = ctx.currentTime + (o.when || 0);
    const attack = o.attack || 0.003, decay = o.decay || 0.08;
    const src = ctx.createBufferSource();
    src.buffer = buffers[kind];
    src.loop = true; /* 긴 소리가 버퍼 끝에서 끊기지 않게 */
    const f = filter(o.type || "bandpass", o.freq || 1000, o.q);
    if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + attack + decay);
    src.connect(f).connect(envelope(o.gain || 0.2, attack, decay, t)).connect(out(o.pan, o.send));
    src.start(t, Math.random() * 2);
    src.stop(t + attack + decay + 0.05);
  }

  function tone(o) {
    const t = ctx.currentTime + (o.when || 0);
    const attack = o.attack || 0.005, decay = o.decay || 0.2;
    const osc = ctx.createOscillator();
    osc.type = o.type || "sine";
    osc.frequency.setValueAtTime(o.freq, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + (o.glide || attack + decay));
    osc.connect(envelope(o.gain || 0.1, attack, decay, t)).connect(out(o.pan, o.send));
    osc.start(t);
    osc.stop(t + attack + decay + 0.05);
  }

  /* 계속 깔리는 배경음 한 겹 */
  function layer(kind, type, freq, gain, lfo, depth, q) {
    const src = ctx.createBufferSource();
    src.buffer = buffers[kind];
    src.loop = true;
    const f = filter(type, freq, q);
    const v = ctx.createGain();
    v.gain.value = gain;
    src.connect(f).connect(v).connect(amb.bus);
    src.start(0, Math.random() * 3);
    amb.nodes.push(src);
    if (lfo) {
      const osc = ctx.createOscillator(), og = ctx.createGain();
      osc.frequency.value = lfo;
      og.gain.value = depth;
      osc.connect(og).connect(v.gain);
      osc.start();
      amb.nodes.push(osc);
    }
    return v;
  }

  function stopAmbient() {
    timers.forEach(clearInterval);
    timers = [];
    if (!amb) return;
    const old = amb;
    amb = null;
    old.bus.gain.setTargetAtTime(0, ctx.currentTime, 0.2);
    old.nodes.forEach(n => n.stop(ctx.currentTime + 1));
  }

  const every = (ms, fn) => timers.push(setInterval(() => ctx && fn(), ms));

  function startAmbient() {
    stopAmbient();
    amb = { bus: ctx.createGain(), nodes: [], rain: [] };
    amb.bus.gain.setValueAtTime(0, ctx.currentTime);
    amb.bus.gain.linearRampToValueAtTime(1, ctx.currentTime + 1.4);
    amb.bus.connect(master);

    if (scene === "fire") {
      layer("brown", "lowpass", 380, 0.42, 0.21, 0.12);
      layer("pink", "bandpass", 1700, 0.018, 0.13, 0.008, 0.6);
      every(60, () => {
        const fuel = MUNG.scenes.fire.fuel || 1;
        if (Math.random() < 0.26 * fuel) api.crackle(rand(0.1, 0.5));
        if (Math.random() < 0.012 * fuel) api.pop();
      });
    } else if (scene === "water") {
      layer("brown", "lowpass", 520, 0.3, 0.12, 0.17);
      layer("pink", "bandpass", 900, 0.025, 0.19, 0.018, 0.8);
      /* 풀벌레 */
      every(1150, () => {
        if (Math.random() < 0.7) api.cricket(Math.random() < 0.5 ? -0.7 : 0.7);
      });
    } else if (scene === "rain") {
      amb.rain = [
        [layer("white", "lowpass", 5200, 0.1), 0.02, 0.2],
        [layer("pink", "highpass", 700, 0.1), 0.03, 0.2],
        [layer("brown", "lowpass", 260, 0.2), 0.08, 0.3]
      ];
      api.setRain(rainLevel);
      every(55, () => {
        if (Math.random() < rainLevel * 0.55)
          tone({ freq: rand(1400, 4200), to: rand(700, 1200), gain: rand(0.004, 0.022), decay: rand(0.015, 0.05), pan: rand(-0.9, 0.9), send: 0.2 });
      });
    } else {
      layer("brown", "lowpass", 240, 0.16, 0.08, 0.05);
    }
  }

  const api = {
    get on() { return !!ctx; },

    start() {
      if (ctx) return true;
      try {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
      } catch (e) {
        ctx = null;
        return false;
      }
      buffers = { white: makeNoise("white"), pink: makeNoise("pink"), brown: makeNoise("brown") };
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.ratio.value = 4;
      comp.connect(ctx.destination);
      master = ctx.createGain();
      master.gain.setValueAtTime(0, ctx.currentTime);
      master.gain.linearRampToValueAtTime(0.85, ctx.currentTime + 1);
      master.connect(comp);
      verb = ctx.createConvolver();
      verb.buffer = impulse(2.4);
      const wet = ctx.createGain();
      wet.gain.value = 0.55;
      verb.connect(wet).connect(comp);
      ctx.resume().catch(() => {});
      startAmbient();
      return true;
    },

    stop() {
      if (!ctx) return;
      timers.forEach(clearInterval);
      timers = [];
      ctx.close().catch(() => {});
      ctx = null;
      amb = null;
    },

    setScene(name) {
      scene = name;
      if (ctx) startAmbient();
    },

    setRain(level) {
      rainLevel = level;
      if (ctx && amb) for (const [g, base, span] of amb.rain) g.gain.setTargetAtTime(base + span * level, ctx.currentTime, 0.3);
    },

    crackle(strength = 0.3) {
      if (!ctx) return;
      burst("white", { freq: rand(900, 4200), q: rand(0.8, 2.5), gain: strength * 0.5, decay: rand(0.008, 0.035), pan: rand(-0.3, 0.3), send: 0.15 });
    },
    pop() {
      if (!ctx) return;
      burst("white", { freq: rand(500, 1300), q: 3, gain: 0.55, decay: 0.07, pan: rand(-0.3, 0.3) });
      tone({ freq: rand(180, 260), to: 70, gain: 0.12, decay: 0.09 });
    },
    logDrop() {
      if (!ctx) return;
      tone({ freq: 130, to: 48, gain: 0.55, decay: 0.28, send: 0.2 });
      burst("brown", { type: "lowpass", freq: 700, gain: 0.6, decay: 0.22 });
      for (let i = 0; i < 26; i++)
        burst("white", { freq: rand(900, 4800), q: 1.5, gain: rand(0.05, 0.34), decay: rand(0.008, 0.04), when: rand(0.02, 1.4), pan: rand(-0.4, 0.4) });
      burst("pink", { type: "lowpass", freq: 500, to: 1800, gain: 0.25, attack: 0.5, decay: 1.4 });
    },
    drip(pan = 0, strength = 1) {
      if (!ctx) return;
      tone({ freq: rand(380, 560), to: rand(950, 1500), glide: 0.09, gain: 0.12 * strength, decay: 0.22, pan, send: 0.5 });
      burst("white", { freq: 2600, q: 0.7, gain: 0.025 * strength, decay: 0.08, pan });
    },
    cricket(pan = 0) {
      if (!ctx) return;
      const f = rand(4100, 4700);
      for (let i = 0; i < 4; i++) tone({ freq: f, gain: 0.006, attack: 0.006, decay: 0.028, when: i * 0.05, pan, send: 0.4 });
    },
    chime(pan = 0) {
      if (!ctx) return;
      const root = MUNG.choose([523.25, 587.33, 659.25, 783.99, 880]);
      [[1, 0.09], [2.01, 0.035], [3.02, 0.014]].forEach(([m, g]) => tone({ freq: root * m, gain: g, decay: 2.2, pan, send: 0.8 }));
    },
    shimmer(pan = 0) {
      if (!ctx) return;
      for (let i = 0; i < 7; i++) tone({ freq: rand(2200, 5200), gain: 0.012, decay: 0.5, when: i * 0.06, pan, send: 0.9 });
    },
    splash(pan = 0) {
      if (!ctx) return;
      tone({ freq: rand(700, 900), to: 260, gain: 0.08, decay: 0.09, pan, send: 0.3 });
      burst("white", { freq: 3200, q: 0.8, gain: 0.07, decay: 0.1, pan });
    },
    squeak(pan = 0) {
      if (!ctx) return;
      burst("white", { freq: rand(1500, 2300), q: 9, gain: 0.05, attack: 0.03, decay: 0.09, pan, send: 0.1 });
    },
    thunder(delay = 0.4) {
      if (!ctx) return;
      burst("white", { type: "highpass", freq: 1400, gain: 0.22, decay: 0.3, when: delay, send: 0.8 });
      burst("brown", { type: "lowpass", freq: 900, to: 70, gain: 1.4, attack: 0.05, decay: 3.6, when: delay + 0.03, send: 0.8 });
      for (let i = 0; i < 4; i++)
        burst("brown", { type: "lowpass", freq: rand(120, 340), gain: rand(0.4, 0.9), attack: 0.08, decay: rand(0.6, 1.6), when: delay + rand(0.25, 1.8), pan: rand(-0.7, 0.7), send: 0.7 });
    },
    launch(pan = 0, dur = 1) {
      if (!ctx) return;
      burst("white", { freq: 1800, to: 3600, q: 7, gain: 0.05, attack: 0.08, decay: dur, pan, send: 0.3 });
      tone({ freq: rand(620, 760), to: rand(1500, 1800), gain: 0.012, attack: 0.1, decay: dur * 0.9, pan, send: 0.4 });
    },
    boom(pan = 0, size = 1) {
      if (!ctx) return;
      const when = 0.08;
      tone({ freq: 105, to: 36, gain: 0.45 * size, decay: 0.7, when, pan, send: 0.5 });
      burst("brown", { type: "lowpass", freq: 620, to: 90, gain: 0.85 * size, decay: 1.3, when, pan, send: 0.75 });
      burst("white", { type: "lowpass", freq: 3200, to: 500, gain: 0.16 * size, decay: 0.35, when, pan, send: 0.6 });
    },
    sparkle(pan = 0) {
      if (!ctx) return;
      for (let i = 0; i < 22; i++)
        burst("white", { type: "highpass", freq: rand(2500, 6000), gain: rand(0.02, 0.12), decay: rand(0.006, 0.02), when: rand(0, 0.7), pan: pan + rand(-0.2, 0.2), send: 0.4 });
    }
  };
  return api;
})();
