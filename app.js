/* Venice Projects — cosmos + catalog.
 * Progressive: the page is fully usable without WebGL, without motion, and
 * without the three.js CDN. */
(function () {
  'use strict';

  var reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var smallScreen = innerWidth <= 760;

  /* ---------- NAV / BURGER ---------- */
  var navBtn = document.getElementById('navBtn');
  var navMenu = document.getElementById('navMenu');

  function setMenu(open) {
    if (!navBtn || !navMenu) return;
    navBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    navMenu.classList.toggle('on', open);
    navMenu.hidden = !open;
  }

  if (navBtn && navMenu) {
    navBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      setMenu(navBtn.getAttribute('aria-expanded') !== 'true');
    });
    navMenu.addEventListener('click', function (e) {
      if (e.target.closest('a')) setMenu(false);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && navBtn.getAttribute('aria-expanded') === 'true') {
        setMenu(false);
        navBtn.focus();
      }
    });
    document.addEventListener('click', function (e) {
      if (navMenu.hidden) return;
      if (!navMenu.contains(e.target) && !navBtn.contains(e.target)) setMenu(false);
    });
    matchMedia('(min-width: 761px)').addEventListener('change', function (e) {
      if (e.matches) setMenu(false);
    });
  }

  /* ---------- THREE.JS COSMOS (optional, paused when unseen) ---------- */
  var holder = document.getElementById('cosmos');
  var running = false;
  var tick = null;

  if (holder && window.THREE && !reduceMotion) {
    try {
      var renderer = new THREE.WebGLRenderer({ alpha: true, antialias: !smallScreen, powerPreference: 'low-power' });
      renderer.setPixelRatio(Math.min(devicePixelRatio || 1, smallScreen ? 1 : 1.5));
      renderer.setSize(innerWidth, innerHeight);
      holder.appendChild(renderer.domElement);

      var scene = new THREE.Scene();
      var camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 1, 1200);
      camera.position.z = 420;

      var N = smallScreen ? 800 : 1400;
      var geo = new THREE.BufferGeometry();
      var pos = new Float32Array(N * 3);
      var seed = new Float32Array(N);
      for (var i = 0; i < N; i++) {
        pos[i * 3] = (Math.random() - 0.5) * 1400;
        pos[i * 3 + 1] = (Math.random() - 0.5) * 900;
        pos[i * 3 + 2] = (Math.random() - 0.5) * 800;
        seed[i] = Math.random() * Math.PI * 2;
      }
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      var mat = new THREE.PointsMaterial({ size: 2.6, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, color: 0x00e5ff });
      var points = new THREE.Points(geo, mat);
      scene.add(points);

      var core = new THREE.Mesh(
        new THREE.IcosahedronGeometry(150, 1),
        new THREE.MeshBasicMaterial({ color: 0x00e5ff, wireframe: true, transparent: true, opacity: 0.07 })
      );
      scene.add(core);

      var mx = 0, my = 0, sy = 0;
      addEventListener('pointermove', function (e) {
        mx = (e.clientX / innerWidth - 0.5) * 2;
        my = (e.clientY / innerHeight - 0.5) * 2;
      }, { passive: true });
      addEventListener('scroll', function () { sy = window.scrollY; }, { passive: true });
      addEventListener('resize', function () {
        camera.aspect = innerWidth / innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(innerWidth, innerHeight);
      });

      var clock = new THREE.Clock();
      var last = 0;
      tick = function () {
        if (!running) return;
        requestAnimationFrame(tick);
        var now = performance.now();
        // 30 fps is enough for a slow drift field and halves the GPU work
        if (now - last < 33) return;
        last = now;
        var t = clock.getElapsedTime();
        var p = geo.attributes.position.array;
        for (var i = 0; i < N; i++) {
          p[i * 3 + 1] += Math.sin(t * 0.6 + seed[i]) * 0.14;
          p[i * 3] += Math.cos(t * 0.4 + seed[i]) * 0.10;
        }
        geo.attributes.position.needsUpdate = true;
        points.rotation.y = t * 0.02 + mx * 0.08;
        points.rotation.x = my * 0.05;
        core.rotation.y = t * 0.06;
        core.rotation.x = t * 0.03;
        camera.position.y = -sy * 0.06;
        camera.position.z = 420 - Math.min(sy * 0.03, 120);
        renderer.render(scene, camera);
      };

      var play = function () {
        if (running) return;
        running = true;
        requestAnimationFrame(tick);
      };
      var pause = function () { running = false; };

      // Only animate while the canvas is on screen and the tab is visible.
      new IntersectionObserver(function (es) {
        es.forEach(function (e) { e.isIntersecting ? play() : pause(); });
      }, { threshold: 0 }).observe(holder);
      document.addEventListener('visibilitychange', function () {
        document.hidden ? pause() : play();
      });
    } catch (err) {
      // No WebGL: the gradient background stands in. Never break the page for it.
      console.warn('cosmos disabled', err && err.message);
    }
  }

  /* ---------- PROGRESS BAR ---------- */
  var prog = document.getElementById('prog');
  var rafPending = false;
  function onScroll() {
    if (rafPending || !prog) return;
    rafPending = true;
    requestAnimationFrame(function () {
      var h = document.documentElement;
      var max = h.scrollHeight - h.clientHeight;
      prog.style.width = (max > 0 ? (h.scrollTop / max) * 100 : 0) + '%';
      rafPending = false;
    });
  }
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ---------- REVEALS ---------- */
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) {
      if (e.isIntersecting) {
        e.target.classList.add('in');
        io.unobserve(e.target);
      }
    });
  }, { threshold: 0.12 });
  document.querySelectorAll('.rv').forEach(function (el) { io.observe(el); });

  /* ---------- COUNTERS ---------- */
  var cio = new IntersectionObserver(function (es) {
    es.forEach(function (e) {
      if (!e.isIntersecting) return;
      var el = e.target;
      var target = +el.dataset.count || 0;
      if (reduceMotion) {
        el.textContent = target;
      } else {
        var t0 = performance.now();
        (function step(now) {
          var k = Math.min((now - t0) / 1400, 1);
          el.textContent = Math.round(target * (1 - Math.pow(1 - k, 3)));
          if (k < 1) requestAnimationFrame(step);
        })(t0);
      }
      cio.unobserve(el);
    });
  }, { threshold: 0.5 });
  document.querySelectorAll('[data-count]').forEach(function (el) { cio.observe(el); });

  /* ---------- CATALOG FIRST + SEARCH / FILTER ---------- */
  var heroEl = document.querySelector('.hero');
  var catalogEl = document.getElementById('all');
  if (heroEl && catalogEl) heroEl.after(catalogEl);

  var cardIndex = [];

  function initCatalog() {
    var grid = document.getElementById('grid');
    var search = document.getElementById('cat-search');
    var chips = document.getElementById('cat-chips');
    var result = document.getElementById('cat-result');
    var count = document.getElementById('cat-count');
    if (!grid || !search || !chips) return;

    var cards = [].slice.call(grid.querySelectorAll('.proj'));
    // Build each card's search string once, not on every keystroke.
    cards.forEach(function (card) {
      cardIndex.push({
        el: card,
        tags: (card.dataset.tags || '').split(' ').filter(Boolean),
        hay: ((card.dataset.name || '') + ' ' + (card.dataset.tags || '') + ' ' + (card.textContent || '')).toLowerCase()
      });
    });

    var active = 'all';

    function apply() {
      var q = search.value.trim().toLowerCase();
      var visible = 0;
      for (var i = 0; i < cardIndex.length; i++) {
        var c = cardIndex[i];
        var ok = (!q || c.hay.indexOf(q) !== -1) && (active === 'all' || c.tags.indexOf(active) !== -1);
        c.el.hidden = !ok;
        if (ok) visible++;
      }
      if (count) count.textContent = visible;
      if (result) {
        result.textContent = visible === cards.length
          ? 'Showing all ' + cards.length + ' Railway projects'
          : visible + ' of ' + cards.length + ' projects' +
            (active === 'all' ? '' : ' · ' + active) +
            (q ? ' · “' + search.value.trim() + '”' : '');
      }
    }

    var t = null;
    search.addEventListener('input', function () {
      clearTimeout(t);
      t = setTimeout(apply, 80);
    });

    chips.addEventListener('click', function (event) {
      var button = event.target.closest('.chip');
      if (!button) return;
      active = button.dataset.tag || 'all';
      chips.querySelectorAll('.chip').forEach(function (chip) {
        chip.classList.toggle('on', chip === button);
      });
      apply();
    });

    apply();
  }

  /* ---------- BUILD CARDS ---------- */
  function cardHTML(p, special) {
    var shot = p.shot
      ? '<div class="shot"><img loading="lazy" decoding="async" width="640" height="400" src="' + p.shot + '" alt="' + p.name + ' screenshot" onerror="this.parentElement.classList.add(\'noimg\');this.remove()"></div>'
      : '<div class="shot noimg"></div>';
    var badges = (p.top_pick ? '<span class="pick">★ TOP PICK</span>' : '') +
      ((p.tags || []).indexOf('byok') !== -1 ? '<span class="byok-badge">🔑 BYOK</span>' : '') +
      (special ? '<span class="pick">◆ FEATURED</span>' : '');
    return badges + shot + '<div class="body"><h3>' + p.name + '</h3><p>' + p.desc + '</p>' +
      '<div class="tags">' + (p.tags || []).map(function (t) { return '<span class="tag">' + t + '</span>'; }).join('') + '</div></div>' +
      '<div class="go">↗</div>';
  }

  function makeCard(p, i, special) {
    var a = document.createElement('a');
    a.className = 'proj rv' + (special ? ' special' : '');
    a.href = p.url;
    a.target = '_blank';
    a.rel = 'noopener';
    a.dataset.name = p.name.toLowerCase();
    a.dataset.tags = (p.tags || []).join(' ').toLowerCase();
    a.style.transitionDelay = (i % 3 * 70) + 'ms';
    a.innerHTML = cardHTML(p, special);
    return a;
  }

  fetch('projects.json')
    .then(function (r) { return r.json(); })
    .then(function (data) {
      var grid = document.getElementById('grid');
      var frag = document.createDocumentFragment();
      (data.projects || []).forEach(function (p, i) {
        var a = makeCard(p, i, false);
        frag.appendChild(a);
        io.observe(a);
      });
      grid.appendChild(frag);

      var grid2 = document.getElementById('grid2');
      if (grid2 && data.netlify_projects) {
        var specials = data.netlify_projects.filter(function (p) { return p.special; });
        var normal = data.netlify_projects.filter(function (p) { return !p.special; });

        if (specials.length) {
          var sp = document.createElement('div');
          sp.className = 'special-row';
          specials.forEach(function (p, i) {
            var a = makeCard(p, i, true);
            sp.appendChild(a);
            io.observe(a);
          });
          grid2.parentNode.insertBefore(sp, grid2);
        }

        var frag2 = document.createDocumentFragment();
        normal.forEach(function (p, i) {
          var a = makeCard(p, i, false);
          frag2.appendChild(a);
          io.observe(a);
        });
        grid2.appendChild(frag2);
      }

      initCatalog();

      // One honest count for the whole archive, so the hero stats, the catalog
      // and the film meter cannot read as three different totals.
      var rail = (data.projects || []).length;
      var net = (data.netlify_projects || []).length;
      var ac = document.getElementById('archive-count');
      if (ac) ac.textContent = rail + ' on Railway · ' + net + ' from the Netlify era · ' + (rail + net) + ' apps in all';
    })
    .catch(function (err) { console.error('grid load failed', err); });

  /* ---------- HERO SCRAMBLE (skipped for reduced motion) ---------- */
  var h1 = document.querySelector('.hero h1 .grad');
  if (h1 && !reduceMotion) {
    var finalText = h1.textContent;
    var glyphs = '!<>-_\\/[]{}—=+*^?#01';
    var frame = 0;
    var scramble = setInterval(function () {
      frame++;
      h1.textContent = finalText.split('').map(function (c, i) {
        if (c === ' ') return ' ';
        if (frame > i * 2.2 + 6) return c;
        return glyphs[Math.floor(Math.random() * glyphs.length)];
      }).join('');
      if (frame > finalText.length * 2.2 + 8) {
        clearInterval(scramble);
        h1.textContent = finalText;
      }
    }, 34);
    setTimeout(function () {
      clearInterval(scramble);
      h1.textContent = finalText;
    }, 1800);
  }
})();
