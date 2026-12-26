/* Shared by the TV page and the phone page. */
(function () {
  'use strict';
  var F = window.Game = {};
  var B = window.Boards;

  // Change this to rename the game everywhere.
  F.TITLE = 'FRIEND CLUE';
  // Shown small on the start screens. Goes up with every change; CHANGELOG.md says what each one was.
  F.VERSION = '1.10.0';

  F.$ = function (sel, root) { return (root || document).querySelector(sel); };
  F.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  F.plural = function (n, one, many) { return n + ' ' + (n === 1 ? one : (many || one + 's')); };
  F.clock = function (ms) {
    var s = Math.max(0, Math.ceil(ms / 1000)), m = Math.floor(s / 60), h = Math.floor(m / 60);
    s = s % 60; m = m % 60;
    return (h ? h + ':' + (m < 10 ? '0' : '') : '') + m + ':' + (s < 10 ? '0' : '') + s;
  };

  F.store = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) { /* private mode */ } }
  };

  /* ---- live connection with automatic reconnect ---- */
  F.connect = function (opts) {
    var ws = null, timer = null, tries = 0, stopped = false;
    var myBuild = document.documentElement.getAttribute('data-build');
    function freshCheck() {
      if (!myBuild || !window.fetch) return;
      fetch('/version', { cache: 'no-store' }).then(function (r) { return r.ok ? r.text() : ''; }).then(function (v) {
        if (!/^[0-9a-f]{12}$/.test(v) || v === myBuild) return;
        var last = Number(F.store.get('clue.reloadAt', 0));
        if (Date.now() - last < 30000) return;
        F.store.set('clue.reloadAt', Date.now());
        try { sessionStorage.setItem('clue.auto', '1'); } catch (e) { /* private mode */ }
        location.reload();
      }).catch(function () { /* offline: try again next time */ });
    }
    function open() {
      timer = null;
      if (stopped) return;
      try {
        ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws');
      } catch (e) { return retry(); }
      var mine = ws;
      mine.onopen = function () {
        tries = 0;
        freshCheck();
        if (opts.onStatus) opts.onStatus(true);
        var h = opts.hello && opts.hello();
        if (h) mine.send(JSON.stringify(h));
      };
      mine.onmessage = function (e) {
        var m; try { m = JSON.parse(e.data); } catch (err) { return; }
        opts.onMessage(m);
      };
      mine.onclose = function () {
        if (ws !== mine) return;
        if (opts.onStatus) opts.onStatus(false);
        retry();
      };
      mine.onerror = function () { try { mine.close(); } catch (e) { /* ignore */ } };
    }
    function retry() {
      if (stopped || timer) return;
      timer = setTimeout(open, Math.min(4000, 300 + 500 * tries++));
    }
    var api = {
      send: function (m) {
        if (ws && ws.readyState === 1) { ws.send(JSON.stringify(m)); return true; }
        return false;
      },
      stop: function () { stopped = true; if (timer) clearTimeout(timer); try { ws.close(); } catch (e) { /* ignore */ } }
    };
    open();
    setInterval(function () { api.send({ t: 'ping' }); }, 20000);
    setInterval(function () { try { fetch('/health').catch(function () {}); freshCheck(); } catch (e) { /* ignore */ } }, 4 * 60 * 1000);
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && !stopped && (!ws || ws.readyState > 1)) {
        if (timer) { clearTimeout(timer); timer = null; }
        tries = 0; open();
      }
    });
    return api;
  };

  /* ---- keep the screen awake while the game is open ---- */
  F.stayAwake = function () {
    var lock = null;
    function ask() {
      if (!navigator.wakeLock || document.hidden) return;
      try { navigator.wakeLock.request('screen').then(function (l) { lock = l; }).catch(function () {}); } catch (e) { /* not allowed here */ }
    }
    ask();
    document.addEventListener('visibilitychange', function () { if (!document.hidden) ask(); });
    document.addEventListener('click', function () { if (!lock) ask(); }, { passive: true });
  };

  /* ---- shrink text until it fits ---- */
  F.fit = function (el, min) {
    el.style.fontSize = '';
    var size = parseFloat(getComputedStyle(el).fontSize);
    var floor = min || size * 0.45;
    var guard = 0;
    while (el.scrollWidth > el.clientWidth + 1 && size > floor && guard++ < 60) {
      size -= Math.max(1, size * 0.05);
      el.style.fontSize = size + 'px';
    }
  };

  /* ---- motion helpers ---- */
  var calm = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  F.motionOK = function () { return !(calm && calm.matches); };
  F.anim = function (el, frames, opts) {
    if (!el || !el.animate || !F.motionOK()) return null;
    try { return el.animate(frames, opts); } catch (e) { return null; }
  };
  F.bump = function (el, scale) {
    return F.anim(el, [{ transform: 'scale(1)' }, { transform: 'scale(' + (scale || 1.2) + ')', offset: 0.4 }, { transform: 'scale(1)' }],
      { duration: 380, easing: 'cubic-bezier(.3, 1.3, .5, 1)' });
  };
  F.shake = function (el) {
    return F.anim(el, [0, -6, 12, -18, 18, -14, 12, -8, 4, 0].map(function (x) { return { transform: 'translateX(' + x + 'px)' }; }), { duration: 480, easing: 'ease-out' });
  };

  /* ---- redraw a block of HTML without throwing away what is already on screen ----
     data-key="..." (or an id) marks an element as "the same one" between redraws.
     data-live means "leave my contents alone": a script is animating them. */
  function keyOf(n) { return n.nodeType === 1 ? (n.getAttribute('data-key') || n.id || null) : null; }
  function morphKids(from, to) {
    var want = {}, cur = from.firstChild, next = to.firstChild, n, k, hit, c, clear;
    function id(x) { var kk = keyOf(x); return kk ? x.nodeName + '|' + kk : null; }
    function drop(x) { if (x === cur) cur = cur.nextSibling; from.removeChild(x); }
    for (n = to.firstChild; n; n = n.nextSibling) if (id(n)) want[id(n)] = 1;
    while (next) {
      n = next; next = next.nextSibling;
      while (cur && id(cur) && !want[id(cur)]) drop(cur);
      k = id(n); hit = null;
      for (c = cur; c; c = c.nextSibling) if (k ? id(c) === k : (!id(c) && c.nodeName === n.nodeName)) { hit = c; break; }
      if (hit && hit !== cur) {
        clear = true;
        for (c = cur; c !== hit; c = c.nextSibling) if (id(c) && want[id(c)]) { clear = false; break; }
        if (clear) while (cur !== hit) drop(cur);
      }
      if (hit) {
        if (hit === cur) cur = cur.nextSibling; else from.insertBefore(hit, cur);
        morphNode(hit, n);
      } else from.insertBefore(n, cur);
    }
    while (cur) drop(cur);
  }
  function morphNode(a, b) {
    if (a.nodeType !== 1) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; return; }
    var i, at, name;
    for (i = a.attributes.length - 1; i >= 0; i--) {
      name = a.attributes[i].name;
      if (!b.hasAttribute(name) && name.indexOf('data-fx-') !== 0) a.removeAttribute(name);
    }
    for (i = 0; i < b.attributes.length; i++) {
      at = b.attributes[i];
      if (a.getAttribute(at.name) !== at.value) a.setAttribute(at.name, at.value);
    }
    if (a.nodeName === 'INPUT' || a.nodeName === 'TEXTAREA' || a.nodeName === 'SELECT') {
      if (document.activeElement !== a) { var v = b.getAttribute('value') || ''; if (a.value !== v) a.value = v; }
      return;
    }
    if (a.hasAttribute('data-live')) return;
    // SVG drawn once (the board) is left alone unless its key changes.
    if (a.hasAttribute('data-static')) return;
    morphKids(a, b);
  }
  F.morph = function (root, html) {
    var t = document.createElement('template');
    t.innerHTML = html;
    morphKids(root, t.content);
  };

  /* Buttons stay pressed for a beat even on a quick tap, so every tap is felt. */
  F.pressFx = function () {
    var held = null, t0 = 0;
    function release() {
      var b = held; held = null;
      if (b) setTimeout(function () { b.removeAttribute('data-fx-press'); }, Math.max(0, 110 - (performance.now() - t0)));
    }
    document.addEventListener('pointerdown', function (e) {
      var b = e.target.closest ? e.target.closest('button, a.tvbtn, a.link, .tap') : null;
      if (!b || b.disabled) return;
      if (held && held !== b) held.removeAttribute('data-fx-press');
      held = b; t0 = performance.now();
      b.setAttribute('data-fx-press', '');
    }, { passive: true });
    ['pointerup', 'pointercancel', 'blur'].forEach(function (ev) { addEventListener(ev, release, { passive: true }); });
    document.addEventListener('touchstart', function () {}, { passive: true });
  };

  /* ---- dialogs styled like the game (instead of the browser's own) ----
     F.dialog({ title, text, html, buttons: [{ label, kind, value }], input: { placeholder, value, maxlength } })
     resolves with the button's value (and, with an input, { value, text }). */
  F.dialog = function (o) {
    return new Promise(function (resolve) {
      var back = document.createElement('div');
      back.className = 'dlg-back';
      var h = '<div class="dlg" role="dialog">' + (o.title ? '<h2>' + F.esc(o.title) + '</h2>' : '') + (o.text ? '<p>' + F.esc(o.text) + '</p>' : '') + (o.html || '');
      if (o.input) h += '<input class="dlg-in" maxlength="' + (o.input.maxlength || 40) + '" placeholder="' + F.esc(o.input.placeholder || '') + '" value="' + F.esc(o.input.value || '') + '">';
      h += '<div class="dlg-row">' + (o.buttons || [{ label: 'OK', kind: 'pri', value: true }]).map(function (b, i) { return '<button class="dlg-btn ' + (b.kind || '') + '" data-i="' + i + '">' + F.esc(b.label) + '</button>'; }).join('') + '</div></div>';
      back.innerHTML = h;
      document.body.appendChild(back);
      var inp = back.querySelector('.dlg-in');
      function done(v) { back.classList.add('out'); setTimeout(function () { back.remove(); }, 180); resolve(v); }
      back.addEventListener('click', function (e) {
        var b = e.target.closest('.dlg-btn');
        if (b) { var bt = (o.buttons || [{ value: true }])[Number(b.getAttribute('data-i'))]; done(inp ? { value: bt.value, text: inp.value } : bt.value); }
        else if (e.target === back && !o.input) done(o.cancel === undefined ? false : o.cancel);
      });
      if (inp) { setTimeout(function () { inp.focus(); inp.select(); }, 60); inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { var pri = (o.buttons || []).findIndex(function (b) { return b.kind === 'pri'; }); done({ value: pri >= 0 ? o.buttons[pri].value : true, text: inp.value }); } }); }
      addEventListener('keydown', function esc(e) { if (e.key === 'Escape' && back.parentNode) { done(o.cancel === undefined ? false : o.cancel); removeEventListener('keydown', esc); } });
    });
  };
  F.confirm = function (title, text, okLabel, danger) {
    return F.dialog({ title: title, text: text, buttons: [{ label: okLabel || 'OK', kind: danger ? 'red' : 'pri', value: true }, { label: 'Cancel', kind: 'ghost', value: false }] });
  };

  /* ---- sound effects, synthesized so there are no audio files to load ---- */
  F.sfx = (function () {
    var ctx = null, muted = false, master = null;
    function ac() {
      if (!ctx) {
        var C = window.AudioContext || window.webkitAudioContext;
        if (C) { ctx = new C(); master = ctx.createGain(); master.gain.value = muted ? 0 : 1; master.connect(ctx.destination); }
      }
      if (ctx && ctx.state === 'suspended') ctx.resume();
      return ctx;
    }
    function tone(o) {
      var c = ac(); if (!c || muted) return;
      var t = c.currentTime + (o.t || 0), d = o.d || 0.3;
      var osc = c.createOscillator(), g = c.createGain();
      osc.type = o.type || 'sine';
      osc.frequency.setValueAtTime(o.f, t);
      if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t + d);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(o.g || 0.3, t + (o.a || 0.012));
      if (o.hold) g.gain.setValueAtTime(o.g || 0.3, t + d - 0.06);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      osc.connect(g); g.connect(master);
      osc.start(t); osc.stop(t + d + 0.05);
    }
    function noise(t, d, g, freq, q) {
      var c = ac(); if (!c || muted) return;
      var n = Math.floor(c.sampleRate * d), buf = c.createBuffer(1, n, c.sampleRate), data = buf.getChannelData(0);
      for (var i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / n);
      var src = c.createBufferSource(), f = c.createBiquadFilter(), gn = c.createGain();
      src.buffer = buf; f.type = 'bandpass'; f.frequency.value = freq || 2500; f.Q.value = q || 1.2;
      gn.gain.value = g;
      src.connect(f); f.connect(gn); gn.connect(master);
      src.start(c.currentTime + (t || 0));
    }
    function bell(f, t, g) {
      tone({ f: f, t: t, d: 1.0, g: g }); tone({ f: f * 2, t: t, d: 0.6, g: g * 0.35 }); tone({ f: f * 3.01, t: t, d: 0.3, g: g * 0.15 });
    }
    return {
      unlock: ac,
      ctx: ac,
      mute: function (v) { muted = v; if (master) master.gain.setTargetAtTime(v ? 0 : 1, ctx.currentTime, 0.03); },
      isMuted: function () { return muted; },
      step: function () { noise(0, 0.035, 0.3, 900); tone({ f: 160, type: 'triangle', d: 0.05, g: 0.08 }); },          // a footstep in the hall
      dice: function () { for (var i = 0; i < 6; i++) noise(i * 0.07, 0.04, 0.5, 900 + i * 300); tone({ f: 420, type: 'square', t: 0.42, d: 0.06, g: 0.08 }); },
      door: function () { tone({ f: 180, f2: 120, type: 'sawtooth', d: 0.5, g: 0.05 }); tone({ f: 240, f2: 200, type: 'triangle', t: 0.05, d: 0.4, g: 0.06 }); noise(0.42, 0.06, 0.6, 500); },  // a creaky door
      secret: function () { tone({ f: 110, f2: 55, type: 'sine', d: 1.0, g: 0.25 }); noise(0, 0.9, 0.25, 300, 0.6); tone({ f: 660, f2: 1320, type: 'sine', t: 0.3, d: 0.6, g: 0.05 }); },
      turn: function () { tone({ f: 523, type: 'sine', d: 0.12, g: 0.12 }); tone({ f: 784, type: 'sine', t: 0.12, d: 0.3, g: 0.12 }); },
      join: function () { tone({ f: 660, d: 0.09, g: 0.14 }); tone({ f: 990, t: 0.08, d: 0.2, g: 0.14 }); },
      // A suggestion: a low, suspicious motif.
      suggest: function () { [220, 262, 247, 196].forEach(function (f, i) { tone({ f: f, type: 'triangle', t: i * 0.16, d: i === 3 ? 0.7 : 0.2, g: 0.16 }); }); tone({ f: 55, type: 'sine', d: 1.2, g: 0.3 }); },
      no: function () { tone({ f: 330, type: 'square', d: 0.08, g: 0.06 }); tone({ f: 247, type: 'square', t: 0.09, d: 0.14, g: 0.06 }); },       // someone can't disprove it
      show: function () { noise(0, 0.25, 0.4, 3500, 0.8); tone({ f: 880, type: 'sine', t: 0.18, d: 0.25, g: 0.08 }); tone({ f: 1175, type: 'sine', t: 0.26, d: 0.3, g: 0.07 }); },   // a card slides across
      flip: function () { noise(0, 0.08, 0.5, 4500); tone({ f: 1320, type: 'triangle', t: 0.05, d: 0.2, g: 0.08 }); },
      deal: function () { for (var i = 0; i < 8; i++) noise(i * 0.09, 0.05, 0.35, 3800 + (i % 3) * 400); },
      sting: function () { tone({ f: 98, type: 'sawtooth', d: 1.4, g: 0.2, hold: true }); tone({ f: 104, type: 'sawtooth', d: 1.4, g: 0.15, hold: true }); tone({ f: 1568, f2: 196, type: 'square', d: 0.5, g: 0.06 }); noise(0, 0.6, 0.6, 200, 0.5); },   // nobody could disprove it
      drum: function (secs) { var n = Math.round((secs || 3) * 14); for (var i = 0; i < n; i++) noise(i / 14, 0.06, 0.35 + 0.5 * i / n, 180, 0.7); tone({ f: 65, type: 'sine', t: n / 14, d: 0.8, g: 0.4 }); },   // a drum roll before the envelope opens
      right: function () {
        [392, 523, 659, 784, 1047].forEach(function (f, i) { tone({ f: f, type: 'triangle', t: i * 0.1, d: i === 4 ? 1.4 : 0.18, g: 0.24 }); });
        [262, 330, 392, 523].forEach(function (f) { tone({ f: f, type: 'sawtooth', t: 0.45, d: 1.3, g: 0.05 }); });
        bell(2093, 0.5, 0.1);
      },
      wrong: function () { tone({ f: 155, type: 'sawtooth', d: 0.7, g: 0.22, hold: true }); tone({ f: 146, type: 'sawtooth', d: 0.7, g: 0.18, hold: true }); tone({ f: 110, type: 'square', t: 0.7, d: 0.9, g: 0.15, hold: true }); },
      escape: function () { [392, 370, 349, 311, 294].forEach(function (f, i) { tone({ f: f, type: 'sawtooth', t: i * 0.25, d: i === 4 ? 1.3 : 0.28, g: 0.13 }); }); tone({ f: 73, type: 'sine', t: 1.0, d: 1.6, g: 0.3 }); },   // the killer got away
      tick: function () { tone({ f: 1000, type: 'square', d: 0.04, g: 0.08 }); },
      ping: function () { tone({ f: 1760, type: 'sine', d: 0.1, g: 0.14 }); tone({ f: 2349, type: 'sine', t: 0.1, d: 0.25, g: 0.12 }); },
      thunder: function () { noise(0, 1.6, 1.0, 120, 0.4); noise(0.05, 0.4, 0.7, 600, 0.6); tone({ f: 50, f2: 30, type: 'triangle', d: 1.8, g: 0.35 }); },
      shake: function () { for (var i = 0; i < 4; i++) noise(i * 0.09, 0.05, 0.4, 1500 + i * 200); },
      // The start of a game: a few bars of something ominous.
      intro: function () {
        [[220, 0], [262, 0.35], [247, 0.7], [208, 1.05], [220, 1.6]].forEach(function (n) { tone({ f: n[0], type: 'triangle', t: n[1], d: n[1] === 1.6 ? 1.6 : 0.34, g: 0.15 }); });
        [110, 131, 165].forEach(function (f) { tone({ f: f, type: 'sawtooth', t: 1.6, d: 1.8, g: 0.05 }); });
        tone({ f: 55, type: 'sine', d: 3.2, g: 0.25, a: 0.5 });
      }
    };
  })();

  /* ---- drawings ---- */

  // The classic six weapons as line drawings; the other boards use emoji.
  var ART = {
    candlestick: '<path d="M22 58h20M25 58c0-5 3-6 7-6s7 1 7 6" fill="#d9a441" stroke="#6b4a12" stroke-width="2"/><rect x="29" y="26" width="6" height="26" fill="#d9a441" stroke="#6b4a12" stroke-width="2"/><path d="M23 26h18l-3 4H26z" fill="#d9a441" stroke="#6b4a12" stroke-width="2"/><rect x="28" y="12" width="8" height="14" rx="1" fill="#fff6dc" stroke="#6b4a12" stroke-width="2"/><path d="M32 2c4 5 4 8 0 10-4-2-4-5 0-10z" fill="#ff9f1c" stroke="#a24b00" stroke-width="1.5"/>',
    knife: '<path d="M10 54 38 26l6 6-28 28c-3 1-6-2-6-6z" fill="#7a4a24" stroke="#3b2210" stroke-width="2"/><path d="M38 26 56 6c2 6-2 16-8 22l-4 4z" fill="#dfe6ec" stroke="#4a5560" stroke-width="2"/><path d="M34 22l12 12" stroke="#3b2210" stroke-width="3"/>',
    pipe: '<rect x="10" y="26" width="44" height="12" rx="3" transform="rotate(-35 32 32)" fill="#9aa3ab" stroke="#3d454c" stroke-width="2"/><rect x="6" y="24" width="10" height="16" rx="2" transform="rotate(-35 32 32)" fill="#7d868e" stroke="#3d454c" stroke-width="2"/><rect x="48" y="24" width="10" height="16" rx="2" transform="rotate(-35 32 32)" fill="#7d868e" stroke="#3d454c" stroke-width="2"/>',
    revolver: '<path d="M6 22h40l2-4h8v8H30l-2 4h-6z" fill="#5d6670" stroke="#22282e" stroke-width="2"/><circle cx="26" cy="28" r="7" fill="#7b858f" stroke="#22282e" stroke-width="2"/><path d="M14 30h10l-4 24h-10z" fill="#6e4426" stroke="#2e1a0c" stroke-width="2"/><path d="M26 36c2 6 0 8-4 8" fill="none" stroke="#22282e" stroke-width="2"/>',
    rope: '<g fill="none" stroke="#a87b3e" stroke-width="5" stroke-linecap="round"><ellipse cx="32" cy="40" rx="20" ry="10"/><ellipse cx="32" cy="34" rx="16" ry="8"/><path d="M48 36c6-8 4-22-6-28"/></g><g fill="none" stroke="#6b4a1e" stroke-width="1.4" stroke-dasharray="2 3"><ellipse cx="32" cy="40" rx="20" ry="10"/><ellipse cx="32" cy="34" rx="16" ry="8"/></g>',
    wrench: '<path d="M44 6a12 12 0 0 0-10 16L8 48a5 5 0 0 0 8 8l26-26A12 12 0 0 0 58 20l-8 4-6-6 4-8z" fill="#aab3bb" stroke="#3d454c" stroke-width="2" stroke-linejoin="round"/>'
  };
  // An icon is an emoji, 'svg:name' (a line drawing above) or 'art:Name' (a painted card from
  // icons.js, which fills whatever box it's put in).
  F.isArt = function (icon) { return !!(icon && icon.indexOf('art:') === 0 && window.ClueIcons && window.ClueIcons[icon.slice(4)]); };
  F.icon = function (icon) {
    if (F.isArt(icon)) return '<span class="art-pic">' + window.ClueIcons[icon.slice(4)] + '</span>';
    if (icon && icon.indexOf('svg:') === 0) { var a = ART[icon.slice(4)]; if (a) return '<svg class="ico" viewBox="0 0 64 64" aria-hidden="true">' + a + '</svg>'; }
    return '<span class="emo">' + F.esc(icon || '❓') + '</span>';
  };
  // The same icon as bare SVG markup for dropping into a bigger SVG (the phone's map), or null for emoji.
  F.iconSvgInner = function (icon) {
    var html = null;
    if (F.isArt(icon)) html = window.ClueIcons[icon.slice(4)];
    else if (icon && icon.indexOf('svg:') === 0 && ART[icon.slice(4)]) html = ART[icon.slice(4)];
    else return null;
    return html.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
  };
  // A suspect: a colored medallion with their portrait or emoji, or a plain silhouette.
  F.suspectArt = function (theme, i) {
    var c = B.SUSPECT_COLORS[i], s = theme.suspects[i];
    var inner = s && F.isArt(s.icon) ? F.icon(s.icon)
      : s && s.icon ? '<span class="emo">' + F.esc(s.icon) + '</span>'
      : '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="24" r="12" fill="' + c.ink + '" opacity=".85"/><path d="M10 60c2-14 11-21 22-21s20 7 22 21z" fill="' + c.ink + '" opacity=".85"/></svg>';
    return '<span class="med" style="--c1:' + c.c1 + ';--c2:' + c.c2 + '">' + inner + '</span>';
  };
  F.cardArt = function (theme, c) {
    var kind = B.cardKind(c), x = B.cardOf(theme, c);
    if (x && F.isArt(x.icon)) return F.icon(x.icon);
    if (kind === 'suspect') return F.suspectArt(theme, B.cardIndex(c));
    return F.icon(x && x.icon);
  };
  F.KIND = { suspect: 'SUSPECT', weapon: 'WEAPON', room: 'ROOM' };
  // A playing card. size: '' | 'sm' | 'lg'. opts.back draws the back instead.
  F.cardHtml = function (theme, c, opts) {
    opts = opts || {};
    if (opts.back) return '<div class="ccard back ' + (opts.size || '') + '"' + (opts.key ? ' data-key="' + opts.key + '"' : '') + '><i>?</i></div>';
    var kind = B.cardKind(c), x = B.cardOf(theme, c), col = kind === 'suspect' ? B.SUSPECT_COLORS[B.cardIndex(c)] : null;
    var nm = x ? x.name : '?', longest = Math.max.apply(null, nm.split(' ').map(function (w) { return w.length; }));
    var fit = nm.length > 17 || longest > 10 ? ' xlong' : nm.length > 11 || longest > 8 ? ' long' : '';
    return '<div class="ccard ' + kind + fit + ' ' + (opts.size || '') + (opts.cls ? ' ' + opts.cls : '') + '"' + (opts.key ? ' data-key="' + opts.key + '"' : '') + (opts.attrs || '') +
      (col ? ' style="--c1:' + col.c1 + ';--c2:' + col.c2 + '"' : '') + '><small>' + F.KIND[kind] + '</small><div class="art"><span class="win">' + F.cardArt(theme, c) + '</span></div><b>' + F.esc(x ? x.name : '?') + '</b></div>';
  };

  // The game's mark: a magnifying glass over a question mark.
  F.WORDS = '<span class="words">FRIEND CLUE</span>';

  // The recap's chart: how many cards each detective still had to suspect, suggestion by suggestion,
  // if they had used everything they saw and heard. Three left is one of each: case solved.
  // w and h are the drawing's size, k scales the lettering (1 on a phone, 2 on the TV).
  F.trailChart = function (s, w, h, k) {
    var pts = (s.game && s.game.trail) || [], ids = s.game.order.filter(function (id) { return s.players.some(function (p) { return p.id === id; }); });
    if (pts.length < 2 || !ids.length) return '';
    var L = 34 * k, R = 96 * k, T = 12 * k, Bm = 26 * k, top = 18, n1 = pts[pts.length - 1].n;
    var X = function (n) { return L + (w - L - R) * n / n1; }, Y = function (v) { return h - Bm - (h - T - Bm) * (v - 3) / (top - 3); };
    var o = '<svg class="trail" viewBox="0 0 ' + w + ' ' + h + '" data-l="' + L + '" data-r="' + (w - R) + '" role="img" aria-label="Cards still under suspicion, by suggestion" font-family="Libre Baskerville, Georgia, serif" font-size="' + 11.5 * k + '">';
    [3, 8, 13, 18].forEach(function (v) { o += '<path d="M' + L + ' ' + Y(v) + ' H' + (w - R) + '" stroke="' + (v === 3 ? '#e9c56e' : '#ffffff') + '" stroke-opacity="' + (v === 3 ? .8 : .13) + '" stroke-width="' + k + '"/><text x="' + (L - 8 * k) + '" y="' + (Y(v) + 4 * k) + '" text-anchor="end" fill="' + (v === 3 ? '#e9c56e' : '#c9b98f') + '">' + v + '</text>'; });
    o += '<text x="' + L + '" y="' + (h - 5 * k) + '" fill="#c9b98f">The deal</text><text x="' + (w - R) + '" y="' + (h - 5 * k) + '" text-anchor="end" fill="#c9b98f">Suggestion ' + n1 + '</text>';
    var ends = ids.map(function (id, i) {
      var c = B.SUSPECT_COLORS[s.game.players[id].suspect].c1, last = pts[pts.length - 1].by[id], nudge = (i - (ids.length - 1) / 2) * 1.6 * k;   // so equal lines sit side by side
      o += '<path d="M' + pts.map(function (q) { return X(q.n).toFixed(1) + ' ' + (Y(q.by[id]) + nudge).toFixed(1); }).join('L') + '" fill="none" stroke="' + c + '" stroke-width="' + 2.3 * k + '" stroke-linejoin="round"/><circle cx="' + X(n1) + '" cy="' + (Y(last) + nudge) + '" r="' + 4 * k + '" fill="' + c + '" stroke="#0b1510" stroke-width="' + 1.5 * k + '"/>';
      return { y: Y(last) + nudge, c: c, name: s.players.filter(function (p) { return p.id === id; })[0].name };
    }).sort(function (a, b) { return a.y - b.y; });
    // Names that would sit on top of each other are nudged apart, then back up off the bottom.
    var gap = 15 * k, i;
    for (i = 1; i < ends.length; i++) ends[i].y = Math.max(ends[i].y, ends[i - 1].y + gap);
    for (i = ends.length - 1; i >= 0; i--) ends[i].y = Math.min(ends[i].y, i === ends.length - 1 ? h - Bm : ends[i + 1].y - gap);
    ends.forEach(function (e) { o += '<rect x="' + (w - R + 9 * k) + '" y="' + (e.y - 4 * k) + '" width="' + 8 * k + '" height="' + 8 * k + '" rx="' + 2 * k + '" fill="' + e.c + '"/><text x="' + (w - R + 21 * k) + '" y="' + (e.y + 4 * k) + '" fill="#f1e6c8">' + F.esc(e.name.length > 8 ? e.name.slice(0, 7) + '…' : e.name) + '</text>'; });
    return o + '<path class="at" d="" stroke="#f1e6c8" stroke-width="' + k + '" stroke-dasharray="' + 3 * k + ' ' + 3 * k + '"/></svg>';
  };
  // Who had seen and heard enough to name the killer, and when.
  F.crackedText = function (s) {
    var c = s.game.cracked || {}, name = function (id) { var p = s.players.filter(function (x) { return x.id === id; })[0]; return p ? p.name : '?'; };
    var got = s.game.order.filter(function (id) { return c[id] != null; }).sort(function (a, b) { return c[a] - c[b]; });
    return got.length ? got.map(function (id) { return name(id) + (c[id] ? ' had enough to name it after suggestion ' + c[id] : ' could name it from the deal'); }).join('. ') + '.' : 'Nobody had seen enough to be certain.';
  };

  F.LOGO = '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><circle cx="42" cy="42" r="31" fill="#f4ead5" stroke="#1a0a06" stroke-width="5"/><circle cx="42" cy="42" r="31" fill="none" stroke="#c9a050" stroke-width="9"/><path d="M64 64l24 24" stroke="#1a0a06" stroke-width="17" stroke-linecap="round"/><path d="M64 64l24 24" stroke="#8e1420" stroke-width="10" stroke-linecap="round"/><text x="42" y="56" text-anchor="middle" font-family="Anton, Impact, sans-serif" font-size="40" fill="#1d140c">?</text></svg>';

  /* ---- the board ---- */

  var CELL = 40;
  F.CELL = CELL;
  F.BOARD_W = B.COLS * CELL; F.BOARD_H = B.ROWS * CELL;

  // Where a piece goes, in board pixels. In a room every suspect has its own spot along the
  // bottom and every weapon its own spot above them, so nothing ever jumps around.
  F.spot = function (at, slot, isWeapon) {
    if (!at) return null;
    if (at.r == null) return { x: at.x * CELL + CELL / 2, y: at.y * CELL + CELL / 2 };
    var r = B.ROOMS[at.r], X = r.x * CELL, Y = r.y * CELL, W = r.w * CELL, H = r.h * CELL;
    var step = Math.min(34, (W - 14) / 6), x0 = X + W / 2 - step * 2.5;
    return { x: x0 + slot * step, y: Y + H - (isWeapon ? 58 : 22) };
  };

  F.FRAME = 40;
  // The whole board as one SVG, drawn from Camden's board designs (see decor.js). The viewBox
  // starts 40 px outside the field so the frame and the suspects' alcoves are part of it.
  F.boardSvg = function (theme, opts) {
    var lookId = (theme && (theme.look || theme.id)) || 'classic';
    return window.Decor.board(window.Decor.SKINS[lookId] ? lookId : 'classic', theme, B, opts);
  };
})();

/* ---- Game Night: back to the hub ----
   The same block is at the end of common.js in every game on Game Night, so the way back looks
   and works the same everywhere. On a phone the house button sits in the game's own top bar
   when there is one (GN.dock), otherwise in a corner. On the TV it is a small "Game Night" tab at
   the top that fades out until someone moves the mouse. If this page is in a room, it asks first.
   The only line that differs between games is GN below. */
(function () {
  'use strict';
  var HUB = 'https://friendgamenight.onrender.com/';
  var GN = { phone: 'top-left', tv: 'top-center', dock: '.view.on .bar-l', before: '', cls: '' };
  // phone/tv: top-left, top-center, top-right, bottom-left… for the loose button.
  // dock: selectors (comma = try in order) for a bar on the phone page to sit in; before: put it
  // in front of this child (else first); cls: the game's own small round button class.
  if (window.__gnHome) return;
  window.__gnHome = true;

  // Know whether this page is in a room: any live connection means leaving needs a yes.
  var socks = [];
  var Native = window.WebSocket;
  if (Native) {
    var Wrapped = function (url, protocols) {
      var s = protocols === undefined ? new Native(url) : new Native(url, protocols);
      socks.push(s);
      return s;
    };
    Wrapped.prototype = Native.prototype;
    ['CONNECTING', 'OPEN', 'CLOSING', 'CLOSED'].forEach(function (k) { Wrapped[k] = Native[k]; });
    window.WebSocket = Wrapped;
  }
  function inRoom() {
    socks = socks.filter(function (s) { return s.readyState === 0 || s.readyState === 1; });
    return socks.length > 0;
  }

  function start() {
    if (!document.body || document.getElementById('gn-home')) return;
    var tv = /^\/tv(\.html)?\/?$/.test(location.pathname);
    var pos = (tv ? GN.tv : GN.phone) || 'top-left';
    var v = pos.split('-');
    var side = v[1] === 'center' ? 'left:50%;margin-left:-58px' : v[1] + ':calc(10px + env(safe-area-inset-' + v[1] + ',0px))';

    var css = document.createElement('style');
    css.textContent =
      '#gn-home{position:fixed;' + v[0] + ':calc(10px + env(safe-area-inset-' + v[0] + ',0px));' + side + ';' +
      'z-index:45;display:flex;align-items:center;gap:7px;height:36px;min-width:36px;padding:0 9px;box-sizing:border-box;margin:0;' +
      'border:1px solid rgba(255,255,255,.28);border-radius:999px;background:rgba(7,11,36,.62);color:#fff;cursor:pointer;' +
      'font:700 13px/1 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;letter-spacing:.01em;-webkit-tap-highlight-color:transparent;' +
      'backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);box-shadow:0 2px 10px rgba(0,0,0,.3);opacity:.8;transition:opacity .35s,transform .15s}' +
      '#gn-home:hover,#gn-home:focus-visible{opacity:1}#gn-home:active{transform:scale(.94)}' +
      '#gn-home:focus-visible{outline:2px solid #F7C948;outline-offset:2px}' +
      '#gn-home svg{width:18px;height:18px;flex:none;display:block}' +
      '#gn-home span{display:none;white-space:nowrap}' +
      '#gn-home.gn-tv{height:40px;padding:0 14px 0 11px;font-size:15px}#gn-home.gn-tv span{display:inline}' +
      '#gn-home.gn-tv.gn-rest{opacity:0;pointer-events:none}#gn-home.gn-off{display:none}' +
      '#gn-dock{flex:none;cursor:pointer;-webkit-tap-highlight-color:transparent;padding:0;vertical-align:middle}' +
      '#gn-dock.gn-plain{display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;margin:0 8px 0 0;border-radius:50%;' +
      'border:1px solid rgba(255,255,255,.3);background:rgba(255,255,255,.1);color:inherit}' +
      '#gn-dock svg{width:1.15em;height:1.15em;display:block;margin:auto}#gn-dock.gn-plain svg{width:17px;height:17px}' +
      '#gn-dock:focus-visible{outline:2px solid #F7C948;outline-offset:2px}' +
      '#gn-sheet{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:20px;' +
      'background:rgba(4,6,20,.72);backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px);animation:gnIn .18s ease-out;' +
      'font:16px/1.4 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}' +
      '#gn-sheet .gn-box{width:100%;max-width:340px;background:#0E1542;color:#fff;border:2px solid #2B3784;border-radius:18px;padding:22px 20px 18px;' +
      'text-align:center;box-shadow:0 20px 60px rgba(0,0,0,.55)}' +
      '#gn-sheet h2{margin:0 0 8px;font-size:20px;font-weight:800;color:#fff;letter-spacing:0;text-transform:none}' +
      '#gn-sheet p{margin:0 0 18px;font-size:15px;color:#C9CFF2}' +
      '#gn-sheet button{display:block;width:100%;margin:0 0 10px;padding:13px 16px;border-radius:12px;font-family:inherit;font-size:16px;font-weight:800;line-height:1.2;cursor:pointer;' +
      'letter-spacing:0;text-transform:none;-webkit-tap-highlight-color:transparent}' +
      '#gn-sheet .gn-go{background:#F7C948;color:#070B24;border:0;box-shadow:0 3px 0 #B8901E}' +
      '#gn-sheet .gn-stay{background:transparent;color:#fff;border:1px solid #2B3784;margin:0}' +
      '#gn-sheet button:focus-visible{outline:2px solid #fff;outline-offset:2px}' +
      '@keyframes gnIn{from{opacity:0}to{opacity:1}}' +
      '@media print{#gn-home,#gn-sheet{display:none}}';
    document.head.appendChild(css);

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'gn-home';
    if (tv) btn.className = 'gn-tv';
    btn.setAttribute('aria-label', 'Back to Game Night');
    btn.title = 'Back to Game Night to switch games';
    btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M3 11.2 12 4l9 7.2"/><path d="M5.5 9.6V20h4.8v-5.6h3.4V20h4.8V9.6"/></svg><span>Game Night</span>';
    document.body.appendChild(btn);

    // On the TV the button rests out of sight and comes back when the mouse moves.
    if (tv) {
      var rest = null;
      var wake = function () {
        btn.classList.remove('gn-rest');
        clearTimeout(rest);
        rest = setTimeout(function () { if (document.activeElement !== btn) btn.classList.add('gn-rest'); }, 4000);
      };
      ['mousemove', 'mousedown', 'touchstart', 'keydown'].forEach(function (e) { window.addEventListener(e, wake, { passive: true }); });
      btn.addEventListener('blur', wake);
      wake();
      clearTimeout(rest);
      rest = setTimeout(function () { btn.classList.add('gn-rest'); }, 8000);
    }

    // Phone: sit in the game's own top bar while one is on screen. Games redraw their bars, so
    // keep putting it back; the loose corner button shows only when there is no bar to sit in.
    var HOUSE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M3 11.2 12 4l9 7.2"/><path d="M5.5 9.6V20h4.8v-5.6h3.4V20h4.8V9.6"/></svg>';
    if (!tv && GN.dock) {
      var dock = document.createElement('button');
      dock.type = 'button';
      dock.id = 'gn-dock';
      dock.className = GN.cls || 'gn-plain';
      dock.setAttribute('aria-label', 'Back to Game Night');
      dock.title = 'Back to Game Night to switch games';
      dock.innerHTML = HOUSE;
      dock.addEventListener('click', press);
      var seen = function (el) { return !!(el && el.offsetParent !== null); };
      var place = function () {
        var sels = GN.dock.split(','), host = null, i, list, j;
        for (i = 0; i < sels.length && !host; i++) {
          list = document.querySelectorAll(sels[i]);
          for (j = 0; j < list.length; j++) if (seen(list[j])) { host = list[j]; break; }
        }
        if (host) {
          var ref = GN.before ? host.querySelector(':scope > ' + GN.before) : host.firstChild;
          if (dock.parentNode !== host || (ref && dock.nextSibling !== ref && ref !== dock)) host.insertBefore(dock, ref || null);
        } else if (dock.parentNode) dock.parentNode.removeChild(dock);
        var on = seen(dock);
        if (btn.classList.contains('gn-off') !== on) btn.classList.toggle('gn-off', on);
      };
      new MutationObserver(place).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden'] });
      place();
    }

    function go() {
      try { window.location.replace(HUB); } catch (e) { window.location.href = HUB; }
    }

    function ask() {
      if (document.getElementById('gn-sheet')) return;
      var back = document.activeElement;
      var wrap = document.createElement('div');
      wrap.id = 'gn-sheet';
      wrap.setAttribute('role', 'dialog');
      wrap.setAttribute('aria-modal', 'true');
      wrap.setAttribute('aria-labelledby', 'gn-head');
      wrap.innerHTML = '<div class="gn-box"><h2 id="gn-head">Switch games?</h2><p>' +
        (tv ? 'This screen goes back to Game Night. Anyone still playing loses the big screen for this game.'
            : 'This phone leaves the game and goes back to Game Night. Everyone else keeps playing.') +
        '</p><button type="button" class="gn-go">Back to Game Night</button><button type="button" class="gn-stay">Stay in this game</button></div>';
      function close() {
        document.removeEventListener('keydown', key, true);
        if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
        if (back && back.focus) try { back.focus(); } catch (e) { /* gone */ }
      }
      function key(e) {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
        else if (e.key === 'Tab') {
          var b = wrap.querySelectorAll('button'), first = b[0], last = b[b.length - 1];
          if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
          else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        }
        e.stopPropagation();
      }
      wrap.querySelector('.gn-go').onclick = go;
      wrap.querySelector('.gn-stay').onclick = close;
      wrap.addEventListener('click', function (e) { if (e.target === wrap) close(); });
      ['pointerdown', 'touchstart', 'mousedown', 'keyup', 'keypress'].forEach(function (t) {
        wrap.addEventListener(t, function (e) { e.stopPropagation(); });
      });
      document.addEventListener('keydown', key, true);
      document.body.appendChild(wrap);
      wrap.querySelector('.gn-stay').focus();
    }

    function press(e) {
      e.preventDefault();
      e.stopPropagation();
      if (inRoom()) ask(); else go();
    }
    btn.addEventListener('click', press);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();

/* ---- Game Night profiles (same block in every game; master copy in the Game-Night repo, profiles/gnp-block.js) ----
   Lets a phone play as a Game Night profile so the game's result is saved to that person's stats.
   - The hub hands the profile over in the address (#gnp=...); it is kept on this phone.
   - Guest is the default. A switch appears wherever the page has <div class="gnp-slot"></div>
     (the join screen). The choice is remembered on this phone.
   - The page adds GNP.token() to its join messages; '' means guest.
   - An input with data-gnp-name gets the profile's name when the player picks their profile. */
(function () {
  'use strict';
  if (window.GNP) return;
  var HUB = 'https://friendgamenight.onrender.com';
  var KEY = 'gn-profile', USE = 'gn-profile-use';
  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function put(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* private mode */ } }
  function read() {
    try {
      var p = JSON.parse(get(KEY) || 'null');
      return p && /^[0-9a-f]{32,64}$/.test(p.token || '') ? { token: p.token, name: String(p.name || '').slice(0, 16), emoji: String(p.emoji || '🙂').slice(0, 8) } : null;
    } catch (e) { return null; }
  }
  // The hub sends #gnp=<base64 of {"token","name","emoji"}> (or #gnp=out to sign out here).
  (function fromHash() {
    var m = /(?:^#|&)gnp=([^&]*)/.exec(location.hash || '');
    if (!m) return;
    if (m[1] === 'out') { put(KEY, null); put(USE, null); }
    else {
      try {
        var b = m[1].replace(/-/g, '+').replace(/_/g, '/');
        var p = JSON.parse(decodeURIComponent(escape(atob(b))));
        if (p && /^[0-9a-f]{32,64}$/.test(p.token || '')) {
          put(KEY, JSON.stringify({ token: p.token, name: p.name, emoji: p.emoji }));
          if (p.use) put(USE, '1');   // came back from signing in on the hub to play as themselves
        }
      } catch (e) { /* bad link: ignore */ }
    }
    var rest = (location.hash || '').replace(/^#/, '').split('&').filter(function (s) { return !/^gnp=/.test(s); }).join('&');
    try { history.replaceState(history.state, '', location.pathname + location.search + (rest ? '#' + rest : '')); } catch (e) { /* old browser */ }
  })();

  var GNP = window.GNP = {
    profile: read,
    using: function () { return !!read() && get(USE) === '1'; },
    token: function () { var p = read(); return p && get(USE) === '1' ? p.token : ''; },
    use: function (on) { put(USE, on ? '1' : '0'); paint(); },
    signInLink: function () { return HUB + '/#profile=' + encodeURIComponent(location.origin + location.pathname + location.search); }
  };

  var css = '.gnp{margin:12px auto 4px;max-width:340px;text-align:center;font:inherit;font-size:14px;line-height:1.3}' +
    '.gnp-seg{display:flex;gap:0;border-radius:999px;padding:3px;background:rgba(127,127,127,.18);border:1px solid rgba(127,127,127,.35)}' +
    '.gnp-seg button{flex:1;min-width:0;border:0;border-radius:999px;padding:9px 10px;background:transparent;color:inherit;font:inherit;font-weight:700;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;opacity:.75}' +
    '.gnp-seg button[aria-pressed="true"]{background:rgba(255,255,255,.92);color:#111;opacity:1;box-shadow:0 1px 3px rgba(0,0,0,.25)}' +
    '.gnp-note{margin-top:6px;opacity:.7;font-size:12.5px}.gnp a{color:inherit;opacity:.8;text-decoration:underline;text-underline-offset:2px}';
  function addCss() {
    if (document.getElementById('gnp-css')) return;
    var s = document.createElement('style'); s.id = 'gnp-css'; s.textContent = css;
    (document.head || document.documentElement).appendChild(s);
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function fill(slot) {
    var p = read(), using = GNP.using(), html;
    if (!p) {
      html = '<div class="gnp-note"><a href="' + esc(GNP.signInLink()) + '">Track your stats with a Game Night profile</a></div>';
    } else {
      html = '<div class="gnp-seg" role="group" aria-label="Play as">' +
        '<button type="button" data-gnp="0" aria-pressed="' + !using + '">Guest</button>' +
        '<button type="button" data-gnp="1" aria-pressed="' + using + '">' + esc(p.emoji + ' ' + p.name) + '</button></div>' +
        '<div class="gnp-note">' + (using ? 'This game will be saved to your stats.' : 'Guest games aren\u2019t saved. Pick your profile to save stats.') + '</div>';
    }
    var key = (p ? p.token.slice(0, 6) + using : 'none');
    if (slot.getAttribute('data-gnp-key') === key) return;
    slot.setAttribute('data-gnp-key', key);
    if (slot.classList) slot.classList.add('gnp');
    slot.innerHTML = html;
    var bs = slot.querySelectorAll('button[data-gnp]');
    for (var i = 0; i < bs.length; i++) bs[i].onclick = function (e) {
      e.preventDefault();
      var on = this.getAttribute('data-gnp') === '1', prof = read();
      GNP.use(on);
      var ins = document.querySelectorAll('input[data-gnp-name]'), input = ins[ins.length - 1];
      if (input && prof) {
        if (on && (!input.value || input.value === input.getAttribute('data-gnp-was'))) { input.value = prof.name.slice(0, input.maxLength > 0 ? input.maxLength : 16); input.setAttribute('data-gnp-was', input.value); try { input.dispatchEvent(new Event('input', { bubbles: true })); } catch (e2) { /* old browser */ } }
      }
    };
  }
  function paint() {
    var slots = document.querySelectorAll('.gnp-slot');
    if (!slots.length) return;
    addCss();
    for (var i = 0; i < slots.length; i++) fill(slots[i]);
  }
  GNP.paint = paint;
  function start() {
    paint();
    if (window.MutationObserver) new MutationObserver(function () { paint(); }).observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  window.addEventListener('storage', function (e) { if (e.key === KEY || e.key === USE) { var s = document.querySelectorAll('.gnp-slot'); for (var i = 0; i < s.length; i++) s[i].removeAttribute('data-gnp-key'); paint(); } });
})();
