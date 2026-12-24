"use strict";
/* 공통: 숫자 도구와 WebGL 도우미 */
const MUNG = (window.MUNG = {
  scenes: {},
  calm: matchMedia("(prefers-reduced-motion: reduce)").matches,
  gl: null,
  float: false,
  frames: 0
});

MUNG.rand = (a, b) => a + Math.random() * (b - a);
MUNG.clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
MUNG.choose = list => list[Math.floor(Math.random() * list.length)];

/* 화면 전체를 덮는 삼각형 하나 */
MUNG.VERT = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

MUNG.frag = body => `#version 300 es
precision highp float;
out vec4 outColor;
uniform vec2 res;
uniform float time;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p;
    a *= 0.5;
  }
  return v;
}
${body}`;

MUNG.program = (frag, vert = MUNG.VERT) => {
  const gl = MUNG.gl;
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error("shader: " + gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error("link: " + gl.getProgramInfoLog(p));
  const locs = {};
  const loc = n => (n in locs ? locs[n] : (locs[n] = gl.getUniformLocation(p, n)));
  const api = {
    use() { gl.useProgram(p); return api; },
    set(name, ...v) { gl["uniform" + v.length + "f"](loc(name), ...v); return api; },
    int(name, v) { gl.uniform1i(loc(name), v); return api; },
    vec4s(name, data) { gl.uniform4fv(loc(name), data); return api; }
  };
  return api;
};

MUNG.quad = () => MUNG.gl.drawArrays(MUNG.gl.TRIANGLES, 0, 3);

MUNG.texture = (w, h, { float = false, source = null } = {}) => {
  const gl = MUNG.gl;
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  if (source) MUNG.upload(tex, source);
  else gl.texImage2D(gl.TEXTURE_2D, 0, float ? gl.RGBA16F : gl.RGBA8, w, h, 0, gl.RGBA, float ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
  return tex;
};

/* 2D 캔버스를 텍스처로. 아래가 v=0이 되도록 뒤집는다 */
MUNG.upload = (tex, source) => {
  const gl = MUNG.gl;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
};

/* 화면 밖 그리기 대상 */
MUNG.target = (w, h) => {
  const gl = MUNG.gl;
  const tex = MUNG.texture(w, h, { float: MUNG.float });
  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { tex, fbo, w, h, free() { gl.deleteTexture(tex); gl.deleteFramebuffer(fbo); } };
};

MUNG.bind = target => {
  const gl = MUNG.gl;
  gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.fbo : null);
  gl.viewport(0, 0, target ? target.w : gl.drawingBufferWidth, target ? target.h : gl.drawingBufferHeight);
};

MUNG.sampler = (unit, tex) => {
  const gl = MUNG.gl;
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.activeTexture(gl.TEXTURE0);
};

/* 빛나는 점 입자. 위치는 0~1 화면 좌표, 크기는 픽셀 */
MUNG.points = max => {
  const gl = MUNG.gl;
  const data = new Float32Array(max * 7);
  const vao = gl.createVertexArray();
  const buf = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
  [[0, 2, 0], [1, 1, 8], [2, 4, 12]].forEach(([i, n, off]) => {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, n, gl.FLOAT, false, 28, off);
  });
  gl.bindVertexArray(null);
  const prog = MUNG.program(
    `#version 300 es
    precision mediump float;
    in vec4 vCol;
    out vec4 outColor;
    void main() {
      vec2 d = gl_PointCoord * 2.0 - 1.0;
      float r = dot(d, d);
      if (r > 1.0) discard;
      outColor = vec4(vCol.rgb, vCol.a * (exp(-r * 4.5) + 0.6 * exp(-r * 24.0)));
    }`,
    `#version 300 es
    layout(location = 0) in vec2 pos;
    layout(location = 1) in float size;
    layout(location = 2) in vec4 col;
    out vec4 vCol;
    void main() {
      vCol = col;
      gl_Position = vec4(pos * 2.0 - 1.0, 0.0, 1.0);
      gl_PointSize = size;
    }`
  );
  let n = 0;
  return {
    clear() { n = 0; },
    add(x, y, size, r, g, b, a) {
      if (n >= max) return;
      let i = n++ * 7;
      data[i++] = x; data[i++] = y; data[i++] = size;
      data[i++] = r; data[i++] = g; data[i++] = b; data[i] = a;
    },
    draw() {
      if (!n) return;
      prog.use();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, n * 7);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.drawArrays(gl.POINTS, 0, n);
      gl.disable(gl.BLEND);
      gl.bindVertexArray(null);
    }
  };
};
