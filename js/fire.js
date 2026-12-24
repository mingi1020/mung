"use strict";
/* 불멍: 소나무 숲의 모닥불. 누르면 장작이 들어가고, 손을 움직이면 바람이 분다 */
(() => {
  const { rand, clamp } = MUNG;
  const BASE_FUEL = 0.82;
  const BASE_Y = 0.27; /* 화면 아래에서 불 밑동까지 */

  const FRAG = `
uniform float fuel, wind, flick;
uniform vec4 logA[6];   /* 중심 x, y, 각도, 반길이 */
uniform vec4 logB[6];   /* 반지름, 불씨, 불투명도, 0 */

vec3 fireColor(float k) {
  vec3 c = vec3(0.0);
  c = mix(c, vec3(0.50, 0.05, 0.02), smoothstep(0.02, 0.24, k));
  c = mix(c, vec3(0.98, 0.27, 0.02), smoothstep(0.18, 0.48, k));
  c = mix(c, vec3(1.00, 0.62, 0.10), smoothstep(0.46, 0.78, k));
  c = mix(c, vec3(1.00, 0.90, 0.56), smoothstep(0.78, 1.12, k));
  return c;
}

vec3 sky(vec2 uv, float asp) {
  vec3 c = mix(vec3(0.090, 0.068, 0.152), vec3(0.018, 0.036, 0.110), smoothstep(0.3, 0.92, uv.y));
  vec2 q = vec2(uv.x * asp, uv.y);
  float band = exp(-pow((q.y - 0.74 - (q.x - asp * 0.5) * 0.22) * 6.5, 2.0));
  c += vec3(0.055, 0.060, 0.105) * band * fbm(q * 6.0);
  vec2 g = q * 75.0;
  vec2 id = floor(g);
  float h = hash(id);
  if (h > 0.955) {
    vec2 pos = 0.2 + 0.6 * vec2(hash(id + 5.2), hash(id + 9.7));
    float tw = 0.62 + 0.38 * sin(time * (0.6 + 2.0 * hash(id + 2.1)) + h * 90.0);
    c += vec3(0.80, 0.85, 1.0) * smoothstep(0.13, 0.0, length(fract(g) - pos)) * tw * (h - 0.955) * 22.0;
  }
  return c;
}

/* 소나무 실루엣. q는 화면 높이 단위 */
float pines(vec2 q, float base, float size, float cell, float seed) {
  float inside = 0.0;
  float id = floor(q.x / cell);
  for (int k = -1; k <= 1; k++) {
    float i = id + float(k);
    float h = size * (0.45 + 0.75 * hash(vec2(i, seed)));
    float cx = (i + 0.2 + 0.6 * hash(vec2(i, seed + 1.0))) * cell;
    float y = (q.y - base) / h;
    if (y > 1.0) continue;
    float tier = fract(y * 7.0 + hash(vec2(i, seed + 2.0)));
    float w = h * 0.23 * (1.0 - y) * (0.55 + 0.65 * (1.0 - tier)) + h * 0.006;
    inside = max(inside, smoothstep(w + 0.0016, w - 0.0016, abs(q.x - cx)));
  }
  return max(inside, step(q.y, base + size * 0.14));
}

vec4 stones(vec2 p, bool front, float light) {
  vec4 acc = vec4(0.0);
  for (int i = 0; i < 12; i++) {
    float fi = float(i);
    float a = (fi + 0.4 * hash(vec2(fi, 3.0))) / 12.0 * 6.28318;
    float s = sin(a);
    if ((s < 0.0) != front) continue;
    vec2 c = vec2(cos(a) * 0.345, s * 0.088 - 0.038);
    vec2 r = vec2(0.068, 0.041) * (0.78 + 0.5 * hash(vec2(fi, 7.0)));
    vec2 q = (p - c) / r;
    q *= 1.0 + 0.3 * (noise(p * 38.0 + fi) - 0.5);
    float d = length(q);
    if (d > 1.05) continue;
    float cover = smoothstep(1.02, 0.93, d);
    vec3 n = normalize(vec3(q, sqrt(max(0.0, 1.0 - d * d))));
    vec3 l = normalize(vec3(-c.x * 2.8, -c.y * 4.0 + 0.55, s > 0.0 ? 0.7 : -0.15));
    float diff = max(dot(n, l), 0.0);
    float grain = noise(p * 110.0);
    vec3 col = vec3(0.040, 0.034, 0.046) * (0.65 + 0.7 * grain);
    col += vec3(1.0, 0.45, 0.15) * diff * diff * light * 0.55 * (0.6 + 0.7 * noise(p * 55.0));
    acc = vec4(mix(acc.rgb, col, cover), max(acc.a, cover));
  }
  return acc;
}

void drawLog(inout vec3 col, vec2 p, vec4 A, vec4 B, float light) {
  float r = B.x, heat = B.y, alpha = B.z;
  if (alpha <= 0.0) return;
  vec2 dir = vec2(cos(A.z), sin(A.z));
  vec2 d = p - A.xy;
  float along = dot(d, dir), across = dot(d, vec2(-dir.y, dir.x));
  float len = A.w;
  if (abs(along) > len + r || abs(across) > r * 1.4) return;
  float bump = (noise(vec2(along * 60.0, across * 26.0) + A.xy * 9.0) - 0.5) * 0.007;
  float over = max(abs(along) - len, 0.0);
  float dist = length(vec2(over * 2.0, across)) - r + bump;
  float cover = smoothstep(0.0022, -0.0022, dist) * alpha;
  if (cover <= 0.0) return;
  float n = clamp(across / r, -1.0, 1.0);
  float nz = sqrt(1.0 - n * n);
  float bark = fbm(vec2(along * 15.0, across * 120.0) + A.xy * 31.0);
  vec3 c = mix(vec3(0.030, 0.015, 0.012), vec3(0.165, 0.080, 0.044), smoothstep(0.25, 0.75, bark)) * (0.3 + 0.8 * nz);
  float top = max(n * sign(dir.x + 0.0001), 0.0);
  c += vec3(1.0, 0.45, 0.12) * light * (0.07 + 0.33 * top) * (0.25 + bark) * exp(-abs(along) * 3.5);
  float crack = fbm(vec2(along * 24.0, across * 62.0) + A.xy * 17.0);
  float hot = heat * exp(-along * along * 20.0);
  c *= 1.0 - 0.65 * smoothstep(0.44, 0.6, crack) * hot;
  float ember = smoothstep(0.55, 0.70, crack) * hot * (0.7 + 0.3 * sin(time * 2.4 + crack * 45.0));
  c += mix(vec3(0.9, 0.18, 0.02), vec3(1.0, 0.62, 0.12), smoothstep(0.62, 0.78, crack)) * ember * 1.5;
  /* 잘린 단면 */
  float side = dir.y > 0.0 ? -1.0 : 1.0;
  vec2 e = vec2((along - side * len) / (r * 0.46), across / (r * 0.92));
  float el = length(e);
  if (el < 1.0) {
    float ring = 0.5 + 0.5 * sin(el * 19.0 + noise(e * 3.0) * 3.0);
    vec3 cut = mix(vec3(0.17, 0.085, 0.043), vec3(0.34, 0.19, 0.088), ring * 0.6) * (0.45 + 0.6 * light);
    cut = mix(cut, vec3(0.05, 0.022, 0.016), smoothstep(0.72, 1.0, el));
    c = mix(c, cut, smoothstep(1.0, 0.9, el));
    cover = max(cover, alpha * smoothstep(1.0, 0.9, el));
  }
  col = mix(col, c, cover);
}

float tongue(vec2 p, float width, float height, float seed, float speed) {
  float hy = p.y / height;
  if (hy < -0.2 || hy > 1.8 || abs(p.x) > width * 2.6) return 0.0;
  float t = time * speed;
  float n1 = noise(vec2(p.x * 9.0 + seed, p.y * 6.0 - t * 3.0));
  float n2 = noise(vec2(p.x * 21.0 - seed, p.y * 13.0 - t * 5.4));
  float x = p.x - wind * hy * hy * 0.11;
  x += ((n1 - 0.5) * 0.12 + (n2 - 0.5) * 0.055) * clamp(hy, 0.05, 1.3);
  float w = width * (1.0 - clamp(hy, 0.0, 1.0) * 0.8) * smoothstep(-0.22, 0.2, hy);
  float body = 1.0 - smoothstep(w * 0.2, max(w, 0.001), abs(x));
  float lick = fbm(vec2(p.x * 10.0 + seed, p.y * 5.5 - t * 2.5));
  float top = 1.0 - smoothstep(0.34, 1.22, hy + (lick - 0.5) * 1.7 + (n2 - 0.5) * 0.3);
  return body * top;
}

void addFlame(inout vec3 col, float f, vec2 p, float height) {
  if (f <= 0.0) return;
  float hy = clamp(p.y / height, 0.0, 1.0);
  float detail = fbm(vec2(p.x * 19.0, p.y * 10.0 - time * 3.4));
  float heat = f * (1.2 - hy * 0.55) * (0.5 + 1.05 * detail);
  vec3 c = fireColor(heat) * smoothstep(0.02, 0.34, heat);
  col += c * (1.0 - clamp(col, 0.0, 1.0) * 0.45);
}

void main() {
  float asp = res.x / res.y;
  vec2 uv = gl_FragCoord.xy / res;
  float U = min(res.x * 0.85, res.y * 0.75);
  vec2 p = (gl_FragCoord.xy - vec2(res.x * 0.5, res.y * ${BASE_Y})) / U;
  float light = flick * clamp(fuel, 0.6, 1.6);

  /* 불 위 아지랑이 */
  float haze = exp(-abs(p.x) * 7.0) * smoothstep(0.15, 0.45, p.y) * smoothstep(1.1, 0.55, p.y);
  vec2 huv = uv;
  if (haze > 0.01)
    huv += (vec2(noise(p * 20.0 - vec2(0.0, time * 3.2)), noise(p * 20.0 + 7.0 - vec2(0.0, time * 3.2))) - 0.5) * 0.008 * haze;

  vec3 col = sky(huv, asp);
  vec2 q = vec2(huv.x * asp, huv.y);
  float warm = exp(-length(p * vec2(0.9, 1.0)) * 2.1) * light;
  if (uv.y < 0.56) {
    col = mix(col, vec3(0.046, 0.040, 0.086) + vec3(0.20, 0.07, 0.03) * warm * 0.35, pines(q, 0.352, 0.125, 0.043, 3.0));
    col = mix(col, vec3(0.017, 0.014, 0.033) + vec3(0.28, 0.10, 0.03) * warm * 0.3, pines(q, 0.318, 0.215, 0.088, 11.0));
  }

  /* 땅 */
  float horizon = 0.335 + 0.012 * (noise(vec2(uv.x * asp * 9.0, 1.0)) - 0.5);
  if (uv.y < horizon) {
    float depth = 1.0 / (horizon - uv.y + 0.05);
    vec2 w = vec2((uv.x - 0.5) * asp * depth, depth);
    float tex = fbm(w * 3.6);
    float grit = noise(w * 27.0);
    vec3 g = vec3(0.028, 0.022, 0.033) * (0.45 + tex * 1.1);
    float d = length((p - vec2(0.0, -0.035)) * vec2(1.0, 2.9));
    g += vec3(1.0, 0.40, 0.11) * light * exp(-d * 2.7) * smoothstep(0.2, 0.75, tex * 0.75 + grit * 0.35) * 0.55;
    col = mix(col, g, smoothstep(horizon, horizon - 0.004, uv.y));
  }
  col += vec3(0.85, 0.27, 0.07) * exp(-length(p * vec2(1.0, 1.15)) * 2.1) * 0.085 * light;

  vec4 st = stones(p, false, light);
  col = mix(col, st.rgb, st.a);
  drawLog(col, p, logA[0], logB[0], light);
  drawLog(col, p, logA[1], logB[1], light);

  /* 불꽃 */
  float H = 0.52 * fuel;
  float f = tongue(p - vec2(0.0, 0.004), 0.165, H, 0.0, 1.0);
  f = max(f, tongue(p - vec2(-0.09, -0.006), 0.088, H * 0.68, 7.3, 1.25) * 0.92);
  f = max(f, tongue(p - vec2(0.095, -0.002), 0.082, H * 0.58, 3.9, 1.15) * 0.92);
  addFlame(col, f, p, H);

  /* 사용자가 넣은 장작: 불 위에 얹히고 옮겨 붙는다 */
  for (int i = 3; i < 6; i++) {
    drawLog(col, p, logA[i], logB[i], light);
    float heat = logB[i].y * logB[i].z;
    if (heat > 0.05) {
      vec2 lp = p - logA[i].xy - vec2(0.0, logB[i].x * 0.6);
      addFlame(col, tongue(lp, 0.075, 0.2 * heat, float(i) * 5.1, 1.3) * 0.8, lp, 0.2);
    }
  }
  drawLog(col, p, logA[2], logB[2], light);

  float core = exp(-length((p - vec2(0.0, 0.03)) * vec2(7.5, 15.0)));
  col += vec3(1.0, 0.62, 0.22) * core * 0.34 * light;
  col += vec3(1.0, 0.38, 0.07) * exp(-length((p - vec2(wind * 0.025, 0.16 * fuel)) * vec2(1.8, 1.2)) * 4.4) * 0.3 * light;

  st = stones(p, true, light);
  col = mix(col, st.rgb, st.a);

  /* 연기 */
  float sx = p.x - wind * p.y * 0.3;
  float rise = smoothstep(0.32 * fuel, 0.7 * fuel, p.y) * smoothstep(1.4, 0.7, p.y);
  if (rise > 0.0) {
    float smoke = fbm(vec2(sx * 6.0, p.y * 3.2 - time * 0.55)) * rise * exp(-abs(sx) * (8.0 - p.y * 3.0));
    col = mix(col, vec3(0.17, 0.13, 0.17), smoke * 0.45);
  }

  col *= 1.0 - 0.32 * smoothstep(0.35, 1.0, length((uv - vec2(0.5, 0.45)) * vec2(1.0, 0.9)));
  col += (hash(gl_FragCoord.xy + fract(time) * 91.0) - 0.5) / 180.0;
  outColor = vec4(col, 1.0);
}`;

  const logA = new Float32Array(24), logB = new Float32Array(24);
  const BASE_LOGS = [
    [-0.035, 0.002, 0.30, 0.235, 0.037, 0.85],
    [0.04, 0.012, -0.34, 0.225, 0.034, 0.85],
    [0.008, -0.052, 0.04, 0.175, 0.029, 0.6]
  ];

  let prog, points;

  const fire = (MUNG.scenes.fire = {
    label: "소나무 숲에서 타는 모닥불",
    hint: "화면을 누르면 장작이 들어가요. 손을 좌우로 움직이면 바람이 불어요.",
    t: 0,
    fuel: BASE_FUEL,
    extra: 0,
    wind: 0,
    gust: 0,
    added: [],
    sparks: [],
    lastAdd: -9,
    spawn: 0,

    init() {
      prog = MUNG.program(MUNG.frag(FRAG));
      points = MUNG.points(700);
    },
    resize() {},

    addLog() {
      if (this.t - this.lastAdd < 0.3) return;
      this.lastAdd = this.t;
      this.added.push({
        x: rand(-0.07, 0.07), y: rand(0.0, 0.055), angle: rand(-0.75, 0.75),
        len: rand(0.13, 0.17), r: rand(0.026, 0.031), age: 0, landed: false
      });
      if (this.added.length > 3) this.added.shift();
    },

    burst(count, x, y, force) {
      for (let i = 0; i < count; i++) {
        const s = this.newSpark();
        s.x = x + rand(-0.08, 0.08);
        s.y = y + rand(0, 0.08);
        s.vx = rand(-0.22, 0.22) * force;
        s.vy = rand(0.15, 0.62) * force;
        this.sparks.push(s);
      }
    },
    newSpark() {
      return { x: rand(-0.09, 0.09), y: rand(0.02, 0.18), vx: rand(-0.04, 0.04), vy: rand(0.1, 0.3), age: 0, life: rand(1.1, 3.4), seed: rand(0, 9) };
    },

    down() { this.addLog(); },
    move(u, v, du) { this.gust = clamp(this.gust + du * 7, -1.6, 1.6); },
    up() {},
    act(name) { if (name === "log") this.addLog(); },
    primary() { this.addLog(); },

    update(dt) {
      this.t += dt;
      this.extra *= Math.exp(-dt / 14);
      this.fuel += (BASE_FUEL + this.extra - this.fuel) * Math.min(1, dt * 5);
      this.gust *= Math.exp(-dt * 1.3);
      const target = this.gust + 0.16 * Math.sin(this.t * 0.55) + 0.08 * Math.sin(this.t * 1.7);
      this.wind += (target - this.wind) * Math.min(1, dt * 3);

      for (const log of this.added) {
        log.age += dt;
        if (!log.landed && log.age >= 0.45) {
          log.landed = true;
          this.extra = Math.min(this.extra + 0.36, 0.75);
          this.burst(120, log.x, log.y, 1.15);
          MUNG.audio.logDrop();
        }
      }
      this.added = this.added.filter(l => l.age < 34);

      this.spawn += dt * 13 * this.fuel;
      while (this.spawn >= 1) {
        this.spawn -= 1;
        this.sparks.push(this.newSpark());
      }
      for (const s of this.sparks) {
        s.age += dt;
        s.vx += (this.wind * 0.16 - s.vx * 0.6 + Math.sin(this.t * 5 + s.seed * 7) * 0.28) * dt;
        s.vy += (0.14 - s.vy * 0.35) * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
      }
      this.sparks = this.sparks.filter(s => s.age < s.life);
      if (this.sparks.length > 600) this.sparks.splice(0, this.sparks.length - 600);
    },

    render() {
      const gl = MUNG.gl;
      const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
      const t = this.t;
      const flick = 0.86 + 0.09 * Math.sin(t * 7.3) * Math.sin(t * 3.1) + 0.05 * Math.sin(t * 13.7) + 0.04 * Math.sin(t * 23.1);

      BASE_LOGS.forEach(([x, y, a, len, r, heat], i) => {
        logA.set([x, y, a, len], i * 4);
        logB.set([r, heat, 1, 0], i * 4);
      });
      for (let i = 0; i < 3; i++) {
        const l = this.added[i];
        if (!l) {
          logB.set([0, 0, 0, 0], (i + 3) * 4);
          continue;
        }
        const fall = Math.min(l.age / 0.45, 1);
        const lift = (1 - fall * fall) * 0.55;
        const fade = l.age > 26 ? Math.max(0, 1 - (l.age - 26) / 8) : 1;
        const heat = l.landed ? Math.min(1, (l.age - 0.45) / 3.5) : 0;
        logA.set([l.x, l.y + lift, l.angle + (1 - fall) * 1.4, l.len], (i + 3) * 4);
        logB.set([l.r, heat, Math.min(1, l.age * 8) * fade, 0], (i + 3) * 4);
      }

      prog.use().set("res", w, h).set("time", t).set("fuel", this.fuel).set("wind", this.wind).set("flick", flick)
        .vec4s("logA", logA).vec4s("logB", logB);
      MUNG.quad();

      const U = Math.min(w * 0.85, h * 0.75);
      const size = Math.max(3.4, U * 0.019);
      points.clear();
      for (const s of this.sparks) {
        const k = s.age / s.life;
        const twinkle = 0.65 + 0.35 * Math.sin(t * 18 + s.seed * 11);
        points.add(
          0.5 + (s.x * U) / w, BASE_Y + (s.y * U) / h, size * (1.25 - k * 0.6),
          1, 0.80 - k * 0.5, 0.40 - k * 0.34, Math.min(1, (1 - k) * twinkle * 1.35)
        );
      }
      points.draw();
    }
  });
})();
