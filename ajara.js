/**
 * ╔══════════════════════════════════════════════════════════════════╗
 * ║   AJARA BIRTHDAY — CINEMATIC JS ENGINE  v1.0                    ║
 * ║                                                                  ║
 * ║   Modules:                                                       ║
 * ║   CONFIG · STATE · DOM                                           ║
 * ║   HapticEngine · AudioSynth                                      ║
 * ║   ThreeBG · ParticleCanvas · CSSParticles                        ║
 * ║   Cursor · SceneBG · ScrollManager                               ║
 * ║   CameraEngine · NavDots · Animations                            ║
 * ║   GestureEngine · TapInteractions                                ║
 * ║   LightboxEngine · TimelineEngine                                ║
 * ║   PuzzleGame · EasterEggEngine                                   ║
 * ║   BokehExtra · Loading · ResizeHandler                           ║
 * ║   KeyboardNav · SceneOrchestrator · Boot                         ║
 * ╚══════════════════════════════════════════════════════════════════╝
 *
 * Depends on  : GSAP 3 + ScrollTrigger, Three.js r128 (all CDN)
 * Audio       : Web Audio API — zero MP3 files needed
 * Targets     : ajara.html  +  ajara.css
 */

(function () {
  'use strict';

  /* ══════════════════════════════════════════════════════════════════
     ████  CONFIG
  ══════════════════════════════════════════════════════════════════ */
  const CONFIG = {

    /** Scene order matches id= attributes in HTML */
    scenes: [
      'scene-landing', 'scene-1', 'scene-2', 'scene-gallery',
      'scene-3', 'scene-4', 'scene-5',
      'scene-timeline', 'scene-game', 'scene-final',
    ],

    /**
     * Per-scene colour config:
     * [Three.js particle hex, body-bg-radial-from, body-bg-radial-to]
     * Progresses from bright blue (landing) → deep dark (final reveal)
     */
    sceneBg: [
      [ 0x7ec8f5, '#0d2a4a', '#0a1e38' ],   // 0: landing     — bright
      [ 0x6ab8f0, '#0a2040', '#081830' ],   // 1: tumbuh
      [ 0x4aa0e0, '#082038', '#060e20' ],   // 2: berjalan
      [ 0x2a7ac0, '#061830', '#040c1e' ],   // 3: gallery
      [ 0x1a5a98, '#051428', '#030a18' ],   // 4: kuat
      [ 0x0f3e70, '#040e1e', '#020810' ],   // 5: dicintai
      [ 0x0a2848, '#030a16', '#010610' ],   // 6: cukup
      [ 0x071830, '#020810', '#010508' ],   // 7: timeline
      [ 0x050e20, '#010810', '#000408' ],   // 8: game
      [ 0x030812, '#000610', '#000306' ],   // 9: final       — deep dark
    ],

    lineStagger:     0.58,   // seconds between each script line fade-in
    particleCount:   window.innerWidth < 768 ? 18 : 32,
    hapticSupport:   'vibrate' in navigator,

    /** Puzzle emoji tiles + solved order */
    puzzleTiles:  [ '🌙', '✨', '💙', '🌸', '💛', '🌿', '⭐', '🦋' ],
    puzzleAnswer: [ '🌙', '✨', '💙', '🌸', '💛', '🌿', '⭐', '🦋', '' ],

    /** Piano note frequencies for AudioSynth (Hz) */
    pianoNotes: {
      C3: 130.81, G3: 196.00, C4: 261.63,
      E4: 329.63, G4: 392.00, C5: 523.25,
      E5: 659.25, G5: 783.99, C6: 1046.5,
    },

    /** Ambient pad frequencies (drone) */
    ambientFreqs: [ 65.4, 87.3, 110, 130.8, 174.6 ],
  };


  /* ══════════════════════════════════════════════════════════════════
     ████  STATE
  ══════════════════════════════════════════════════════════════════ */
  const STATE = {
    currentSceneIdx:  0,
    audioEnabled:     false,
    audioCtxReady:    false,
    puzzleSolved:     false,

    /* Mouse / touch position — normalised -1 → +1 */
    mouseX: 0, mouseY: 0,
    /* Raw pixels — for cursor & ring */
    rawX: 0, rawY: 0,
    /* Cursor ring lerp position */
    ringX: 0, ringY: 0,

    easterEgg1Found:  false,   // triple-tap anywhere
    easterEgg2Found:  false,   // long-hold on final scene

    reducedMotion:    window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    isMobile:         window.matchMedia('(hover: none)').matches,
  };


  /* ══════════════════════════════════════════════════════════════════
     ████  DOM CACHE
  ══════════════════════════════════════════════════════════════════ */
  const DOM = {
    loading:        document.getElementById('loading-screen'),
    loaderFill:     document.getElementById('loader-fill'),
    bgCanvas:       document.getElementById('bg-canvas'),
    progressBar:    document.getElementById('progress-bar'),
    sceneNav:       document.getElementById('scene-nav'),
    sceneDots:      document.querySelectorAll('.scene-dot'),
    audioToggle:    document.getElementById('audio-toggle'),
    cursorDot:      document.getElementById('cursor-dot'),
    cursorRing:     document.getElementById('cursor-ring'),
    cinematicOvl:   document.getElementById('cinematic-overlay'),
    lightbox:       document.getElementById('gallery-lightbox'),
    lightboxImg:    document.getElementById('lightbox-img'),
    lightboxCap:    document.getElementById('lightbox-caption'),
    lightboxClose:  document.getElementById('lightbox-close'),
    puzzleGrid:     document.getElementById('puzzle-grid'),
    puzzleSolvedEl: document.getElementById('puzzle-solved'),
    gameSkip:       document.getElementById('game-skip'),
    scrollCta:      document.getElementById('scroll-cta'),
    bokehCont:      document.getElementById('bokeh-container'),
    landingPart:    document.getElementById('landing-particles-css'),
    finalSig:       document.getElementById('final-signature'),
    allSections:    document.querySelectorAll('section[data-scene-id]'),
  };


  /* ══════════════════════════════════════════════════════════════════
     ████  MODULE: HAPTIC ENGINE
     Wraps navigator.vibrate with named pattern presets.
     Silently no-ops on desktop or unsupported browsers.
  ══════════════════════════════════════════════════════════════════ */
  const HapticEngine = {

    /** Named vibration patterns (ms) */
    _patterns: {
      light:   [ 10 ],
      medium:  [ 20 ],
      heavy:   [ 40 ],
      double:  [ 10, 50, 10 ],
      success: [ 10, 30, 60 ],
      reveal:  [  5, 20,  5, 20, 10 ],
    },

    pulse(type) {
      if (!CONFIG.hapticSupport) return;
      try {
        navigator.vibrate(this._patterns[type] || [ 10 ]);
      } catch (_) { /* silently ignore */ }
    },
  };


  /* ══════════════════════════════════════════════════════════════════
     ████  MODULE: AUDIO SYNTH
     100% Web Audio API — no MP3 files needed.
     Generates soft piano notes, a lush ambient pad drone,
     and a cinematic final reveal chord on demand.
  ══════════════════════════════════════════════════════════════════ */
  const AudioSynth = {
    ctx:             null,
    masterGain:      null,
    ambientNodes:    [],
    _ambientRunning: false,

    /* ── Boot AudioContext on first user gesture ── */
    boot() {
      if (this.ctx) return;
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 0;
        this.masterGain.connect(this.ctx.destination);
        STATE.audioCtxReady = true;
      } catch (e) {
        console.warn('[AudioSynth] Web Audio unavailable:', e);
      }
    },

    /* ── Smooth master gain fade ── */
    _fadeMaster(targetVal, durationSec) {
      if (!this.masterGain) return;
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
      this.masterGain.gain.linearRampToValueAtTime(targetVal, now + (durationSec || 1.5));
    },

    /* ── Play a single soft piano note ──
       Adds a slightly detuned chorus oscillator for warmth.
    */
    _note(freq, vol, decaySec, type) {
      if (!this.ctx || !STATE.audioEnabled) return;
      const ctx   = this.ctx;
      const now   = ctx.currentTime;
      const gain  = vol || 0.15;
      const decay = decaySec || 2.0;

      const mkOsc = (f, v, d, t) => {
        const osc = ctx.createOscillator();
        const g   = ctx.createGain();
        osc.type = t || 'sine';
        osc.frequency.value = f;
        g.gain.setValueAtTime(0, now);
        g.gain.linearRampToValueAtTime(v, now + 0.016);
        g.gain.exponentialRampToValueAtTime(0.001, now + d);
        osc.connect(g).connect(this.masterGain);
        osc.start(now);
        osc.stop(now + d + 0.06);
      };

      mkOsc(freq,        gain,         decay      );  // main
      mkOsc(freq * 1.003, gain * 0.35, decay * 0.8);  // chorus detune
    },

    /* ── Start ambient drone pad ──
       Low-frequency harmonic drone using C minor pentatonic.
       Adds a slow LFO tremolo to each oscillator for movement.
    */
    _startAmbient() {
      if (!this.ctx || this._ambientRunning) return;
      this._ambientRunning = true;

      CONFIG.ambientFreqs.forEach((freq, i) => {
        try {
          const osc  = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          const lfo  = this.ctx.createOscillator();
          const lfog = this.ctx.createGain();

          osc.type = 'sine';
          osc.frequency.value = freq;
          gain.gain.value = 0.020 - i * 0.003;  // quieter harmonics

          lfo.frequency.value = 0.07 + i * 0.02; // very slow tremolo
          lfog.gain.value = 0.005;

          lfo.connect(lfog).connect(gain.gain);
          osc.connect(gain).connect(this.masterGain);

          lfo.start();
          osc.start();
          this.ambientNodes.push(osc, lfo);
        } catch (_) { /* skip */ }
      });
    },

    /* ── Stop ambient drone ── */
    _stopAmbient() {
      this.ambientNodes.forEach(n => { try { n.stop(); } catch (_) {} });
      this.ambientNodes   = [];
      this._ambientRunning = false;
    },

    /* ── Named audio cues ── */
    playCue(name) {
      if (!STATE.audioEnabled || !this.ctx) return;
      if (this.ctx.state === 'suspended') this.ctx.resume();

      const N = CONFIG.pianoNotes;
      const cues = {
        /* Subtle, barely perceptible */
        scroll: () => this._note(N.E4, 0.035, 0.5),

        /* Light tap feedback */
        tap: () => this._note(N.C5, 0.07, 0.8),

        /* Two-note chime — reveal hidden message */
        reveal: () => {
          this._note(N.G5, 0.11, 1.6);
          setTimeout(() => this._note(N.C6, 0.08, 1.8), 160);
        },

        /* Rising arpeggio — open lightbox */
        open: () => {
          [ N.C5, N.E5, N.G5 ].forEach((f, i) =>
            setTimeout(() => this._note(f, 0.07, 1.0), i * 80)
          );
        },

        /* Full 4-note success chord — puzzle solved */
        solved: () => {
          [ N.C5, N.E5, N.G5, N.C6 ].forEach((f, i) =>
            setTimeout(() => this._note(f, 0.12, 2.2), i * 60)
          );
        },
      };

      if (cues[name]) cues[name]();
    },

    /* ── Cinematic final reveal chord ──
       Cm maj7 voicing spread over 7 notes, rolled slowly upward.
    */
    playFinalChord() {
      if (!STATE.audioEnabled || !this.ctx) return;
      if (this.ctx.state === 'suspended') this.ctx.resume();

      const chord = [
        { f: 130.81, delay:   0, vol: 0.17, decay: 5.0 },
        { f: 196.00, delay: 120, vol: 0.13, decay: 4.5 },
        { f: 261.63, delay: 240, vol: 0.11, decay: 4.0 },
        { f: 329.63, delay: 360, vol: 0.09, decay: 3.8 },
        { f: 392.00, delay: 480, vol: 0.08, decay: 3.5 },
        { f: 523.25, delay: 600, vol: 0.06, decay: 3.2 },
        { f: 659.25, delay: 720, vol: 0.04, decay: 2.8 },
      ];

      chord.forEach(n => setTimeout(() => this._note(n.f, n.vol, n.decay), n.delay));
    },

    /* ── Toggle audio on/off ── */
    toggle() {
      if (!this.ctx) this.boot();

      STATE.audioEnabled = !STATE.audioEnabled;
      DOM.audioToggle.classList.toggle('muted', !STATE.audioEnabled);

      if (STATE.audioEnabled) {
        if (this.ctx.state === 'suspended') this.ctx.resume();
        this._fadeMaster(0.9, 1.2);
        this._startAmbient();
        setTimeout(() => this.playCue('open'), 380);
      } else {
        this._fadeMaster(0, 1.0);
        setTimeout(() => this._stopAmbient(), 1100);
      }

      HapticEngine.pulse('light');
    },

    init() {
      DOM.audioToggle?.addEventListener('click', () => this.toggle());

      /* Boot ctx silently on first scroll/touch so resume() is ready */
      const bootOnce = () => {
        this.boot();
        window.removeEventListener('scroll',     bootOnce);
        window.removeEventListener('touchstart', bootOnce);
      };
      window.addEventListener('scroll',     bootOnce, { once: true, passive: true });
      window.addEventListener('touchstart', bootOnce, { once: true, passive: true });
    },
  };


  /* ══════════════════════════════════════════════════════════════════
     ████  MODULE: THREE.JS PARTICLE BACKGROUND
     Full-screen WebGL particle field with:
     — Per-frame colour lerp driven by current scene
     — Camera parallax from mouse/touch
     — Wireframe depth spheres (desktop only)
  ══════════════════════════════════════════════════════════════════ */
  const ThreeBG = {
    renderer:    null,
    scene:       null,
    camera:      null,
    particleMesh: null,
    depthMeshes: [],
    initialized: false,
    targetHex:   0x7ec8f5,
    cur:         { r: 0.5, g: 0.78, b: 0.96 },

    init() {
      if (typeof THREE === 'undefined' || STATE.reducedMotion) return;
      try {
        this.renderer = new THREE.WebGLRenderer({
          canvas:          DOM.bgCanvas,
          alpha:           true,
          antialias:       false,
          powerPreference: 'low-power',
        });
        this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
        this.renderer.setSize(innerWidth, innerHeight);

        this.scene  = new THREE.Scene();
        this.camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 1000);
        this.camera.position.z = 32;

        this._buildField();
        this._buildSpheres();

        this.initialized = true;
        this._loop();
      } catch (e) {
        console.warn('[ThreeBG] init failed:', e);
      }
    },

    /* ── Particle point cloud ── */
    _buildField() {
      const count = STATE.isMobile ? 280 : 620;
      const pos   = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        pos[i * 3]     = (Math.random() - 0.5) * 90;
        pos[i * 3 + 1] = (Math.random() - 0.5) * 90;
        pos[i * 3 + 2] = (Math.random() - 0.5) * 45;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const mat = new THREE.PointsMaterial({
        color: 0x7ec8f5,
        size:  STATE.isMobile ? 0.30 : 0.42,
        transparent:   true,
        opacity:       0.50,
        sizeAttenuation: true,
      });
      this.particleMesh = new THREE.Points(geo, mat);
      this.scene.add(this.particleMesh);
    },

    /* ── Wireframe depth spheres (desktop only for perf) ── */
    _buildSpheres() {
      if (STATE.isMobile) return;
      const geo = new THREE.SphereGeometry(0.6, 6, 6);
      const positions = [
        [-22, 14,-16],[20,-11,-22],[-9,-20,-14],[26,9,-27],[-16,22,-20],
      ];
      positions.forEach(([x, y, z]) => {
        const mat  = new THREE.MeshBasicMaterial({
          color: 0x3a9be8, transparent: true, opacity: 0.05, wireframe: true,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(x, y, z);
        mesh.userData.rx = (Math.random() - 0.5) * 0.004;
        mesh.userData.rz = (Math.random() - 0.5) * 0.003;
        this.depthMeshes.push(mesh);
        this.scene.add(mesh);
      });
    },

    /* ── Called by SceneBG when scene changes ── */
    updateColor(sceneIdx) {
      this.targetHex = CONFIG.sceneBg[Math.min(sceneIdx, CONFIG.sceneBg.length - 1)][0];
    },

    /* ── Smooth per-frame colour lerp toward target ── */
    _lerpColor() {
      if (!this.particleMesh) return;
      const t = {
        r: (this.targetHex >> 16 & 0xff) / 255,
        g: (this.targetHex >>  8 & 0xff) / 255,
        b: (this.targetHex       & 0xff) / 255,
      };
      const s = 0.015; // lerp speed per frame
      this.cur.r += (t.r - this.cur.r) * s;
      this.cur.g += (t.g - this.cur.g) * s;
      this.cur.b += (t.b - this.cur.b) * s;
      this.particleMesh.material.color.setRGB(this.cur.r, this.cur.g, this.cur.b);
    },

    /* ── RAF render loop ── */
    _loop() {
      if (!this.initialized) return;
      requestAnimationFrame(() => this._loop());

      const t = Date.now() * 0.0003;
      if (this.particleMesh) {
        this.particleMesh.rotation.y = t * 0.04;
        this.particleMesh.rotation.x = t * 0.018;
      }

      // Cinematic camera parallax driven by mouse/touch position
      if (this.camera) {
        this.camera.position.x += (STATE.mouseX * 1.8 - this.camera.position.x) * 0.035;
        this.camera.position.y += (-STATE.mouseY * 1.8 - this.camera.position.y) * 0.035;
        this.camera.lookAt(0, 0, 0);
      }

      this.depthMeshes.forEach(m => {
        m.rotation.x += m.userData.rx;
        m.rotation.z += m.userData.rz;
      });

      this._lerpColor();
      this.renderer.render(this.scene, this.camera);
    },

    onResize() {
      if (!this.renderer || !this.camera) return;
      this.renderer.setSize(innerWidth, innerHeight);
      this.camera.aspect = innerWidth / innerHeight;
      this.camera.updateProjectionMatrix();
    },
  };


  /* ══════════════════════════════════════════════════════════════════
     ████  MODULE: PARTICLE CANVAS
     Canvas 2D overlay for tap bursts, emoji confetti, and
     cursor sparkle trails. Runs its own RAF loop only when active.
  ══════════════════════════════════════════════════════════════════ */
  const ParticleCanvas = {
    canvas:    null,
    ctx2d:     null,
    particles: [],
    running:   false,

    init() {
      this.canvas = document.createElement('canvas');
      Object.assign(this.canvas.style, {
        position:       'fixed',
        inset:          '0',
        zIndex:         '9990',
        pointerEvents:  'none',
        width:          '100%',
        height:         '100%',
      });
      this.canvas.width  = innerWidth;
      this.canvas.height = innerHeight;
      document.body.appendChild(this.canvas);
      this.ctx2d = this.canvas.getContext('2d');
    },

    onResize() {
      if (!this.canvas) return;
      this.canvas.width  = innerWidth;
      this.canvas.height = innerHeight;
    },

    /**
     * Spawn an emoji / circle burst at (x, y).
     * @param {number}  x
     * @param {number}  y
     * @param {object}  opts
     * @param {number}  opts.count    — number of particles (default 8)
     * @param {string[]} opts.emojis  — emoji pool
     * @param {boolean} opts.useEmoji — false → plain circles
     * @param {string}  opts.color    — CSS colour prefix for circles e.g. 'rgba(110,184,240,'
     */
    burst(x, y, opts) {
      const o        = opts || {};
      const count    = o.count    || 8;
      const emojis   = o.emojis   || ['💙', '✨', '💫', '⭐'];
      const useEmoji = o.useEmoji !== false;
      const color    = o.color    || 'rgba(110,184,240,';

      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 / count) * i + Math.random() * 0.5;
        const speed = 1.5 + Math.random() * 3.5;
        this.particles.push({
          x, y,
          vx:       Math.cos(angle) * speed,
          vy:       Math.sin(angle) * speed - 1.5,
          life:     1.0,
          decay:    0.024 + Math.random() * 0.024,
          size:     useEmoji ? 14 + Math.random() * 12 : 2 + Math.random() * 4,
          emoji:    emojis[Math.floor(Math.random() * emojis.length)],
          useEmoji: useEmoji,
          color:    color,
          rot:      Math.random() * Math.PI * 2,
          rotV:     (Math.random() - 0.5) * 0.14,
        });
      }

      if (!this.running) this._loop();
    },

    /**
     * Tiny spark trail — used for cursor movement and tile swaps.
     */
    spark(x, y) {
      for (let i = 0; i < 5; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 0.8 + Math.random() * 2.0;
        this.particles.push({
          x, y,
          vx:       Math.cos(angle) * speed,
          vy:       Math.sin(angle) * speed,
          life:     1.0,
          decay:    0.04 + Math.random() * 0.04,
          size:     1.5 + Math.random() * 2.0,
          useEmoji: false,
          color:    'rgba(200,230,255,',
          rot:      0,
          rotV:     0,
          emoji:    '',
        });
      }
      if (!this.running) this._loop();
    },

    /* ── Internal RAF draw loop ── */
    _loop() {
      if (this.particles.length === 0) { this.running = false; return; }
      this.running = true;
      requestAnimationFrame(() => this._loop());

      const c = this.ctx2d;
      c.clearRect(0, 0, this.canvas.width, this.canvas.height);

      this.particles = this.particles.filter(p => {
        p.life -= p.decay;
        if (p.life <= 0) return false;

        p.x  += p.vx;
        p.y  += p.vy;
        p.vy += 0.06;  // gravity
        p.rot += p.rotV;

        c.save();
        c.globalAlpha = Math.max(0, p.life);
        c.translate(p.x, p.y);
        c.rotate(p.rot);

        if (p.useEmoji) {
          c.font          = `${p.size}px serif`;
          c.textAlign     = 'center';
          c.textBaseline  = 'middle';
          c.fillText(p.emoji, 0, 0);
        } else {
          c.beginPath();
          c.arc(0, 0, p.size, 0, Math.PI * 2);
          c.fillStyle = p.color + p.life + ')';
          c.fill();
        }

        c.restore();
        return true;
      });
    },
  };


  /* ══════════════════════════════════════════════════════════════════
     ████  MODULE: CSS PARTICLES  (Landing scene floaters)
     Pure CSS-animated divs, no JS RAF cost.
  ══════════════════════════════════════════════════════════════════ */
  const CSSParticles = {
    init(container) {
      if (!container || STATE.reducedMotion) return;
      const count = CONFIG.particleCount;
      for (let i = 0; i < count; i++) {
        const el  = document.createElement('div');
        el.className = 'particle';
        const sz  = Math.random() * 4 + 1.5;
        el.style.cssText = [
          `width:${sz}px`, `height:${sz}px`,
          `left:${Math.random() * 100}%`, `bottom:-${sz}px`,
          `--dur:${Math.random() * 10 + 7}s`,
          `--delay:${Math.random() * 12}s`,
        ].join(';');
        container.appendChild(el);
      }
    },
  };


  /* ══════════════════════════════════════════════════════════════════
     ████  MODULE: CUSTOM CURSOR
     Desktop-only. Dot follows mouse instantly.
     Ring follows with lerp for trailing feel.
     Leaves a faint particle spark trail.
  ══════════════════════════════════════════════════════════════════ */
  const Cursor = {
    init() {
      if (STATE.isMobile) return;

      document.addEventListener('mousemove', e => {
        STATE.mouseX = (e.clientX / innerWidth  - 0.5) * 2;
        STATE.mouseY = (e.clientY / innerHeight - 0.5) * 2;
        STATE.rawX   = e.clientX;
        STATE.rawY   = e.clientY;

        if (DOM.cursorDot) {
          DOM.cursorDot.style.left = `${e.clientX}px`;
          DOM.cursorDot.style.top  = `${e.clientY}px`;
        }

        // Sparse cursor sparks
        if (Math.random() > 0.65) ParticleCanvas.spark(e.clientX, e.clientY);
      }, { passive: true });

      /* Trailing ring via separate RAF */
      const followRing = () => {
        STATE.ringX += (STATE.rawX - STATE.ringX) * 0.10;
        STATE.ringY += (STATE.rawY - STATE.ringY) * 0.10;
        if (DOM.cursorRing) {
          DOM.cursorRing.style.left = `${STATE.ringX}px`;
          DOM.cursorRing.style.top  = `${STATE.ringY}px`;
        }
        requestAnimationFrame(followRing);
      };
      followRing();

      /* cursor-hover class for scale-up CSS effect */
      document.addEventListener('mouseover', e => {
        const isInteractive = e.target.closest(
          'button, a, [role="button"], .gallery-card, .puzzle-tile, .scene-dot, [tabindex="0"]'
        );
        document.body.classList.toggle('cursor-hover', Boolean(isInteractive));
      });
    },
  };


  /* ══════════════════════════════════════════════════════════════════
     ████  MODULE: SCENE BG
     Drives body background-image (radial gradient) per scene.
     Three.js particle colour is driven via ThreeBG.updateColor().
  ══════════════════════════════════════════════════════════════════ */
  const SceneBG = {
    current: -1,

    init() {
      /* Enable smooth body background transitions */
      document.body.style.transition = 'background 1.4s ease';
    },

    update(sceneIdx) {
      if (sceneIdx === this.current) return;
      this.current = sceneIdx;

      const cfg  = CONFIG.sceneBg[Math.min(sceneIdx, CONFIG.sceneBg.length - 1)];
      document.body.style.background =
        `radial-gradient(ellipse 90% 70% at 50% 0%, ${cfg[1]}, ${cfg[2]})`;

      ThreeBG.updateColor(sceneIdx);
    },
  };


  /* ══════════════════════════════════════════════════════════════════
     ████  MODULE: SCROLL MANAGER
     Drives progress bar, nav dots, scene BG, audio cue,
     and letterbox trigger on every scroll frame.
  ══════════════════════════════════════════════════════════════════ */
  const ScrollManager = {
    ticking: false,

    init() {
      window.addEventListener('scroll', () => {
        if (!this.ticking) {
          requestAnimationFrame(() => { this._update(); this.ticking = false; });
          this.ticking = true;
        }
      }, { passive: true });
      this._update(); // initial call
    },

    _update() {
      const sy   = window.scrollY;
      const tot  = document.documentElement.scrollHeight - innerHeight;
      const pct  = tot > 0 ? sy / tot * 100 : 0;

      /* Progress bar */
      if (DOM.progressBar) {
        DOM.progressBar.style.width = `${pct}%`;
        DOM.progressBar.setAttribute('aria-valuenow', Math.round(pct));
      }

      /* Nav visibility */
      DOM.sceneNav?.classList.toggle('visible', sy > 60);

      /* Active scene detection */
      let active = 0;
      DOM.allSections.forEach((sec, i) => {
        if (sec.getBoundingClientRect().top <= innerHeight * 0.52) active = i;
      });

      if (active !== STATE.currentSceneIdx) {
        STATE.currentSceneIdx = active;

        /* Nav dots */
        DOM.sceneDots.forEach((d, i) => d.classList.toggle('active', i === active));

        /* Scene background */
        const sid = parseInt(DOM.allSections[active]?.dataset.sceneId || 0, 10);
        SceneBG.update(sid);

        /* Subtle audio cue on every scene change (except landing) */
        if (active > 0) AudioSynth.playCue('scroll');

        /* Haptic on scene change */
        HapticEngine.pulse('light');

        /* Letterbox only on final scene */
        const isFinal = active === DOM.allSections.length - 1;
        isFinal ? CameraEngine.letterboxIn() : CameraEngine.letterboxOut();
      }
    },
  };


  /* ══════════════════════════════════════════════════════════════════
     ████  MODULE: CAMERA ENGINE
     Handles cinematic letterbox bars on final scene entry.
     Also inits mouse-tilt 3D parallax on landing hero
     and scroll-driven layer parallax across all sections.
  ══════════════════════════════════════════════════════════════════ */
  const CameraEngine = {
    _letterboxActive: false,

    letterboxIn() {
      if (this._letterboxActive) return;
      this._letterboxActive = true;
      DOM.cinematicOvl.classList.add('active', 'letter');
      setTimeout(() => DOM.cinematicOvl.classList.remove('letter'), 1800);
    },

    letterboxOut() {
      this._letterboxActive = false;
      DOM.cinematicOvl.classList.remove('letter', 'active');
    },

    /* Mouse-tilt 3D on landing landing content + bg shapes */
    initTilt() {
      if (STATE.reducedMotion || !window.gsap || STATE.isMobile) return;
      window.addEventListener('mousemove', e => {
        const xp = e.clientX / innerWidth  - 0.5;
        const yp = e.clientY / innerHeight - 0.5;
        gsap.to('.landing-content', {
          rotateY: xp * 4, rotateX: -yp * 3,
          transformPerspective: 800, ease: 'power1.out', duration: 1.2,
        });
        gsap.to('.bg-shape-1', { x: xp * -18, y: yp * -12, ease: 'power1.out', duration: 1.5 });
        gsap.to('.bg-shape-2', { x: xp *  14, y: yp *  10, ease: 'power1.out', duration: 1.5 });
      }, { passive: true });
    },

    /* Scroll-driven parallax for [data-parallax] elements
       and the large bg-word in scene-3 */
    initParallax() {
      if (STATE.reducedMotion) return;
      window.addEventListener('scroll', () => {
        document.querySelectorAll('[data-parallax]').forEach(el => {
          const speed = parseFloat(el.dataset.parallax) || 0.05;
          const r     = el.closest('section')?.getBoundingClientRect();
          if (!r) return;
          const offset = (innerHeight * 0.5 - r.top - r.height * 0.5) * speed;
          el.style.transform = `translateY(${offset.toFixed(2)}px)`;
        });

        /* Large "KUAT" bg word — deeper parallax */
        const bgWord = document.querySelector('#scene-3 .bg-word');
        if (bgWord) {
          const r = bgWord.closest('section')?.getBoundingClientRect();
          if (r) {
            const o = (innerHeight * 0.5 - r.top - r.height * 0.5) * 0.08;
            bgWord.style.transform = `translate(-50%, calc(-50% + ${o.toFixed(2)}px))`;
          }
        }
      }, { passive: true });
    },
  };


  /* ══════════════════════════════════════════════════════════════════
     ████  MODULE: NAV DOTS
  ══════════════════════════════════════════════════════════════════ */
  const NavDots = {
    init() {
      DOM.sceneDots.forEach(dot => {
        dot.addEventListener('click', () => {
          document.getElementById(dot.dataset.target)
            ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          HapticEngine.pulse('light');
        });
      });
    },
  };


  /* ══════════════════════════════════════════════════════════════════
     ████  MODULE: ANIMATIONS (GSAP + ScrollTrigger)
     Falls back to instant reveal if GSAP not loaded.
  ══════════════════════════════════════════════════════════════════ */
  const Animations = {

    init() {
      if (typeof gsap === 'undefined') {
        /* Fallback: make everything visible immediately */
        document.querySelectorAll(
          '.script-line,.final-line,.gallery-title,.gallery-subtitle,' +
          '.timeline-title,.game-title,.game-instruction,.final-eyebrow,' +
          '.scene-label,.scene-divider,.landing-eyebrow,.landing-title,' +
          '.landing-subtitle,.scroll-cta,.gallery-card,.timeline-item'
        ).forEach(el => { el.style.opacity = '1'; el.style.transform = 'none'; });
        return;
      }

      if (typeof ScrollTrigger !== 'undefined') {
        gsap.registerPlugin(ScrollTrigger);
      }

      this._landing();
      this._scriptScenes();
      this._gallery();
      this._timeline();
      this._game();
      this._final();
      CameraEngine.initTilt();
      CameraEngine.initParallax();
    },

    /* ── Landing hero ── */
    _landing() {
      const tl = gsap.timeline({ delay: 0.2 });
      tl.fromTo('.landing-eyebrow',
          { opacity: 0, y: 16 },
          { opacity: 1, y: 0, duration: 1.0, ease: 'power3.out' })
        .fromTo('.landing-title',
          { opacity: 0, y: 24, scale: 0.97 },
          { opacity: 1, y: 0, scale: 1, duration: 1.2, ease: 'power3.out' }, '-=0.55')
        .fromTo('.landing-subtitle',
          { opacity: 0, y: 16 },
          { opacity: 1, y: 0, duration: 0.9, ease: 'power3.out' }, '-=0.5')
        .fromTo('.scroll-cta',
          { opacity: 0, y: 8 },
          { opacity: 1, y: 0, duration: 0.8, ease: 'power2.out' }, '-=0.3');

      /* Pulsing glow on name highlight — infinite */
      gsap.to('.name-highlight', {
        textShadow: '0 0 30px rgba(110,184,240,0.6)',
        repeat: -1, yoyo: true, duration: 2.5,
        ease: 'sine.inOut', delay: 2,
      });
    },

    /* ── Script lines for each narrative scene (1–5) ──
       Each line fades in with blur → sharp + y translate,
       staggered by CONFIG.lineStagger seconds.
    */
    _scriptScenes() {
      document.querySelectorAll('#scene-1,#scene-2,#scene-3,#scene-4,#scene-5').forEach(sec => {
        const label   = sec.querySelector('.scene-label');
        const lines   = sec.querySelectorAll('.script-line');
        const divider = sec.querySelector('.scene-divider');
        const hint    = sec.querySelector('[id^="tap-hint"]');
        if (!lines.length) return;

        const tl = gsap.timeline({
          scrollTrigger: { trigger: sec, start: 'top 62%', toggleActions: 'play none none none' },
        });

        if (label) {
          tl.fromTo(label,
            { opacity: 0, x: -12 },
            { opacity: 0.4, x: 0, duration: 0.55, ease: 'power2.out' });
        }

        lines.forEach((line, i) => {
          const d = parseFloat(line.dataset.delay || i) * CONFIG.lineStagger;
          tl.fromTo(line,
            { opacity: 0, y: 22, filter: 'blur(4px)' },
            { opacity: 1, y: 0,  filter: 'blur(0px)', duration: 0.95, ease: 'power3.out' },
            (label ? 0.25 : 0) + d
          );
        });

        if (divider) {
          tl.fromTo(divider,
            { opacity: 0, scaleX: 0, transformOrigin: 'left' },
            { opacity: 1, scaleX: 1, duration: 0.7, ease: 'power2.inOut' }, '-=0.3');
        }
        if (hint) tl.to(hint, { opacity: 0.35, duration: 0.6 }, '-=0.15');

        /* Trigger a soft audio cue when the scene starts playing */
        tl.add(() => AudioSynth.playCue('tap'), 0);
      });
    },

    /* ── Memory gallery ── */
    _gallery() {
      const tl = gsap.timeline({ scrollTrigger: { trigger: '#scene-gallery', start: 'top 62%' } });
      tl.fromTo('.gallery-title',
          { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.85, ease: 'power3.out' })
        .fromTo('.gallery-subtitle',
          { opacity: 0 }, { opacity: 1, duration: 0.6 }, '-=0.3');

      document.querySelectorAll('.gallery-card').forEach((card, i) => {
        tl.fromTo(card,
          { opacity: 0, y: 36, scale: 0.96 },
          { opacity: 1, y: 0,  scale: 1,    duration: 0.72, ease: 'power3.out' },
          0.35 + i * 0.14);
      });
    },

    /* ── Timeline story lane ── */
    _timeline() {
      gsap.fromTo('.timeline-title',
        { opacity: 0, y: 20 },
        { opacity: 1, y: 0, duration: 0.85, ease: 'power3.out',
          scrollTrigger: { trigger: '#scene-timeline', start: 'top 62%' } });

      document.querySelectorAll('.timeline-item').forEach((item, i) => {
        const fromX = i % 2 === 0 ? -30 : 30; // alternate left/right slide
        gsap.fromTo(item,
          { opacity: 0, x: fromX },
          { opacity: 1, x: 0, duration: 0.8, ease: 'power3.out',
            scrollTrigger: { trigger: item, start: 'top 82%' },
            delay: i * 0.08 });
      });
    },

    /* ── Mini game ── */
    _game() {
      const tl = gsap.timeline({ scrollTrigger: { trigger: '#scene-game', start: 'top 62%' } });
      tl.fromTo('.game-title',
          { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.7, ease: 'power3.out' })
        .fromTo('.game-instruction',
          { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.6 }, '-=0.3')
        .fromTo('#puzzle-grid',
          { opacity: 0, scale: 0.95 }, { opacity: 1, scale: 1, duration: 0.55 }, '-=0.2')
        .fromTo('#game-skip',
          { opacity: 0 }, { opacity: 1, duration: 0.4 }, '-=0.1');
    },

    /* ── Final reveal ──
       Line-by-line with blur→sharp, then light trails, signature,
       audio chord, and a sparkle cascade.
    */
    _final() {
      const tl = gsap.timeline({ scrollTrigger: { trigger: '#scene-final', start: 'top 58%' } });

      tl.fromTo('.final-eyebrow',
        { opacity: 0, y: 12, letterSpacing: '12px' },
        { opacity: 1, y: 0, letterSpacing: '8px', duration: 1.0, ease: 'power2.out' }, 0.3);

      document.querySelectorAll('.final-line').forEach((line, i) => {
        const d = parseFloat(line.dataset.delay || i) * 0.75;
        tl.fromTo(line,
          { opacity: 0, y: 28, filter: 'blur(6px)' },
          { opacity: 1, y: 0,  filter: 'blur(0px)', duration: 1.1, ease: 'power3.out' },
          0.6 + d);
      });

      tl.fromTo('.light-trail',
        { opacity: 0, scaleY: 0, transformOrigin: 'center' },
        { opacity: 1, scaleY: 1, duration: 1.4, ease: 'power2.inOut', stagger: 0.2 }, '-=1.0');

      tl.fromTo('#final-signature',
        { opacity: 0, y: 16 },
        { opacity: 1, y: 0, duration: 1.0, ease: 'power3.out' }, '-=0.6');

      /* Audio chord + haptic on climax */
      tl.add(() => {
        AudioSynth.playFinalChord();
        HapticEngine.pulse('success');
      }, 0.8);

      /* Sparkle cascade */
      tl.add(() => {
        for (let i = 0; i < 5; i++) {
          setTimeout(() => {
            ParticleCanvas.burst(
              innerWidth  * 0.25 + Math.random() * innerWidth  * 0.5,
              innerHeight * 0.20 + Math.random() * innerHeight * 0.6,
              { count: 6, emojis: ['✨', '💙', '💫', '⭐'] }
            );
          }, i * 350);
        }
      }, 1.2);
    },
  };


  /* ══════════════════════════════════════════════════════════════════
     ████  MODULE: GESTURE ENGINE
     Mobile-native gesture recogniser built on raw TouchEvents.
     Detects: tap, long-press (500ms hold), swipe, multi-tap (3×).
  ══════════════════════════════════════════════════════════════════ */
  const GestureEngine = {
    _touches:   {},
    _tapCounts: new Map(),
    _tapTimers: new Map(),
    _lpTimers:  new Map(),

    init() {
      document.addEventListener('touchstart',  e => this._ts(e), { passive: true });
      document.addEventListener('touchend',    e => this._te(e), { passive: true });
      document.addEventListener('touchcancel', e => this._tc(e), { passive: true });
    },

    _ts(e) {
      const t  = e.changedTouches[0];
      const id = t.identifier;
      this._touches[id] = { sx: t.clientX, sy: t.clientY, time: Date.now() };

      /* Long-press timer */
      this._lpTimers.set(id, setTimeout(() => {
        this._longPress(t.clientX, t.clientY);
      }, 500));

      /* Update shared mouse position so ThreeBG camera responds */
      STATE.mouseX = (t.clientX / innerWidth  - 0.5) * 2;
      STATE.mouseY = (t.clientY / innerHeight - 0.5) * 2;
    },

    _te(e) {
      const t  = e.changedTouches[0];
      const id = t.identifier;
      const s  = this._touches[id];
      if (!s) return;

      clearTimeout(this._lpTimers.get(id));
      this._lpTimers.delete(id);

      const dx   = t.clientX - s.sx;
      const dy   = t.clientY - s.sy;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const dt   = Date.now() - s.time;

      if (dist < 12 && dt < 300) this._tap(t.clientX, t.clientY);
      else if (dist > 60)         this._swipe(t.clientX, t.clientY);

      delete this._touches[id];
    },

    _tc(e) {
      const id = e.changedTouches[0].identifier;
      clearTimeout(this._lpTimers.get(id));
      this._lpTimers.delete(id);
      delete this._touches[id];
    },

    /* ── Single tap ── */
    _tap(x, y) {
      TapInteractions.createRipple(x, y);
      if (Math.random() > 0.6) ParticleCanvas.spark(x, y);
      this._multiTap(x, y);
    },

    /* ── Long press ── */
    _longPress(x, y) {
      HapticEngine.pulse('medium');
      ParticleCanvas.burst(x, y, { count: 10, emojis: ['💙', '✨', '💫', '🌙', '⭐'] });
      AudioSynth.playCue('reveal');

      /* Easter egg 2 — if long-hold happens inside the final scene */
      const fs = document.getElementById('scene-final');
      if (fs) {
        const r = fs.getBoundingClientRect();
        if (y > r.top && y < r.bottom) EasterEggEngine.egg2(x, y);
      }
    },

    /* ── Swipe ── */
    _swipe(x, y) {
      ParticleCanvas.burst(x, y, { count: 5, useEmoji: false, color: 'rgba(110,184,240,' });
    },

    /* ── Triple-tap recognition (within 800ms, 80px radius) ── */
    _multiTap(x, y) {
      const key   = `${Math.floor(x / 80)},${Math.floor(y / 80)}`;
      const count = (this._tapCounts.get(key) || 0) + 1;
      this._tapCounts.set(key, count);

      clearTimeout(this._tapTimers.get(key));
      this._tapTimers.set(key, setTimeout(() => {
        this._tapCounts.delete(key);
        this._tapTimers.delete(key);
      }, 800));

      if (count >= 3) {
        this._tapCounts.delete(key);
        EasterEggEngine.egg1(x, y);
      }
    },
  };


  /* ══════════════════════════════════════════════════════════════════
     ████  MODULE: TAP INTERACTIONS
     Handles click/pointer events on the main interactive zones:
     hidden message reveals, scroll CTA, line glow flash,
     global ripple + spark, and desktop triple-click easter egg.
  ══════════════════════════════════════════════════════════════════ */
  const TapInteractions = {

    init() {
      /* ── Hidden message zones ── */
      document.querySelectorAll('.tap-zone[data-reveal]').forEach(zone => {
        zone.addEventListener('click', e => {
          const msg = document.getElementById(zone.dataset.reveal);
          if (msg && !msg.classList.contains('show')) {
            msg.classList.add('show');
            ParticleCanvas.burst(e.clientX, e.clientY,
              { count: 8, emojis: ['💙', '✨', '💫', '💖'] });
            AudioSynth.playCue('reveal');
            HapticEngine.pulse('reveal');
          }
        });
      });

      /* ── Scroll CTA ── */
      DOM.scrollCta?.addEventListener('click', () => {
        document.getElementById('scene-1')?.scrollIntoView({ behavior: 'smooth' });
        AudioSynth.playCue('tap');
      });

      /* ── Global pointer ripple + spark ── */
      document.addEventListener('pointerdown', e => {
        if (e.pointerType === 'touch') this.createRipple(e.clientX, e.clientY);
        if (e.pointerType === 'mouse') ParticleCanvas.spark(e.clientX, e.clientY);
      });

      /* ── Script line click → glow flash ── */
      document.querySelectorAll('.script-line, .final-line').forEach(line => {
        line.addEventListener('click', e => {
          if (typeof gsap !== 'undefined') {
            gsap.fromTo(line,
              { textShadow: '0 0 0px transparent' },
              { textShadow: '0 0 30px rgba(110,184,240,0.7)',
                duration: 0.15, yoyo: true, repeat: 1 }
            );
          }
          ParticleCanvas.spark(e.clientX, e.clientY);
        });
      });

      /* ── Desktop: triple-click on landing → Easter Egg 1 ── */
      let landingClicks = 0;
      let landingTimer  = null;
      document.getElementById('scene-landing')?.addEventListener('click', e => {
        landingClicks++;
        clearTimeout(landingTimer);
        landingTimer = setTimeout(() => { landingClicks = 0; }, 800);
        if (landingClicks >= 3) {
          landingClicks = 0;
          EasterEggEngine.egg1(e.clientX, e.clientY);
        }
      });
    },

    /* ── CSS ripple div at touch point ── */
    createRipple(x, y) {
      const r = document.createElement('div');
      r.className = 'ripple';
      r.style.cssText =
        `left:${x}px;top:${y}px;width:20px;height:20px;margin-left:-10px;margin-top:-10px;`;
      document.body.appendChild(r);
      setTimeout(() => r.remove(), 750);
    },
  };


  /* ══════════════════════════════════════════════════════════════════
     ████  MODULE: LIGHTBOX ENGINE
     Opens gallery card photos in a full-screen modal.
     Supports: click, 480ms long-press (mobile), swipe-down to close,
     GSAP scale animation, focus trap, keyboard Escape.
  ══════════════════════════════════════════════════════════════════ */
  const LightboxEngine = {
    _focusedCard: null,

    init() {
      document.querySelectorAll('.gallery-card').forEach(card => {
        /* Normal click */
        card.addEventListener('click', e => { e.stopPropagation(); this.open(card); });

        /* Long-press (mobile alternative to hover) */
        let lp = null;
        card.addEventListener('pointerdown',  () => { lp = setTimeout(() => this.open(card), 480); });
        card.addEventListener('pointerup',    () => clearTimeout(lp));
        card.addEventListener('pointerleave', () => clearTimeout(lp));
        card.addEventListener('pointercancel',() => clearTimeout(lp));
      });

      DOM.lightboxClose?.addEventListener('click', () => this.close());
      DOM.lightbox?.addEventListener('click', e => { if (e.target === DOM.lightbox) this.close(); });

      /* Swipe-down to close */
      let swipeStartY = 0;
      DOM.lightbox?.addEventListener('touchstart', e => {
        swipeStartY = e.touches[0].clientY;
      }, { passive: true });
      DOM.lightbox?.addEventListener('touchend', e => {
        if (e.changedTouches[0].clientY - swipeStartY > 60) this.close();
      }, { passive: true });
    },

    open(card) {
      this._focusedCard = card;
      const src   = card.querySelector('img')?.src || '';
      const quote = card.dataset.quote || '';

      DOM.lightboxImg.src            = src;
      DOM.lightboxImg.style.display  = src ? 'block' : 'none';
      DOM.lightboxCap.textContent    = quote;
      DOM.lightbox.classList.add('open');
      DOM.lightbox.setAttribute('aria-hidden', 'false');
      document.body.style.overflow   = 'hidden';
      DOM.lightboxClose?.focus();

      AudioSynth.playCue('open');
      HapticEngine.pulse('medium');

      if (typeof gsap !== 'undefined') {
        gsap.fromTo('#lightbox-content',
          { scale: 0.9, opacity: 0, y: 20 },
          { scale: 1,   opacity: 1, y: 0,  duration: 0.5, ease: 'back.out(1.4)' });
      }
    },

    close() {
      const done = () => {
        DOM.lightbox.classList.remove('open');
        DOM.lightbox.setAttribute('aria-hidden', 'true');
        document.body.style.overflow = '';
        this._focusedCard?.focus();
      };

      if (typeof gsap !== 'undefined') {
        gsap.to('#lightbox-content', {
          scale: 0.92, opacity: 0, y: 10,
          duration: 0.3, ease: 'power2.in', onComplete: done,
        });
      } else {
        done();
      }
    },
  };


  /* ══════════════════════════════════════════════════════════════════
     ████  MODULE: TIMELINE ENGINE
     Click/keyboard → reveal hidden per-item message.
     Glows the dot with GSAP on activation.
  ══════════════════════════════════════════════════════════════════ */
  const TimelineEngine = {
    init() {
      document.querySelectorAll('.timeline-item').forEach(item => {
        const activate = () => {
          const wasActive = item.classList.contains('active');
          /* Collapse all */
          document.querySelectorAll('.timeline-item').forEach(el => el.classList.remove('active'));
          if (!wasActive) {
            item.classList.add('active');
            AudioSynth.playCue('tap');
            HapticEngine.pulse('light');
            /* Glow the dot */
            const dot = item.querySelector('.timeline-dot');
            if (dot && typeof gsap !== 'undefined') {
              gsap.fromTo(dot,
                { boxShadow: '0 0 0px transparent' },
                { boxShadow: '0 0 20px rgba(110,184,240,0.9)',
                  duration: 0.3, yoyo: true, repeat: 1 });
            }
          }
        };

        item.addEventListener('click', activate);
        item.addEventListener('keydown', e => {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activate(); }
        });
      });
    },
  };


  /* ══════════════════════════════════════════════════════════════════
     ████  MODULE: PUZZLE GAME
     3×3 emoji drag-&-drop + tap-to-swap puzzle.
     On solve: confetti burst, audio, haptic, auto-scroll to timeline.
  ══════════════════════════════════════════════════════════════════ */
  const PuzzleGame = {
    tiles:       [],
    answer:      [ ...CONFIG.puzzleAnswer ],
    selectedIdx: null,

    init() {
      if (!DOM.puzzleGrid) return;

      /* Shuffle tiles */
      const shuffled = [ ...CONFIG.puzzleTiles ]
        .map(v => ({ v, s: Math.random() }))
        .sort((a, b) => a.s - b.s)
        .map(o => o.v);
      shuffled.push(''); // empty slot at end

      /* Ensure not already in solved order */
      while (shuffled.every((v, i) => v === this.answer[i])) {
        const a = Math.floor(Math.random() * 8);
        const b = (a + 1 + Math.floor(Math.random() * 7)) % 8;
        [shuffled[a], shuffled[b]] = [shuffled[b], shuffled[a]];
      }

      this.tiles = [ ...shuffled ];
      this.render();

      DOM.gameSkip?.addEventListener('click', () => {
        document.getElementById('scene-timeline')?.scrollIntoView({ behavior: 'smooth' });
        HapticEngine.pulse('light');
      });
    },

    /* Render the current tile state into the grid */
    render() {
      DOM.puzzleGrid.innerHTML = '';
      this.tiles.forEach((emoji, idx) => {
        const tile = document.createElement('div');
        tile.className   = `puzzle-tile${emoji === '' ? ' empty' : ''}`;
        tile.textContent = emoji;
        tile.dataset.idx = idx;
        tile.setAttribute('aria-label', emoji || 'Empty');
        tile.setAttribute('tabindex',   emoji ? '0' : '-1');

        if (emoji) {
          /* ── Drag & drop ── */
          tile.setAttribute('draggable', 'true');
          tile.addEventListener('dragstart', e => {
            e.dataTransfer.setData('text/plain', String(idx));
            tile.classList.add('dragging');
            setTimeout(() => tile.classList.remove('dragging'), 0);
          });
          tile.addEventListener('dragover', e => {
            e.preventDefault();
            tile.classList.add('drag-over');
          });
          tile.addEventListener('dragleave', () => tile.classList.remove('drag-over'));
          tile.addEventListener('drop', e => {
            e.preventDefault();
            tile.classList.remove('drag-over');
            const src = parseInt(e.dataTransfer.getData('text/plain'), 10);
            if (src !== idx) this.swap(src, idx);
          });

          /* ── Tap-to-swap (mobile & keyboard) ── */
          tile.addEventListener('click',   () => this.onTap(idx));
          tile.addEventListener('keydown', e => {
            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.onTap(idx); }
          });
        }

        DOM.puzzleGrid.appendChild(tile);
      });
    },

    onTap(idx) {
      const tiles = DOM.puzzleGrid.querySelectorAll('.puzzle-tile');

      if (this.selectedIdx === null) {
        /* Select first tile */
        this.selectedIdx = idx;
        tiles[idx].style.boxShadow =
          '0 0 22px rgba(110,184,240,0.9), inset 0 0 10px rgba(58,155,232,0.3)';
        AudioSynth.playCue('tap');
        HapticEngine.pulse('light');
      } else if (this.selectedIdx === idx) {
        /* Deselect same tile */
        tiles[idx].style.boxShadow = '';
        this.selectedIdx = null;
      } else {
        /* Swap with previously selected */
        tiles[this.selectedIdx].style.boxShadow = '';
        this.swap(this.selectedIdx, idx);
        this.selectedIdx = null;
      }
    },

    swap(a, b) {
      [this.tiles[a], this.tiles[b]] = [this.tiles[b], this.tiles[a]];
      this.render();

      /* Spark at destination tile position */
      const gr    = DOM.puzzleGrid.getBoundingClientRect();
      const ts    = gr.width / 3;
      const col   = b % 3;
      const row   = Math.floor(b / 3);
      ParticleCanvas.spark(gr.left + col * ts + ts / 2, gr.top + row * ts + ts / 2);

      this.checkSolved();
    },

    checkSolved() {
      if (STATE.puzzleSolved) return;
      if (!this.tiles.every((v, i) => v === this.answer[i])) return;

      STATE.puzzleSolved = true;
      DOM.puzzleSolvedEl?.classList.add('show');
      AudioSynth.playCue('solved');
      HapticEngine.pulse('success');

      /* Confetti burst cascade */
      for (let i = 0; i < 10; i++) {
        setTimeout(() => {
          ParticleCanvas.burst(
            innerWidth  * 0.20 + Math.random() * innerWidth  * 0.60,
            innerHeight * 0.30 + Math.random() * innerHeight * 0.40,
            { count: 10, emojis: ['💙', '✨', '💖', '🌙', '⭐', '💫', '🌸'] }
          );
        }, i * 100);
      }

      /* Auto-advance to timeline after 3.2s */
      setTimeout(() => {
        document.getElementById('scene-timeline')?.scrollIntoView({ behavior: 'smooth' });
      }, 3200);
    },
  };


  /* ══════════════════════════════════════════════════════════════════
     ████  MODULE: EASTER EGG ENGINE
     Two hidden surprises:
     1. Triple-tap / triple-click anywhere on the landing page
        → fullscreen modal with a secret message + heart cascade
     2. Long-press anywhere inside the final reveal scene
        → toast notification from the bottom
  ══════════════════════════════════════════════════════════════════ */
  const EasterEggEngine = {

    /* ── Shared modal builder ── */
    _modal(innerHtml, autoRemoveMs) {
      const m = document.createElement('div');
      m.style.cssText = `
        position:fixed;top:50%;left:50%;
        transform:translate(-50%,-50%) scale(0);
        z-index:9995;pointer-events:auto;
        background:rgba(3,14,34,0.93);
        backdrop-filter:blur(20px);-webkit-backdrop-filter:blur(20px);
        border:1px solid rgba(110,184,240,0.3);border-radius:16px;
        padding:clamp(24px,5vw,40px) clamp(32px,7vw,56px);
        text-align:center;font-family:'Poppins',sans-serif;
        color:rgba(200,230,255,.9);font-size:clamp(14px,3.2vw,18px);
        line-height:1.7;max-width:min(380px,88vw);
      `;
      m.innerHTML = innerHtml;
      document.body.appendChild(m);

      if (typeof gsap !== 'undefined') {
        gsap.to(m, { scale: 1, duration: 0.5, ease: 'back.out(1.4)' });
      } else {
        m.style.transform = 'translate(-50%,-50%) scale(1)';
      }

      setTimeout(() => m.remove(), autoRemoveMs || 9000);
      return m;
    },

    /* ── Easter Egg 1: Triple-tap on landing ──
       Shows hidden affirmation modal + 12-wave heart burst
    */
    egg1(x, y) {
      if (STATE.easterEgg1Found) return;
      STATE.easterEgg1Found = true;

      HapticEngine.pulse('double');
      AudioSynth.playCue('solved');

      /* 12-wave heart burst across the screen */
      for (let i = 0; i < 12; i++) {
        setTimeout(() => {
          ParticleCanvas.burst(
            innerWidth  * 0.10 + Math.random() * innerWidth  * 0.80,
            innerHeight * 0.20 + Math.random() * innerHeight * 0.60,
            { count: 8, emojis: ['💙', '💖', '✨', '🌙', '💫'] }
          );
        }, i * 80);
      }

      this._modal(`
        <div style="font-size:clamp(28px,6vw,40px);margin-bottom:16px">💙</div>
        <p style="font-style:italic;margin-bottom:12px">
          Kamu menemukan sesuatu yang tersembunyi.
        </p>
        <p style="font-size:.85em;color:rgba(110,184,240,.7)">
          Seperti cara kamu selalu menemukan hal baik<br/>
          di tempat yang tidak terduga.
        </p>
        <button
          onclick="this.closest('[style]').remove()"
          style="margin-top:20px;background:none;cursor:pointer;
            border:1px solid rgba(110,184,240,.3);color:rgba(110,184,240,.7);
            padding:8px 20px;border-radius:20px;font-family:inherit;
            font-size:12px;letter-spacing:2px;text-transform:uppercase;">
          tutup
        </button>
      `);
    },

    /* ── Easter Egg 2: Long-press on final scene ──
       Shows brief toast from bottom
    */
    egg2(x, y) {
      if (STATE.easterEgg2Found) return;
      STATE.easterEgg2Found = true;

      HapticEngine.pulse('heavy');
      AudioSynth.playCue('reveal');

      /* Star burst at long-press point */
      for (let i = 0; i < 6; i++) {
        setTimeout(() =>
          ParticleCanvas.burst(x, y, { count: 12, emojis: ['⭐', '✨', '💫', '🌟'] }),
          i * 60
        );
      }

      /* Toast from bottom */
      const toast = document.createElement('div');
      toast.style.cssText = `
        position:fixed;bottom:clamp(20px,5vh,48px);left:50%;
        transform:translateX(-50%) translateY(20px);
        z-index:9995;opacity:0;pointer-events:none;
        background:rgba(3,14,34,.88);
        backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);
        border:1px solid rgba(110,184,240,.25);border-radius:12px;
        padding:16px 24px;font-family:'Poppins',sans-serif;
        font-size:clamp(13px,3vw,15px);font-style:italic;
        color:rgba(168,212,245,.9);max-width:min(340px,88vw);text-align:center;
      `;
      toast.textContent =
        '✦ Terima kasih sudah mau tahan sebentar. ' +
        'Sama seperti caramu bertahan di hal-hal yang berarti.';
      document.body.appendChild(toast);

      if (typeof gsap !== 'undefined') {
        gsap.to(toast, { opacity: 1, y: 0, duration: 0.6, ease: 'power3.out' });
        setTimeout(() =>
          gsap.to(toast, { opacity: 0, y: 10, duration: 0.5, onComplete: () => toast.remove() }),
          6500
        );
      } else {
        toast.style.opacity = '1';
        setTimeout(() => toast.remove(), 6500);
      }
    },
  };


  /* ══════════════════════════════════════════════════════════════════
     ████  MODULE: BOKEH EXTRA
     Adds additional soft bokeh orbs to the final scene.
  ══════════════════════════════════════════════════════════════════ */
  const BokehExtra = {
    init() {
      if (!DOM.bokehCont) return;
      const palette = [
        'rgba(26,127,212,.08)', 'rgba(58,155,232,.06)',
        'rgba(110,184,240,.10)', 'rgba(200,230,255,.04)',
      ];
      for (let i = 0; i < 8; i++) {
        const orb = document.createElement('div');
        orb.className = 'bokeh-orb';
        const sz  = 35 + Math.random() * 110;
        const l   = Math.random() * 92;
        const tp  = Math.random() * 92;
        const dur = 7 + Math.random() * 9;
        const del = Math.random() * 5;
        const dx  = (Math.random() - 0.5) * 48;
        const dy  = (Math.random() - 0.5) * 48;
        orb.style.cssText = [
          `width:${sz}px`, `height:${sz}px`,
          `left:${l}%`, `top:${tp}%`,
          `background:${palette[i % palette.length]}`,
          `--dur:${dur}s`, `--delay:${del}s`,
          `--dx:${dx}px`, `--dy:${dy}px`,
        ].join(';');
        DOM.bokehCont.appendChild(orb);
      }
    },
  };


  /* ══════════════════════════════════════════════════════════════════
     ████  MODULE: LOADING
  ══════════════════════════════════════════════════════════════════ */
  const Loading = {
    progress: 0,
    _iv: null,

    start() {
      this._iv = setInterval(() => {
        this.progress = Math.min(this.progress + Math.random() * 15 + 3, 92);
        if (DOM.loaderFill) DOM.loaderFill.style.width = `${this.progress}%`;
      }, 100);
    },

    finish() {
      clearInterval(this._iv);
      if (DOM.loaderFill) DOM.loaderFill.style.width = '100%';
      setTimeout(() => {
        if (!DOM.loading) return;
        DOM.loading.classList.add('hidden');
        DOM.loading.addEventListener('transitionend',
          () => { DOM.loading.style.display = 'none'; }, { once: true });
      }, 380);
    },
  };


  /* ══════════════════════════════════════════════════════════════════
     ████  MODULE: RESIZE HANDLER
  ══════════════════════════════════════════════════════════════════ */
  const ResizeHandler = {
    init() {
      let timer;
      window.addEventListener('resize', () => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          ThreeBG.onResize();
          ParticleCanvas.onResize();
          if (typeof ScrollTrigger !== 'undefined') ScrollTrigger.refresh();
        }, 220);
      });
    },
  };


  /* ══════════════════════════════════════════════════════════════════
     ████  MODULE: KEYBOARD NAV
  ══════════════════════════════════════════════════════════════════ */
  const KeyboardNav = {
    init() {
      document.addEventListener('keydown', e => {
        switch (e.key) {
          case 'Escape':
            if (DOM.lightbox?.classList.contains('open')) LightboxEngine.close();
            break;
          case 'm':
          case 'M':
            AudioSynth.toggle();
            break;
          case 'ArrowDown':
          case 'PageDown':
            e.preventDefault();
            DOM.allSections[Math.min(STATE.currentSceneIdx + 1, DOM.allSections.length - 1)]
              ?.scrollIntoView({ behavior: 'smooth' });
            break;
          case 'ArrowUp':
          case 'PageUp':
            e.preventDefault();
            DOM.allSections[Math.max(STATE.currentSceneIdx - 1, 0)]
              ?.scrollIntoView({ behavior: 'smooth' });
            break;
        }
      });
    },
  };


  /* ══════════════════════════════════════════════════════════════════
     ████  SCENE ORCHESTRATOR
     Waits for GSAP to load (via CDN, may take 200–2000ms),
     then boots every module in the correct dependency order.
  ══════════════════════════════════════════════════════════════════ */
  const SceneOrchestrator = {
    _attempts: 0,

    /* Poll until GSAP available, or give up after ~6s */
    waitForLibs(cb) {
      const poll = setInterval(() => {
        this._attempts++;
        if (typeof gsap !== 'undefined' || this._attempts > 33) {
          clearInterval(poll);
          cb();
        }
      }, 180);
    },

    setup() {
      /* ── Layer 1: background & particles ── */
      SceneBG.init();
      ThreeBG.init();
      CSSParticles.init(DOM.landingPart);
      ParticleCanvas.init();

      /* ── Layer 2: input & cursor ── */
      Cursor.init();
      GestureEngine.init();

      /* ── Layer 3: UI & audio ── */
      BokehExtra.init();
      AudioSynth.init();
      ScrollManager.init();
      NavDots.init();

      /* ── Layer 4: interactions ── */
      LightboxEngine.init();
      TimelineEngine.init();
      PuzzleGame.init();
      ResizeHandler.init();
      KeyboardNav.init();

      /* ── Layer 5: animations (needs GSAP already checked) ── */
      setTimeout(() => {
        Animations.init();
        TapInteractions.init();   // must come after Animations so glow works
        Loading.finish();
      }, 480);
    },
  };


  /* ══════════════════════════════════════════════════════════════════
     ████  BOOT
  ══════════════════════════════════════════════════════════════════ */
  Loading.start();
  SceneOrchestrator.waitForLibs(() => SceneOrchestrator.setup());

})();
