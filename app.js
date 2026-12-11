/* Venice Projects: menu, hero film, and the painted catalog.
 * The page reads fully without this script except for the card grids,
 * which are built from projects.json. */
(function () {
  'use strict';

  var reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- MENU ---------- */
  var btn = document.getElementById('navBtn');
  var menu = document.getElementById('navMenu');
  function setMenu(open) {
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    menu.hidden = !open;
  }
  if (btn && menu) {
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      setMenu(btn.getAttribute('aria-expanded') !== 'true');
    });
    menu.addEventListener('click', function (e) { if (e.target.closest('a')) setMenu(false); });
    document.addEventListener('click', function (e) {
      if (!menu.hidden && !menu.contains(e.target) && !btn.contains(e.target)) setMenu(false);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !menu.hidden) { setMenu(false); btn.focus(); }
    });
    matchMedia('(min-width: 861px)').addEventListener('change', function (e) { if (e.matches) setMenu(false); });
  }

  /* ---------- HERO FILM: the painting comes alive once it is loaded ---------- */
  var video = document.getElementById('heroVideo');
  var saveData = navigator.connection && navigator.connection.saveData;
  if (video && !reduceMotion && !saveData) {
    video.src = video.dataset.src;
    video.addEventListener('canplay', function () {
      var p = video.play();
      if (p && p.then) p.then(function () { video.classList.add('on'); }).catch(function () {});
    }, { once: true });
    video.load();
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) video.pause(); else if (video.classList.contains('on')) video.play().catch(function () {});
    });
  }

  /* ---------- CARDS ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  var TAG_LABEL = { byok: 'Your key' };

  function card(p) {
    var tags = p.tags || [];
    var isKey = tags.indexOf('byok') !== -1;
    var a = document.createElement('a');
    a.className = 'card';
    a.href = p.url;
    a.target = '_blank';
    a.rel = 'noopener';
    a.dataset.tags = tags.join(' ').toLowerCase() + (p.top_pick || p.special ? ' pick' : '');
    a.dataset.hay = (p.name + ' ' + tags.join(' ') + ' ' + p.desc).toLowerCase();
    var pic = p.cover
      ? '<img class="bleed" src="' + esc(p.cover) + '" alt="" width="960" height="640" loading="lazy" decoding="async">'
      : '';
    a.innerHTML =
      '<div class="pic" data-tilt>' + pic +
        (p.top_pick || p.special ? '<span class="badge">Viv’s pick</span>' : '') +
        (isKey ? '<span class="badge key">Your key</span>' : '') +
      '</div>' +
      '<h3>' + esc(p.name) + '<span class="go" aria-hidden="true">↗</span></h3>' +
      '<p>' + esc(p.desc) + '</p>' +
      '<div class="meta">' + tags.filter(function (t) { return t !== 'byok'; }).slice(0, 3).map(function (t) {
        return '<span>' + esc(TAG_LABEL[t] || t) + '</span>';
      }).join('') + '</div>';
    return a;
  }

  function fill(el, list) {
    if (!el) return;
    var frag = document.createDocumentFragment();
    list.forEach(function (p) { frag.appendChild(card(p)); });
    el.appendChild(frag);
  }

  /* ---------- SEARCH + FILTER ---------- */
  function initFilter(total) {
    var grid = document.getElementById('grid');
    var q = document.getElementById('q');
    var chips = document.getElementById('chips');
    var result = document.getElementById('result');
    var cards = [].slice.call(grid.querySelectorAll('.card'));
    cards.forEach(function (c, i) { c.style.viewTransitionName = 'card-' + i; });
    var active = 'all';
    function apply() {
      var term = q.value.trim().toLowerCase();
      var n = 0;
      cards.forEach(function (c) {
        var tags = c.dataset.tags.split(' ');
        var ok = (!term || c.dataset.hay.indexOf(term) !== -1) && (active === 'all' || tags.indexOf(active) !== -1);
        c.hidden = !ok;
        if (ok) n++;
      });
      result.textContent = n === total
        ? 'Showing all ' + total + ' projects'
        : n ? n + ' of ' + total + ' projects' : 'No projects match. Try another word or filter.';
    }
    var t;
    q.addEventListener('input', function () { clearTimeout(t); t = setTimeout(apply, 80); });
    chips.addEventListener('click', function (e) {
      var b = e.target.closest('.chip');
      if (!b) return;
      active = b.dataset.tag;
      chips.querySelectorAll('.chip').forEach(function (c) { c.setAttribute('aria-pressed', c === b ? 'true' : 'false'); });
      // Cards glide to their new places instead of jumping.
      if (document.startViewTransition && !reduceMotion) document.startViewTransition(apply); else apply();
    });
    apply();
  }

  fetch('projects.json')
    .then(function (r) { return r.json(); })
    .then(function (data) {
      var rail = data.projects || [];
      var net = data.netlify_projects || [];
      var byName = {};
      rail.concat(net).forEach(function (p) { byName[p.name] = p; });
      fill(document.getElementById('picksGrid'), (data.picks || []).map(function (n) { return byName[n]; }).filter(Boolean));
      fill(document.getElementById('grid'), rail);
      fill(document.getElementById('grid2'), net);
      initFilter(rail.length);
      var ac = document.getElementById('archiveCount');
      if (ac) ac.textContent = rail.length + ' live on Railway and ' + net.length + ' from the Netlify era, each painted for this page with the Venice API.';
    })
    .catch(function () {
      var r = document.getElementById('result');
      if (r) r.textContent = 'The catalog did not load. Refresh the page to try again.';
    });

  /* ---------- TILT: paintings lean toward the pointer, with a raking light ---------- */
  var finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (finePointer && !reduceMotion) {
    var tiltEl = null, raf = 0, last = null;
    function paintTilt() {
      raf = 0;
      if (!tiltEl || !last) return;
      var r = tiltEl.getBoundingClientRect();
      var x = (last.clientX - r.left) / r.width, y = (last.clientY - r.top) / r.height;
      var max = tiltEl.classList.contains('art') ? 5 : 8;
      tiltEl.style.setProperty('--ry', ((x - 0.5) * max).toFixed(2) + 'deg');
      tiltEl.style.setProperty('--rx', ((0.5 - y) * max).toFixed(2) + 'deg');
      tiltEl.style.setProperty('--mx', (x * 100).toFixed(1) + '%');
      tiltEl.style.setProperty('--my', (y * 100).toFixed(1) + '%');
    }
    function release(el) {
      el.classList.remove('tilting');
      el.style.setProperty('--rx', '0deg');
      el.style.setProperty('--ry', '0deg');
    }
    document.addEventListener('pointermove', function (e) {
      var el = e.target.closest && e.target.closest('[data-tilt]');
      if (el !== tiltEl) {
        if (tiltEl) release(tiltEl);
        tiltEl = el;
        if (el) el.classList.add('tilting');
      }
      last = e;
      if (tiltEl && !raf) raf = requestAnimationFrame(paintTilt);
    }, { passive: true });
    document.addEventListener('pointerleave', function () { if (tiltEl) { release(tiltEl); tiltEl = null; } });
  }

  /* ---------- WET BRUSH: paint pigment into the hero sky; it dries away ---------- */
  var cv = document.getElementById('brush');
  if (cv && cv.getContext) {
    var ctx = cv.getContext('2d');
    var hint = document.getElementById('paintHint');
    var PIGMENTS = [[60, 143, 221], [41, 82, 108], [14, 41, 66], [190, 169, 137], [179, 208, 235]];
    var pigment = 0, wet = 0, drying = 0, prev = null, dpr = 1, painting = false;
    function size() {
      var r = cv.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      cv.width = Math.round(r.width * dpr);
      cv.height = Math.round(r.height * dpr);
    }
    size();
    addEventListener('resize', function () { size(); });
    function blot(x, y, rad, c, a) {
      var g = ctx.createRadialGradient(x, y, rad * 0.1, x, y, rad);
      // Watercolor pools pigment at its edge: lighter centre, darker rim.
      g.addColorStop(0, 'rgba(' + c + ',' + (a * 0.45) + ')');
      g.addColorStop(0.72, 'rgba(' + c + ',' + (a * 0.7) + ')');
      g.addColorStop(0.9, 'rgba(' + c + ',' + a + ')');
      g.addColorStop(1, 'rgba(' + c + ',0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    function stroke(e) {
      var r = cv.getBoundingClientRect();
      var x = (e.clientX - r.left) * dpr, y = (e.clientY - r.top) * dpr;
      var c = PIGMENTS[pigment].join(',');
      var base = r.width * dpr * 0.022;
      var steps = 1;
      if (prev) steps = Math.max(1, Math.min(12, Math.round(Math.hypot(x - prev.x, y - prev.y) / (base * 0.6))));
      ctx.globalCompositeOperation = 'source-over';
      for (var i = 1; i <= steps; i++) {
        var px = prev ? prev.x + (x - prev.x) * i / steps : x;
        var py = prev ? prev.y + (y - prev.y) * i / steps : y;
        blot(px + (Math.random() - 0.5) * base, py + (Math.random() - 0.5) * base, base * (0.7 + Math.random() * 0.8), c, 0.07);
      }
      prev = { x: x, y: y };
      wet = 160;
      if (!drying) drying = requestAnimationFrame(dry);
    }
    function dry() {
      // Slowly lift pigment so the painting is never permanently covered.
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = 'rgba(0,0,0,0.018)';
      ctx.fillRect(0, 0, cv.width, cv.height);
      if (--wet > 0 || painting) drying = requestAnimationFrame(dry);
      else { drying = 0; ctx.clearRect(0, 0, cv.width, cv.height); }
    }
    var mouse = matchMedia('(hover: hover)').matches;
    cv.addEventListener('pointerdown', function (e) {
      painting = true; prev = null;
      pigment = (pigment + 1) % PIGMENTS.length;
      if (e.pointerType !== 'mouse') cv.setPointerCapture(e.pointerId);
      stroke(e);
    });
    cv.addEventListener('pointermove', function (e) {
      if (mouse && e.pointerType === 'mouse' && !reduceMotion) { stroke(e); if (hint) hint.classList.add('gone'); }
      else if (painting) stroke(e);
    });
    ['pointerup', 'pointercancel'].forEach(function (t) { cv.addEventListener(t, function () { painting = false; prev = null; }); });
    cv.addEventListener('pointerleave', function () { prev = null; painting = false; });
  }

  fetch('films.json')
    .then(function (r) { return r.json(); })
    .then(function (d) {
      var n = (d.films || []).length;
      document.querySelectorAll('.filmcount').forEach(function (el) { el.textContent = n ? n + ' so far' : ''; });
    })
    .catch(function () {});
})();
