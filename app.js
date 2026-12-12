/* Venice Projects
 * 1. Menu and nav
 * 2. Catalog: groups of three, plus a searchable index
 * 3. Cosmos: one WebGL particle field. Particles drift as a slow galaxy behind the hero,
 *    scatter into a starfield as you scroll, and gather into dot drawings of the
 *    screenshots in whichever stage sits in the middle of the screen. When they have
 *    gathered, the stage is marked "formed" and the real screenshots resolve.
 * Without WebGL, or with reduced motion, every screenshot is shown at once. */
(function () {
  'use strict';

  var root = document.documentElement;
  var reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ---------- 1. NAV ---------- */
  var nav = document.getElementById('nav');
  var btn = document.getElementById('navBtn');
  var menu = document.getElementById('navMenu');
  function setMenu(open) { btn.setAttribute('aria-expanded', open ? 'true' : 'false'); menu.hidden = !open; }
  btn.addEventListener('click', function (e) { e.stopPropagation(); setMenu(btn.getAttribute('aria-expanded') !== 'true'); });
  menu.addEventListener('click', function (e) { if (e.target.closest('a')) setMenu(false); });
  document.addEventListener('click', function (e) { if (!menu.hidden && !menu.contains(e.target) && e.target !== btn) setMenu(false); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !menu.hidden) { setMenu(false); btn.focus(); } });
  function onScrollNav() { nav.classList.toggle('solid', scrollY > 40); }
  addEventListener('scroll', onScrollNav, { passive: true });
  onScrollNav();

  /* ---------- 2. CATALOG ---------- */
  var stages = [];           // filled once the catalog is built
  var cosmos = null;         // particle engine, if available

  function cardHTML(p, i) {
    var tags = p.tags || [];
    var key = tags.indexOf('byok') !== -1;
    var pick = p.top_pick || p.special;
    return '<a class="card" href="' + esc(p.url) + '" target="_blank" rel="noopener" style="--d:' + (i * 0.14) + 's">' +
      '<span class="frame" data-frame>' +
        (pick ? '<span class="pick">Viv’s pick</span>' : '') +
        (key ? '<span class="key">Your key</span>' : '') +
        '<img src="' + esc(p.shot) + '" alt="' + esc(p.name) + ' screenshot" width="1000" height="625" loading="lazy" decoding="async">' +
        '<span class="state"><i></i><span class="wip">Assembling</span><span class="live">Live</span></span>' +
      '</span>' +
      '<span class="top"><h4>' + esc(p.name) + '</h4><span class="go">Open ↗</span></span>' +
      '<p>' + esc(p.desc) + '</p>' +
      '<span class="tags cap">' + tags.filter(function (t) { return t !== 'byok'; }).slice(0, 3).map(esc).join('<span aria-hidden="true">·</span>') + '</span>' +
    '</a>';
  }

  function buildTrios(list, eraOf) {
    var host = document.getElementById('trios');
    var html = '';
    var total = list.length;
    for (var i = 0; i < total; i += 3) {
      var group = list.slice(i, i + 3);
      var from = i + 1, to = i + group.length;
      var era = eraOf(group[0]);
      html += '<section class="trio" data-stage aria-label="Apps ' + from + ' to ' + to + '">' +
        '<div class="meta"><h3>' + esc(era) + '</h3><span class="cap">' + from + (to > from ? '–' + to : '') + ' of ' + total + '</span></div>' +
        '<div class="cards' + (group.length === 2 ? ' two' : '') + '">' + group.map(cardHTML).join('') + '</div>' +
      '</section>';
    }
    host.innerHTML = html;
  }

  function buildIndex(all) {
    var ul = document.getElementById('rows');
    ul.innerHTML = all.map(function (p) {
      var tags = (p.tags || []).slice();
      if (p.top_pick || p.special) tags.push('pick');
      return '<li data-tags="' + esc(tags.join(' ').toLowerCase()) + '" data-hay="' + esc((p.name + ' ' + tags.join(' ') + ' ' + p.desc).toLowerCase()) + '">' +
        '<a href="' + esc(p.url) + '" target="_blank" rel="noopener">' +
          '<img src="' + esc(p.shot) + '" alt="" width="88" height="55" loading="lazy" decoding="async">' +
          '<b>' + esc(p.name) + '</b><span class="d">' + esc(p.desc) + '</span><span class="g">Open ↗</span>' +
        '</a></li>';
    }).join('');

    var rows = [].slice.call(ul.children);
    var q = document.getElementById('q');
    var chips = document.getElementById('chips');
    var count = document.getElementById('count');
    var active = 'all';
    function apply() {
      var term = q.value.trim().toLowerCase(), n = 0;
      rows.forEach(function (li) {
        var ok = (!term || li.dataset.hay.indexOf(term) !== -1) && (active === 'all' || li.dataset.tags.split(' ').indexOf(active) !== -1);
        li.hidden = !ok;
        if (ok) n++;
      });
      count.textContent = n === rows.length ? 'All ' + n + ' apps' : n ? n + ' of ' + rows.length + ' apps' : 'No apps match. Try another word or filter.';
    }
    var t;
    q.addEventListener('input', function () { clearTimeout(t); t = setTimeout(apply, 80); });
    chips.addEventListener('click', function (e) {
      var b = e.target.closest('.chip');
      if (!b) return;
      active = b.dataset.tag;
      chips.querySelectorAll('.chip').forEach(function (c) { c.setAttribute('aria-pressed', c === b ? 'true' : 'false'); });
      apply();
    });
    apply();
  }

  function collectStages() {
    stages = [].slice.call(document.querySelectorAll('[data-stage]')).map(function (el) {
      return {
        el: el,
        frames: [].slice.call(el.querySelectorAll('[data-frame]')).map(function (f) {
          return { el: f, img: f.querySelector('img'), samples: null, loading: false };
        }),
        formed: false,
        since: 0
      };
    });
    if (!cosmos) stages.forEach(function (s) { s.el.classList.add('formed'); });
  }

  fetch('projects.json')
    .then(function (r) { return r.json(); })
    .then(function (data) {
      var flagship = { 'AI Partner': 1 };
      var rail = (data.projects || []).filter(function (p) { return !flagship[p.name]; });
      var net = data.netlify_projects || [];
      var railSet = {};
      rail.forEach(function (p) { railSet[p.name] = 1; });
      var list = rail.concat(net);
      buildTrios(list, function (p) { return railSet[p.name] ? 'Live on Railway' : 'The Netlify era'; });
      buildIndex((data.projects || []).concat(net));
      var note = document.getElementById('catalogNote');
      if (note) note.textContent = list.length + ' more apps, ' + rail.length + ' on Railway and ' + net.length + ' from the Netlify era. Each group gathers out of the field as it reaches the middle of the screen.';
      collectStages();
    })
    .catch(function () {
      document.getElementById('count').textContent = 'The list did not load. Refresh the page to try again.';
      collectStages();
    });

  fetch('films.json').then(function (r) { return r.json(); }).then(function (d) {
    var n = (d.films || []).length;
    document.querySelectorAll('.filmcount').forEach(function (el) { el.textContent = n ? n + ' so far.' : ''; });
  }).catch(function () {});

  /* ---------- 3. COSMOS ---------- */
  cosmos = (function () {
    if (reduceMotion) { root.classList.add('still'); return null; }
    var canvas = document.getElementById('cosmos');
    var gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' });
    if (!gl) { root.classList.add('still'); return null; }

    var small = Math.min(innerWidth, innerHeight) < 700;
    var N = small ? 5200 : 13000;

    /* shaders: soft round dots, additive on Midnight Blue */
    function sh(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }
    var prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER,
      'attribute vec2 p;attribute float s;attribute vec4 c;uniform vec2 r;varying vec4 v;' +
      'void main(){vec2 q=p/r*2.0-1.0;gl_Position=vec4(q.x,-q.y,0.0,1.0);gl_PointSize=s;v=c;}'));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER,
      'precision mediump float;varying vec4 v;' +
      'void main(){float d=length(gl_PointCoord-0.5);float a=smoothstep(0.5,0.12,d);gl_FragColor=vec4(v.rgb*v.a*a,v.a*a);}'));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { root.classList.add('still'); return null; }
    gl.useProgram(prog);
    var buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    var STRIDE = 7;
    var data = new Float32Array(N * STRIDE);
    gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
    var aP = gl.getAttribLocation(prog, 'p'), aS = gl.getAttribLocation(prog, 's'), aC = gl.getAttribLocation(prog, 'c');
    gl.enableVertexAttribArray(aP); gl.vertexAttribPointer(aP, 2, gl.FLOAT, false, STRIDE * 4, 0);
    gl.enableVertexAttribArray(aS); gl.vertexAttribPointer(aS, 1, gl.FLOAT, false, STRIDE * 4, 8);
    gl.enableVertexAttribArray(aC); gl.vertexAttribPointer(aC, 4, gl.FLOAT, false, STRIDE * 4, 12);
    var uR = gl.getUniformLocation(prog, 'r');
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(10 / 255, 18 / 255, 26 / 255, 1);

    /* particle state (CSS pixels) */
    var x = new Float32Array(N), y = new Float32Array(N), vx = new Float32Array(N), vy = new Float32Array(N);
    var gr = new Float32Array(N), ga = new Float32Array(N), gz = new Float32Array(N);   // galaxy radius, angle, lift
    var su = new Float32Array(N), sv = new Float32Array(N), sd = new Float32Array(N);   // starfield position and depth
    var br = new Float32Array(N), bg = new Float32Array(N), bb = new Float32Array(N), ba = new Float32Array(N), bs = new Float32Array(N);
    var cr = new Float32Array(N), cg = new Float32Array(N), cb = new Float32Array(N), ca = new Float32Array(N), cs = new Float32Array(N);
    var tw = new Float32Array(N);

    // Venice palette for the field: mostly Off White and Sea Light, a little Stucco and Venetian Blue.
    var PAL = [[0.969, 0.961, 0.929], [0.702, 0.816, 0.922], [0.702, 0.816, 0.922], [0.745, 0.663, 0.537], [0.235, 0.561, 0.867]];
    var W = innerWidth, H = innerHeight;
    var R = Math.min(W, H) * 0.6;
    for (var i = 0; i < N; i++) {
      var arm = i % 3;
      var rr = Math.pow(Math.random(), 1.8);
      gr[i] = rr;
      ga[i] = arm * 2.0944 + rr * 5.2 + (Math.random() - 0.5) * (0.35 + rr * 0.5);
      gz[i] = (Math.random() - 0.5) * (1 - rr) * 0.035;
      su[i] = Math.random(); sv[i] = Math.random(); sd[i] = 0.2 + Math.random() * 0.8;
      var pc = Math.random();
      var col = rr < 0.08 ? PAL[3] : pc < 0.5 ? PAL[0] : pc < 0.9 ? PAL[1] : pc < 0.96 ? PAL[3] : PAL[4];
      br[i] = col[0]; bg[i] = col[1]; bb[i] = col[2];
      ba[i] = 0.25 + Math.random() * 0.55;
      bs[i] = 0.9 + Math.pow(Math.random(), 4) * 2.2;
      tw[i] = Math.random() * 6.283;
      x[i] = Math.random() * W; y[i] = Math.random() * H;
      cr[i] = br[i]; cg[i] = bg[i]; cb[i] = bb[i]; ca[i] = 0; cs[i] = bs[i];
    }

    var dpr = 1;
    function resize() {
      dpr = Math.min(devicePixelRatio || 1, 2);
      W = innerWidth; H = innerHeight;
      R = Math.min(W, H) * (W < 700 ? 0.75 : 0.6);
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(uR, canvas.width, canvas.height);
    }
    resize();
    addEventListener('resize', resize);

    var mx = -9999, my = -9999;
    addEventListener('pointermove', function (e) { mx = e.clientX; my = e.clientY; }, { passive: true });
    document.addEventListener('pointerleave', function () { mx = my = -9999; });

    /* sample a screenshot into weighted dot positions and colours */
    function sample(frame) {
      frame.loading = true;
      var im = new Image();
      im.decoding = 'async';
      im.onload = function () {
        var w = 160, h = 100;
        var c = document.createElement('canvas'); c.width = w; c.height = h;
        var x2 = c.getContext('2d', { willReadFrequently: true });
        x2.drawImage(im, 0, 0, w, h);
        var px;
        try { px = x2.getImageData(0, 0, w, h).data; } catch (e) { return; }
        var L = new Float32Array(w * h);
        for (var k = 0; k < w * h; k++) L[k] = (0.2126 * px[k * 4] + 0.7152 * px[k * 4 + 1] + 0.0722 * px[k * 4 + 2]) / 255;
        var edgeL = 0, ne = 0;
        for (var u = 0; u < w; u++) { edgeL += L[u] + L[(h - 1) * w + u]; ne += 2; }
        for (var v = 0; v < h; v++) { edgeL += L[v * w] + L[v * w + w - 1]; ne += 2; }
        var bgL = edgeL / ne;
        var wt = new Float32Array(w * h), sum = 0;
        for (v = 0; v < h; v++) for (u = 0; u < w; u++) {
          var k2 = v * w + u;
          var ed = (u < w - 1 ? Math.abs(L[k2] - L[k2 + 1]) : 0) + (v < h - 1 ? Math.abs(L[k2] - L[k2 + w]) : 0);
          var val = Math.abs(L[k2] - bgL) * 0.9 + ed * 2.2 + 0.02;
          wt[k2] = val; sum += val;
        }
        var M = 5000;
        var S = { n: M, u: new Float32Array(M), v: new Float32Array(M), r: new Float32Array(M), g: new Float32Array(M), b: new Float32Array(M), a: new Float32Array(M) };
        // systematic weighted sampling keeps the drawing even and stable
        var step = sum / M, acc = Math.random() * step, run = 0, j = 0;
        for (k = 0; k < w * h && j < M; k++) {
          run += wt[k];
          while (run > acc && j < M) {
            var uu = (k % w + Math.random()) / w, vv = ((k / w | 0) + Math.random()) / h;
            S.u[j] = uu; S.v[j] = vv;
            var r0 = px[k * 4] / 255, g0 = px[k * 4 + 1] / 255, b0 = px[k * 4 + 2] / 255;
            // lift every dot toward Off White and Sea Light so it reads on Midnight Blue
            var l0 = 0.2126 * r0 + 0.7152 * g0 + 0.0722 * b0;
            var m = l0 < 0.55 ? 0.62 : 0.4;
            S.r[j] = r0 * (1 - m) + 0.86 * m; S.g[j] = g0 * (1 - m) + 0.9 * m; S.b[j] = b0 * (1 - m) + 0.95 * m;
            S.a[j] = 0.55 + Math.min(0.45, wt[k] * 1.5);
            acc += step; j++;
          }
        }
        S.n = j;
        // shuffle so any prefix of the samples covers the whole screenshot
        for (k = S.n - 1; k > 0; k--) {
          var q = Math.random() * (k + 1) | 0;
          ['u', 'v', 'r', 'g', 'b', 'a'].forEach(function (f) { var tmp = S[f][k]; S[f][k] = S[f][q]; S[f][q] = tmp; });
        }
        frame.samples = S;
      };
      im.src = frame.img.currentSrc || frame.img.src;
    }

    var active = null, raf = 0, last = performance.now();
    function frameLoop(now) {
      raf = requestAnimationFrame(frameLoop);
      var dt = Math.min(2.5, (now - last) / 16.67);
      last = now;
      var t = now / 1000;
      var sy = scrollY;

      /* pick the stage nearest the middle of the screen */
      var mid = H * 0.5, best = null, bestD = 1e9;
      for (var s = 0; s < stages.length; s++) {
        var st = stages[s];
        var rc = st.el.getBoundingClientRect();
        if (rc.bottom < -H || rc.top > 2.5 * H) continue;
        // start sampling screenshots a little before they are needed
        st.frames.forEach(function (f) { if (!f.loading && f.img) sample(f); });
        if (rc.top < H * 0.62 && rc.bottom > H * 0.38) {
          var d = Math.abs((rc.top + rc.bottom) / 2 - mid);
          if (d < bestD) { bestD = d; best = st; }
        }
      }
      if (best !== active) { active = best; if (active) active.since = now; }
      var rects = [], F = 0, nf = 0;
      if (active) {
        nf = active.frames.length;
        for (var k = 0; k < nf; k++) rects.push(active.frames[k].el.getBoundingClientRect());
        F = Math.floor(N * (nf === 1 ? 0.72 : 0.86));
        var ready = active.frames.every(function (f) { return f.samples; });
        if (!active.formed && ready && now - active.since > 1500) { active.formed = true; active.el.classList.add('formed'); }
      }
      var formed = active && active.formed;

      /* galaxy behind the hero, easing into a starfield as the page scrolls */
      var heroT = Math.min(1, sy / (H * 0.85));
      var ease = heroT * heroT * (3 - 2 * heroT);
      var narrow = W < 700;
      var gcx = W * (W > 900 ? 0.7 : 0.72), gcy = H * (narrow ? 0.2 : 0.5) - sy * 0.5;
      var spin = t * 0.035;
      var cosT = 0.38, tilt = -0.42, ct = Math.cos(tilt), stl = Math.sin(tilt);
      var dimHero = narrow ? 0.6 : 1;

      for (var i = 0; i < N; i++) {
        var tx, ty, tr, tg, tb, ta, ts, kk, damp;
        if (active && i < F) {
          var fi = i % nf, j = (i / nf) | 0;
          var rc2 = rects[fi], S2 = active.frames[fi].samples;
          if (S2 && S2.n) {
            var q2 = j % S2.n;
            tx = rc2.left + S2.u[q2] * rc2.width; ty = rc2.top + S2.v[q2] * rc2.height;
            tr = S2.r[q2]; tg = S2.g[q2]; tb = S2.b[q2]; ta = S2.a[q2];
          } else {
            var h1 = (i * 0.618034) % 1, h2 = (i * 0.414214) % 1;
            tx = rc2.left + h1 * rc2.width; ty = rc2.top + h2 * rc2.height;
            tr = br[i]; tg = bg[i]; tb = bb[i]; ta = 0.5;
          }
          // once the real screenshot resolves, the dots thin out over it
          ta = Math.max(ta, 0.75);
          if (formed) ta *= 0.12;
          ts = nf === 1 ? 1.6 : 1.9;
          kk = 0.05; damp = 0.8;
        } else {
          var r3 = gr[i] * R;
          var an = ga[i] + spin * (1.4 - gr[i]);
          var lx = Math.cos(an) * r3, ly = Math.sin(an) * r3 * cosT + gz[i] * R;
          var gx = gcx + lx * ct - ly * stl;
          var gy = gcy + lx * stl + ly * ct;
          var fx = ((su[i] + t * 0.004 * sd[i]) % 1) * W;
          var fy = (((sv[i] - sy * 0.00012 * sd[i]) % 1) + 1) % 1 * H;
          tx = gx + (fx - gx) * ease; ty = gy + (fy - gy) * ease;
          tr = br[i]; tg = bg[i]; tb = bb[i];
          ta = ba[i] * (0.6 + 0.4 * Math.sin(t * 1.3 + tw[i])) * (0.55 + 0.45 * (1 - ease * 0.4)) * (1 + (1 - gr[i]) * (1 - ease) * 0.6) * (ease + (1 - ease) * dimHero);
          ts = bs[i];
          kk = 0.018; damp = 0.88;
        }
        // the pointer parts the field like a hand through water
        var dx = x[i] - mx, dy = y[i] - my, dd = dx * dx + dy * dy;
        if (dd < 12000) { var f2 = (1 - dd / 12000) * 1.6; var inv = 1 / Math.sqrt(dd + 1); vx[i] += dx * inv * f2; vy[i] += dy * inv * f2; }
        vx[i] = (vx[i] + (tx - x[i]) * kk * dt) * Math.pow(damp, dt);
        vy[i] = (vy[i] + (ty - y[i]) * kk * dt) * Math.pow(damp, dt);
        x[i] += vx[i] * dt; y[i] += vy[i] * dt;
        var lk = 0.06 * dt;
        cr[i] += (tr - cr[i]) * lk; cg[i] += (tg - cg[i]) * lk; cb[i] += (tb - cb[i]) * lk;
        ca[i] += (ta - ca[i]) * lk; cs[i] += (ts - cs[i]) * lk;
        var o = i * STRIDE;
        data[o] = x[i] * dpr; data[o + 1] = y[i] * dpr; data[o + 2] = cs[i] * dpr;
        data[o + 3] = cr[i]; data[o + 4] = cg[i]; data[o + 5] = cb[i]; data[o + 6] = ca[i];
      }
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
      gl.drawArrays(gl.POINTS, 0, N);
    }
    raf = requestAnimationFrame(frameLoop);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { cancelAnimationFrame(raf); raf = 0; }
      else if (!raf) { last = performance.now(); raf = requestAnimationFrame(frameLoop); }
    });
    return true;
  })();
})();
