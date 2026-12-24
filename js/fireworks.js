"use strict";
/* 불꽃놀이: 강변 야경. 하늘을 눌러 쏘고, 오래 누르면 더 크게, 글자도 쏠 수 있다 */
(() => {
  const { rand, clamp, choose } = MUNG;
  const HZ = 0.25;          /* 물가 높이 */
  const MAX = 7000;

  const COLORS = [
    [1.0, 0.30, 0.34], [1.0, 0.70, 0.22], [0.35, 0.92, 1.0], [0.62, 0.45, 1.0],
    [0.45, 1.0, 0.50], [1.0, 0.45, 0.82], [0.40, 0.62, 1.0], [1.0, 0.92, 0.55]
  ];
  const GOLD = [1.0, 0.68, 0.26];
  const TYPES = ["peony", "chrys", "chrys", "willow", "ring", "double", "crackle", "heart"];

  const BLUR = `
uniform sampler2D tex;
uniform vec2 dir;
void main() {
  vec2 uv = gl_FragCoord.xy / res;
  vec3 c = texture(tex, uv).rgb * 0.227;
  float w[4] = float[4](0.194, 0.121, 0.054, 0.016);
  for (int i = 0; i < 4; i++) {
    vec2 o = dir * float(i + 1);
    c += (texture(tex, uv + o).rgb + texture(tex, uv - o).rgb) * w[i];
  }
  outColor = vec4(c, 1.0);
}`;

  const SCENE = `
uniform sampler2D trailTex, bloomTex;
uniform vec3 flash;
const float HZ = ${HZ};

/* 물가 위로 보이는 모든 것: 하늘, 불꽃, 도시 */
vec3 above(vec2 uv, float asp) {
  vec3 c = mix(vec3(0.085, 0.078, 0.175), vec3(0.012, 0.022, 0.075), smoothstep(HZ, 0.85, uv.y));
  c += flash * 0.10 * (1.0 - 0.5 * uv.y);
  vec2 q = vec2(uv.x * asp, uv.y);
  vec2 g = q * 65.0;
  vec2 id = floor(g);
  float h = hash(id);
  if (h > 0.965) {
    vec2 pos = 0.2 + 0.6 * vec2(hash(id + 5.2), hash(id + 9.7));
    float tw = 0.6 + 0.4 * sin(time * (0.6 + 2.0 * hash(id + 2.1)) + h * 90.0);
    c += vec3(0.8, 0.85, 1.0) * smoothstep(0.12, 0.0, length(fract(g) - pos)) * tw * (h - 0.965) * 20.0 * smoothstep(HZ + 0.1, 0.6, uv.y);
  }
  c += texture(bloomTex, uv).rgb * 0.95 + texture(trailTex, uv).rgb;

  float y = uv.y - HZ;
  if (y > 0.19) return c;

  /* 언덕과 탑 */
  float tx = (uv.x - 0.80) * asp;
  float hill = 0.085 * exp(-tx * tx * 22.0) + 0.012 * noise(vec2(q.x * 9.0, 3.0));
  float tower = step(abs(tx), 0.0032) * step(y, 0.158);
  tower = max(tower, step(abs(tx), 0.012) * step(abs(y - 0.128), 0.008));
  if (y < hill || tower > 0.5) c = vec3(0.022, 0.026, 0.058) + flash * 0.045;
  c += vec3(1.0, 0.25, 0.25) * exp(-length(vec2(tx, y - 0.162)) * 420.0) * (0.6 + 0.4 * sin(time * 2.2));

  /* 건물과 창문 */
  for (int layer = 0; layer < 2; layer++) {
    float fl = float(layer);
    float cw = 0.043 + 0.014 * fl;
    float bx = q.x / cw + fl * 17.3;
    float b = floor(bx);
    float top = (0.018 + 0.085 * pow(hash(vec2(b, 4.0 + fl)), 2.0)) * (1.0 - 0.38 * fl);
    if (y < top && abs(fract(bx) - 0.5) < 0.47) {
      c = mix(vec3(0.040, 0.044, 0.090), vec3(0.016, 0.019, 0.042), fl) + flash * (0.075 - 0.03 * fl);
      vec2 wg = vec2(q.x / 0.0075, y / 0.0095);
      float lit = hash(floor(wg) + fl * 31.0);
      vec2 f = fract(wg);
      if (lit > 0.78 && y < top - 0.007 && f.x > 0.28 && f.x < 0.78 && f.y > 0.3 && f.y < 0.75)
        c = mix(vec3(1.0, 0.74, 0.40), vec3(0.62, 0.80, 1.0), step(0.95, lit)) * (0.45 + 0.35 * hash(floor(wg) + 2.0));
    }
  }

  /* 다리 */
  float deck = 0.0125;
  if (abs(y - deck) < 0.0032) c = vec3(0.030, 0.034, 0.070) + flash * 0.09;
  float lx = fract(q.x / 0.052) - 0.5;
  c += vec3(1.0, 0.78, 0.45) * exp(-length(vec2(lx * 0.052, y - deck - 0.0075)) * 520.0) * 0.95;
  float px = (fract(q.x / 0.26) - 0.5) * 0.26;
  if (abs(px) < 0.004 && y < deck) c = vec3(0.022, 0.025, 0.052);
  return c;
}

void main() {
  float asp = res.x / res.y;
  vec2 uv = gl_FragCoord.xy / res;
  vec3 col;
  if (uv.y >= HZ) {
    col = above(uv, asp);
  } else {
    float d = HZ - uv.y;
    float z = 1.0 / (d + 0.03);
    float n1 = noise(vec2(uv.x * asp * z * 2.6, z * 7.0 + time * 0.9)) - 0.5;
    float n2 = noise(vec2(uv.x * asp * z * 7.0 - time * 0.4, z * 17.0 - time * 1.3)) - 0.5;
    vec2 r = vec2(uv.x + (n1 * 0.022 + n2 * 0.012) * (0.25 + d * 3.5), HZ + d * 1.45 + (n1 * 0.05 + n2 * 0.03) * (0.12 + d * 2.0));
    r.y = max(r.y, HZ + 0.001);
    col = above(r, asp) * mix(0.72, 0.30, d / HZ) + vec3(0.006, 0.014, 0.034);
    /* 높이 터진 불꽃은 물 위에 길게 번진다 */
    vec3 spill = texture(bloomTex, vec2(r.x, min(HZ + d * 3.1, 0.99))).rgb
               + texture(bloomTex, vec2(r.x, min(HZ + d * 2.1, 0.99))).rgb * 0.7;
    col += spill * (2.4 + 7.0 * smoothstep(0.02, 0.36, n2)) * (1.0 - 0.45 * d / HZ);
    col += texture(trailTex, vec2(r.x, min(HZ + d * 3.0, 0.99))).rgb * 1.1 * smoothstep(-0.12, 0.3, n1);
    col += flash * 0.035 * smoothstep(0.1, 0.45, n2 + 0.2);
    col += vec3(0.25, 0.32, 0.50) * smoothstep(0.28, 0.45, n2) * 0.05;
  }
  col = col / (1.0 + max(max(col.r, max(col.g, col.b)) - 0.85, 0.0) * 0.55);
  col += (hash(gl_FragCoord.xy + fract(time) * 37.0) - 0.5) / 190.0;
  outColor = vec4(col, 1.0);
}`;

  let sceneProg, blurProg, fadeProg, points, trail, bloomA, bloomB;

  /* 글자를 점들로 바꾼다 */
  function glyphDots(text) {
    const c = document.createElement("canvas");
    const x = c.getContext("2d", { willReadFrequently: true });
    const font = '700 96px "Gowun Batang", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
    x.font = font;
    c.width = Math.ceil(x.measureText(text).width) + 24;
    c.height = 128;
    x.font = font;
    x.textBaseline = "middle";
    x.fillStyle = "#fff";
    x.fillText(text, 12, 66);
    const data = x.getImageData(0, 0, c.width, c.height).data;
    let step = 4, dots;
    do {
      dots = [];
      for (let y = 0; y < c.height; y += step)
        for (let px = 0; px < c.width; px += step)
          if (data[(y * c.width + px) * 4 + 3] > 140) dots.push([px - c.width / 2, c.height / 2 - y]);
      step++;
    } while (dots.length > 1100);
    return { dots, width: c.width, height: c.height };
  }

  const fw = (MUNG.scenes.fireworks = {
    label: "강변 하늘의 불꽃놀이",
    hint: "하늘을 눌러 불꽃을 쏘세요. 오래 누르면 더 크게 터져요.",
    t: 0,
    asp: 1.6,
    rockets: [],
    parts: [],
    queue: [],
    auto: true,
    nextAuto: 1.3,
    hold: null,
    flashRGB: [0, 0, 0],
    bursts: 0,

    init() {
      sceneProg = MUNG.program(MUNG.frag(SCENE));
      blurProg = MUNG.program(MUNG.frag(BLUR));
      fadeProg = MUNG.program(MUNG.frag("uniform float sub; void main() { outColor = vec4(sub); }"));
      points = MUNG.points(MAX + 400);
    },

    resize(w, h) {
      this.asp = w / h;
      [trail, bloomA, bloomB].forEach(t => t && t.free());
      trail = MUNG.target(w, h);
      bloomA = MUNG.target(Math.max(2, w >> 2), Math.max(2, h >> 2));
      bloomB = MUNG.target(Math.max(2, w >> 2), Math.max(2, h >> 2));
    },

    enter() {
      this.nextAuto = this.t + 1.3;
      if (document.fonts) document.fonts.load('700 96px "Gowun Batang"', "멍").catch(() => {});
    },

    setAuto(on) {
      this.auto = on;
      this.nextAuto = this.t + 0.3;
    },

    /* u, v: 터질 자리 (0~1) */
    launch(u, v, opts = {}) {
      const tx = clamp(u, 0.04, 0.96) * this.asp;
      const ty = clamp(v, HZ + 0.18, 0.93);
      const dur = opts.dur || 0.72 + (ty - HZ) * 0.7 + rand(-0.06, 0.08);
      const color = opts.color || choose(COLORS);
      this.rockets.push({
        x0: tx + rand(-0.09, 0.09), y0: HZ + 0.012, x: 0, y: 0, tx, ty, age: 0, dur,
        size: opts.size || rand(0.85, 1.15), type: opts.type || choose(TYPES), color, text: opts.text
      });
      MUNG.audio.launch(u * 2 - 1, dur);
    },

    random() {
      const narrow = this.asp < 0.8;
      this.launch(rand(narrow ? 0.2 : 0.14, narrow ? 0.8 : 0.86), rand(0.56, 0.86));
    },

    write(text) {
      const word = String(text || "").trim().slice(0, 10);
      if (!word) return false;
      this.launch(0.5, 0.68, { text: word, color: choose(COLORS), dur: 1.05 });
      this.nextAuto = this.t + 5.5;
      return true;
    },

    finale() {
      for (let i = 0; i < 20; i++) this.queue.push({ at: this.t + i * 0.14 + rand(0, 0.1) + (i > 14 ? 0.5 : 0) });
      this.nextAuto = this.t + 6;
    },

    add(o) {
      if (this.parts.length >= MAX) return;
      this.parts.push(o);
    },
    spark(x, y, vx, vy, life, color, size, extra) {
      const p = { x, y, vx, vy, age: 0, life, color, size, drag: 1.7, g: 0.1, seed: rand(0, 100), twinkle: false, crackle: false, glyph: false };
      if (extra) Object.assign(p, extra);
      this.add(p);
    },

    explode(r) {
      const { tx: x, ty: y, type, color, size } = r;
      this.bursts++;
      const lit = r.text ? 0.45 : 0.6 * size;
      for (let i = 0; i < 3; i++) this.flashRGB[i] = Math.min(1.3, this.flashRGB[i] + color[i] * lit);
      const pan = (x / this.asp) * 2 - 1;
      MUNG.audio.boom(pan, size);

      if (r.text) {
        const { dots, width, height } = glyphDots(r.text);
        const scale = Math.min(0.2 / height * 1.15, (this.asp * 0.9) / width);
        for (const [dx, dy] of dots) {
          this.spark(x, y, 0, 0, rand(3.3, 3.9), color, 0.95, {
            glyph: true, cx: x, cy: y,
            gx: x + dx * scale + rand(-0.0022, 0.0022), gy: y + dy * scale + rand(-0.0022, 0.0022)
          });
        }
        MUNG.audio.sparkle(pan);
        return;
      }

      const speed = (type === "willow" ? 0.46 : 0.62) * Math.pow(size, 0.8);
      const sphere = (count, v, col, extra) => {
        for (let i = 0; i < count; i++) {
          const z = rand(-1, 1), a = rand(0, Math.PI * 2), s = Math.sqrt(1 - z * z);
          const k = v * rand(0.93, 1.05);
          this.spark(x, y, Math.cos(a) * s * k, Math.sin(a) * s * k, rand(1.3, 1.8), col, 0.95 + z * 0.3, extra);
        }
      };
      const n = Math.round(190 * size);

      if (type === "peony") sphere(n, speed, color, { drag: 2.1, g: 0.09, twinkle: Math.random() < 0.4 });
      else if (type === "chrys") {
        sphere(n, speed, color, { drag: 1.8, g: 0.1, life: 2.1, tail: true });
        sphere(40, speed * 0.35, [1, 0.95, 0.8], { drag: 2.0, life: 1.0 });
      } else if (type === "willow") {
        sphere(Math.round(n * 0.85), speed, GOLD, { drag: 1.35, g: 0.17, life: 3.3, tail: true, twinkle: true });
      } else if (type === "double") {
        const other = choose(COLORS);
        sphere(n, speed, color, { drag: 2.0, g: 0.09 });
        sphere(Math.round(n * 0.5), speed * 0.52, other, { drag: 2.0, g: 0.09 });
      } else if (type === "crackle") {
        sphere(Math.round(n * 0.55), speed, color, { drag: 2.2, g: 0.09, life: 1.0, crackle: true });
      } else if (type === "ring") {
        const tilt = rand(0.28, 0.62), turn = rand(-0.7, 0.7), other = choose(COLORS);
        for (let i = 0; i < 90; i++) {
          const a = (i / 90) * Math.PI * 2;
          const ex = Math.cos(a) * speed, ey = Math.sin(a) * speed * tilt;
          this.spark(x, y, ex * Math.cos(turn) - ey * Math.sin(turn), ex * Math.sin(turn) + ey * Math.cos(turn), rand(1.5, 1.8), color, 1.15, { drag: 1.9, g: 0.07 });
        }
        sphere(46, speed * 0.34, other, { drag: 2.2, g: 0.07 });
      } else {
        const turn = rand(-0.25, 0.25);
        for (let i = 0; i < 120; i++) {
          const a = (i / 120) * Math.PI * 2;
          const hx = (16 * Math.pow(Math.sin(a), 3)) / 16;
          const hy = (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 16;
          const vx = (hx * Math.cos(turn) - hy * Math.sin(turn)) * speed * 0.82;
          const vy = (hx * Math.sin(turn) + hy * Math.cos(turn)) * speed * 0.82;
          this.spark(x, y, vx, vy, rand(1.6, 1.9), [1.0, 0.36, 0.56], 1.15, { drag: 1.9, g: 0.05 });
        }
      }
    },

    down(u, v) { this.hold = { u, v, at: this.t }; },
    move(u, v) { if (this.hold) { this.hold.u = u; this.hold.v = v; } },
    up() {
      const h = this.hold;
      if (!h) return;
      this.hold = null;
      const charge = Math.min(this.t - h.at, 1.3);
      this.launch(h.u, h.v, { size: 0.95 + charge * 0.55 });
    },
    act(name) { if (name === "finale") this.finale(); },
    primary() { this.random(); },

    update(dt) {
      this.t += dt;
      if (this.auto && this.t >= this.nextAuto) {
        this.random();
        this.nextAuto = this.t + rand(1.1, 2.7);
      }
      this.queue = this.queue.filter(q => {
        if (this.t < q.at) return true;
        this.random();
        return false;
      });

      const flying = [];
      for (const r of this.rockets) {
        r.age += dt;
        const k = Math.min(r.age / r.dur, 1);
        const e = 1 - (1 - k) * (1 - k);
        r.x = r.x0 + (r.tx - r.x0) * e + Math.sin(r.age * 19) * 0.0022 * (1 - k);
        r.y = r.y0 + (r.ty - r.y0) * e;
        for (let i = 0; i < 2; i++)
          this.spark(r.x + rand(-0.002, 0.002), r.y - rand(0, 0.012), rand(-0.02, 0.02), rand(-0.07, 0.01), rand(0.18, 0.45), [1.0, 0.72, 0.38], 0.55, { g: 0.12, drag: 1 });
        if (k >= 1) this.explode(r);
        else flying.push(r);
      }
      this.rockets = flying;

      const born = [];
      let alive = 0;
      const parts = this.parts;
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        p.age += dt;
        if (p.age >= p.life) {
          if (p.crackle) born.push(p);
          continue;
        }
        if (p.glyph) {
          const k = Math.min(p.age / 0.7, 1);
          const e = 1 - Math.pow(1 - k, 3);
          const sag = p.age > 2.3 ? (p.age - 2.3) * (p.age - 2.3) * 0.028 : 0;
          p.x = p.cx + (p.gx - p.cx) * e;
          p.y = p.cy + (p.gy - p.cy) * e - sag;
        } else {
          const drag = Math.exp(-p.drag * dt);
          p.vx *= drag;
          p.vy = p.vy * drag - p.g * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
        }
        parts[alive++] = p;
      }
      parts.length = alive;

      for (const p of born) {
        for (let i = 0; i < 3; i++)
          this.spark(p.x, p.y, rand(-0.13, 0.13), rand(-0.13, 0.13), rand(0.12, 0.34), [1, 0.96, 0.84], 0.9, { drag: 3, twinkle: true });
      }
      if (born.length > 20) MUNG.audio.sparkle((born[0].x / this.asp) * 2 - 1);

      const fade = Math.exp(-dt * 4.2);
      for (let i = 0; i < 3; i++) this.flashRGB[i] *= fade;
      this.lastDt = dt;
    },

    render() {
      const gl = MUNG.gl;
      const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
      const dt = this.lastDt || 0.016;

      /* 1) 잔상: 이전 화면을 조금 어둡게 */
      MUNG.bind(trail);
      gl.enable(gl.BLEND);
      const keep = Math.exp(-dt * 9.5);
      gl.blendColor(keep, keep, keep, keep);
      fadeProg.use();
      if (MUNG.float) {
        gl.blendFunc(gl.ZERO, gl.CONSTANT_COLOR);
        fadeProg.set("sub", 0);
      } else {
        gl.blendEquation(gl.FUNC_REVERSE_SUBTRACT);
        gl.blendFunc(gl.ONE, gl.CONSTANT_COLOR);
        fadeProg.set("sub", 1 / 255);
      }
      MUNG.quad();
      gl.blendEquation(gl.FUNC_ADD);
      gl.disable(gl.BLEND);

      /* 2) 입자 */
      points.clear();
      const unit = Math.max(4.2, h * 0.0105);
      const asp = this.asp;
      for (const p of this.parts) {
        const k = p.age / p.life;
        let a = k < 0.62 ? 1 : 1 - (k - 0.62) / 0.38;
        if (p.twinkle && k > 0.42) a *= Math.sin(this.t * 42 + p.seed * 7) > -0.1 ? 1 : 0.18;
        if (p.glyph && p.age > 0.75) a *= 0.72 + 0.28 * Math.sin(this.t * 17 + p.seed);
        const hot = Math.max(0, 1 - p.age / 0.16);
        const bright = p.tail ? 0.8 : 0.95;
        const c = p.color;
        points.add(
          p.x / asp, p.y, unit * p.size * (p.glyph ? 1.0 : 1.08 - k * 0.35),
          c[0] + (1 - c[0]) * hot, c[1] + (1 - c[1]) * hot, c[2] + (1 - c[2]) * hot,
          a * bright * (p.glyph ? 0.55 : 1)
        );
      }
      for (const r of this.rockets) points.add(r.x / asp, r.y, unit * 1.3, 1, 0.9, 0.66, 1);
      if (this.hold) {
        const charge = Math.min((this.t - this.hold.at) / 1.3, 1);
        const ring = 0.012 + charge * 0.045;
        for (let i = 0; i < 18; i++) {
          const a = (i / 18) * Math.PI * 2 + this.t * 3;
          points.add(this.hold.u + (Math.cos(a) * ring) / asp, this.hold.v + Math.sin(a) * ring, unit, 1, 0.82, 0.45, 0.25 + charge * 0.6);
        }
      }
      points.draw();

      /* 3) 빛 번짐 */
      const step = (from, to, dx, dy) => {
        MUNG.bind(to);
        MUNG.sampler(0, from.tex);
        blurProg.use().int("tex", 0).set("res", to.w, to.h).set("dir", dx, dy);
        MUNG.quad();
      };
      step(trail, bloomA, 1.4 / bloomA.w, 1.4 / bloomA.h);
      step(bloomA, bloomB, 2.1 / bloomA.w, 0);
      step(bloomB, bloomA, 0, 2.1 / bloomA.h);

      /* 4) 합성 */
      MUNG.bind(null);
      MUNG.sampler(0, trail.tex);
      MUNG.sampler(1, bloomA.tex);
      sceneProg.use().int("trailTex", 0).int("bloomTex", 1).set("res", w, h).set("time", this.t)
        .set("flash", ...this.flashRGB);
      MUNG.quad();
      MUNG.sampler(0, null);
      MUNG.sampler(1, null);
    }
  });
})();
