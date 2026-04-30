// ==UserScript==
// @name         GeoFS Combat (missiles + health + nuke + multiplayer)
// @namespace    https://github.com/Monsterindev/geofs-combat
// @version      0.1.0
// @description  Adds two air-to-air missiles to every military aircraft, a health bar, a nuclear warhead option, and multiplayer sync over the GeoFS chat channel.
// @match        https://www.geo-fs.com/*
// @match        https://geo-fs.com/*
// @run-at       document-idle
// @grant        none
// @license      MIT
// @author       Monsterindev
// @homepageURL  https://github.com/Monsterindev/geofs-combat
// ==/UserScript==

/* eslint-disable no-console */
(function () {
  'use strict';

  //========================================================================
  //  Bootstrap: wait until GeoFS core + an aircraft instance exist
  //========================================================================
  const BOOT_POLL_MS = 400;
  const bootTimer = setInterval(() => {
    if (
      window.geofs &&
      window.geofs.api &&
      window.geofs.aircraft &&
      window.geofs.aircraft.instance &&
      window.geofs.aircraft.instance.object3d &&
      window.Cesium
    ) {
      clearInterval(bootTimer);
      try {
        init();
      } catch (e) {
        console.error('[GFCombat] init failed', e);
      }
    }
  }, BOOT_POLL_MS);

  //========================================================================
  //  Main
  //========================================================================
  function init() {
    if (window.GFCombat && window.GFCombat._booted) {
      console.warn('[GFCombat] already booted, skipping');
      return;
    }

    const LOG = (...a) => console.log('%c[GFCombat]', 'color:#f66;font-weight:bold', ...a);

    //----------------------------------------------------------------------
    //  Config
    //----------------------------------------------------------------------
    // Aircraft are identified by the folder slug in their model fullPath
    // (e.g. `/models/aircraft/premium/f16/` -> `f16`). This is stable across
    // GeoFS versions, unlike the numeric aircraft-list IDs.
    //
    // An aircraft is "military" iff its slug appears in AIRCRAFT. Non-listed
    // airframes still receive combat damage but cannot fire.
    const DEFAULT_LOADOUT = { A: 'AIM-9X', B: 'AIM-120' };
    const DEFAULT_HP = 100;
    const AIRCRAFT = {
      // slug            : { name,                 loadout,                           hp }
      f16:        { name: 'F-16 Fighting Falcon',  loadout: { A: 'AIM-9X',  B: 'AIM-120' }, hp: 110 },
      fa18:       { name: 'F/A-18F Super Hornet',  loadout: { A: 'AIM-9X',  B: 'AIM-120' }, hp: 115 },
      f14:        { name: 'F-14 Tomcat',           loadout: { A: 'AIM-9M',  B: 'AIM-54'  }, hp: 150 },
      f22:        { name: 'F-22 Raptor',           loadout: { A: 'AIM-9X',  B: 'AIM-120' }, hp: 140 },
      f35:        { name: 'F-35 Lightning II',     loadout: { A: 'AIM-9X',  B: 'AIM-120' }, hp: 130 },
      a10:        { name: 'A-10 Thunderbolt II',   loadout: { A: 'AGM-65',  B: 'AIM-9X'  }, hp: 180 },
      f4:         { name: 'F-4 Phantom',           loadout: { A: 'AIM-9J',  B: 'AIM-7'   }, hp: 120 },
      p38:        { name: 'P-38 Lightning',        loadout: { A: 'AIM-9J',  B: 'AIM-9J'  }, hp: 90  },
      su27:       { name: 'Sukhoi Su-27',          loadout: { A: 'R-73',    B: 'R-77'    }, hp: 120 },
      su35:       { name: 'Sukhoi Su-35',          loadout: { A: 'R-73',    B: 'R-77'    }, hp: 125 },
      mig29:      { name: 'MiG-29',                loadout: { A: 'R-73',    B: 'R-27'    }, hp: 110 },
      mig21:      { name: 'MiG-21',                loadout: { A: 'R-60',    B: 'R-23'    }, hp: 95  },
      j20:        { name: 'Chengdu J-20',          loadout: { A: 'PL-10',   B: 'PL-15'   }, hp: 140 },
      rafale:     { name: 'Dassault Rafale',       loadout: { A: 'MICA-IR', B: 'MICA-EM' }, hp: 115 },
      mirage:     { name: 'Mirage 2000',           loadout: { A: 'MICA-IR', B: 'MICA-EM' }, hp: 105 },
      mirageF1:   { name: 'Mirage F1',             loadout: { A: 'MICA-IR', B: 'MICA-EM' }, hp: 105 },
      typhoon:    { name: 'Eurofighter Typhoon',   loadout: { A: 'ASRAAM',  B: 'Meteor'  }, hp: 120 },
      harrier:    { name: 'Harrier',               loadout: { A: 'AIM-9M',  B: 'AIM-120' }, hp: 105 },
      alphajet:   { name: 'Alphajet',              loadout: { A: 'Magic-2', B: 'R-550'   }, hp: 95  },
      t38:        { name: 'Northrop T-38 Talon',   loadout: { A: 'AIM-9J',  B: 'AIM-9J'  }, hp: 90  },
      sr71:       { name: 'SR-71 Blackbird',       loadout: { A: 'AIM-9X',  B: 'AIM-120' }, hp: 120 },
    };

    // Alternate slugs that may appear in fullPath but should map to one of the
    // canonical keys above.
    const SLUG_ALIASES = {
      'f-16': 'f16',
      'f/a-18': 'fa18',
      'f-18': 'fa18',
      'f-14': 'f14',
      'f-22': 'f22',
      'f-35': 'f35',
      'a-10': 'a10',
      'f-4': 'f4',
      'p-38': 'p38',
      'su-27': 'su27',
      'su-35': 'su35',
      'mig-29': 'mig29',
      'mig-21': 'mig21',
      'j-20': 'j20',
      'mirage2000': 'mirage',
      'mirage-2000': 'mirage',
      'mirage-f1': 'mirageF1',
      'mirage_f1': 'mirageF1',
      'eurofighter': 'typhoon',
      'alpha-jet': 'alphajet',
      'alpha_jet': 'alphajet',
      't-38': 't38',
      'sr-71': 'sr71',
      'blackbird': 'sr71',
    };

    // Missile performance profiles — all values SI.
    const MISSILE_SPECS = {
      // short-range IR
      'AIM-9X':  { kind:'ir',  thrust:520, boostTime:2.5, mass:85,  drag:0.0015, turn:35, range:35000, warhead:9,  color:'#d33' },
      'AIM-9M':  { kind:'ir',  thrust:480, boostTime:2.0, mass:85,  drag:0.0018, turn:28, range:25000, warhead:9,  color:'#d33' },
      'AIM-9J':  { kind:'ir',  thrust:420, boostTime:1.8, mass:85,  drag:0.0022, turn:22, range:18000, warhead:9,  color:'#d33' },
      'R-73':    { kind:'ir',  thrust:540, boostTime:2.5, mass:105, drag:0.0014, turn:40, range:40000, warhead:8,  color:'#b00' },
      'R-60':    { kind:'ir',  thrust:380, boostTime:1.5, mass:44,  drag:0.0024, turn:30, range:15000, warhead:3,  color:'#b00' },
      'PL-10':   { kind:'ir',  thrust:520, boostTime:2.5, mass:89,  drag:0.0015, turn:38, range:40000, warhead:9,  color:'#c33' },
      'ASRAAM':  { kind:'ir',  thrust:560, boostTime:2.5, mass:88,  drag:0.0014, turn:45, range:50000, warhead:10, color:'#2a5' },
      'Magic-2': { kind:'ir',  thrust:420, boostTime:1.8, mass:89,  drag:0.0020, turn:32, range:20000, warhead:8,  color:'#36c' },
      'R-550':   { kind:'ir',  thrust:400, boostTime:1.6, mass:89,  drag:0.0021, turn:30, range:18000, warhead:8,  color:'#36c' },
      'MICA-IR': { kind:'ir',  thrust:500, boostTime:2.2, mass:112, drag:0.0015, turn:35, range:60000, warhead:12, color:'#36c' },
      // medium / long-range radar
      'AIM-120': { kind:'arh', thrust:820, boostTime:8.0, mass:152, drag:0.0010, turn:22, range:105000,warhead:22, color:'#fa3' },
      'AIM-54':  { kind:'arh', thrust:900, boostTime:10.0,mass:463, drag:0.0008, turn:15, range:190000,warhead:60, color:'#fa3' },
      'AIM-7':   { kind:'sarh',thrust:700, boostTime:6.0, mass:230, drag:0.0012, turn:18, range:70000, warhead:39, color:'#fc6' },
      'R-77':    { kind:'arh', thrust:800, boostTime:8.0, mass:175, drag:0.0010, turn:25, range:110000,warhead:22, color:'#f80' },
      'R-27':    { kind:'sarh',thrust:700, boostTime:6.0, mass:253, drag:0.0012, turn:18, range:80000, warhead:39, color:'#f80' },
      'R-23':    { kind:'sarh',thrust:600, boostTime:5.0, mass:222, drag:0.0013, turn:16, range:35000, warhead:25, color:'#f80' },
      'PL-15':   { kind:'arh', thrust:850, boostTime:8.5, mass:210, drag:0.0010, turn:24, range:200000,warhead:25, color:'#fa0' },
      'Meteor':  { kind:'arh', thrust:900, boostTime:60.0,mass:190, drag:0.0008, turn:25, range:200000,warhead:25, color:'#2a5' },
      'MICA-EM': { kind:'arh', thrust:500, boostTime:2.5, mass:112, drag:0.0010, turn:35, range:80000, warhead:12, color:'#36c' },
      // air-to-ground
      'AGM-65':  { kind:'tv',  thrust:600, boostTime:5.0, mass:210, drag:0.0014, turn:18, range:22000, warhead:57, color:'#aa0' },
    };

    // Nuclear warhead (separate "ammo") — can be attached to any loadout slot.
    const NUKE_SPEC = {
      name: 'B61-tac',
      yieldKt: 10,         // 10 kt tactical
      blastRadius: 2600,   // m, lethal radius
      fireballRadius: 900, // visual
      cloudRiseTime: 18,   // seconds for cloud to reach apex
      cloudMaxAlt: 6500,   // m AGL
    };

    // Keybindings (configurable via GFCombat.rebind)
    const KEYS = {
      fireA:    'KeyZ',
      fireB:    'KeyX',
      armNuke:  'KeyN',
      lock:     'KeyT',
      unlock:   'KeyY',
      cycleTgt: 'KeyB',
      toggleUI: 'KeyH',
    };

    //----------------------------------------------------------------------
    //  Small helpers
    //----------------------------------------------------------------------
    const C = window.Cesium;
    const viewer = geofs.api.viewer;
    const scene = viewer.scene;

    const deg2rad = (d) => (d * Math.PI) / 180;
    const rad2deg = (r) => (r * 180) / Math.PI;
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

    function llaToCartesian(lla) {
      return C.Cartesian3.fromDegrees(lla[1], lla[0], lla[2]);
    }
    function cartesianToLla(p) {
      const carto = C.Cartographic.fromCartesian(p);
      return [rad2deg(carto.latitude), rad2deg(carto.longitude), carto.height];
    }
    function sub(a, b)  { return C.Cartesian3.subtract(a, b, new C.Cartesian3()); }
    function add(a, b)  { return C.Cartesian3.add(a, b, new C.Cartesian3()); }
    function mul(a, s)  { return C.Cartesian3.multiplyByScalar(a, s, new C.Cartesian3()); }
    function norm(a)    { return C.Cartesian3.normalize(a, new C.Cartesian3()); }
    function len(a)     { return C.Cartesian3.magnitude(a); }
    function dot(a, b)  { return C.Cartesian3.dot(a, b); }
    function cross(a, b){ return C.Cartesian3.cross(a, b, new C.Cartesian3()); }

    function currentLla() {
      const inst = geofs.aircraft.instance;
      if (inst.llaLocation) {
        return [inst.llaLocation[0], inst.llaLocation[1], inst.llaLocation[2]];
      }
      // Fallback: derive from object3d position if llaLocation absent.
      return [
        geofs.animation.values.latitude,
        geofs.animation.values.longitude,
        geofs.animation.values.altitude || 0,
      ];
    }

    function localHeadingRad() {
      return deg2rad(geofs.animation.values.heading360 || 0);
    }
    function localPitchRad() {
      return deg2rad(geofs.animation.values.pitch || 0);
    }

    // Forward vector in ECEF for the local aircraft, using heading+pitch.
    function localForwardEcef() {
      const lla = currentLla();
      const enuHeading = localHeadingRad();
      const enuPitch = localPitchRad();
      // ENU forward: x=east, y=north, z=up. Heading 0 = north.
      const f = new C.Cartesian3(
        Math.sin(enuHeading) * Math.cos(enuPitch),
        Math.cos(enuHeading) * Math.cos(enuPitch),
        Math.sin(enuPitch),
      );
      const origin = C.Cartesian3.fromDegrees(lla[1], lla[0], lla[2]);
      const enuFrame = C.Transforms.eastNorthUpToFixedFrame(origin);
      const rot = C.Matrix4.getMatrix3(enuFrame, new C.Matrix3());
      return C.Matrix3.multiplyByVector(rot, f, new C.Cartesian3());
    }

    //----------------------------------------------------------------------
    //  State
    //----------------------------------------------------------------------
    const State = {
      uid: 'p' + Math.random().toString(36).slice(2, 10),
      username: null,
      hp: DEFAULT_HP,
      maxHp: DEFAULT_HP,
      armedKind: 'normal', // 'normal' | 'nuke'
      loadout: { A: 0, B: 0 },  // ammo counts per slot
      specs: { A: null, B: null },
      lockTarget: null,
      activeMissiles: new Map(), // missileId -> Missile
      remotePlayers: new Map(),  // uid -> {name, lla, hp, maxHp, lastSeen, entity, healthDom}
      killFeed: [],
    };

    //----------------------------------------------------------------------
    //  Aircraft detection + loadout assignment
    //----------------------------------------------------------------------
    // Extract the final non-empty path segment from a fullPath like
    // `/models/aircraft/premium/f16/`. Returns the raw slug (no aliasing).
    function rawSlugFromPath(p) {
      if (!p) return null;
      const m = String(p).toLowerCase().match(/\/([^/]+)\/?$/);
      return m ? m[1] : null;
    }

    // Map a raw fullPath slug to a canonical AIRCRAFT key, applying aliases.
    function canonicalAircraftKey(rawSlug) {
      if (!rawSlug) return null;
      if (AIRCRAFT[rawSlug]) return rawSlug;
      if (SLUG_ALIASES[rawSlug]) return SLUG_ALIASES[rawSlug];
      // loose match: sometimes slugs carry suffixes (e.g. `f16_pack2`)
      for (const key of Object.keys(AIRCRAFT)) {
        if (rawSlug.startsWith(key)) return key;
      }
      for (const alias of Object.keys(SLUG_ALIASES)) {
        if (rawSlug.startsWith(alias)) return SLUG_ALIASES[alias];
      }
      return null;
    }

    function currentAircraftKey() {
      const inst = geofs.aircraft.instance;
      const path = inst && (inst.fullPath || (inst.aircraftRecord && inst.aircraftRecord.fullPath));
      const raw = rawSlugFromPath(path);
      return canonicalAircraftKey(raw);
    }

    // Identity used by the multiplayer protocol so remote clients can render a
    // useful label. Prefers the canonical key, falls back to the raw slug, then
    // to the numeric id.
    function currentAircraftId() {
      const key = currentAircraftKey();
      if (key) return key;
      const inst = geofs.aircraft.instance;
      const rawSlug = rawSlugFromPath(inst && (inst.fullPath || (inst.aircraftRecord && inst.aircraftRecord.fullPath)));
      if (rawSlug) return rawSlug;
      if (inst && inst.aircraftRecord && inst.aircraftRecord.id != null) return String(inst.aircraftRecord.id);
      if (inst && inst.id != null) return String(inst.id);
      return null;
    }

    function isMilitary(key) {
      return !!(key && AIRCRAFT[key]);
    }

    function refreshLoadout() {
      const key = currentAircraftKey();
      const entry = key ? AIRCRAFT[key] : null;
      const military = !!entry;
      const lo = entry ? entry.loadout : DEFAULT_LOADOUT;
      State.specs.A = Object.assign({}, MISSILE_SPECS[lo.A] || MISSILE_SPECS['AIM-9X']);
      State.specs.B = Object.assign({}, MISSILE_SPECS[lo.B] || MISSILE_SPECS['AIM-120']);
      State.specs.A.name = lo.A;
      State.specs.B.name = lo.B;
      State.maxHp = entry ? entry.hp : DEFAULT_HP;
      State.hp = State.maxHp;
      State.loadout.A = military ? 6 : 0;
      State.loadout.B = military ? 4 : 0;
      State.armedKind = 'normal';
      LOG('loadout refreshed for aircraft', key || '(none)',
          'military=', military,
          'A=', State.specs.A.name, '(' + State.loadout.A + ')',
          'B=', State.specs.B.name, '(' + State.loadout.B + ')',
          'HP=', State.maxHp);
      HUD.refresh();
    }

    //----------------------------------------------------------------------
    //  Missile
    //----------------------------------------------------------------------
    let MISSILE_SEQ = 0;
    class Missile {
      constructor(opts) {
        this.id = opts.id || (State.uid + ':' + (++MISSILE_SEQ));
        this.ownerUid = opts.ownerUid || State.uid;
        this.ownerName = opts.ownerName || State.username || 'Player';
        this.spec = opts.spec;
        this.isNuke = !!opts.isNuke;
        this.targetUid = opts.targetUid || null;
        this.position = C.Cartesian3.clone(opts.position);
        this.velocity = C.Cartesian3.clone(opts.velocity);
        this.age = 0;
        this.thrustRemaining = this.spec.boostTime;
        this.dead = false;
        this.hit = false;
        this._lastBroadcast = 0;
        this._createEntity();
      }

      _createEntity() {
        this.entity = viewer.entities.add({
          position: new C.CallbackProperty(() => this.position, false),
          orientation: new C.CallbackProperty(() => {
            const v = len(this.velocity) > 1 ? norm(this.velocity) : new C.Cartesian3(1,0,0);
            const up = norm(this.position);
            const right = norm(cross(v, up));
            const trueUp = norm(cross(right, v));
            const rot = new C.Matrix3(
              v.x, trueUp.x, right.x,
              v.y, trueUp.y, right.y,
              v.z, trueUp.z, right.z,
            );
            return C.Quaternion.fromRotationMatrix(rot);
          }, false),
          cylinder: {
            length: 3.0,
            topRadius: 0.11,
            bottomRadius: 0.15,
            material: C.Color.fromCssColorString(this.spec.color || '#f33'),
            outline: true,
            outlineColor: C.Color.BLACK,
          },
          point: {
            pixelSize: 6,
            color: C.Color.fromCssColorString(this.isNuke ? '#ff0' : (this.spec.color || '#f33')),
            outlineColor: C.Color.BLACK,
            outlineWidth: 1,
            disableDepthTestDistance: Number.POSITIVE_INFINITY,
          },
          label: {
            text: (this.isNuke ? '☢ ' : '') + this.spec.name,
            font: '11px monospace',
            fillColor: C.Color.WHITE,
            outlineColor: C.Color.BLACK,
            outlineWidth: 2,
            style: C.LabelStyle.FILL_AND_OUTLINE,
            pixelOffset: new C.Cartesian2(0, -16),
            disableDepthTestDistance: Number.POSITIVE_INFINITY,
            scale: 0.9,
          },
        });

        // Trail
        this.trailPositions = [C.Cartesian3.clone(this.position)];
        this.trail = viewer.entities.add({
          polyline: {
            positions: new C.CallbackProperty(() => this.trailPositions, false),
            width: 2,
            material: new C.PolylineGlowMaterialProperty({
              glowPower: 0.3,
              color: C.Color.fromCssColorString(this.isNuke ? '#ffd' : '#fff').withAlpha(0.75),
            }),
            arcType: C.ArcType.NONE,
          },
        });
      }

      _findTargetPosition() {
        if (!this.targetUid) return null;
        if (this.targetUid === State.uid) {
          return llaToCartesian(currentLla());
        }
        const p = State.remotePlayers.get(this.targetUid);
        if (p && p.lla) return llaToCartesian(p.lla);
        return null;
      }

      update(dt) {
        if (this.dead) return;
        this.age += dt;

        // Guidance: proportional navigation toward target, if any.
        const targetPos = this._findTargetPosition();
        if (targetPos) {
          const toTgt = sub(targetPos, this.position);
          const range = len(toTgt);
          if (range > 1) {
            const desiredDir = norm(toTgt);
            const vDir = len(this.velocity) > 1 ? norm(this.velocity) : desiredDir;
            const maxTurn = deg2rad(this.spec.turn) * dt;
            // Lerp heading toward target, capped by max turn rate.
            const angle = Math.acos(clamp(dot(vDir, desiredDir), -1, 1));
            const t = angle > 0 ? Math.min(1, maxTurn / angle) : 1;
            const newDir = norm(add(mul(vDir, 1 - t), mul(desiredDir, t)));
            const speed = len(this.velocity);
            this.velocity = mul(newDir, speed);
          }
        }

        // Thrust (boost phase only).
        if (this.thrustRemaining > 0) {
          const vDir = len(this.velocity) > 1 ? norm(this.velocity) : new C.Cartesian3(1,0,0);
          const accel = this.spec.thrust / this.spec.mass;
          this.velocity = add(this.velocity, mul(vDir, accel * dt));
          this.thrustRemaining -= dt;
        }

        // Drag (quadratic in speed).
        const speed = len(this.velocity);
        const drag = this.spec.drag * speed * speed;
        if (speed > 1) {
          this.velocity = add(this.velocity, mul(norm(this.velocity), -drag * dt));
        }

        // Gravity (toward Earth center).
        const g = 9.81;
        const gDir = mul(norm(this.position), -1);
        this.velocity = add(this.velocity, mul(gDir, g * dt));

        // Integrate position.
        this.position = add(this.position, mul(this.velocity, dt));
        this.trailPositions.push(C.Cartesian3.clone(this.position));
        if (this.trailPositions.length > 60) this.trailPositions.shift();

        // Collision / proximity checks.
        this._checkHits();

        // Range + lifetime.
        if (this.age > 60 || speed < 40) {
          this._detonate(false);
        }

        // Broadcast position so other clients see the missile visually.
        if (this.ownerUid === State.uid) {
          if (this.age - this._lastBroadcast > 0.25) {
            this._lastBroadcast = this.age;
            Net.send({
              t: 'mpos',
              mid: this.id,
              p: cartesianToLla(this.position),
              v: [this.velocity.x, this.velocity.y, this.velocity.z],
              n: this.spec.name,
              nuke: this.isNuke,
            });
          }
        }
      }

      _checkHits() {
        // Check against all known remote players + self (friendly fire off if == owner).
        const candidates = [];
        State.remotePlayers.forEach((p, uid) => {
          if (!p.lla) return;
          if (uid === this.ownerUid) return;
          candidates.push({ uid, pos: llaToCartesian(p.lla), name: p.name });
        });
        if (this.ownerUid !== State.uid) {
          // Remote missile can hit me.
          candidates.push({ uid: State.uid, pos: llaToCartesian(currentLla()), name: State.username || 'me', self: true });
        }

        const killRadius = this.isNuke ? NUKE_SPEC.blastRadius : 35;
        for (const c of candidates) {
          const d = len(sub(c.pos, this.position));
          if (d < killRadius) {
            this._detonate(true, c);
            return;
          }
        }
      }

      _detonate(didHit, hitInfo) {
        if (this.dead) return;
        this.dead = true;
        this.hit = !!didHit;

        if (this.isNuke) {
          NukeFX.spawn(this.position);
        } else {
          ExplosionFX.spawn(this.position);
        }

        // Apply damage (only author of missile decides damage to remotes;
        // local client decides damage to self if the missile hits it).
        if (didHit && hitInfo) {
          const dmg = this._damageAmount();
          if (hitInfo.uid === State.uid) {
            Damage.applyToSelf(dmg, this.ownerUid, this.ownerName, this.spec.name, this.isNuke);
          } else if (this.ownerUid === State.uid) {
            // We fired, we hit a remote — broadcast the kill/damage.
            Net.send({
              t: 'hit',
              mid: this.id,
              by: this.ownerUid,
              byName: this.ownerName,
              tgt: hitInfo.uid,
              dmg,
              w: this.spec.name,
              nuke: this.isNuke,
            });
            Damage.applyToRemote(hitInfo.uid, dmg, this.spec.name, this.isNuke);
          }
          // Nuclear detonations also damage everyone in AoE regardless of target.
          if (this.isNuke) {
            this._nukeAoE();
          }
        } else if (this.isNuke) {
          // Nuke detonated without direct hit — still AoE damage.
          this._nukeAoE();
        }

        // Remove visuals after a delay.
        const trail = this.trail, ent = this.entity;
        setTimeout(() => {
          try { viewer.entities.remove(trail); } catch (e) {}
          try { viewer.entities.remove(ent);   } catch (e) {}
        }, this.isNuke ? 20000 : 1500);

        State.activeMissiles.delete(this.id);
      }

      _damageAmount() {
        if (this.isNuke) return 9999;
        return this.spec.warhead * 4; // warhead kg -> hp damage scale
      }

      _nukeAoE() {
        // Find all remotes in blast radius.
        State.remotePlayers.forEach((p, uid) => {
          if (!p.lla) return;
          const pos = llaToCartesian(p.lla);
          const d = len(sub(pos, this.position));
          if (d < NUKE_SPEC.blastRadius && uid !== this.ownerUid) {
            if (this.ownerUid === State.uid) {
              Net.send({
                t: 'hit',
                mid: this.id + ':aoe:' + uid,
                by: this.ownerUid,
                byName: this.ownerName,
                tgt: uid,
                dmg: 9999,
                w: NUKE_SPEC.name,
                nuke: true,
              });
              Damage.applyToRemote(uid, 9999, NUKE_SPEC.name, true);
            }
          }
        });
        // Self-damage from own nuke if close.
        const selfPos = llaToCartesian(currentLla());
        const d = len(sub(selfPos, this.position));
        if (d < NUKE_SPEC.blastRadius) {
          const fraction = 1 - d / NUKE_SPEC.blastRadius;
          Damage.applyToSelf(Math.round(fraction * 200), this.ownerUid, this.ownerName, NUKE_SPEC.name, true);
        }
      }
    }

    //----------------------------------------------------------------------
    //  Explosion + Nuke visual FX
    //----------------------------------------------------------------------
    const ExplosionFX = {
      spawn(position) {
        const start = Date.now();
        const DURATION = 1200;
        const MAX_R = 18;
        const entity = viewer.entities.add({
          position,
          ellipsoid: {
            radii: new C.CallbackProperty(() => {
              const t = (Date.now() - start) / DURATION;
              const r = Math.min(1, t) * MAX_R;
              return new C.Cartesian3(r, r, r);
            }, false),
            material: new C.ColorMaterialProperty(new C.CallbackProperty(() => {
              const t = (Date.now() - start) / DURATION;
              return C.Color.fromCssColorString('#fa3').withAlpha(Math.max(0, 1 - t));
            }, false)),
          },
        });
        setTimeout(() => { try { viewer.entities.remove(entity); } catch (e) {} }, DURATION + 200);
      }
    };

    const NukeFX = {
      spawn(position) {
        const start = Date.now();
        const origin = C.Cartesian3.clone(position);
        const LLA = cartesianToLla(origin);
        const groundLla = [LLA[0], LLA[1], 0];
        const ground = llaToCartesian(groundLla);
        // Fireball
        const fire = viewer.entities.add({
          position: ground,
          ellipsoid: {
            radii: new C.CallbackProperty(() => {
              const t = (Date.now() - start) / 4000;
              const r = Math.min(1, t) * NUKE_SPEC.fireballRadius;
              return new C.Cartesian3(r, r, r);
            }, false),
            material: new C.ColorMaterialProperty(new C.CallbackProperty(() => {
              const t = (Date.now() - start) / 4000;
              const k = clamp(t, 0, 1);
              return C.Color.fromCssColorString('#ffe066').withAlpha(1 - k);
            }, false)),
          },
        });
        // Mushroom cap rising
        const cap = viewer.entities.add({
          position: new C.CallbackProperty(() => {
            const t = (Date.now() - start) / 1000;
            const rise = Math.min(t / NUKE_SPEC.cloudRiseTime, 1) * NUKE_SPEC.cloudMaxAlt;
            return llaToCartesian([LLA[0], LLA[1], rise]);
          }, false),
          ellipsoid: {
            radii: new C.CallbackProperty(() => {
              const t = (Date.now() - start) / 1000;
              const g = Math.min(t / NUKE_SPEC.cloudRiseTime, 1);
              const r = 400 + g * 1400;
              return new C.Cartesian3(r, r, r * 0.65);
            }, false),
            material: new C.ColorMaterialProperty(new C.CallbackProperty(() => {
              const t = (Date.now() - start) / 1000;
              const fade = t > NUKE_SPEC.cloudRiseTime + 10
                ? Math.max(0, 1 - (t - NUKE_SPEC.cloudRiseTime - 10) / 8)
                : 0.85;
              return C.Color.fromCssColorString('#eee').withAlpha(fade);
            }, false)),
          },
        });
        // Stem
        const stem = viewer.entities.add({
          position: new C.CallbackProperty(() => {
            const t = (Date.now() - start) / 1000;
            const mid = Math.min(t / NUKE_SPEC.cloudRiseTime, 1) * NUKE_SPEC.cloudMaxAlt * 0.5;
            return llaToCartesian([LLA[0], LLA[1], mid]);
          }, false),
          cylinder: {
            length: new C.CallbackProperty(() => {
              const t = (Date.now() - start) / 1000;
              return Math.min(t / NUKE_SPEC.cloudRiseTime, 1) * NUKE_SPEC.cloudMaxAlt;
            }, false),
            topRadius: 260,
            bottomRadius: 420,
            material: C.Color.fromCssColorString('#ddd').withAlpha(0.75),
          },
        });
        // Shockwave ring
        const ring = viewer.entities.add({
          position: ground,
          ellipse: {
            semiMinorAxis: new C.CallbackProperty(() => {
              const t = (Date.now() - start) / 1000;
              return Math.min(t / 4, 1) * NUKE_SPEC.blastRadius;
            }, false),
            semiMajorAxis: new C.CallbackProperty(() => {
              const t = (Date.now() - start) / 1000;
              return Math.min(t / 4, 1) * NUKE_SPEC.blastRadius;
            }, false),
            material: new C.ColorMaterialProperty(new C.CallbackProperty(() => {
              const t = (Date.now() - start) / 1000;
              return C.Color.fromCssColorString('#fa0').withAlpha(Math.max(0, 0.5 - t / 6));
            }, false)),
            outline: true,
            outlineColor: C.Color.YELLOW,
          },
        });
        setTimeout(() => {
          [fire, cap, stem, ring].forEach(e => { try { viewer.entities.remove(e); } catch (_){} });
        }, 40000);
      }
    };

    //----------------------------------------------------------------------
    //  Damage
    //----------------------------------------------------------------------
    const Damage = {
      applyToSelf(amount, attackerUid, attackerName, weapon, nuke) {
        State.hp = Math.max(0, State.hp - amount);
        HUD.flash();
        HUD.addKill(`${attackerName} → you [${weapon}${nuke?' ☢':''}] -${amount}`);
        Net.send({
          t: 'hp',
          uid: State.uid,
          hp: State.hp,
          max: State.maxHp,
          name: State.username,
        });
        if (State.hp <= 0) {
          HUD.addKill(`💀 ${attackerName} shot down ${State.username || 'you'}`);
          try { geofs.aircraft.instance.crash(); } catch (e) {}
          setTimeout(() => { State.hp = State.maxHp; HUD.refresh(); }, 4000);
        }
        HUD.refresh();
      },
      applyToRemote(uid, amount, weapon, nuke) {
        const p = State.remotePlayers.get(uid);
        if (!p) return;
        p.hp = Math.max(0, (p.hp ?? p.maxHp ?? DEFAULT_HP) - amount);
        HUD.addKill(`you → ${p.name || uid} [${weapon}${nuke?' ☢':''}] -${amount}`);
        if (p.hp <= 0) HUD.addKill(`💀 you shot down ${p.name || uid}`);
      },
    };

    //----------------------------------------------------------------------
    //  HUD
    //----------------------------------------------------------------------
    const HUD = {
      root: null,
      hpBarFill: null,
      hpText: null,
      weaponText: null,
      armText: null,
      targetText: null,
      feed: null,
      reticle: null,
      visible: true,

      install() {
        if (document.getElementById('gfcombat-hud')) return;
        const root = document.createElement('div');
        root.id = 'gfcombat-hud';
        root.style.cssText = `
          position: fixed; left: 12px; bottom: 12px; z-index: 9999;
          font-family: 'Roboto Mono', Consolas, monospace; color: #fff;
          pointer-events: none; user-select: none;
          text-shadow: 0 1px 2px #000;`;
        root.innerHTML = `
          <style>
            #gfcombat-hud .bar { width: 260px; height: 14px; background:#0008;
              border:1px solid #fff8; border-radius:3px; overflow:hidden; }
            #gfcombat-hud .fill { height:100%; background:linear-gradient(90deg,#0f0,#af0); transition:width .2s; }
            #gfcombat-hud .row { margin-bottom:4px; display:flex; align-items:center; gap:8px; }
            #gfcombat-hud .tag { font-size:11px; background:#0008; padding:2px 6px; border-radius:3px; }
            #gfcombat-hud .armed { color:#f33; }
            #gfcombat-hud .normal { color:#fd3; }
            #gfcombat-feed { margin-top:6px; font-size:11px; max-width:320px; max-height:120px; overflow:hidden; }
            #gfcombat-feed .line { background:#0007; padding:2px 6px; border-radius:2px; margin-top:2px; }
            #gfcombat-reticle { position:fixed; top:50%; left:50%; transform:translate(-50%,-50%);
              width:140px; height:140px; border:1px solid #0f06; border-radius:50%; pointer-events:none;
              z-index:9998; display:none; }
            #gfcombat-reticle::before, #gfcombat-reticle::after {
              content:''; position:absolute; background:#0f09; }
            #gfcombat-reticle::before { left:50%; top:-12px; width:1px; height:24px; transform:translateX(-50%); }
            #gfcombat-reticle::after  { top:50%; left:-12px; height:1px; width:24px; transform:translateY(-50%); }
            #gfcombat-lock { position:fixed; color:#f33; font-size:11px; pointer-events:none; z-index:9999;
              transform:translate(-50%,-50%); text-shadow:0 0 2px #000; display:none;
              border:1px solid #f33; padding:1px 4px; background:#0007; font-family:monospace; }
          </style>
          <div class="row"><span class="tag">HP</span><div class="bar"><div class="fill" id="gfc-hp-fill" style="width:100%"></div></div><span id="gfc-hp-text">100/100</span></div>
          <div class="row"><span class="tag">ARM</span><span id="gfc-arm" class="normal">NORMAL</span>
            <span class="tag">WPN</span><span id="gfc-wpn">—</span>
            <span class="tag">TGT</span><span id="gfc-tgt">none</span></div>
          <div id="gfcombat-feed"></div>
        `;
        document.body.appendChild(root);

        this.root = root;
        this.hpBarFill = root.querySelector('#gfc-hp-fill');
        this.hpText = root.querySelector('#gfc-hp-text');
        this.weaponText = root.querySelector('#gfc-wpn');
        this.armText = root.querySelector('#gfc-arm');
        this.targetText = root.querySelector('#gfc-tgt');
        this.feed = root.querySelector('#gfcombat-feed');

        const reticle = document.createElement('div');
        reticle.id = 'gfcombat-reticle';
        document.body.appendChild(reticle);
        this.reticle = reticle;

        const lockDom = document.createElement('div');
        lockDom.id = 'gfcombat-lock';
        lockDom.textContent = '◤ LOCK ◥';
        document.body.appendChild(lockDom);
        this.lockDom = lockDom;
      },

      refresh() {
        if (!this.root) return;
        const pct = State.maxHp > 0 ? (State.hp / State.maxHp) * 100 : 0;
        this.hpBarFill.style.width = pct + '%';
        this.hpBarFill.style.background = pct > 60 ? 'linear-gradient(90deg,#0f0,#af0)'
          : pct > 25 ? 'linear-gradient(90deg,#fa3,#fd3)' : 'linear-gradient(90deg,#f00,#f33)';
        this.hpText.textContent = `${State.hp}/${State.maxHp}`;
        const a = State.specs.A ? `${State.specs.A.name}×${State.loadout.A}` : '—';
        const b = State.specs.B ? `${State.specs.B.name}×${State.loadout.B}` : '—';
        this.weaponText.textContent = `A:${a}  B:${b}`;
        this.armText.textContent = State.armedKind === 'nuke' ? '☢ NUCLEAR ☢' : 'NORMAL';
        this.armText.className = State.armedKind === 'nuke' ? 'armed' : 'normal';
        if (State.lockTarget) {
          const p = State.remotePlayers.get(State.lockTarget);
          this.targetText.textContent = p ? (p.name || State.lockTarget) : State.lockTarget;
          this.reticle.style.display = 'block';
        } else {
          this.targetText.textContent = 'none';
          this.reticle.style.display = 'none';
        }
      },

      flash() {
        this.root.animate(
          [{ filter: 'brightness(3) hue-rotate(0deg)' }, { filter: 'brightness(1) hue-rotate(0deg)' }],
          { duration: 350 },
        );
      },

      addKill(msg) {
        const line = document.createElement('div');
        line.className = 'line';
        line.textContent = msg;
        this.feed.prepend(line);
        while (this.feed.children.length > 6) this.feed.removeChild(this.feed.lastChild);
        setTimeout(() => line.remove(), 8000);
      },

      toggle() {
        this.visible = !this.visible;
        this.root.style.display = this.visible ? '' : 'none';
      },

      updateLockIndicator() {
        if (!State.lockTarget) { this.lockDom.style.display = 'none'; return; }
        const p = State.remotePlayers.get(State.lockTarget);
        if (!p || !p.lla) { this.lockDom.style.display = 'none'; return; }
        const pos = llaToCartesian(p.lla);
        const sp = scene.cartesianToCanvasCoordinates(pos);
        if (!sp) { this.lockDom.style.display = 'none'; return; }
        this.lockDom.style.display = 'block';
        this.lockDom.style.left = sp.x + 'px';
        this.lockDom.style.top = (sp.y - 30) + 'px';
        this.lockDom.textContent = `◤ ${p.name || State.lockTarget} ${p.hp ?? '?'}/${p.maxHp ?? '?'} ◥`;
      },
    };

    //----------------------------------------------------------------------
    //  Multiplayer transport (via GeoFS chat)
    //----------------------------------------------------------------------
    const Net = {
      PREFIX: '⚔GFC1:',
      _lastSent: 0,
      _bc: null,

      init() {
        // Username from GeoFS if possible
        try {
          State.username =
            (window.geofs && geofs.userRecord && geofs.userRecord.callsign)
            || (window.multiplayer && multiplayer.userRecord && multiplayer.userRecord.callsign)
            || document.querySelector('.geofs-chat-username')?.value
            || ('pilot-' + State.uid.slice(1));
        } catch (e) { State.username = 'pilot-' + State.uid.slice(1); }

        // Hook the chat output to receive packets.
        this._hookChatOutput();

        // Same-tab BroadcastChannel fallback (works without multiplayer).
        try {
          this._bc = new BroadcastChannel('gfcombat');
          this._bc.onmessage = (ev) => this._handlePacket(ev.data, true);
        } catch (e) { LOG('BroadcastChannel unavailable'); }

        // Periodic heartbeat with position + HP.
        setInterval(() => this._heartbeat(), 1500);
      },

      _heartbeat() {
        const lla = currentLla();
        this.send({
          t: 'pos',
          uid: State.uid,
          name: State.username,
          lla,
          hp: State.hp,
          max: State.maxHp,
          ac: currentAircraftId(),
        });
      },

      send(obj) {
        const payload = this.PREFIX + JSON.stringify(obj);
        // Try GeoFS chat first.
        let sent = false;
        try {
          if (window.multiplayer && typeof multiplayer.sendChatMessage === 'function') {
            multiplayer.sendChatMessage(payload);
            sent = true;
          }
        } catch (e) {}
        if (!sent) {
          // Simulate typing into the chat input + pressing enter.
          const input = document.querySelector('.geofs-chat-input')
                    || document.querySelector('#chat-input')
                    || document.querySelector('input.geofs-chat');
          const form = input && input.closest('form');
          if (input && form && typeof form.requestSubmit === 'function') {
            const prev = input.value;
            input.value = payload;
            try { form.requestSubmit(); sent = true; }
            catch (e) {}
            input.value = prev;
          }
        }
        // Always also broadcast locally so same-browser testing works.
        try { this._bc && this._bc.postMessage(obj); } catch (e) {}
      },

      _hookChatOutput() {
        // Watch chat log for new lines; parse ours, hide them.
        const findChatLog = () =>
          document.querySelector('.geofs-chat-output')
          || document.querySelector('#chat-output')
          || document.querySelector('.geofs-chat-log');
        const attach = () => {
          const node = findChatLog();
          if (!node) { setTimeout(attach, 1500); return; }
          const mo = new MutationObserver((mutations) => {
            for (const m of mutations) {
              m.addedNodes.forEach(n => {
                if (n.nodeType !== 1) return;
                const txt = n.textContent || '';
                const idx = txt.indexOf(this.PREFIX);
                if (idx >= 0) {
                  try {
                    const json = JSON.parse(txt.slice(idx + this.PREFIX.length));
                    this._handlePacket(json, false);
                  } catch (e) {}
                  // Hide the raw packet line.
                  n.style.display = 'none';
                }
              });
            }
          });
          mo.observe(node, { childList: true, subtree: true });
          LOG('chat hook installed on', node);
        };
        attach();
      },

      _handlePacket(msg, local) {
        if (!msg || !msg.t) return;
        switch (msg.t) {
          case 'pos':   return this._onPos(msg);
          case 'hp':    return this._onHp(msg);
          case 'fire':  return this._onFire(msg);
          case 'mpos':  return this._onMpos(msg);
          case 'hit':   return this._onHit(msg);
          case 'hello': return this._onHello(msg);
        }
      },

      _onPos(m) {
        if (!m.uid || m.uid === State.uid) return;
        let p = State.remotePlayers.get(m.uid);
        if (!p) {
          p = { name: m.name, lla: m.lla, hp: m.hp, maxHp: m.max, lastSeen: Date.now() };
          State.remotePlayers.set(m.uid, p);
          RemoteView.ensure(m.uid, p);
        } else {
          p.lla = m.lla; p.hp = m.hp; p.maxHp = m.max; p.lastSeen = Date.now();
          if (m.name) p.name = m.name;
        }
      },

      _onHp(m) {
        if (!m.uid || m.uid === State.uid) return;
        const p = State.remotePlayers.get(m.uid);
        if (p) { p.hp = m.hp; p.maxHp = m.max; if (m.name) p.name = m.name; }
      },

      _onFire(m) {
        if (!m.by || m.by === State.uid) return;
        const spec = Object.assign({}, MISSILE_SPECS[m.w] || MISSILE_SPECS['AIM-120']);
        spec.name = m.w;
        const miss = new Missile({
          id: m.mid,
          ownerUid: m.by,
          ownerName: m.bn || m.by,
          spec,
          isNuke: !!m.nuke,
          targetUid: m.tgt,
          position: llaToCartesian(m.p),
          velocity: new C.Cartesian3(m.v[0], m.v[1], m.v[2]),
        });
        State.activeMissiles.set(miss.id, miss);
        HUD.addKill(`${m.bn || m.by} fired ${m.w}${m.nuke?' ☢':''}${m.tgt ? ' → '+(State.remotePlayers.get(m.tgt)?.name || m.tgt) : ''}`);
      },

      _onMpos(m) {
        // Remote missile position update. If we don't track it yet, skip.
        const miss = State.activeMissiles.get(m.mid);
        if (miss) {
          miss.position = llaToCartesian(m.p);
          miss.velocity = new C.Cartesian3(m.v[0], m.v[1], m.v[2]);
        }
      },

      _onHit(m) {
        const attacker = m.by ? State.remotePlayers.get(m.by) : null;
        const attackerName = (attacker && attacker.name) || m.byName || m.by || 'unknown';
        if (m.tgt === State.uid) {
          Damage.applyToSelf(m.dmg, m.by, attackerName, m.w, m.nuke);
        } else {
          const p = State.remotePlayers.get(m.tgt);
          if (p) p.hp = Math.max(0, (p.hp ?? p.maxHp ?? DEFAULT_HP) - m.dmg);
          HUD.addKill(`${attackerName} hit ${p?.name || m.tgt} [${m.w}${m.nuke?' ☢':''}] -${m.dmg}`);
        }
      },

      _onHello(m) {
        // introduction packet — reply with our state once
        if (m.uid === State.uid) return;
        this._heartbeat();
      },
    };

    //----------------------------------------------------------------------
    //  RemoteView: Cesium entities for remote players (health bars above)
    //----------------------------------------------------------------------
    const RemoteView = {
      ensure(uid, p) {
        if (p.entity) return;
        p.entity = viewer.entities.add({
          position: new C.CallbackProperty(() => p.lla ? llaToCartesian(p.lla) : null, false),
          point: { pixelSize: 8, color: C.Color.CYAN, outlineColor: C.Color.BLACK, outlineWidth: 1,
                   disableDepthTestDistance: Number.POSITIVE_INFINITY },
          label: {
            text: new C.CallbackProperty(() => {
              const hp = p.hp ?? '?';
              const mx = p.maxHp ?? '?';
              return `${p.name || uid}\n${hp}/${mx}`;
            }, false),
            font: '12px monospace',
            fillColor: C.Color.WHITE,
            outlineColor: C.Color.BLACK,
            outlineWidth: 2,
            style: C.LabelStyle.FILL_AND_OUTLINE,
            pixelOffset: new C.Cartesian2(0, -24),
            disableDepthTestDistance: Number.POSITIVE_INFINITY,
          },
        });
      },
      sweep() {
        const now = Date.now();
        State.remotePlayers.forEach((p, uid) => {
          if (now - (p.lastSeen || 0) > 20000) {
            if (p.entity) { try { viewer.entities.remove(p.entity); } catch (e) {} }
            State.remotePlayers.delete(uid);
          }
        });
      },
    };

    //----------------------------------------------------------------------
    //  Fire / target logic
    //----------------------------------------------------------------------
    function fire(slot) {
      const spec = State.specs[slot];
      if (!spec) { LOG('no weapon in slot', slot); return; }
      if (State.loadout[slot] <= 0) { HUD.addKill(`slot ${slot} empty`); return; }
      const military = isMilitary(currentAircraftKey());
      if (!military) { HUD.addKill('non-military aircraft — cannot fire'); return; }

      State.loadout[slot]--;
      const lla = currentLla();
      const pos = llaToCartesian(lla);
      const fwd = localForwardEcef();
      // Launch speed ~= aircraft speed + 60 m/s.
      const acSpeed = (geofs.animation.values.kias || 0) * 0.5144;
      const launchSpeed = acSpeed + 60;
      const vel = mul(norm(fwd), launchSpeed);
      const isNuke = State.armedKind === 'nuke';

      const miss = new Missile({
        ownerUid: State.uid,
        ownerName: State.username,
        spec: Object.assign({}, spec),
        isNuke,
        targetUid: State.lockTarget,
        position: pos,
        velocity: vel,
      });
      State.activeMissiles.set(miss.id, miss);

      Net.send({
        t: 'fire',
        mid: miss.id,
        by: State.uid,
        bn: State.username,
        w: spec.name,
        nuke: isNuke,
        tgt: State.lockTarget,
        p: lla,
        v: [vel.x, vel.y, vel.z],
      });

      HUD.addKill(`fired ${spec.name}${isNuke?' ☢':''}${State.lockTarget ? ' → lock' : ''}`);
      // Nuke is one-shot per arm: disarm after firing.
      if (isNuke) State.armedKind = 'normal';
      HUD.refresh();
    }

    function tryLock() {
      // Pick nearest remote player inside ±30° of forward axis.
      const selfPos = llaToCartesian(currentLla());
      const fwd = norm(localForwardEcef());
      let best = null, bestD = Infinity;
      State.remotePlayers.forEach((p, uid) => {
        if (!p.lla) return;
        const to = sub(llaToCartesian(p.lla), selfPos);
        const d = len(to);
        if (d < 1) return;
        const ang = Math.acos(clamp(dot(norm(to), fwd), -1, 1));
        if (ang > deg2rad(30)) return;
        if (d < bestD) { bestD = d; best = uid; }
      });
      if (best) {
        State.lockTarget = best;
        HUD.addKill(`locked ${State.remotePlayers.get(best).name || best} @ ${(bestD/1000).toFixed(1)}km`);
      } else {
        HUD.addKill('no lockable target in front');
      }
      HUD.refresh();
    }

    function cycleTarget() {
      const ids = [...State.remotePlayers.keys()];
      if (ids.length === 0) { State.lockTarget = null; HUD.refresh(); return; }
      const idx = State.lockTarget ? ids.indexOf(State.lockTarget) : -1;
      State.lockTarget = ids[(idx + 1) % ids.length];
      HUD.refresh();
    }

    //----------------------------------------------------------------------
    //  Input
    //----------------------------------------------------------------------
    function onKeyDown(e) {
      // Don't hijack keys when typing in GeoFS chat/search fields.
      if (e.target && /input|textarea/i.test(e.target.tagName)) return;
      switch (e.code) {
        case KEYS.fireA:    e.stopPropagation(); fire('A'); break;
        case KEYS.fireB:    e.stopPropagation(); fire('B'); break;
        case KEYS.armNuke:
          e.stopPropagation();
          State.armedKind = State.armedKind === 'nuke' ? 'normal' : 'nuke';
          HUD.addKill(State.armedKind === 'nuke' ? '☢ nuclear warhead armed' : 'nuclear warhead safe');
          HUD.refresh();
          break;
        case KEYS.lock:     e.stopPropagation(); tryLock(); break;
        case KEYS.unlock:   e.stopPropagation(); State.lockTarget = null; HUD.refresh(); break;
        case KEYS.cycleTgt: e.stopPropagation(); cycleTarget(); break;
        case KEYS.toggleUI: e.stopPropagation(); HUD.toggle(); break;
      }
    }

    //----------------------------------------------------------------------
    //  Main loop
    //----------------------------------------------------------------------
    let lastTick = performance.now();
    function tick() {
      const now = performance.now();
      const dt = Math.min(0.1, (now - lastTick) / 1000);
      lastTick = now;
      State.activeMissiles.forEach(m => m.update(dt));
      HUD.updateLockIndicator();
    }

    //----------------------------------------------------------------------
    //  Wiring
    //----------------------------------------------------------------------
    HUD.install();
    Net.init();
    refreshLoadout();
    document.addEventListener('keydown', onKeyDown, true);

    // GeoFS frame loop (preferred) + setInterval backup.
    if (geofs.api.addFrameCallback) {
      geofs.api.addFrameCallback(tick, 'gfcombat');
    }
    setInterval(tick, 40);
    setInterval(() => RemoteView.sweep(), 3000);

    // Re-apply loadout if user changes aircraft.
    let lastAcId = currentAircraftId();
    setInterval(() => {
      const id = currentAircraftId();
      if (id !== lastAcId) {
        lastAcId = id;
        refreshLoadout();
      }
    }, 1500);

    // Say hello once.
    setTimeout(() => Net.send({ t: 'hello', uid: State.uid, name: State.username }), 1500);

    // Public API
    window.GFCombat = {
      _booted: true,
      state: State,
      specs: MISSILE_SPECS,
      aircraft: AIRCRAFT,
      aliases: SLUG_ALIASES,
      currentKey: currentAircraftKey,
      fire,
      armNuke: () => { State.armedKind = 'nuke'; HUD.refresh(); },
      disarm:  () => { State.armedKind = 'normal'; HUD.refresh(); },
      lock: tryLock,
      cycleTarget,
      unlock: () => { State.lockTarget = null; HUD.refresh(); },
      setRelay(url) { /* reserved for future external-relay transport */ },
      rebind(newKeys) { Object.assign(KEYS, newKeys); },
      forceMilitary(slug, loadout, hp) {
        const k = String(slug);
        AIRCRAFT[k] = { name: k, loadout: loadout || DEFAULT_LOADOUT, hp: hp || DEFAULT_HP };
        refreshLoadout();
      },
      reload() { refreshLoadout(); },
    };
    LOG('ready — keys: Z=A, X=B, N=arm nuke, T=lock, Y=unlock, B=cycle, H=hide UI');
  }
})();
