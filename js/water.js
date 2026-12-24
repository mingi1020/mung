"use strict";
/* 물멍: 달빛 호수. 물을 건드리면 파문, 하늘을 누르면 별똥별, 등불 띄우기 */
(() => {
  const { rand } = MUNG;
  const HZ = 0.56;      /* 수평선 높이 */
  const DEPTH = 0.22;   /* 원근 */
  const SPREAD = 1.5;
  const MOON_Y = 0.805;
  const RIPPLES = 24, LANTERNS = 8;

  const FRAG = `
uniform float moonX;
uniform vec4 rip[${RIPPLES}];     /* 물 좌표 x, z, 생긴 때, 세기 */
uniform vec4 lant[${LANTERNS}];   /* 화면 u, v, 크기, 불투명도 */
uniform vec4 shoot;               /* 화면 u, v, 생긴 때, 방향 */
const float HZ = ${HZ};

vec3 sky(vec2 uv, float asp) {
  vec3 c = mix(vec3(0.170, 0.305, 0.425), vec3(0.045, 0.100, 0.225), smoothstep(HZ, HZ + 0.22, uv.y));
  c = mix(c, vec3(0.016, 0.036, 0.108), smoothstep(HZ + 0.2, 1.0, uv.y));
  vec2 q = vec2(uv.x * asp, uv.y);

  vec2 g = q * 70.0;
  vec2 id = floor(g);
  float h = hash(id);
  if (h > 0.95) {
    vec2 pos = 0.2 + 0.6 * vec2(hash(id + 5.2), hash(id + 9.7));
    float tw = 0.6 + 0.4 * sin(time * (0.5 + 1.8 * hash(id + 2.1)) + h * 90.0);
    c += vec3(0.82, 0.88, 1.0) * smoothstep(0.13, 0.0, length(fract(g) - pos)) * tw * (h - 0.95) * 17.0
       * smoothstep(HZ + 0.08, HZ + 0.3, uv.y);
  }

  /* 달 */
  vec2 d = vec2((uv.x - moonX) * asp, uv.y - ${MOON_Y});
  float r = length(d);
  float R = 0.058 * min(1.0, asp * 1.25);
  c += vec3(0.92, 0.90, 0.80) * 0.20 * exp(-max(r - R, 0.0) * 26.0);
  c += vec3(0.50, 0.64, 0.90) * 0.13 * exp(-r * 4.2);
  if (r < R * 1.03) {
    vec2 m = d / R;
    float seas = smoothstep(0.42, 0.68, fbm(m * 1.7 + 4.0));
    float grain = fbm(m * 6.0 + 9.0);
    vec3 face = vec3(0.985, 0.955, 0.850) - seas * vec3(0.16, 0.15, 0.12) + (grain - 0.5) * 0.14;
    face *= 0.84 + 0.16 * sqrt(max(0.0, 1.0 - dot(m, m)));
    c = mix(c, face, smoothstep(R * 1.02, R * 0.975, r));
  }

  /* 옅은 구름 */
  float cl = fbm(vec2(q.x * 1.8 + time * 0.012, uv.y * 8.0));
  float band = smoothstep(HZ + 0.06, HZ + 0.18, uv.y) * smoothstep(1.0, 0.78, uv.y);
  c = mix(c, vec3(0.135, 0.205, 0.345) + vec3(0.35, 0.38, 0.4) * exp(-r * 7.0), smoothstep(0.52, 0.86, cl) * 0.5 * band);

  /* 별똥별 */
  if (shoot.z > 0.0) {
    float age = time - shoot.z;
    if (age < 0.9) {
      vec2 dir = normalize(vec2(shoot.w, -0.42));
      vec2 head = vec2(shoot.x * asp, shoot.y) + dir * age * 0.42;
      vec2 rel = q - head;
      float back = clamp(dot(rel, -dir), 0.0, 0.16);
      float dist = length(rel + dir * back);
      c += vec3(0.88, 0.94, 1.0) * exp(-dist * 640.0) * (1.0 - back / 0.16) * (1.0 - age / 0.9) * 1.3;
    }
  }

  /* 먼 산, 가까운 산, 물가 숲 */
  if (uv.y < HZ + 0.19) {
    float x = q.x;
    float far = HZ + 0.030 + 0.150 * pow(fbm(vec2(x * 1.7 + 2.0, 1.0)), 1.5);
    c = mix(c, vec3(0.085, 0.170, 0.280) + vec3(0.04, 0.05, 0.06) * smoothstep(far - 0.035, far, uv.y), smoothstep(far + 0.0016, far - 0.0016, uv.y));
    float mid = HZ + 0.012 + 0.105 * pow(fbm(vec2(x * 2.5 + 9.0, 5.0)), 1.6);
    c = mix(c, vec3(0.046, 0.103, 0.184), smoothstep(mid + 0.0016, mid - 0.0016, uv.y));
    float tx = x * 85.0;
    float tip = max(0.0, 1.0 - abs(fract(tx) - 0.5) * 2.0) * (0.35 + 0.65 * hash(vec2(floor(tx), 7.0)));
    float shore = HZ + 0.006 + 0.022 * fbm(vec2(x * 5.0, 2.0)) + tip * 0.020 * smoothstep(0.35, 0.6, fbm(vec2(x * 3.0 + 4.0, 8.0)));
    c = mix(c, vec3(0.017, 0.048, 0.090), smoothstep(shore + 0.0012, shore - 0.0012, uv.y));

    /* 건너편 오두막의 불빛 */
    vec2 k = vec2((uv.x - 0.19) * asp, uv.y - HZ);
    float wall = step(abs(k.x), 0.017) * step(k.y, 0.020);
    float roof = step(abs(k.x), 0.023 * (1.0 - (k.y - 0.020) / 0.014)) * step(0.020, k.y) * step(k.y, 0.034);
    c = mix(c, vec3(0.020, 0.030, 0.052), max(wall, roof) * step(0.0, k.y));
    float win = step(abs(k.x + 0.005), 0.0045) * step(abs(k.y - 0.010), 0.0048);
    c = mix(c, vec3(1.0, 0.76, 0.38), win);
    c += vec3(1.0, 0.60, 0.24) * exp(-length(k - vec2(-0.005, 0.010)) * 85.0) * 0.32;
  }
  return c;
}

/* 등불 한 개. rgb와 덮는 정도 */
vec4 lantern(vec2 uv, vec4 L, float asp) {
  vec2 q = vec2((uv.x - L.x) * asp, uv.y - L.y) / L.z;
  if (abs(q.x) > 0.75 || q.y < -0.05 || q.y > 1.4) return vec4(0.0);
  float half_ = mix(0.40, 0.55, smoothstep(0.1, 1.25, q.y));
  float top = 1.30 - 0.14 * smoothstep(0.18, 0.55, abs(q.x));
  float body = smoothstep(0.035, -0.035, abs(q.x) - half_) * smoothstep(0.10, 0.17, q.y) * smoothstep(top + 0.035, top - 0.035, q.y);
  vec3 paper = mix(vec3(1.00, 0.66, 0.26), vec3(0.90, 0.31, 0.11), smoothstep(0.25, 1.3, q.y));
  paper += vec3(0.45, 0.40, 0.24) * exp(-length((q - vec2(0.0, 0.42)) * vec2(1.3, 1.0)) * 3.0);
  paper *= 0.82 + 0.2 * cos(q.x / half_ * 1.3);
  paper *= 1.0 - 0.16 * smoothstep(0.035, 0.0, abs(abs(q.x) - half_ * 0.5));
  float raft = smoothstep(0.03, -0.03, abs(q.x) - 0.60) * smoothstep(-0.03, 0.02, q.y) * smoothstep(0.17, 0.12, q.y);
  vec3 col = mix(paper, vec3(0.20, 0.09, 0.04) * (1.0 + 1.6 * smoothstep(0.06, 0.15, q.y)), raft);
  return vec4(col, max(body, raft) * L.w);
}

float waves(vec2 w) {
  return noise(w * vec2(2.2, 5.0) + vec2(time * 0.16, time * 0.34))
       + 0.45 * noise(w * vec2(5.5, 12.5) + vec2(-time * 0.40, time * 0.24))
       + 0.17 * noise(w * vec2(13.0, 30.0) + vec2(time * 0.68, -time * 0.50));
}

void main() {
  float asp = res.x / res.y;
  vec2 uv = gl_FragCoord.xy / res;
  vec3 col;

  if (uv.y >= HZ) {
    col = sky(uv, asp);
  } else {
    float below = HZ - uv.y;
    float z = ${DEPTH} / max(below, 0.0022);
    vec2 w = vec2((uv.x - 0.5) * asp * z * ${SPREAD}, z);
    float att = 1.0 / (1.0 + z * 0.22);

    float e = 0.018;
    float h0 = waves(w);
    vec2 grad = vec2(waves(w + vec2(e, 0.0)) - h0, waves(w + vec2(0.0, e)) - h0) / e * 0.55 * att;

    float crest = 0.0;
    for (int i = 0; i < ${RIPPLES}; i++) {
      vec4 rp = rip[i];
      float age = time - rp.z;
      if (rp.w <= 0.0 || age < 0.0 || age > 6.0) continue;
      vec2 dv = w - rp.xy;
      float dist = length(dv);
      float front = dist - age * 0.15 - 0.012;
      if (front > 0.07 || front < -0.32) continue;
      float env = exp(-front * front * (front > 0.0 ? 1400.0 : 95.0)) * exp(-age * 0.55) * rp.w / (1.0 + dist * 1.6);
      float s = sin(front * 118.0 + 1.4);
      grad += dv / max(dist, 0.001) * s * env * 13.0;
      crest += env * smoothstep(0.2, 1.0, s);
    }

    vec2 ruv = vec2(uv.x + grad.x * 0.0028, HZ + below + grad.y * 0.0048);
    ruv.y = max(ruv.y, HZ + 0.0015);
    float k = mix(0.36, 0.86, smoothstep(0.0, HZ, uv.y));
    col = sky(ruv, asp) * k + vec3(0.010, 0.042, 0.068) * (1.0 - k);
    col += vec3(0.42, 0.62, 0.74) * crest * 0.34;

    /* 달빛 윤슬 */
    float column = exp(-pow((uv.x - moonX) * asp / (0.022 + below * 0.20), 2.0));
    float g = noise(vec2(w.x * 30.0 + time * 0.35 + grad.x, w.y * 64.0 - time * 1.5)) *
              noise(vec2(w.x * 10.0 - time * 0.2, w.y * 23.0 + time * 0.9 + grad.y));
    float spark = smoothstep(0.40, 0.70, g);
    col += vec3(1.0, 0.93, 0.74) * column * spark * 0.85 / (1.0 + z * 0.02) * smoothstep(0.004, 0.03, below);

    /* 등불 그림자 */
    vec2 off = vec2(grad.x * 0.0022, grad.y * 0.0026);
    for (int i = 0; i < ${LANTERNS}; i++) {
      vec4 L = lant[i];
      if (L.w <= 0.0 || uv.y > L.y) continue;
      vec4 m = lantern(vec2(uv.x, 2.0 * L.y - uv.y) + off, L, asp);
      col = mix(col, m.rgb * 0.82, m.a * 0.6);
      vec2 q = vec2((uv.x - L.x) * asp + off.x * 2.0, uv.y - L.y) / L.z;
      float streak = exp(-q.x * q.x * 3.0) * exp(q.y * 0.45) * smoothstep(0.35, 0.75, noise(vec2(w.x * 22.0, w.y * 46.0 - time * 1.2)));
      col += vec3(1.0, 0.56, 0.18) * streak * 0.55 * L.w;
    }
  }

  /* 등불 본체와 빛 번짐 */
  for (int i = 0; i < ${LANTERNS}; i++) {
    vec4 L = lant[i];
    if (L.w <= 0.0) continue;
    vec2 q = vec2((uv.x - L.x) * asp, uv.y - L.y) / L.z;
    col += vec3(1.0, 0.52, 0.17) * exp(-length((q - vec2(0.0, 0.65)) * vec2(1.0, 0.85)) * 1.7) * 0.26 * L.w;
    vec4 m = lantern(uv, L, asp);
    col = mix(col, m.rgb, m.a);
  }

  /* 물안개 */
  float mist = exp(-pow((uv.y - HZ) * 34.0, 2.0)) * fbm(vec2(uv.x * asp * 3.0 - time * 0.03, uv.y * 26.0));
  col = mix(col, vec3(0.30, 0.45, 0.56), mist * 0.34);

  col *= 1.0 - 0.3 * smoothstep(0.4, 1.0, length((uv - 0.5) * vec2(1.0, 0.95)));
  col += (hash(gl_FragCoord.xy + fract(time) * 71.0) - 0.5) / 190.0;
  outColor = vec4(col, 1.0);
}`;

  const rip = new Float32Array(RIPPLES * 4), lant = new Float32Array(LANTERNS * 4);
  let prog, points;

  const water = (MUNG.scenes.water = {
    label: "달빛이 비치는 밤 호수",
    hint: "물을 톡 건드리거나 손으로 그어 보세요. 하늘을 누르면 별똥별이 떨어져요.",
    t: 0,
    asp: 1.6,
    moonX: 0.62,
    ripples: [],
    next: 0,
    touches: 0,
    lanterns: [],
    star: null,
    nextFish: 2,
    last: null,
    flies: Array.from({ length: 22 }, () => ({ u: Math.random(), v: rand(0.08, 0.6), a: rand(0, 6), s: rand(0.12, 0.45), side: Math.random() < 0.5 })),

    init() {
      prog = MUNG.program(MUNG.frag(FRAG));
      points = MUNG.points(40);
    },
    resize(w, h) {
      this.asp = w / h;
      this.moonX = this.asp < 0.8 ? 0.6 : 0.64;
    },

    /* 화면 좌표 -> 물 위 좌표 */
    toWorld(u, v) {
      const z = DEPTH / Math.max(HZ - v, 0.01);
      return [(u - 0.5) * this.asp * z * SPREAD, z];
    },
    toScreen(x, z) {
      return [0.5 + x / (z * SPREAD * this.asp), HZ - DEPTH / z];
    },

    ripple(x, z, amp) {
      this.ripples[this.next] = { x, z, born: this.t, amp };
      this.next = (this.next + 1) % RIPPLES;
    },
    touch(u, v, amp) {
      const [x, z] = this.toWorld(u, v);
      this.ripple(x, z, amp);
      this.touches++;
      this.last = [u, v];
      MUNG.audio.drip(u * 2 - 1, amp);
    },

    down(u, v) {
      if (v < HZ - 0.012) this.touch(u, v, 1);
      else if (v > HZ + 0.1) {
        this.star = [u, v, this.t + 0.001, u < 0.5 ? 1 : -1];
        MUNG.audio.shimmer(u * 2 - 1);
      }
    },
    move(u, v, du, dv, pressed) {
      if (!pressed || v >= HZ - 0.012 || !this.last) return;
      if (Math.hypot((u - this.last[0]) * this.asp, v - this.last[1]) > 0.05) this.touch(u, v, 0.55);
    },
    up() { this.last = null; },

    release() {
      const u = rand(0.3, 0.7), v = rand(0.14, 0.24);
      const [x, z] = this.toWorld(u, v);
      this.lanterns.push({ x, z, vx: rand(-0.012, 0.012), vz: rand(0.028, 0.048), age: 0, seed: rand(0, 9), wake: 0 });
      if (this.lanterns.length > LANTERNS) this.lanterns.shift();
      this.ripple(x, z, 0.7);
      MUNG.audio.chime(u * 2 - 1);
    },
    act(name) { if (name === "lantern") this.release(); },
    primary() { this.release(); },

    update(dt) {
      this.t += dt;
      if (this.star && this.t - this.star[2] > 0.9) this.star = null;
      this.nextFish -= dt;
      if (this.nextFish <= 0) {
        const [x, z] = this.toWorld(rand(0.1, 0.9), rand(0.08, 0.44));
        this.ripple(x, z, rand(0.3, 0.65));
        MUNG.audio.drip(rand(-0.6, 0.6), 0.35);
        this.nextFish = rand(2.6, 6.5);
      }
      for (const l of this.lanterns) {
        l.age += dt;
        l.z += l.vz * dt * (0.6 + l.z * 0.35);
        l.x += (l.vx + Math.sin(this.t * 0.4 + l.seed) * 0.008) * dt;
        l.wake -= dt;
        if (l.wake <= 0) {
          this.ripple(l.x, l.z, 0.2);
          l.wake = rand(1.8, 3.2);
        }
      }
      this.lanterns = this.lanterns.filter(l => l.age < 75 && l.z < 9);
    },

    render() {
      const gl = MUNG.gl;
      const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
      rip.fill(0);
      this.ripples.forEach((r, i) => rip.set([r.x, r.z, r.born, r.amp], i * 4));
      lant.fill(0);
      [...this.lanterns].sort((a, b) => b.z - a.z).forEach((l, i) => {
        const [u, v] = this.toScreen(l.x, l.z);
        const size = Math.min(0.068, 0.052 / l.z);
        const fade = Math.min(1, l.age / 0.8) * Math.min(1, (75 - l.age) / 8, (9 - l.z) / 3);
        lant.set([u, v + Math.sin(this.t * 1.3 + l.seed) * size * 0.04, size, Math.max(0, fade)], i * 4);
      });

      prog.use().set("res", w, h).set("time", this.t).set("moonX", this.moonX)
        .set("shoot", ...(this.star || [0, 0, 0, 1]))
        .vec4s("rip", rip).vec4s("lant", lant);
      MUNG.quad();

      /* 반딧불이 */
      points.clear();
      const size = Math.max(5, h * 0.012);
      for (const f of this.flies) {
        const blink = Math.pow(Math.max(0, Math.sin(this.t * f.s * 3 + f.a * 5)), 3);
        const x = (f.side ? 0.02 + f.u * 0.22 : 0.76 + f.u * 0.22) + Math.sin(this.t * f.s + f.a) * 0.025;
        const y = f.v * 0.8 + Math.sin(this.t * f.s * 1.7 + f.a * 2) * 0.02;
        points.add(x, y, size, 0.72, 1.0, 0.42, blink * 0.75);
      }
      points.draw();
    }
  });
})();
