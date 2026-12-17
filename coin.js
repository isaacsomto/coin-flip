// ─────────────────────────────────────────────────────────────
// A real coin: photographs of a Morgan silver dollar (heads.jpg, tails.jpg; US Mint, public domain, from Wikimedia
// Commons) on a solid disc with a reeded edge, lit in a small WebGL2 shader. The light moves over the metal as it turns.
// window.Coin: ready, show(side), toss(side, {onFlick, onTurn, onHit, onLand})
// ─────────────────────────────────────────────────────────────
(() => {
  const cv = document.querySelector(".coin"), root = document.documentElement;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const N = 1024, PI = Math.PI;

  // ═════════ Drawing it ═════════
  const gl = cv.getContext("webgl2", { alpha: true, antialias: true, premultipliedAlpha: true });
  const VS = `#version 300 es
  layout(location=0) in vec3 p; layout(location=1) in float k;
  uniform mat3 M; uniform vec3 off; uniform vec4 view; uniform vec2 c; uniform float D;
  out vec3 o; out vec3 w; flat out float kind;
  void main(){ o=p; kind=k; w=M*p+off; float q=(D-w.z)/D;
    vec2 s=(c+vec2(w.x,-w.y)*view.z/q)/view.xy*2.-1.; gl_Position=vec4(s.x*q,-s.y*q,-w.z*.08*q,q); }`;
  const FS = `#version 300 es
  precision highp float; in vec3 o; in vec3 w; flat in float kind; out vec4 col;
  uniform mat3 M; uniform sampler2D H,T; uniform vec3 A,B; uniform float D;
  vec3 env(vec3 r){
    vec3 c=mix(vec3(.13,.13,.15),vec3(1.04,1.05,1.07),smoothstep(-.62,.6,r.y+r.z*.16));
    vec3 wall=mix(A,B,smoothstep(-.18,.18,r.x));
    c=mix(c,wall*(.5+.5*smoothstep(-.8,.6,r.y)),smoothstep(.06,.55,abs(r.x))*.8);
    c+=1.1*smoothstep(.86,.97,dot(r,normalize(vec3(-.42,.62,.66))));
    c+=.5*smoothstep(.9,.98,dot(r,normalize(vec3(.6,.3,.74))));
    return c; }
  void main(){
    vec3 V=normalize(vec3(0,0,D)-w), rd=vec3(o.xy/max(length(o.xy),1e-4),0);
    if(kind>1.5){                                     // the reeded edge
      float a=atan(o.y,o.x)*150.; vec3 n=normalize(M*normalize(vec3(rd.xy+vec2(-rd.y,rd.x)*cos(a)*.75,0.)));
      vec3 c=env(reflect(-V,n))*vec3(.97,.965,.94)*mix(.26,1.1,smoothstep(.1,.62,.42+.16*sin(a)));
      c=c/(1.+.16*c); col=vec4(pow(max(c,0.),vec3(.88)),1); return; }
    // a photographed face keeps its own light and shade; a sheen wheels over it as it tilts
    float f=kind<.5?1.:-1.; vec2 uv=vec2(o.x,-o.y*f)*.5+.5; vec3 p=(kind<.5?texture(H,uv):texture(T,uv)).rgb;
    vec3 g=normalize(M*rd), hv=normalize(normalize(vec3(-.5,.62,.6))+V); float d=dot(g,hv);
    float sheen=pow(max(0.,1.-d*d),14.)*smoothstep(.0,.35,length(o.xy));
    vec3 c=p*(.27+.7*min(env(reflect(-V,normalize(M*vec3(0,0,f)))),vec3(1.15)))+p*dot(p,vec3(.3,.59,.11))*sheen*.34;
    c=min(mix(c,1.-exp(-c*2.2),smoothstep(.7,1.2,c)),1.);
    col=vec4(c,1); }`;
  let prog, U = {}, count = 0;
  const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16) / 255);
  function setup() {
    const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(x)); return x; };
    prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog); gl.useProgram(prog);
    for (const n of ["M", "off", "view", "c", "D", "H", "T", "A", "B"]) U[n] = gl.getUniformLocation(prog, n);
    const v = [], z = .088, seg = 180;
    for (let i = 0; i < seg; i++) {
      const a = i / seg * 2 * PI, b = (i + 1) / seg * 2 * PI, ax = Math.cos(a), ay = Math.sin(a), bx = Math.cos(b), by = Math.sin(b);
      v.push(0, 0, z, 0, ax, ay, z, 0, bx, by, z, 0, 0, 0, -z, 1, ax, ay, -z, 1, bx, by, -z, 1);
      v.push(ax, ay, z, 2, ax, ay, -z, 2, bx, by, z, 2, bx, by, z, 2, ax, ay, -z, 2, bx, by, -z, 2);
    }
    count = v.length / 4;
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 16, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 16, 12);
    const css = getComputedStyle(root);
    gl.uniform1i(U.H, 0); gl.uniform1i(U.T, 1); gl.uniform1f(U.D, D); gl.enable(gl.DEPTH_TEST);
    gl.uniform3fv(U.A, hex(css.getPropertyValue("--heads").trim())); gl.uniform3fv(U.B, hex(css.getPropertyValue("--tails").trim()));
  }

  // Each photograph is face on, on a plain background: find the coin and crop to its edge
  const load = (u) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = u; });
  const shots = Promise.all(["heads", "tails"].map((f) => load(`${f}.jpg`)));
  async function faces() {
    const cut = (await shots).map((img) => {
      const q = 400, t = document.createElement("canvas"); t.width = t.height = q; const c = t.getContext("2d", { willReadFrequently: true });
      c.fillStyle = "#fff"; c.fillRect(0, 0, q, q); c.drawImage(img, 0, 0, q, q);
      const d = c.getImageData(0, 0, q, q).data, off = (x, y) => { const i = (y * q + x) * 4; return Math.abs(d[i] - d[0]) + Math.abs(d[i + 1] - d[1]) + Math.abs(d[i + 2] - d[2]) > 60; };
      let x0 = q, x1 = 0, y0 = q, y1 = 0; for (let y = 0; y < q; y++) for (let x = 0; x < q; x++) if (off(x, y)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1); }
      const o = document.createElement("canvas"); o.width = o.height = N; const g = o.getContext("2d"), in_ = .004, w = img.naturalWidth / q, h = img.naturalHeight / q;
      g.fillStyle = "#b9b9b6"; g.fillRect(0, 0, N, N); g.imageSmoothingQuality = "high";
      const sw = (x1 - x0) * w, sh = (y1 - y0) * h; g.drawImage(img, x0 * w + sw * in_, y0 * h + sh * in_, sw * (1 - 2 * in_), sh * (1 - 2 * in_), 0, 0, N, N);
      return o;
    });
    const an = gl.getExtension("EXT_texture_filter_anisotropic");
    cut.forEach((f, i) => {
      gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, f); gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      if (an) gl.texParameteri(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    });
  }

  // ═════════ Where it is ═════════
  const D = 3.6;                                      // the eye, in coin radii above the table
  let W = 0, Hh = 0, R = 0, cx = 0, cy = 0, lift = 2;
  function measure() {
    W = innerWidth; Hh = innerHeight;
    const up = W <= Hh, dpr = Math.min(2, devicePixelRatio || 1);
    R = up ? Math.min(W * .29, Hh * .155) : Math.min(W * .155, Hh * .25);
    cx = W / 2; cy = Hh * (up ? .46 : .455);
    const s = Math.max(1.25, Math.min(2, .44 * Math.min(W, Hh) / R)); lift = D * (1 - 1 / s);
    // the canvas is only as big as the coin gets at the top of its toss: far fewer pixels to move each frame than a full screen
    const near = D - lift * .9, Q = Math.ceil(2.12 * R * D / Math.sqrt(near * near - 1) + .46 * R * D / near); cv.width = cv.height = Math.round(Q * dpr);
    Object.assign(cv.style, { width: Q + "px", height: Q + "px", left: cx - Q / 2 + "px", top: cy - Q / 2 + "px" });
    root.style.setProperty("--cx", cx + "px"); root.style.setProperty("--cy", cy + "px"); root.style.setProperty("--r", R + "px");
    if (prog) { gl.viewport(0, 0, cv.width, cv.height); gl.uniform4f(U.view, Q, Q, R, 0); gl.uniform2f(U.c, Q / 2, Q / 2); }
    wake();
  }
  // th: turned over about the horizontal axis (0 heads up, π tails up) · roll: turned on the table · tx, ty: the lean
  const s = { th: 0, vth: 0, to: 0, roll: 0, vroll: 0, toRoll: 0, tx: 0, ty: 0, px: 0, py: 0, z: 0, x: 0, y: 0, axis: 0 };
  let dip = 0, dipTo = 0;                               // pressed, it gives a little
  let toss = null, raf = 0, last = 0;
  const mul = (a, b) => { const o = []; for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) o[c * 3 + r] = a[r] * b[c * 3] + a[3 + r] * b[c * 3 + 1] + a[6 + r] * b[c * 3 + 2]; return o; };
  const rx = (a) => [1, 0, 0, 0, Math.cos(a), Math.sin(a), 0, -Math.sin(a), Math.cos(a)], ry = (a) => [Math.cos(a), 0, -Math.sin(a), 0, 1, 0, Math.sin(a), 0, Math.cos(a)], rz = (a) => [Math.cos(a), Math.sin(a), 0, -Math.sin(a), Math.cos(a), 0, 0, 0, 1];
  function draw() {
    if (!prog) return;
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix3fv(U.M, false, mul(mul(rx(s.tx), ry(s.ty)), mul(rz(s.roll + s.axis), mul(rx(s.th), rz(-s.axis)))));
    gl.uniform3f(U.off, s.x, s.y, s.z); gl.drawArrays(gl.TRIANGLES, 0, count);
  }
  const wake = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  const spring = (k, v, to, dt, f, z) => { s[v] += (-f * f * (s[k] - to) - 2 * z * f * s[v]) * dt; s[k] += s[v] * dt; };

  // Every toss is its own throw. What stays the same: it leaves quickly, hangs, slows through its last turn and lands flat and soft.
  // What's drawn afresh each time (none of it touches the result, which is decided before the coin leaves):
  const SETTLE = .9, STEPS = 240, rnd = (a, b) => a + Math.random() * (b - a), sign = () => (Math.random() < .5 ? -1 : 1);
  const smooth = (x) => (x = Math.min(1, Math.max(0, x)), x * x * (3 - 2 * x)), bump = (u, p) => Math.sin(PI * u ** p) ** 2;
  function thrown(k) {                                  // k: how many half turns it makes
    const fade = rnd(.6, 1), spun = new Float32Array(STEPS + 1); let sum = 0;
    for (let i = 1; i <= STEPS; i++) { const u = (i - .5) / STEPS; spun[i] = sum += smooth(u / .2) * (1 - u) ** fade; }
    const lean = rnd(.2, .48), to = rnd(0, 2 * PI);
    return {
      fly: 2.35 + k * .15 + rnd(-.12, .18),             // seconds in the air: more turns, longer up
      height: rnd(.74, 1), peak: rnd(.66, .84),         // how high, and how early it gets there
      axis: sign() * rnd(.1, 1.25), swing: rnd(.6, 1),  // the line it spins about: end over end, on the diagonal, nearly side on
      tx: lean * Math.sin(to), ty: lean * Math.cos(to), // which way it leans while it's up
      x: rnd(-.2, .2), y: rnd(-.1, .12),                // a little drift
      wheel: Math.random() < .35 ? sign() * 2 * PI : 0, // some also turn round like a wheel
      rest: rnd(-.45, .45),                             // the angle it's lying at when it stops
      wob: rnd(.02, .075), wobWay: sign(),              // how much it rocks as it settles
      spun: (u) => { const x = u * STEPS, i = Math.min(STEPS - 1, Math.floor(x)); return (spun[i] + (spun[i + 1] - spun[i]) * (x - i)) / sum; },
    };
  }
  function flight(now) {
    const T = toss.how, t = (now - toss.t0) / 1000, u = Math.min(1, t / T.fly);
    if (!toss.flicked) { toss.flicked = true; toss.cb.onFlick?.(); }
    const ease = Math.max(0, 1 - u * 6), mid = Math.sin(u * PI) ** 2, high = bump(u, T.peak);   // ease: the lean it had towards the cursor melts away
    s.th = toss.th0 + (toss.th1 - toss.th0) * T.spun(u);
    s.axis = T.axis * bump(u, T.swing);                                        // it starts and ends square, so the faces land the right way up
    s.z = lift * .9 * T.height * high + Math.abs(Math.sin(s.th)) * Math.min(1, u * 8) * .9 * (1 - high) + toss.dip0 * ease;   // low down, a coin on its edge needs room under it
    s.x = T.x * mid; s.y = T.y * mid; s.roll = toss.roll0 + (T.rest + T.wheel - toss.roll0) * smooth(u);
    s.tx = toss.tx0 * ease + T.tx * mid; s.ty = toss.ty0 * ease + T.ty * mid;
    const passed = Math.floor(Math.abs(s.th - toss.th0) / PI + .5);            // each time it goes past edge on
    if (passed > toss.passed) { toss.passed = passed; const e = .02; toss.cb.onTurn?.(Math.abs(toss.th1 - toss.th0) / PI * (T.spun(Math.min(1, u + e)) - T.spun(Math.max(0, u - e))) / (2 * e * T.fly)); }
    if (u > .97 && !toss.landed) { toss.landed = true; toss.cb.onHit?.(.6); toss.cb.onLand?.(); }
    if (u === 1) {                                                             // it rocks round its rim for a moment as its weight goes down
      const q = t - T.fly, a = T.wob * Math.min(1, q / .07) * Math.exp(-q * 6), p = q * 17 * T.wobWay;
      s.th = s.to = toss.th1; s.roll = s.toRoll = T.rest; s.axis = s.x = s.y = 0; s.z = Math.sin(a) * .6; s.tx = a * Math.sin(p); s.ty = a * Math.cos(p);
      if (q > SETTLE) { toss = null; s.vth = s.vroll = 0; }
    }
    return true;
  }
  function frame(now) {
    const dt = Math.min(.032, (now - last) / 1000); last = now; raf = 0;
    let busy = false;
    if (toss) busy = flight(now);
    else {
      for (let i = 0; i < 4; i++) { spring("th", "vth", s.to, dt / 4, 13, .82); spring("roll", "vroll", s.toRoll, dt / 4, 13, .9); }
      const k = 1 - Math.exp(-dt * 8); s.tx += (s.py - s.tx) * k; s.ty += (s.px - s.ty) * k;
      dip += (dipTo - dip) * (1 - Math.exp(-dt * 26)); s.z = Math.abs(Math.sin(s.th)) + dip;                          // turning over on the table, it rises onto its edge
      busy = Math.abs(dip - dipTo) + Math.abs(s.vth) + Math.abs(s.th - s.to) + Math.abs(s.roll - s.toRoll) + Math.abs(s.tx - s.py) + Math.abs(s.ty - s.px) > .002;
    }
    draw(); if (busy) wake();
  }
  // the coin leans a little towards the cursor, so the light moves over it
  if (!reduce && matchMedia("(hover: hover)").matches) addEventListener("pointermove", (e) => {
    s.px = Math.max(-1, Math.min(1, (e.clientX - cx) / (W / 2))) * .26; s.py = Math.max(-1, Math.min(1, (e.clientY - cy) / (Hh / 2))) * .26; if (!toss) wake();
  });

  const up = (side, n) => ((n % 2 + 2) % 2 === 0) === (side === "heads");                       // is this side up after n half turns?
  window.Coin = {
    ready: null,
    press(on) { if (toss) return; dipTo = on && !reduce ? -.3 : 0; wake(); },
    show(side) { if (toss) return; s.toRoll = 0; let n = Math.round(s.to / PI); if (!up(side, n)) n += side === "heads" ? -1 : 1; s.to = n * PI; if (reduce) { s.th = s.to; s.roll = 0; } wake(); },
    toss(side, cb) {
      const n0 = Math.round(s.to / PI);
      if (reduce) { this.show(side); setTimeout(() => { cb.onHit?.(1); cb.onLand?.(); }, 500); return; }
      const way = sign(); let k = 4 + Math.floor(Math.random() * 3); if (!up(side, n0 + way * k)) k++;   // two to three and a half turns, forwards or back
      let n = n0 + way * k;
      // the long spin is measured from a small number, so the angle never grows over a long session
      const base = 2 * PI * Math.round(n0 / 2); s.th -= base; n -= 2 * Math.round(n0 / 2);
      toss = { t0: performance.now(), th0: s.th, th1: n * PI, roll0: s.roll, tx0: s.tx, ty0: s.ty, dip0: dip, how: thrown(k), passed: 0, cb }; dip = dipTo = 0;
      wake();
    },
  };
  window.Coin.ready = (async () => {
    measure(); addEventListener("resize", measure);
    if (!gl) return;
    setup(); await faces(); measure();
    cv.addEventListener("webglcontextlost", (e) => { e.preventDefault(); prog = null; });
    cv.addEventListener("webglcontextrestored", async () => { setup(); await faces(); measure(); });
  })();
})();
