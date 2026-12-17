/* Procedural WebGL hero for the Gemini LTD reconstruction.
 * Real-time 3D via a fullscreen fragment shader: a near-black sphere with an
 * embossed charcoal pattern, violet light from the left, warm orange light and
 * an emissive disc on the right. No external 3D library, no network assets.
 *
 * The brief's hero description is the source for this composition; the original
 * site's WebGL internals are not verified and are not reproduced.
 */
window.initHero3D = function initHero3D(canvas) {
  var gl = canvas.getContext("webgl", {
    antialias: true,
    alpha: false,
    powerPreference: "high-performance",
  });
  if (!gl) return false;

  var VERT = [
    "attribute vec2 a_pos;",
    "void main(){ gl_Position = vec4(a_pos, 0.0, 1.0); }",
  ].join("\n");

  var FRAG = [
    "precision highp float;",
    "uniform vec2 u_res;",
    "uniform float u_time;",
    "uniform vec2 u_ptr;",
    "uniform float u_motion;",
    "",
    "float hash(vec3 p){",
    "  p = fract(p * 0.3183099 + 0.1);",
    "  p *= 17.0;",
    "  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));",
    "}",
    "float noise(vec3 x){",
    "  vec3 i = floor(x); vec3 f = fract(x);",
    "  f = f * f * (3.0 - 2.0 * f);",
    "  return mix(",
    "    mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),",
    "    mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),",
    "    f.z);",
    "}",
    "float fbm(vec3 p){",
    "  float v = 0.0; float a = 0.5;",
    "  for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.02; a *= 0.5; }",
    "  return v;",
    "}",
    "",
    "void main(){",
    "  vec2 uv = (gl_FragCoord.xy - 0.5 * u_res) / u_res.y;",
    "  float aspect = u_res.x / u_res.y;",
    "  float t = u_time * u_motion;",
    "  vec3 col = vec3(0.0);",
    "",
    "  // Ambience: violet wisp left, warm glow right.",
    "  float lw = smoothstep(1.35, 0.0, length(uv - vec2(-1.05, 0.08)));",
    "  col += vec3(0.14, 0.05, 0.26) * lw * 0.85;",
    "  float rw = smoothstep(1.5, 0.0, length(uv - vec2(1.3, -0.02)));",
    "  col += vec3(0.42, 0.18, 0.04) * rw * 0.55;",
    "  col += vec3(0.006, 0.005, 0.009);",
    "",
    "  // Sphere.",
    "  vec3 ro = vec3(u_ptr.x * 0.18, -u_ptr.y * 0.12, 3.0);",
    "  vec3 rd = normalize(vec3(uv, -1.5));",
    "  float b = dot(ro, rd);",
    "  float c = dot(ro, ro) - 1.0;",
    "  float h = b * b - c;",
    "  if (h > 0.0) {",
    "    float tt = -b - sqrt(h);",
    "    vec3 p = ro + rd * tt;",
    "    vec3 n = normalize(p);",
    "    float ang = t * 0.12 + u_ptr.x * 0.25;",
    "    float ca = cos(ang); float sa = sin(ang);",
    "    vec3 q = vec3(ca * n.x - sa * n.y, sa * n.x + ca * n.y, n.z);",
    "    float pat = fbm(q * 2.6 + fbm(q * 1.7) * 0.9);",
    "    float bands = smoothstep(0.44, 0.56, fract(pat * 3.4 + q.z * 0.7 + t * 0.02));",
    "    float fine = smoothstep(0.4, 0.6, fract(pat * 9.0 + q.x * 0.5));",
    "    vec3 base = mix(vec3(0.012, 0.012, 0.016), vec3(0.06, 0.055, 0.07), bands);",
    "    base += vec3(0.02) * fine;",
    "    vec3 L1 = normalize(vec3(1.25, 0.35, 0.65));",
    "    vec3 L2 = normalize(vec3(-1.2, 0.2, 0.5));",
    "    float d1 = max(dot(n, L1), 0.0);",
    "    float d2 = max(dot(n, L2), 0.0);",
    "    col = base;",
    "    col += vec3(1.0, 0.46, 0.13) * pow(d1, 2.4) * 0.5;",
    "    col += vec3(0.34, 0.15, 0.62) * pow(d2, 1.7) * 0.4;",
    "    float fres = pow(1.0 - max(dot(n, -rd), 0.0), 2.6);",
    "    col += vec3(0.42, 0.18, 0.7) * fres * 0.45;",
    "    col += vec3(0.95, 0.42, 0.1) * fres * pow(max(n.x, 0.0), 2.0) * 0.5;",
    "  }",
    "",
    "  // Emissive orange disc, offset right.",
    "  vec2 dp = uv - vec2(0.42 * aspect + 0.04 * sin(t * 0.4), 0.05 + 0.02 * cos(t * 0.32));",
    "  float disc = smoothstep(0.17, 0.155, length(dp));",
    "  float halo = smoothstep(0.75, 0.0, length(dp));",
    "  col = mix(col, vec3(1.0, 0.56, 0.16), disc);",
    "  col += vec3(1.0, 0.45, 0.1) * halo * 0.22;",
    "",
    "  // Grain + vignette.",
    "  col += (hash(vec3(gl_FragCoord.xy, t + 1.0)) - 0.5) * 0.014;",
    "  float vig = smoothstep(1.9, 0.35, length(uv * vec2(0.8, 1.0)));",
    "  col *= mix(0.72, 1.0, vig);",
    "  gl_FragColor = vec4(col, 1.0);",
    "}",
  ].join("\n");

  function compile(type, source) {
    var sh = gl.createShader(type);
    gl.shaderSource(sh, source);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.error("hero3d shader error:", gl.getShaderInfoLog(sh));
      return null;
    }
    return sh;
  }

  var vs = compile(gl.VERTEX_SHADER, VERT);
  var fs = compile(gl.FRAGMENT_SHADER, FRAG);
  if (!vs || !fs) return false;
  var prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
  gl.useProgram(prog);

  var buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  var aPos = gl.getAttribLocation(prog, "a_pos");
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  var uRes = gl.getUniformLocation(prog, "u_res");
  var uTime = gl.getUniformLocation(prog, "u_time");
  var uPtr = gl.getUniformLocation(prog, "u_ptr");
  var uMotion = gl.getUniformLocation(prog, "u_motion");

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var pointer = { x: 0, y: 0 };
  var target = { x: 0, y: 0 };
  var visible = true;
  var raf = 0;
  var start = performance.now();

  function resize() {
    var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    var w = Math.max(1, Math.round(canvas.clientWidth * dpr));
    var h = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
  }

  function draw(now) {
    raf = 0;
    resize();
    var seconds = reduceMotion ? 0 : (now - start) / 1000;
    pointer.x += (target.x - pointer.x) * 0.06;
    pointer.y += (target.y - pointer.y) * 0.06;
    gl.uniform2f(uRes, canvas.width, canvas.height);
    gl.uniform1f(uTime, seconds);
    gl.uniform2f(uPtr, pointer.x, pointer.y);
    gl.uniform1f(uMotion, reduceMotion ? 0 : 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!reduceMotion && visible) raf = requestAnimationFrame(draw);
  }

  function kick() {
    if (!raf && visible) raf = requestAnimationFrame(draw);
  }

  window.addEventListener(
    "pointermove",
    function (e) {
      target.x = (e.clientX / window.innerWidth) * 2 - 1;
      target.y = (e.clientY / window.innerHeight) * 2 - 1;
    },
    { passive: true },
  );

  if ("ResizeObserver" in window) {
    new ResizeObserver(function () {
      if (reduceMotion) draw(0);
    }).observe(canvas);
  } else {
    window.addEventListener("resize", function () {
      if (reduceMotion) draw(0);
    });
  }

  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting;
      if (visible) kick();
      else if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    }).observe(canvas);
  }

  document.addEventListener("visibilitychange", function () {
    if (document.hidden && raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    } else {
      kick();
    }
  });

  if (reduceMotion) draw(0);
  else kick();
  return true;
};
