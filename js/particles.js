/* SDG light field: a WebGL particle system that morphs between shapes as the story scrolls.
   No dependencies. Exposes window.SDGField = { setShape(name), set(opts), ready }. */
(() => {
  const canvas = document.getElementById('field');
  if (!canvas) return;
  const gl = canvas.getContext('webgl', { antialias: false, alpha: true, premultipliedAlpha: false, powerPreference: 'high-performance' });
  if (!gl) { document.documentElement.classList.add('no-webgl'); return; }

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const small = matchMedia('(max-width: 760px)').matches;
  const coarse = matchMedia('(pointer: coarse)').matches;
  const N = small ? 4200 : 9800;
  // phones have dense screens but weaker GPUs: 1.5x is visually identical for soft points and far cheaper
  const DPR = Math.min(devicePixelRatio || 1, small || coarse ? 1.5 : 2);

  /* ---------- palette ---------- */
  const C = {
    blue: [0.255, 0.56, 0.87], sky: [0.55, 0.76, 0.96], gold: [0.83, 0.855, 0.886],
    teal: [0.61, 0.80, 0.96], ivory: [0.96, 0.97, 0.98], coral: [0.255, 0.56, 0.87]
  };

  /* ---------- Somalia outline (Natural Earth, public domain), projected to a 440x580 box ---------- */
  const SOMALIA = 'M15 383L30 368L53 335L57 330L65 328L88 324L92 322L97 313L101 310L119 302L136 298L174 300L233 236L295 177L255 176L137 137L121 123L115 121L108 112L103 101L99 99L90 88L82 72L106 36L114 42L121 55L130 65L147 77L152 79L174 79L190 70L209 63L234 67L239 66L255 59L265 52L272 49L285 52L297 50L319 43L323 43L332 46L338 45L352 42L362 38L380 35L395 27L401 18L408 17L426 23L425 30L419 43L422 70L420 76L418 78L423 77L424 74L431 77L431 81L424 79L413 83L409 108L409 119L403 126L402 132L393 142L387 156L380 168L370 178L363 197L345 225L340 240L338 249L322 276L305 298L295 316L251 365L218 397L209 404L173 424L149 440L115 471L55 535L45 553L37 564L37 559L15 531L15 383Z';

  /* ---------- shape sampling from an offscreen canvas ---------- */
  const S = 512;
  const off = document.createElement('canvas'); off.width = off.height = S;
  const ctx = off.getContext('2d', { willReadFrequently: true });
  const rnd = (a = 0, b = 1) => a + Math.random() * (b - a);

  function sample(draw, depth = 0.12) {
    ctx.clearRect(0, 0, S, S);
    ctx.save(); draw(ctx); ctx.restore();
    const img = ctx.getImageData(0, 0, S, S).data;
    const pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
    let i = 0, guard = 0;
    while (i < N && guard < N * 400) {
      guard++;
      const x = (Math.random() * S) | 0, y = (Math.random() * S) | 0, k = (y * S + x) * 4;
      const a = img[k + 3] / 255;
      if (a < 0.02 || Math.random() > a) continue;
      pos[i * 3] = (x + Math.random() - S / 2) / (S / 2);
      pos[i * 3 + 1] = -(y + Math.random() - S / 2) / (S / 2);
      pos[i * 3 + 2] = rnd(-depth, depth);
      col[i * 3] = img[k] / 255; col[i * 3 + 1] = img[k + 1] / 255; col[i * 3 + 2] = img[k + 2] / 255;
      i++;
    }
    return { pos, col };
  }
  const gen = fn => {
    const pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) fn(i, pos, col);
    return { pos, col };
  };
  const setC = (col, i, c, j = 0) => { col[i * 3] = c[0] + rnd(-j, j); col[i * 3 + 1] = c[1] + rnd(-j, j); col[i * 3 + 2] = c[2] + rnd(-j, j); };

  const mapDraw = nation => g => {
    const sc = 420 / 580; g.translate(S / 2 - 220 * sc, S / 2 - 290 * sc); g.scale(sc, sc);
    const p = new Path2D(SOMALIA);
    const grd = g.createLinearGradient(0, 0, 440, 580);
    grd.addColorStop(0, 'rgba(150,200,255,.34)'); grd.addColorStop(1, 'rgba(70,130,230,.30)');
    g.fillStyle = grd; g.fill(p);
    g.lineWidth = 7; g.strokeStyle = 'rgba(170,210,255,1)'; g.stroke(p);
    // nationwide: an even field of glowing nodes across the whole country, north to south
    if (nation) for (let y = 30; y < 570; y += 38) for (let x = 20; x < 440; x += 38) {
      const px = x + (y / 38 % 2) * 19;
      const q = g.getTransform().transformPoint({ x: px, y }); // isPointInPath tests in canvas pixels
      if (!g.isPointInPath(p, q.x, q.y)) continue;
      const c = y < 220 ? '#FFFFFF' : y < 400 ? '#9CCBF5' : '#418FDE';
      g.fillStyle = c; g.beginPath(); g.arc(px, y, 6, 0, 7); g.fill();
      g.globalAlpha = .35; g.lineWidth = 2; g.strokeStyle = c; g.beginPath(); g.arc(px, y, 14, 0, 7); g.stroke(); g.globalAlpha = 1;
    }
  };

  const shapes = {
    map: () => sample(mapDraw(false)),
    nation: () => sample(mapDraw(true)),
    sun: () => sample(g => {
      const cx = S / 2, cy = S * 0.58;
      const grd = g.createRadialGradient(cx, cy, 0, cx, cy, 150);
      grd.addColorStop(0, 'rgba(245,247,250,1)'); grd.addColorStop(.7, 'rgba(130,180,235,.7)'); grd.addColorStop(1, 'rgba(65,143,222,.25)');
      g.fillStyle = grd; g.beginPath(); g.arc(cx, cy, 150, Math.PI, 0); g.fill();
      g.strokeStyle = 'rgba(245,247,250,.9)'; g.lineWidth = 3;
      for (let r = 180; r < 260; r += 26) { g.globalAlpha = 1 - (r - 180) / 110; g.beginPath(); g.arc(cx, cy, r, Math.PI, 0); g.stroke(); }
      g.globalAlpha = 1;
      for (let a = 0; a <= 16; a++) { const t = Math.PI + a / 16 * Math.PI; g.beginPath(); g.moveTo(cx + Math.cos(t) * 168, cy + Math.sin(t) * 168); g.lineTo(cx + Math.cos(t) * (a % 2 ? 196 : 228), cy + Math.sin(t) * (a % 2 ? 196 : 228)); g.stroke(); }
      const hz = g.createLinearGradient(0, 0, S, 0);
      hz.addColorStop(0, 'rgba(120,170,255,0)'); hz.addColorStop(.5, 'rgba(150,200,255,1)'); hz.addColorStop(1, 'rgba(120,170,255,0)');
      g.fillStyle = hz; g.fillRect(0, cy, S, 5);
      for (let k = 1; k < 6; k++) { g.globalAlpha = .5 - k * .08; g.fillRect(S * (.1 + k * .04), cy + k * 18, S * (.8 - k * .08), 2); }
    }),
    city: () => sample(g => {
      const base = S * 0.74;
      const b = [[40, 60, 120], [104, 52, 190], [160, 40, 150], [204, 70, 260], [278, 50, 170], [332, 64, 215], [400, 46, 130], [450, 40, 95]];
      for (const [x, w, h] of b) {
        const grd = g.createLinearGradient(0, base - h, 0, base);
        grd.addColorStop(0, 'rgba(170,210,255,.2)'); grd.addColorStop(1, 'rgba(70,130,230,.06)');
        g.fillStyle = grd; g.fillRect(x, base - h, w, h);
        g.strokeStyle = 'rgba(180,215,255,1)'; g.lineWidth = 3; g.strokeRect(x, base - h, w, h);
        g.fillStyle = 'rgba(245,247,250,1)';
        for (let yy = base - h + 14; yy < base - 14; yy += 20) for (let xx = x + 9; xx < x + w - 10; xx += 15) if (Math.random() > .45) g.fillRect(xx, yy, 6, 8);
      }
      g.strokeStyle = 'rgba(245,247,250,1)'; g.lineWidth = 4;
      g.beginPath(); g.moveTo(244, base - 260); g.lineTo(244, base - 330); g.moveTo(190, base - 322); g.lineTo(330, base - 322); g.moveTo(312, base - 322); g.lineTo(312, base - 290); g.stroke();
      g.fillStyle = 'rgba(150,200,255,1)'; g.fillRect(10, base, S - 20, 4);
      g.globalAlpha = .35; for (let k = 1; k < 5; k++) g.fillRect(30 + k * 20, base + k * 14, S - 60 - k * 40, 2);
    }),
    drop: () => sample(g => {
      const cx = S / 2, top = S * 0.12, r = 120, cy = S * 0.52;
      const p = new Path2D(); p.moveTo(cx, top);
      p.bezierCurveTo(cx + 40, top + 90, cx + r, cy - 50, cx + r, cy + 10);
      p.arc(cx, cy + 10, r, 0, Math.PI); p.bezierCurveTo(cx - r, cy - 50, cx - 40, top + 90, cx, top);
      const grd = g.createLinearGradient(0, top, 0, cy + r);
      grd.addColorStop(0, 'rgba(170,210,245,.3)'); grd.addColorStop(1, 'rgba(65,143,222,.45)');
      g.fillStyle = grd; g.fill(p);
      g.strokeStyle = 'rgba(170,210,245,1)'; g.lineWidth = 6; g.stroke(p);
      g.strokeStyle = 'rgba(255,255,255,1)'; g.lineWidth = 8; g.lineCap = 'round';
      g.beginPath(); g.arc(cx, cy + 10, r - 34, Math.PI * .62, Math.PI * .92); g.stroke();
      g.lineWidth = 3;
      for (let k = 0; k < 4; k++) { g.globalAlpha = .9 - k * .2; g.strokeStyle = 'rgba(150,200,245,1)'; g.beginPath(); g.ellipse(cx, S * .9, 90 + k * 46, 12 + k * 6, 0, 0, 7); g.stroke(); }
    }),
    rail: () => sample(g => {
      const vx = S / 2, vy = S * 0.34, by = S;
      g.fillStyle = 'rgba(245,247,250,1)'; g.beginPath(); g.arc(vx, vy - 8, 26, Math.PI, 0); g.fill();
      const hz = g.createLinearGradient(0, 0, S, 0);
      hz.addColorStop(0, 'rgba(120,170,255,0)'); hz.addColorStop(.5, 'rgba(160,205,255,1)'); hz.addColorStop(1, 'rgba(120,170,255,0)');
      g.fillStyle = hz; g.fillRect(0, vy, S, 3);
      g.strokeStyle = 'rgba(180,215,255,1)'; g.lineWidth = 4;
      for (const dx of [-1, 1]) { g.beginPath(); g.moveTo(vx + dx * 4, vy); g.lineTo(vx + dx * 190, by); g.stroke(); }
      g.strokeStyle = 'rgba(245,247,250,.9)';
      for (let t = 0.04; t < 1; t *= 1.32) { const y = vy + (by - vy) * t, hw = 4 + 230 * t; g.lineWidth = 2 + 9 * t; g.beginPath(); g.moveTo(vx - hw, y); g.lineTo(vx + hw, y); g.stroke(); }
      g.strokeStyle = 'rgba(120,170,255,.5)'; g.lineWidth = 2;
      for (let k = 0; k < 7; k++) { const x = S * (.06 + k * .13); g.beginPath(); g.moveTo(x, vy); g.lineTo(x + (x - vx) * 2.4, by); g.stroke(); }
    }),
    network: () => sample(g => {
      const n = [[256, 110, 30, '#D4DAE2'], [120, 250, 20, '#418FDE'], [256, 250, 20, '#418FDE'], [392, 250, 20, '#418FDE'],
        [80, 380, 12, '#418FDE'], [160, 380, 12, '#418FDE'], [220, 380, 12, '#418FDE'], [292, 380, 12, '#418FDE'], [352, 380, 12, '#418FDE'], [432, 380, 12, '#418FDE'],
        [440, 100, 24, '#9CCBF5']];
      g.lineWidth = 3; g.strokeStyle = 'rgba(140,190,255,.75)';
      const L = (a, b) => { g.beginPath(); g.moveTo(n[a][0], n[a][1]); g.lineTo(n[b][0], n[b][1]); g.stroke(); };
      L(0, 1); L(0, 2); L(0, 3); L(1, 4); L(1, 5); L(2, 6); L(2, 7); L(3, 8); L(3, 9);
      g.setLineDash([8, 10]); g.strokeStyle = 'rgba(212,218,226,.9)'; L(0, 10); g.setLineDash([]);
      for (const [x, y, r, c] of n) {
        g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
        g.globalAlpha = .35; g.strokeStyle = c; g.beginPath(); g.arc(x, y, r * 1.9, 0, 7); g.stroke(); g.globalAlpha = 1;
      }
    }),
    streams: () => gen((i, pos, col) => {
      const lane = i % 3, t = Math.random();
      const x = -1.15 + t * 2.3;
      const y = 0.5 - lane * 0.5 + Math.sin(t * 5 + lane * 1.7) * 0.08 + rnd(-.05, .05) * (1 - Math.abs(t - .5));
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = rnd(-.15, .15);
      setC(col, i, [C.sky, C.teal, C.gold][lane], .06);
    }),
    horizon: () => gen((i, pos, col) => {
      const gx = Math.random() * 2 - 1, gz = Math.random();
      const persp = 1 / (0.35 + gz * 2.2);
      const h = Math.sin(gx * 6 + gz * 9) * .06 + Math.sin(gx * 13 - gz * 4) * .025;
      pos[i * 3] = gx * persp * 1.1; pos[i * 3 + 1] = -0.15 - (0.9 - h) * persp * 0.32 + .32; pos[i * 3 + 2] = -gz * .4;
      const warm = Math.max(0, 1 - gz * 1.4);
      setC(col, i, [C.sky[0] * (1 - warm) + C.gold[0] * warm, C.sky[1] * (1 - warm) + C.gold[1] * warm, C.sky[2] * (1 - warm) + C.gold[2] * warm], .05);
    }),
    stars: () => gen((i, pos, col) => {
      const u = Math.random() * 2 - 1, th = Math.random() * 6.283, r = 1.4 * Math.cbrt(Math.random());
      const s = Math.sqrt(1 - u * u);
      pos[i * 3] = r * s * Math.cos(th) * 1.6; pos[i * 3 + 1] = r * u; pos[i * 3 + 2] = r * s * Math.sin(th);
      setC(col, i, Math.random() < .12 ? C.gold : Math.random() < .5 ? C.sky : C.ivory, .05);
    })
  };
  const cache = {};
  const get = name => cache[name] || (cache[name] = shapes[name]());

  /* ---------- GL setup ---------- */
  const vs = `
  attribute vec3 aPos; attribute vec3 aCol; attribute float aRnd;
  uniform float uTime, uScale, uSize, uAspect, uRotX, uRotY, uAlpha;
  uniform vec2 uOffset, uMouse;
  varying vec3 vCol; varying float vA;
  void main(){
    vec3 p = aPos;
    p.x += sin(uTime*.6 + aRnd*40.)*.008; p.y += cos(uTime*.5 + aRnd*30.)*.008;
    float cy=cos(uRotY), sy=sin(uRotY), cx=cos(uRotX), sx=sin(uRotX);
    p = vec3(p.x*cy + p.z*sy, p.y, -p.x*sy + p.z*cy);
    p = vec3(p.x, p.y*cx - p.z*sx, p.y*sx + p.z*cx);
    float d = 3.2 - p.z;
    vec2 c = p.xy * (3.2/d) * uScale;
    c.x /= uAspect; c += uOffset;
    vec2 m = c - uMouse; m.x *= uAspect; float md = length(m);
    c += normalize(m + 1e-4) * smoothstep(.28, 0., md) * .07 * vec2(1./uAspect, 1.);
    gl_Position = vec4(c, 0., 1.);
    float tw = .75 + .25*sin(uTime*1.7 + aRnd*60.);
    gl_PointSize = uSize * (0.55 + aRnd*0.9) * (3.2/d);
    vCol = aCol; vA = uAlpha * tw;
  }`;
  const fs = `
  precision mediump float; varying vec3 vCol; varying float vA;
  void main(){ vec2 q = gl_PointCoord - .5; float r = length(q); if(r>.5) discard;
    float core = smoothstep(.22, .0, r); float halo = exp(-r*r*22.); float a = clamp(core*.9 + halo*.55, 0., 1.); gl_FragColor = vec4(vCol*(1.+core*.6), a*vA); }`;
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw gl.getShaderInfoLog(o); return o; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(prog); gl.useProgram(prog);
  const U = n => gl.getUniformLocation(prog, n);
  const u = { time: U('uTime'), scale: U('uScale'), size: U('uSize'), aspect: U('uAspect'), rotX: U('uRotX'), rotY: U('uRotY'), alpha: U('uAlpha'), offset: U('uOffset'), mouse: U('uMouse') };

  const cur = new Float32Array(N * 3), curC = new Float32Array(N * 3), rndA = new Float32Array(N), speed = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    rndA[i] = Math.random(); speed[i] = 0.025 + Math.random() * 0.05;
    const a = Math.random() * 6.283, r = 2 + Math.random() * 3;
    cur[i * 3] = Math.cos(a) * r; cur[i * 3 + 1] = Math.sin(a) * r * .6; cur[i * 3 + 2] = rnd(-2, 1);
    curC[i * 3] = curC[i * 3 + 1] = curC[i * 3 + 2] = .8;
  }
  const buf = (data, loc, size, dyn) => {
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, dyn ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
    const l = gl.getAttribLocation(prog, loc); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, 0, 0); return b;
  };
  const posBuf = buf(cur, 'aPos', 3, true), colBuf = buf(curC, 'aCol', 3, true); buf(rndA, 'aRnd', 1);
  gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE); gl.disable(gl.DEPTH_TEST);

  /* ---------- state ---------- */
  const view = { scale: 0.62, x: 0.36, y: 0, alpha: 1, size: small ? 3.6 : 4.4 };
  let target = get('map'), shapeName = 'map', settled = false;
  const mouse = { x: 9, y: 9, tx: 9, ty: 9 }, rot = { x: 0, y: 0, tx: 0, ty: 0 };
  addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return; // touch scrolling should not drag the field around
    mouse.tx = e.clientX / innerWidth * 2 - 1; mouse.ty = -(e.clientY / innerHeight * 2 - 1);
    rot.ty = mouse.tx * .22; rot.tx = -mouse.ty * .14;
  }, { passive: true });
  document.addEventListener('pointerleave', () => { mouse.tx = mouse.ty = 9; rot.tx = rot.ty = 0; });

  // Size from the canvas's CSS box (100lvh), so the mobile address bar showing or hiding
  // does not reallocate the buffer or squash the shape mid-scroll.
  let cw = 0, ch = 0, aspect = 1;
  function resize() {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
    if (w === cw && h === ch) return;
    cw = w; ch = h; aspect = w / h;
    canvas.width = Math.round(w * DPR); canvas.height = Math.round(h * DPR);
    gl.viewport(0, 0, canvas.width, canvas.height);
  }
  resize(); addEventListener('resize', resize);

  let visible = true;
  document.addEventListener('visibilitychange', () => { visible = !document.hidden; });

  function frame(t) {
    requestAnimationFrame(frame);
    if (!visible) return;
    const pa = target.pos, pc = target.col;
    let moving = false;
    if (!settled) {
      for (let i = 0; i < N * 3; i++) {
        const k = speed[(i / 3) | 0];
        const d = pa[i] - cur[i]; cur[i] += d * k; curC[i] += (pc[i] - curC[i]) * k;
        if (d > 1e-3 || d < -1e-3) moving = true;
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, posBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, cur);
      gl.bindBuffer(gl.ARRAY_BUFFER, colBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, curC);
      if (!moving) settled = true;
    }
    mouse.x += (mouse.tx - mouse.x) * .08; mouse.y += (mouse.ty - mouse.y) * .08;
    rot.x += (rot.tx - rot.x) * .04; rot.y += (rot.ty - rot.y) * .04;
    const time = reduce ? 0 : t / 1000;
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    if (view.alpha < .01) return;
    gl.uniform1f(u.time, time);
    gl.uniform1f(u.scale, view.scale * (aspect < 1 ? aspect * 1.15 : 1));
    gl.uniform1f(u.size, view.size * DPR);
    gl.uniform1f(u.aspect, aspect);
    gl.uniform1f(u.rotX, reduce ? 0 : rot.x + Math.sin(time * .2) * .03);
    gl.uniform1f(u.rotY, reduce ? 0 : rot.y + Math.sin(time * .15) * .08);
    gl.uniform1f(u.alpha, view.alpha);
    gl.uniform2f(u.offset, view.x, view.y);
    gl.uniform2f(u.mouse, reduce ? 9 : mouse.x, reduce ? 9 : mouse.y);
    gl.drawArrays(gl.POINTS, 0, N);
  }

  function setShape(name) {
    if (name === shapeName || !shapes[name]) return;
    shapeName = name; target = get(name); settled = false;
    if (reduce) { cur.set(target.pos); curC.set(target.col); }
  }
  if (reduce) { cur.set(target.pos); curC.set(target.col); }
  requestAnimationFrame(frame);
  // warm the cache in idle time so the first morphs don't stutter
  const warm = ['sun', 'city', 'drop', 'rail', 'network', 'streams', 'horizon', 'nation', 'stars'];
  const idle = window.requestIdleCallback || (f => setTimeout(f, 60));
  const next = () => { const n = warm.shift(); if (n) { get(n); idle(next); } };
  idle(next);

  window.SDGField = { setShape, view, get shape() { return shapeName; } };
})();
