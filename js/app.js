"use strict";
/* 장면 전환, 손짓, 버튼, 저장 */
(() => {
  const M = MUNG;
  const $ = s => document.querySelector(s);
  const canvas = $("#c"), dock = $("#dock"), hint = $("#hint"), veil = $("#veil");
  const rainInput = $("#rain"), wordInput = $("#word"), autoBtn = $("#auto"), soundBtn = $("#sound"), fullBtn = $("#full");
  const NAMES = ["fire", "water", "rain", "fireworks"];

  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "high-performance" });
  if (!gl) {
    hint.textContent = "이 브라우저에서는 그래픽(WebGL 2)을 켤 수 없어요. 다른 브라우저로 열어 주세요.";
    hint.classList.add("show");
    dock.hidden = true;
    return;
  }
  M.gl = gl;
  M.float = !!gl.getExtension("EXT_color_buffer_float");

  let name = "fire", scene = null;
  let quality = 1, sizeKey = "";

  function resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    let scale = dpr * quality;
    const area = innerWidth * innerHeight;
    if (area * scale * scale > 2.1e6) scale = Math.sqrt(2.1e6 / area);
    const w = Math.max(2, Math.round(innerWidth * scale)), h = Math.max(2, Math.round(innerHeight * scale));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    sizeKey = w + "x" + h;
    if (scene && scene.sizeKey !== sizeKey) {
      scene.resize(w, h);
      scene.sizeKey = sizeKey;
    }
  }

  function save() {
    try {
      localStorage.setItem("mung", JSON.stringify({ scene: name, rain: rainInput.value, auto: M.scenes.fireworks.auto }));
    } catch (e) {}
  }

  function showHint(text) {
    hint.textContent = text;
    hint.classList.remove("show");
    void hint.offsetWidth; /* 애니메이션 다시 시작 */
    hint.classList.add("show");
  }

  function setScene(next) {
    if (!NAMES.includes(next)) next = "fire";
    if (scene && scene.up) scene.press = scene.hold = null;
    name = next;
    scene = M.scenes[next];
    if (!scene.ready) {
      scene.init();
      scene.ready = true;
      scene.sizeKey = "";
    }
    resize();
    if (scene.enter) scene.enter();

    for (const b of document.querySelectorAll("[data-scene]")) b.setAttribute("aria-pressed", String(b.dataset.scene === next));
    for (const row of document.querySelectorAll("[data-for]")) row.hidden = row.dataset.for !== next;
    canvas.setAttribute("aria-label", scene.label);
    if (location.hash.slice(1) !== next) history.replaceState(null, "", "#" + next);
    M.audio.setScene(next);
    showHint(scene.hint);

    veil.style.transition = "none";
    veil.style.opacity = "1";
    void veil.offsetWidth;
    veil.style.transition = "";
    veil.style.opacity = "0";
    save();
  }

  /* ───── 손짓 ───── */
  let pointer = null, last = null;
  const at = e => {
    const r = canvas.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width, 1 - (e.clientY - r.top) / r.height];
  };
  canvas.addEventListener("pointerdown", e => {
    if (pointer !== null || e.button > 0) return;
    pointer = e.pointerId;
    canvas.setPointerCapture(e.pointerId);
    if (document.activeElement === wordInput) wordInput.blur();
    const [u, v] = at(e);
    last = [u, v];
    scene.down(u, v);
  });
  canvas.addEventListener("pointermove", e => {
    if (pointer !== null && e.pointerId !== pointer) return;
    const [u, v] = at(e);
    const du = last ? u - last[0] : 0, dv = last ? v - last[1] : 0;
    last = [u, v];
    scene.move(u, v, du, dv, pointer !== null);
  });
  const release = e => {
    if (e.pointerId !== pointer) return;
    pointer = null;
    const [u, v] = at(e);
    scene.up(u, v);
  };
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
  canvas.addEventListener("contextmenu", e => e.preventDefault());

  /* ───── 버튼 ───── */
  for (const b of document.querySelectorAll("[data-scene]")) b.addEventListener("click", () => setScene(b.dataset.scene));
  for (const b of document.querySelectorAll("[data-act]")) b.addEventListener("click", () => scene.act(b.dataset.act));

  rainInput.addEventListener("input", () => {
    M.scenes.rain.setLevel(+rainInput.value);
    save();
  });
  $("#wordForm").addEventListener("submit", e => {
    e.preventDefault();
    if (M.scenes.fireworks.write(wordInput.value)) wordInput.blur();
    else wordInput.focus();
  });
  const showAuto = () => autoBtn.setAttribute("aria-pressed", String(M.scenes.fireworks.auto));
  autoBtn.addEventListener("click", () => {
    M.scenes.fireworks.setAuto(!M.scenes.fireworks.auto);
    showAuto();
    save();
  });

  function toggleSound() {
    if (M.audio.on) M.audio.stop();
    else {
      M.audio.setScene(name);
      M.audio.start();
    }
    soundBtn.setAttribute("aria-pressed", String(M.audio.on));
    soundBtn.textContent = M.audio.on ? "소리 끄기" : "소리 켜기";
  }
  soundBtn.addEventListener("click", toggleSound);

  const root = document.documentElement;
  if (!root.requestFullscreen) fullBtn.hidden = true;
  function toggleFull() {
    if (!root.requestFullscreen) return;
    const p = document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen();
    p.catch(() => { fullBtn.hidden = true; });
  }
  fullBtn.addEventListener("click", toggleFull);
  document.addEventListener("fullscreenchange", () => {
    fullBtn.textContent = document.fullscreenElement ? "창 화면" : "전체 화면";
  });

  /* ───── 키보드 ───── */
  addEventListener("keydown", e => {
    if (e.target instanceof HTMLInputElement && e.target.type === "text") {
      if (e.key === "Escape") e.target.blur();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const n = { 1: "fire", 2: "water", 3: "rain", 4: "fireworks" }[e.key];
    if (n) setScene(n);
    else if (e.code === "KeyM") toggleSound();
    else if (e.code === "KeyF") toggleFull();
    else if (e.key === " " && !(e.target instanceof HTMLButtonElement) && !(e.target instanceof HTMLInputElement)) {
      e.preventDefault();
      if (!e.repeat) scene.primary();
    }
  });
  addEventListener("hashchange", () => setScene(location.hash.slice(1)));

  /* ───── 가만히 있으면 버튼이 사라진다 ───── */
  let hideTimer = 0;
  function wake() {
    dock.classList.remove("away");
    document.body.classList.remove("still");
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      if (dock.querySelector(":focus-visible")) return wake();
      dock.classList.add("away");
      document.body.classList.add("still");
    }, 4500);
  }
  for (const type of ["pointermove", "pointerdown", "keydown", "focusin"]) addEventListener(type, wake);

  /* ───── 그리기 ───── */
  let prev = performance.now(), slow = 1 / 60, checked = prev;
  function frame(now) {
    const raw = Math.min((now - prev) / 1000, 0.25);
    prev = now;
    const dt = Math.min(raw, 0.05) * (M.calm ? 0.5 : 1);
    scene.update(dt);
    M.bind(null);
    scene.render();
    M.frames++;

    /* 느린 기기에서는 해상도를 낮추고, 여유가 생기면 되돌린다 */
    slow += (raw - slow) * 0.05;
    if (now - checked > 2500 && !M.lockQuality) {
      checked = now;
      if (slow > 0.027 && quality > 0.5) { quality = Math.max(0.5, quality - 0.14); resize(); }
      else if (slow < 0.0175 && quality < 1) { quality = Math.min(1, quality + 0.1); resize(); }
    }
    requestAnimationFrame(frame);
  }

  addEventListener("resize", resize);
  canvas.addEventListener("webglcontextlost", e => e.preventDefault());
  canvas.addEventListener("webglcontextrestored", () => location.reload());

  /* ───── 시작 ───── */
  window.claude?.hot?.snapshot?.(() => ({ scene: name, rain: rainInput.value, auto: M.scenes.fireworks.auto, word: wordInput.value }));
  function boot(kept) {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem("mung")) || {}; } catch (e) {}
    const state = Object.assign(saved, kept || {});
    if (state.rain) rainInput.value = state.rain;
    if (state.word) wordInput.value = state.word;
    M.scenes.rain.setLevel(+rainInput.value);
    if (state.auto === false) M.scenes.fireworks.auto = false;
    showAuto();
    setScene(location.hash.slice(1) || state.scene);
    wake();
    requestAnimationFrame(frame);
  }
  if (window.claude?.hot?.ready) window.claude.hot.ready(boot);
  else boot(window.claude?.hot?.data ?? {});
})();
