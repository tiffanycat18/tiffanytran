(function () {
  'use strict';

  /* =========================================================
     FILM PAGE
     1. The film: a silent, looping preview with rounded corners.
        Click (or Enter) plays it full screen from the start, with
        sound and the usual controls. Leaving full screen returns
        to the silent preview.
     2. The frames: a grid of stills. Click one to see it large.
        There, click the left / right half (or ← / →, or swipe) for the
        previous / next still; The small X (or Esc, or a click
        beside the picture) returns to the grid. Every enlarged still keeps the
        same size.
     ========================================================= */

  var fillLayout = window.matchMedia('(min-width: 768px) and (min-height: 601px)');
  var phone = window.matchMedia('(max-width: 767px)');

  /* ---------- 1. The film ---------- */
  Array.prototype.forEach.call(document.querySelectorAll('.film-hero'), function (section) {
    var box = section.querySelector('.film-hero__media');
    var v = box && box.querySelector('video');
    if (!v) return;

    var watching = false;   // true while the film plays with sound and controls
    var inView = true;

    v.muted = true;
    v.defaultMuted = true;
    v.loop = true;
    v.playsInline = true;
    v.controls = false;
    v.disablePictureInPicture = true;

    // The box takes the video's own shape, so nothing is cropped
    function setRatio() {
      if (v.videoWidth) box.style.setProperty('--ratio', (v.videoWidth / v.videoHeight).toFixed(4));
    }
    var aw = parseFloat(v.getAttribute('width')), ah = parseFloat(v.getAttribute('height'));
    if (aw > 0 && ah > 0) box.style.setProperty('--ratio', (aw / ah).toFixed(4));
    v.addEventListener('loadedmetadata', setRatio);
    setRatio();

    function quietPlay() {
      var p = v.play();
      if (p && p.catch) p.catch(function () {});
    }

    function isFull() {
      var fe = document.fullscreenElement || document.webkitFullscreenElement;
      return fe === v || !!v.webkitDisplayingFullscreen;
    }

    // Back to the silent, looping preview
    function preview() {
      watching = false;
      v.controls = false;
      v.muted = true;
      v.loop = true;
      box.classList.remove('is-watching');
      if (inView && !document.hidden) quietPlay(); else v.pause();
    }

    // Play the film properly: from the start, sound on, controls, full screen
    function watch() {
      if (watching) return;
      watching = true;
      box.classList.add('is-watching');
      v.loop = false;
      v.controls = true;
      v.muted = false;
      try { v.currentTime = 0; } catch (e) {}
      var p = v.play();
      if (p && p.catch) p.catch(function () { v.muted = true; quietPlay(); });

      if (v.requestFullscreen && document.fullscreenEnabled !== false) {
        var r = v.requestFullscreen();
        if (r && r.catch) r.catch(function () { if (v.webkitEnterFullscreen) v.webkitEnterFullscreen(); });
      } else if (v.webkitRequestFullscreen) {
        v.webkitRequestFullscreen();
      } else if (v.webkitEnterFullscreen) {
        v.webkitEnterFullscreen();            // iPhone
      }
      // If full screen isn't possible at all, it simply plays here with controls.
    }

    box.addEventListener('click', function () { if (!watching) watch(); });
    box.addEventListener('keydown', function (e) {
      if (watching || e.target !== box) return;
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); watch(); }
    });

    function onFullChange() { if (watching && !isFull()) preview(); }
    document.addEventListener('fullscreenchange', onFullChange);
    document.addEventListener('webkitfullscreenchange', onFullChange);
    v.addEventListener('webkitendfullscreen', function () { if (watching) preview(); });   // iPhone
    v.addEventListener('ended', function () {
      if (!watching) return;
      if (isFull()) {
        var exit = document.exitFullscreen || document.webkitExitFullscreen;
        if (exit) exit.call(document);
      }
      preview();
    });

    // Only play the preview while it's on screen
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        if (isFull()) return;
        inView = entries[0].isIntersecting;
        if (watching) { if (!inView) v.pause(); return; }
        if (inView && !document.hidden) quietPlay(); else v.pause();
      }, { threshold: 0.25 }).observe(box);
    }
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { if (!watching) v.pause(); }
      else if (inView && !watching) quietPlay();
    });
  });

  /* ---------- 2. The frames ---------- */
  Array.prototype.forEach.call(document.querySelectorAll('.film-gallery'), function (section) {
    var stage = section.querySelector('.film-gallery__stage');
    var grid = stage && stage.querySelector('.film-grid');
    if (!grid) return;
    var frames = Array.prototype.slice.call(grid.querySelectorAll('img'));
    var n = frames.length;
    if (!n) return;

    var current = -1;

    function ratioOf(img) {
      if (img.naturalWidth) return img.naturalWidth / img.naturalHeight;
      var w = parseFloat(img.getAttribute('width')), h = parseFloat(img.getAttribute('height'));
      return (w > 0 && h > 0) ? w / h : 2.2;
    }

    frames.forEach(function (img, i) {
      img.classList.add('film-grid__frame');
      img.tabIndex = 0;
      img.setAttribute('role', 'button');
      img.setAttribute('aria-label', (img.alt || 'Frame ' + (i + 1)) + ', view larger');
      img.addEventListener('click', function () { open(i); });
      img.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(i); }
      });
      if (!img.complete) img.addEventListener('load', function () { if (i === 0) layout(); });
    });

    /* the large view: two pictures, so moving between stills is a crossfade */
    var viewer = document.createElement('div');
    viewer.className = 'film-viewer';
    viewer.setAttribute('role', 'dialog');
    viewer.setAttribute('aria-label', 'Film still');
    viewer.tabIndex = -1;            // takes focus when open, so ← / → and Esc work straight away
    viewer.innerHTML =
      '<div class="film-viewer__frame">' +
        '<button class="film-viewer__close" type="button" aria-label="Close, back to all frames">' +
          '<svg width="9" height="9" viewBox="0 0 9 9" aria-hidden="true"><path d="M.5.5l8 8M8.5.5l-8 8" fill="none" stroke="currentColor" stroke-width=".9" stroke-linecap="round"/></svg>' +
        '</button>' +
        '<img class="film-viewer__img" alt="">' +
        '<img class="film-viewer__img" alt="">' +
      '</div>';
    stage.appendChild(viewer);
    var frameBox = viewer.querySelector('.film-viewer__frame');
    var pics = viewer.querySelectorAll('.film-viewer__img');
    var big = pics[0];            // the picture showing
    var closeBtn = viewer.querySelector('.film-viewer__close');

    /* sizes: the grid fits the screen; the large still fits the grid's space */
    function layout() {
      // every cell takes the shape of the first still (film frames share one shape)
      var r = ratioOf(frames[0]);
      grid.style.setProperty('--frame-ratio', r.toFixed(4));
      var cols = phone.matches ? 2 : (n <= 24 ? 4 : n <= 40 ? 5 : 6);
      grid.style.setProperty('--cols', cols);

      if (fillLayout.matches) {
        var cs = getComputedStyle(grid);
        var gap = parseFloat(cs.columnGap) || 0, rgap = parseFloat(cs.rowGap) || 0;
        var rows = Math.ceil(n / cols);
        var W = stage.clientWidth, H = stage.clientHeight;
        var cell = Math.min((W - (cols - 1) * gap) / cols, (H - (rows - 1) * rgap) / rows * r);
        grid.style.width = Math.floor(cell * cols + (cols - 1) * gap) + 'px';
      } else {
        grid.style.width = '';
      }
      sizeViewer();
    }

    // Every enlarged still sits in the same frame (the shape of the first
    // still, like the grid cells), so stepping through never changes its size.
    function sizeViewer() {
      if (current < 0) return;
      var r = ratioOf(frames[0]);
      if (phone.matches) {
        frameBox.style.width = '';
        frameBox.style.height = '';
        frameBox.style.aspectRatio = String(r);
        return;
      }
      frameBox.style.aspectRatio = '';
      var maxW = grid.offsetWidth || stage.clientWidth;
      var maxH = stage.clientHeight;
      var w = Math.min(maxW, maxH * r);
      frameBox.style.width = Math.round(w) + 'px';
      frameBox.style.height = Math.round(w / r) + 'px';
    }

    function barHeight() {
      return parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--bar')) || 0;
    }

    function srcOf(i) { return frames[i].currentSrc || frames[i].src; }

    // get the stills either side ready, so stepping is instant
    function warmAround(i) {
      [i - 1, i + 1].forEach(function (k) {
        var f = frames[(k + n) % n];
        if (!f.complete) { f.loading = 'eager'; }
        var im = new Image();
        im.src = srcOf((k + n) % n);
      });
    }

    // put still i into picture `pic`, then call done() once it's ready (max 1.5s)
    function load(pic, i, done) {
      var src = srcOf(i), fired = false;
      var go = function () { if (!fired) { fired = true; done(); } };
      pic.alt = frames[i].alt || '';
      if (pic.getAttribute('src') !== src) pic.src = src;
      if (pic.complete && pic.naturalWidth) return go();
      pic.addEventListener('load', go, { once: true });
      pic.addEventListener('error', go, { once: true });
      setTimeout(go, 1500);
    }

    var openToken = 0;
    function open(i) {
      var token = ++openToken;
      // no crossfade inside the viewer on opening: the whole view fades in
      frameBox.classList.add('no-fade');
      Array.prototype.forEach.call(pics, function (p) { p.classList.remove('is-active', 'is-leaving'); });
      big.classList.add('is-active');
      load(big, i, function () {
        if (token !== openToken) return;
        current = i;
        sizeViewer();
        stage.classList.add('is-viewing');
        viewer.focus({ preventScroll: true });
        void frameBox.offsetWidth;
        frameBox.classList.remove('no-fade');
        warmAround(i);
        if (phone.matches) {
          // phones: the grid makes way for the still, so bring it into view
          var top = stage.getBoundingClientRect().top + window.pageYOffset - barHeight() - 12;
          window.scrollTo({ top: Math.max(0, top), behavior: 'instant' });
        }
      });
    }

    // ← / →: the previous / next still, looping round at either end
    function step(d) {
      if (current < 0 || n < 2) return;
      var i = (current + d + n) % n;
      var token = ++openToken;
      var next = big === pics[0] ? pics[1] : pics[0];
      current = i;
      load(next, i, function () {
        if (token !== openToken) return;
        var prev = big;
        Array.prototype.forEach.call(pics, function (p) { p.classList.remove('is-leaving'); });
        prev.classList.remove('is-active');
        prev.classList.add('is-leaving');
        next.classList.add('is-active');
        big = next;
        sizeViewer();
        warmAround(i);
      });
    }

    function close() {
      if (current < 0) return;
      openToken++;
      var f = frames[current];
      current = -1;
      stage.classList.remove('is-viewing');
      frameBox.classList.remove('is-prev', 'is-next');
      f.focus({ preventScroll: true });
      if (phone.matches) f.scrollIntoView({ block: 'center', behavior: 'instant' });
    }

    // Which half of the picture is the pointer over? -1 = left, 1 = right
    function sideOf(x) {
      var r = frameBox.getBoundingClientRect();
      return x < r.left + r.width / 2 ? -1 : 1;
    }

    closeBtn.addEventListener('click', close);

    // ← / → cursor over the picture (desktop), like the slideshows
    frameBox.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse' || n < 2 || e.target.closest('.film-viewer__close')) {
        frameBox.classList.remove('is-prev', 'is-next');
        return;
      }
      var side = sideOf(e.clientX);
      frameBox.classList.toggle('is-prev', side === -1);
      frameBox.classList.toggle('is-next', side === 1);
    });
    frameBox.addEventListener('pointerleave', function () {
      frameBox.classList.remove('is-prev', 'is-next');
    });

    // swipes on phones
    var down = null, swiped = false;
    viewer.addEventListener('pointerdown', function (e) {
      down = { x: e.clientX, y: e.clientY, type: e.pointerType };
      swiped = false;
    });
    viewer.addEventListener('pointerup', function (e) {
      if (!down) return;
      var dx = e.clientX - down.x, dy = e.clientY - down.y;
      if (down.type !== 'mouse' && Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        swiped = true;
        step(dx < 0 ? 1 : -1);
      }
      down = null;
    });

    viewer.addEventListener('click', function (e) {
      if (swiped) { swiped = false; return; }
      if (e.target.closest('.film-viewer__close')) return;
      if (!e.target.closest('.film-viewer__frame')) return close();   // beside the picture
      step(sideOf(e.clientX));                                          // left half = back, right half = next
    });

    document.addEventListener('keydown', function (e) {
      if (current < 0) return;
      if (e.key === 'Escape') close();
      else if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !e.altKey && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        step(e.key === 'ArrowRight' ? 1 : -1);
      }
    });

    layout();
    if (window.ResizeObserver) new ResizeObserver(layout).observe(stage);
    else window.addEventListener('resize', layout);
  });
})();
