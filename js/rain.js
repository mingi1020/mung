"use strict";
/* 비멍: 비 내리는 창가. 김 서린 유리를 닦고, 톡 눌러 물방울을 만들고, 비 세기와 천둥을 조절한다 */
(() => {
  const { rand, clamp, choose } = MUNG;
  const TAPS = 12;

  const FRAG = `
uniform sampler2D sharpTex, blurTex, wipeTex;
uniform float rain, clock, fall, flash, boltX, boltSeed;
uniform vec4 taps[${TAPS}];   /* 화면 u, v, 생긴 때, 반지름 */

vec2 nrm = vec2(0.0);
float inside = 0.0, wet = 0.0, film = 0.0;

void drop(vec2 d, float r, float soft) {
  float dist = length(d) / r;
  if (dist >= 1.0) return;
  float m = smoothstep(1.0, soft, dist);
  if (m > inside) { inside = m; nrm = d / r; }
}

/* 맺혀 있는 잔 물방울 */
void drizzle(vec2 p, float scale, float amount) {
  vec2 g = p * scale;
  vec2 id = floor(g);
  float h = hash(id + scale);
  if (h > amount) return;
  vec2 c = 0.25 + 0.5 * vec2(hash(id + 1.7), hash(id + 4.3));
  float life = fract(time * (0.015 + 0.04 * hash(id + 8.1)) + h * 13.0);
  float r = (0.09 + 0.17 * hash(id + 6.6)) * smoothstep(0.0, 0.03, life) * (1.0 - smoothstep(0.75, 1.0, life));
  if (r > 0.01) drop(fract(g) - c, r, 0.78);
}

/* 흘러내리는 물방울: 세로 줄마다 하나씩, 멈칫거리며 */
void slide(vec2 p, float colW, float seed) {
  float col = floor(p.x / colW);
  float h = hash(vec2(col, seed));
  if (h > 0.18 + 0.72 * rain) return;
  float phase = fract(clock * (0.075 + 0.11 * hash(vec2(col, seed + 1.0))) + h * 7.0);
  float y = 1.16 - 1.45 * (phase + 0.027 * sin(phase * 33.0));
  float cx = (col + 0.5) * colW;
  float x = cx + colW * (0.065 * sin(p.y * 21.0 + h * 20.0) + 0.028 * sin(p.y * 57.0 + h * 9.0));
  float xd = cx + colW * (0.065 * sin(y * 21.0 + h * 20.0) + 0.028 * sin(y * 57.0 + h * 9.0));
  float r = colW * (0.155 + 0.085 * hash(vec2(col, seed + 2.0)));
  vec2 d = p - vec2(xd, y);
  d.y *= d.y > 0.0 ? 0.62 : 0.95;
  drop(d, r, 0.82);

  float above = p.y - y;
  float len = 0.09 + 0.17 * hash(vec2(col, seed + 3.0));
  if (above > r && above < len) {
    float left = 1.0 - above / len;
    float tw = r * (0.35 + 0.45 * left);
    float m = smoothstep(tw, tw * 0.2, abs(p.x - x)) * left;
    if (m > wet) { wet = m; film = (p.x - x) / tw; }
    float cell = r * 1.45;
    float k = floor(p.y / cell);
    vec2 c = vec2(x + (hash(vec2(k, col + seed)) - 0.5) * r * 0.8, (k + 0.3 + 0.4 * hash(vec2(k, col))) * cell);
    float rr = r * (0.22 + 0.30 * hash(vec2(k, seed + col * 3.0))) * sqrt(left);
    if (rr > 0.0008) drop(p - c, rr, 0.7);
  }
}

/* 사용자가 톡 눌러 만든 물방울 */
void tapDrops(vec2 p, float asp) {
  for (int i = 0; i < ${TAPS}; i++) {
    vec4 T = taps[i];
    if (T.w <= 0.0) continue;
    float age = time - T.z;
    float run = max(age - 0.55, 0.0);
    float y = T.y - 0.035 * run - 0.085 * run * run;
    float x0 = T.x * asp;
    float path = x0 + 0.007 * sin(p.y * 34.0 + T.x * 50.0) * smoothstep(0.0, 0.06, T.y - p.y);
    float grow = min(1.0, 0.55 + age * 3.0);
    float r = T.w * grow * (1.0 - 0.3 * smoothstep(0.6, 2.6, age));
    vec2 d = p - vec2(x0 + 0.007 * sin(y * 34.0 + T.x * 50.0) * smoothstep(0.0, 0.06, T.y - y), y);
    d.y *= d.y > 0.0 ? 0.68 : 0.98;
    drop(d, r, 0.86);
    if (p.y > y + r && p.y < T.y + T.w) {
      float tw = r * 0.7;
      wet = max(wet, smoothstep(tw, tw * 0.4, abs(p.x - path)));
    }
    /* 튄 자국 */
    for (int k = 0; k < 5; k++) {
      float a = float(k) * 1.2566 + T.x * 37.0;
      vec2 c = vec2(x0, T.y) + vec2(cos(a), sin(a)) * T.w * (1.7 + hash(vec2(a, T.y)) * 0.9);
      float rr = T.w * (0.14 + 0.14 * hash(vec2(a, T.x))) * (1.0 - smoothstep(4.0, 7.0, age));
      if (rr > 0.0008) drop(p - c, rr, 0.7);
    }
  }
}

float streaks(vec2 p, float scale, float speed, float seed) {
  vec2 q = vec2((p.x + p.y * 0.1) * scale, p.y * scale * 0.085 + fall * speed);
  vec2 id = floor(q);
  if (hash(id + seed) > 0.14 + 0.56 * rain) return 0.0;
  vec2 f = fract(q);
  float x = smoothstep(0.075, 0.0, abs(f.x - 0.15 - 0.7 * hash(id + seed + 2.0)));
  return x * smoothstep(0.05, 0.4, f.y) * smoothstep(0.95, 0.5, f.y);
}

vec3 cars(vec2 uv, float asp, float sharp) {
  vec3 c = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    float dir = mod(fi, 2.0) < 1.0 ? 1.0 : -1.0;
    float x = fract(time * (0.035 + 0.016 * hash(vec2(fi, 2.0))) * dir + hash(vec2(fi, 9.0))) * 1.5 - 0.25;
    float y = 0.128 + fi * 0.014;
    vec3 tint = dir > 0.0 ? vec3(1.0, 0.86, 0.62) : vec3(1.0, 0.22, 0.14);
    for (int k = 0; k < 2; k++) {
      vec2 d = vec2((uv.x - x - float(k) * 0.024 / asp) * asp, uv.y - y);
      float r = mix(0.026, 0.006, sharp);
      c += tint * smoothstep(r, r * 0.55, length(d)) * mix(0.34, 0.9, sharp);
      c += tint * exp(-abs(d.x) * 190.0) * exp(-max(-d.y, 0.0) * 26.0) * step(d.y, 0.0) * 0.16;
    }
  }
  return c;
}

vec3 lightning(vec2 uv, float asp) {
  if (flash <= 0.001) return vec3(0.0);
  vec3 c = vec3(0.42, 0.50, 0.80) * flash * (0.08 + 0.55 * smoothstep(0.2, 0.95, uv.y));
  if (boltX > 0.0) {
    float x = boltX + (fbm(vec2(uv.y * 7.0, boltSeed)) - 0.5) * 0.26 + (noise(vec2(uv.y * 46.0, boltSeed)) - 0.5) * 0.018;
    float d = abs(uv.x - x) * asp;
    c += vec3(0.86, 0.90, 1.0) * (smoothstep(0.0045, 0.0005, d) + 0.22 * exp(-d * 48.0)) * smoothstep(0.34, 0.46, uv.y) * flash * 1.3;
  }
  return c;
}

vec3 outside(vec2 uv, float asp, float sharp, float st) {
  vec3 c = mix(texture(blurTex, uv).rgb, texture(sharpTex, uv).rgb, sharp);
  c += cars(uv, asp, sharp);
  c += vec3(0.62, 0.74, 0.95) * st * (0.16 + 0.12 * sharp) * (0.55 + 0.45 * rain);
  c += lightning(uv, asp);
  return c;
}

void main() {
  float asp = res.x / res.y;
  vec2 uv = gl_FragCoord.xy / res;
  vec2 p = vec2(uv.x * asp, uv.y);

  drizzle(p, 36.0, 0.10 + 0.34 * rain);
  drizzle(p + 3.1, 66.0, 0.10 + 0.30 * rain);
  slide(p, 0.105, 1.0);
  slide(p + vec2(0.041, 0.0), 0.066, 5.0);
  tapDrops(p, asp);

  float raw = texture(wipeTex, uv).a;
  float wiped = smoothstep(0.04, 0.8, raw);
  /* 닦은 자국 가장자리에는 물방울이 몰린다 */
  float rim = smoothstep(0.03, 0.22, raw) * (1.0 - smoothstep(0.34, 0.72, raw));
  if (rim > 0.02) drizzle(p + 7.7, 80.0, rim * 0.8);
  float clear = clamp(max(wiped, wet * 0.5), 0.0, 1.0);
  float st = streaks(p, 46.0, 1.0, 1.0) + 0.6 * streaks(p + 1.7, 84.0, 1.35, 7.0);

  vec3 fog = outside(uv, asp, 0.0, st) * 0.74 + vec3(0.088, 0.106, 0.146);
  fog += (noise(gl_FragCoord.xy * 0.7) - 0.5) * 0.028;
  vec2 bend = vec2(film * wet * 0.006 / asp, 0.0);
  vec3 view = max((outside(uv + bend, asp, 1.0, st) - 0.16) * 1.14 + 0.17, 0.0)
            + max(texture(blurTex, uv).rgb - 0.3, 0.0) * 0.75;  /* 불빛 번짐 */
  vec3 col = mix(fog, view, clear);
  col += vec3(0.55, 0.66, 0.90) * wet * smoothstep(0.45, 1.0, abs(film)) * 0.10;
  col += vec3(0.55, 0.66, 0.90) * rim * 0.035;

  if (inside > 0.0) {
    /* 물방울은 작은 렌즈: 뒤 풍경이 뒤집혀 또렷하게 비친다 */
    vec2 off = -nrm * vec2(0.055 / asp, 0.055);
    vec3 lens = outside(clamp(uv + off, 0.001, 0.999), asp, 1.0, 0.0);
    float edge = dot(nrm, nrm);
    lens *= 1.22 - 0.72 * edge * edge;
    lens += vec3(0.78, 0.87, 1.0) * smoothstep(0.34, 0.02, length(nrm - vec2(-0.34, 0.40))) * 0.55;
    lens += vec3(0.55, 0.66, 0.90) * smoothstep(0.45, 0.95, -nrm.y) * 0.16;
    col = mix(col, lens, inside);
  }

  /* 실내 스탠드의 따뜻한 반사 */
  col += vec3(0.20, 0.11, 0.045) * exp(-length((p - vec2(asp * 0.94, 0.14)) * vec2(1.0, 1.25)) * 3.6);

  /* 창틀과 창턱 */
  float side = min(min(p.x, asp - p.x), 1.0 - p.y) - 0.016;
  float bar = asp > 1.05 ? abs(p.x - asp * 0.5) - 0.010 : 1.0;
  float sill = uv.y - 0.082;
  float frame = min(min(side, bar), sill);
  if (frame < 0.004) {
    float grain = fbm(vec2(p.x * 5.0, p.y * 90.0));
    vec3 wood = vec3(0.050, 0.033, 0.030) * (0.65 + 0.7 * grain);
    wood += vec3(0.10, 0.11, 0.17) * smoothstep(-0.006, 0.0, frame);
    if (sill <= frame + 0.0001) {
      wood += vec3(0.09, 0.07, 0.07) * smoothstep(-0.02, 0.0, sill);
      wood += vec3(0.20, 0.10, 0.04) * exp(-abs(p.x - asp * 0.94) * 3.0) * 0.6;
    }
    wood += lightning(uv, asp) * 0.12;
    col = mix(col, wood, smoothstep(0.004, 0.0, frame));
  }

  col += (hash(gl_FragCoord.xy + fract(time) * 53.0) - 0.5) / 170.0;
  outColor = vec4(col, 1.0);
}`;

  /* ───── 창밖 도시: 2D 캔버스로 한 번 그려 텍스처로 쓴다 ───── */
  function canvas(w, h) {
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    return c;
  }

  function city(w, h) {
    const sharp = canvas(w, h), x = sharp.getContext("2d");
    const lights = [];
    const unit = Math.min(w, h * 1.6) / 1000;
    const ground = h * 0.80;

    const sky = x.createLinearGradient(0, 0, 0, ground);
    sky.addColorStop(0, "#101a30");
    sky.addColorStop(0.55, "#232d4b");
    sky.addColorStop(0.85, "#453e5e");
    sky.addColorStop(1, "#6a4d60");
    x.fillStyle = sky;
    x.fillRect(0, 0, w, h);
    for (let i = 0; i < 46; i++) {
      const cx = rand(0, w), cy = rand(0, h * 0.5), r = rand(60, 230) * unit;
      const g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
      const tone = Math.random() < 0.5 ? "10,14,30" : "104,104,140";
      g.addColorStop(0, `rgba(${tone},.2)`);
      g.addColorStop(1, `rgba(${tone},0)`);
      x.fillStyle = g;
      x.fillRect(cx - r, cy - r, r * 2, r * 2);
    }

    const warm = ["#ffd08a", "#ffb866", "#ffe3b0", "#a9ccff"];
    const skyline = (body, minH, maxH, minW, maxW, lit, cell) => {
      let bx = -20 * unit;
      while (bx < w) {
        const bw = rand(minW, maxW) * unit, bh = rand(minH, maxH) * h;
        const top = ground - bh;
        x.fillStyle = body;
        x.fillRect(bx, top, bw, bh + h * 0.02);
        if (Math.random() < 0.3) x.fillRect(bx + bw * rand(0.2, 0.6), top - 18 * unit, bw * 0.2, 20 * unit);
        const cw = cell * unit, chh = cell * 1.35 * unit;
        for (let wy = top + chh; wy < ground - chh * 2; wy += chh * 1.5) {
          for (let wx = bx + cw * 0.8; wx < bx + bw - cw; wx += cw * 1.8) {
            if (Math.random() > lit) continue;
            const color = choose(warm);
            x.fillStyle = color;
            x.globalAlpha = rand(0.5, 1);
            x.fillRect(wx, wy, cw, chh);
            x.globalAlpha = 1;
            if (Math.random() < 0.09) lights.push({ x: wx, y: wy, r: rand(6, 16) * unit, color });
          }
        }
        bx += bw + rand(-4, 14) * unit;
      }
    };
    skyline("#202845", 0.16, 0.50, 40, 92, 0.27, 4.6);
    skyline("#131a2e", 0.10, 0.36, 64, 140, 0.30, 7);
    skyline("#0b0f1d", 0.04, 0.14, 80, 170, 0.22, 9);

    /* 높은 탑의 빨간 경고등 */
    for (const at of [0.17, 0.68, 0.88]) {
      const tx = at * w, top = ground - rand(0.52, 0.66) * h;
      x.fillStyle = "#171e35";
      x.fillRect(tx - 13 * unit, top, 26 * unit, ground - top);
      x.fillRect(tx - 2 * unit, top - 42 * unit, 4 * unit, 44 * unit);
      x.fillStyle = "#cfe0ff";
      for (let wy = top + 14 * unit; wy < ground - 20 * unit; wy += 15 * unit)
        if (Math.random() < 0.55) x.fillRect(tx - 8 * unit, wy, 16 * unit, 4 * unit);
      x.fillStyle = "#ff4a4a";
      x.fillRect(tx - 4 * unit, top - 48 * unit, 8 * unit, 8 * unit);
      lights.push({ x: tx, y: top - 44 * unit, r: 9 * unit, color: "#ff4a4a" });
    }

    /* 간판 */
    const neon = ["#ff5d8f", "#4fe0d0", "#ffc247", "#9d7bff", "#ff7a4d"];
    for (let i = 0; i < 9; i++) {
      const color = choose(neon), sx = rand(0.03, 0.95) * w, sy = ground - rand(0.02, 0.17) * h;
      const sw = rand(7, 13) * unit, sh = rand(30, 90) * unit;
      x.shadowColor = color;
      x.shadowBlur = 18 * unit;
      x.fillStyle = color;
      x.fillRect(sx, sy - sh, sw, sh);
      x.shadowBlur = 0;
      x.fillStyle = "rgba(10,14,28,.55)";
      for (let yy = sy - sh + 5 * unit; yy < sy - 6 * unit; yy += 12 * unit) x.fillRect(sx + 2 * unit, yy, sw - 4 * unit, 6 * unit);
      lights.push({ x: sx + sw / 2, y: sy - sh / 2, r: rand(20, 38) * unit, color });
    }

    /* 젖은 길과 불빛 반사 */
    const road = x.createLinearGradient(0, ground, 0, h);
    road.addColorStop(0, "#141a2c");
    road.addColorStop(1, "#070a14");
    x.fillStyle = road;
    x.fillRect(0, ground, w, h - ground);

    for (let i = 0; i < 7; i++) {
      const lx = ((i + rand(0.2, 0.8)) / 7) * w, ly = ground - rand(0.07, 0.11) * h;
      x.strokeStyle = "#070a14";
      x.lineWidth = 4 * unit;
      x.beginPath(); x.moveTo(lx, ly); x.lineTo(lx, ground + 6 * unit); x.stroke();
      const g = x.createRadialGradient(lx, ly, 0, lx, ly, 46 * unit);
      g.addColorStop(0, "rgba(255,226,160,1)");
      g.addColorStop(0.16, "rgba(255,190,100,.75)");
      g.addColorStop(1, "rgba(255,170,80,0)");
      x.fillStyle = g;
      x.fillRect(lx - 46 * unit, ly - 46 * unit, 92 * unit, 92 * unit);
      lights.push({ x: lx, y: ly, r: rand(26, 40) * unit, color: "#ffbe6e" });
    }

    x.globalCompositeOperation = "lighter";
    for (const l of lights) {
      const len = rand(0.04, 0.15) * h;
      const g = x.createLinearGradient(0, ground, 0, ground + len);
      g.addColorStop(0, l.color);
      g.addColorStop(1, "transparent");
      x.fillStyle = g;
      x.globalAlpha = 0.24;
      for (let yy = 0; yy < len; yy += 7 * unit)
        x.fillRect(l.x - l.r * 0.2 + rand(-4, 4) * unit, ground + yy + 3, l.r * 0.4, 3.5 * unit);
    }
    x.globalAlpha = 1;
    x.globalCompositeOperation = "source-over";

    return { sharp, blur: defocus(sharp, lights) };
  }

  /* 흐릿한 버전: 작게 줄여 뭉갠 뒤 초점 나간 동그란 빛을 얹는다 */
  function defocus(src, lights) {
    const w = Math.max(2, Math.round(src.width / 4)), h = Math.max(2, Math.round(src.height / 4));
    const out = canvas(w, h), x = out.getContext("2d", { willReadFrequently: true });
    x.drawImage(src, 0, 0, w, h);
    const img = x.getImageData(0, 0, w, h);
    const radius = Math.max(2, Math.round(w / 70));
    boxBlur(img.data, w, h, radius);
    boxBlur(img.data, w, h, radius);
    x.putImageData(img, 0, 0);

    x.globalCompositeOperation = "lighter";
    const k = w / src.width;
    for (const l of lights) {
      const cx = l.x * k, cy = l.y * k, r = Math.max(2.5, l.r * k * rand(1.3, 2.3));
      const g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, l.color);
      g.addColorStop(0.82, l.color);
      g.addColorStop(1, "transparent");
      x.globalAlpha = rand(0.12, 0.34);
      x.fillStyle = g;
      x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill();
    }
    x.globalAlpha = 1;
    return out;
  }

  function boxBlur(d, w, h, r) {
    const tmp = new Uint8ClampedArray(d.length);
    const pass = (from, to, len, lines, step, lineStep) => {
      for (let l = 0; l < lines; l++) {
        for (let c = 0; c < 3; c++) {
          const at = i => from[l * lineStep + Math.min(len - 1, Math.max(0, i)) * step + c];
          let sum = 0;
          for (let i = -r; i <= r; i++) sum += at(i);
          for (let i = 0; i < len; i++) {
            to[l * lineStep + i * step + c] = sum / (2 * r + 1);
            sum += at(i + r + 1) - at(i - r);
          }
        }
        for (let i = 0; i < len; i++) to[l * lineStep + i * step + 3] = 255;
      }
    };
    pass(d, tmp, w, h, 4, w * 4);
    pass(tmp, d, h, w, w * 4, 4);
  }

  const taps = new Float32Array(TAPS * 4);
  let prog, sharpTex, blurTex, wipeTex, cityAsp = 0;

  const rain = (MUNG.scenes.rain = {
    label: "비 내리는 밤의 창가",
    hint: "김 서린 창문을 손으로 닦아 보세요. 톡 누르면 빗방울이 흘러내려요.",
    t: 0,
    clock: 0,
    fall: 0,
    intensity: 0.6,
    flash: 0,
    struck: -9,
    boltX: 0,
    boltSeed: 0,
    taps: [],
    wipe: canvas(320, 200),
    wipeDirty: true,
    refog: 0,
    press: null,
    lastSqueak: 0,

    init() {
      prog = MUNG.program(MUNG.frag(FRAG));
      wipeTex = MUNG.texture(1, 1, { source: this.wipe });
    },

    resize(w, h) {
      const asp = w / h;
      this.asp = asp;
      if (Math.abs(asp - cityAsp) < 0.02) return;
      cityAsp = asp;
      const big = 1280;
      const cw = asp >= 1 ? big : Math.round(big * asp), ch = asp >= 1 ? Math.round(big / asp) : big;
      const scene = city(cw, ch);
      if (sharpTex) { MUNG.upload(sharpTex, scene.sharp); MUNG.upload(blurTex, scene.blur); }
      else {
        sharpTex = MUNG.texture(1, 1, { source: scene.sharp });
        blurTex = MUNG.texture(1, 1, { source: scene.blur });
      }
      const old = this.wipe;
      this.wipe = canvas(asp >= 1 ? 320 : Math.round(320 * asp), asp >= 1 ? Math.round(320 / asp) : 320);
      this.wipe.getContext("2d").drawImage(old, 0, 0, this.wipe.width, this.wipe.height);
      this.wipeDirty = true;
    },

    setLevel(value) {
      this.intensity = clamp(value / 100, 0.05, 1);
      MUNG.audio.setRain(this.intensity);
    },

    /* 두 점 사이를 부드러운 붓으로 닦는다 */
    rub(u0, v0, u1, v1) {
      const c = this.wipe, x = c.getContext("2d");
      const r = Math.max(c.width, c.height) * 0.048;
      const ax = u0 * c.width, ay = (1 - v0) * c.height, bx = u1 * c.width, by = (1 - v1) * c.height;
      const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / (r * 0.3)));
      for (let i = 1; i <= steps; i++) {
        const px = ax + ((bx - ax) * i) / steps, py = ay + ((by - ay) * i) / steps;
        const g = x.createRadialGradient(px, py, 0, px, py, r);
        g.addColorStop(0, "rgba(255,255,255,.85)");
        g.addColorStop(0.62, "rgba(255,255,255,.6)");
        g.addColorStop(1, "rgba(255,255,255,0)");
        x.fillStyle = g;
        x.fillRect(px - r, py - r, r * 2, r * 2);
      }
      this.wipeDirty = true;
    },

    addDrop(u, v) {
      this.taps.push({ u, v, born: this.t, r: rand(0.017, 0.026) });
      if (this.taps.length > TAPS) this.taps.shift();
      MUNG.audio.splash(u * 2 - 1);
    },

    thunder() {
      if (this.t - this.struck < 1.6) return;
      this.struck = this.t;
      this.boltX = MUNG.calm ? 0 : rand(0.14, 0.86);
      this.boltSeed = rand(1, 90);
      this.flash = MUNG.calm ? 0.22 : 0.9;
      MUNG.audio.thunder(rand(0.25, 0.8));
    },

    down(u, v) { this.press = { u, v, lu: u, lv: v, moved: 0 }; },
    move(u, v, du, dv, pressed) {
      const s = this.press;
      if (!pressed || !s) return;
      s.moved += Math.hypot(du, dv);
      if (s.moved > 0.012) {
        this.rub(s.lu, s.lv, u, v);
        if (this.t - this.lastSqueak > 0.16 && Math.hypot(du, dv) > 0.012) {
          this.lastSqueak = this.t;
          MUNG.audio.squeak(u * 2 - 1);
        }
      }
      s.lu = u;
      s.lv = v;
    },
    up(u, v) {
      if (this.press && this.press.moved <= 0.012) this.addDrop(u, v);
      this.press = null;
    },
    act(name) { if (name === "thunder") this.thunder(); },
    primary() { this.thunder(); },

    update(dt) {
      this.t += dt;
      this.clock += dt * (0.3 + 2.3 * this.intensity);
      this.fall += dt * (7 + 17 * this.intensity);
      const since = this.t - this.struck;
      if (since < 3) {
        const peak = MUNG.calm ? 0.22 : 0.9;
        const first = Math.exp(-since * 7);
        const second = since > 0.22 && !MUNG.calm ? 0.65 * Math.exp(-(since - 0.22) * 4.5) : 0;
        this.flash = peak * Math.max(first, second);
      } else this.flash = 0;

      this.refog += dt;
      if (this.refog > 0.55) {
        this.refog = 0;
        const x = this.wipe.getContext("2d");
        x.globalCompositeOperation = "destination-out";
        x.fillStyle = "rgba(0,0,0,.04)";
        x.fillRect(0, 0, this.wipe.width, this.wipe.height);
        x.globalCompositeOperation = "source-over";
        this.wipeDirty = true;
      }
      this.taps = this.taps.filter(d => this.t - d.born < 8);
    },

    render() {
      const gl = MUNG.gl;
      if (this.wipeDirty) {
        MUNG.upload(wipeTex, this.wipe);
        this.wipeDirty = false;
      }
      taps.fill(0);
      this.taps.forEach((d, i) => taps.set([d.u, d.v, d.born, d.r], i * 4));
      MUNG.sampler(0, sharpTex);
      MUNG.sampler(1, blurTex);
      MUNG.sampler(2, wipeTex);
      prog.use().int("sharpTex", 0).int("blurTex", 1).int("wipeTex", 2)
        .set("res", gl.drawingBufferWidth, gl.drawingBufferHeight)
        .set("time", this.t).set("rain", this.intensity).set("clock", this.clock).set("fall", this.fall)
        .set("flash", this.flash).set("boltX", this.boltX).set("boltSeed", this.boltSeed)
        .vec4s("taps", taps);
      MUNG.quad();
    }
  });
})();
