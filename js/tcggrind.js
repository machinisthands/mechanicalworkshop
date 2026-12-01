/* Tool & Cutter Grinding: step-by-step animation of grinding a single point tool from a square bar.
   Three faces, two angles each (angles from the drawing): top face (back rake + side rake),
   side flank (side cutting edge + side relief), end flank (end cutting edge + end relief).
   For each face the bar is set in the vice, the cup wheel grinds it, then the face is turned to the viewer.
   Uses the shared three.js bundle and loads only when the figure comes near the screen. */
(function () {
  const fig = document.querySelector('[data-tcg-grind]');
  if (!fig) return;
  const jsBase = (document.currentScript && document.currentScript.src || '').replace(/[^/]*$/, '');

  function need3D(cb) {
    if (window.THREE && window.THREE.BoxGeometry && window.THREEX) return cb(window.THREE, window.THREEX);
    const src = jsBase + 'vendor/three-bundle.min.js';
    let s = [...document.scripts].find((x) => x.src === new URL(src, location.href).href);
    if (!s) { s = document.createElement('script'); s.src = src; document.head.appendChild(s); }
    s.addEventListener('load', () => cb(window.THREE, window.THREEX), { once: true });
  }

  function start(T, X) {
    // the shared bundle has no Quaternion / Matrix4 exports: take the classes from an object that uses them
    const probe = new T.Group(), Quat = probe.quaternion.constructor, Mat4 = probe.matrix.constructor;
    const host = document.createElement('div');
    host.className = 'edm-3d tcg-3d';
    let renderer;
    try { renderer = new T.WebGLRenderer({ antialias: true, alpha: true }); } catch (e) { return; }   // keep the still picture
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    host.appendChild(renderer.domElement);
    const still = fig.querySelector('img');
    if (still) still.style.display = 'none';
    fig.insertBefore(host, fig.firstChild);
    const cap = document.createElement('div'); cap.className = 'tcg-cap'; host.appendChild(cap);

    const scene = new T.Scene();
    const pm = new T.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(new X.RoomEnvironment(), 0.04).texture;
    scene.add(new T.HemisphereLight(0xffffff, 0x444444, 0.6));
    const sun = new T.DirectionalLight(0xffffff, 1.3); sun.position.set(30, 60, 50); scene.add(sun);

    // ---- the bar: 10 × 10 × 100 mm; x = length (tip at +x), y = height (top at +5), z = width (cutting side at +5)
    const A = (fig.dataset.tcgGrind || '5 3 4 4 10 8').split(' ').map(Number);   // ASA: back rake, side rake, end relief, side relief, end cutting edge, side cutting edge
    const [AB, AS, RE, RS, CE, CS] = A, tan = (d) => Math.tan(d * Math.PI / 180);
    const L = 50, XS = 40, H = 5;                                   // tip at x = 50; the rake face is ground over the last 10 mm (as in the 3D model)
    // each face is a plane n·p <= c (in the bar's own frame)
    // right-hand tool, as in the drawing: the side cutting edge is on the z = -5 side
    const FACES = [
      { name: 'Top face', a: ['Back rake ' + AB + '°', 'Side rake ' + AS + '°'], n: [-tan(AB), 1, tan(AS)], c: H - tan(AB) * L - tan(AS) * H },
      { name: 'Side flank', a: ['Side cutting edge ' + CS + '°', 'Side relief ' + RS + '°'], n: [tan(CS), -tan(RS), -1], c: H - H * tan(RS) + tan(CS) * XS },
      { name: 'End flank', a: ['End cutting edge ' + CE + '°', 'End relief ' + RE + '°'], n: [1, -tan(RE), tan(CE)], c: L - H * tan(CE) - H * tan(RE) },   // end cutting edge seen from the top (x–z), end relief from the side (x–y)
    ];
    FACES.forEach((f) => { const n = new T.Vector3(...f.n); const k = n.length(); f.n = n.divideScalar(k); f.c /= k; });

    // convex polyhedron as a list of polygons; clipping keeps n·p <= c and closes the cut with a new (ground) face
    const box = (x0, x1) => {
      const v = (x, y, z) => new T.Vector3(x, y, z);
      const P = [[x0, -H, -H], [x1, -H, -H], [x1, H, -H], [x0, H, -H], [x0, -H, H], [x1, -H, H], [x1, H, H], [x0, H, H]].map((p) => v(...p));
      return [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [3, 7, 6, 2], [0, 4, 7, 3], [1, 2, 6, 5]].map((f) => ({ pts: f.map((i) => P[i].clone()), g: -1 }));
    };
    function clip(poly, n, c, tag) {
      const out = [], onPlane = [];
      for (const f of poly) {
        const res = [];
        for (let i = 0; i < f.pts.length; i++) {
          const a = f.pts[i], b = f.pts[(i + 1) % f.pts.length];
          const da = n.dot(a) - c, db = n.dot(b) - c;
          if (da <= 0) res.push(a);
          if ((da < 0 && db > 0) || (da > 0 && db < 0)) { const p = a.clone().lerp(b, da / (da - db)); res.push(p); onPlane.push(p); }
        }
        if (res.length >= 3) out.push({ pts: res, g: f.g });
      }
      if (onPlane.length >= 3) {
        const ctr = onPlane.reduce((s, p) => s.add(p), new T.Vector3()).divideScalar(onPlane.length);
        const u = new T.Vector3().subVectors(onPlane[0], ctr).normalize(), w = new T.Vector3().crossVectors(n, u);
        const ring = onPlane.map((p) => ({ p, a: Math.atan2(w.dot(p.clone().sub(ctr)), u.dot(p.clone().sub(ctr))) })).sort((m, k) => m.a - k.a)
          .filter((m, i, arr) => i === 0 || m.p.distanceToSquared(arr[i - 1].p) > 1e-8).map((m) => m.p);
        if (ring.length >= 3) out.push({ pts: ring.reverse(), g: tag, ctr });
      }
      return out;
    }
    function toGeometry(poly, active) {
      const pos = [], groups = [];
      // every face is wound to look outwards (away from the middle of the solid), so none is hidden
      const all = poly.flatMap((f) => f.pts), mid = all.reduce((m, q) => m.add(q), new T.Vector3()).divideScalar(all.length || 1);
      for (const f of poly) {
        const fc = f.pts.reduce((m, q) => m.add(q), new T.Vector3()).divideScalar(f.pts.length);
        // polygon normal by Newell's method (safe when three corners lie in a line)
        const nrm = new T.Vector3();
        f.pts.forEach((q, i) => { const r = f.pts[(i + 1) % f.pts.length]; nrm.x += (q.y - r.y) * (q.z + r.z); nrm.y += (q.z - r.z) * (q.x + r.x); nrm.z += (q.x - r.x) * (q.y + r.y); });
        if (nrm.dot(fc.sub(mid)) < 0) f.pts = f.pts.slice().reverse();
        const start = pos.length / 3;
        for (let i = 1; i < f.pts.length - 1; i++) [f.pts[0], f.pts[i], f.pts[i + 1]].forEach((p) => pos.push(p.x, p.y, p.z));
        groups.push([start, pos.length / 3 - start, f.g < 0 ? 0 : f.g === active ? 2 : 1]);
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      g.computeVertexNormals();
      groups.forEach(([s, n, m]) => g.addGroup(s, n, m));
      return g;
    }
    // how far each plane must start outside the head so that the first pass only just touches it
    // The bar is two pieces: the shank (x < XS) and the head (x > XS). The rake face is ground only on the head,
    // which leaves the step behind it; the side and end flanks cut both pieces, so where the side flank meets the
    // side of the bar the line is inclined (it runs further back at the bottom because of the side relief), as in the model.
    FACES.forEach((f, i) => {
      const region = i === 0 ? box(XS, L) : box(-L, L);
      let m = -Infinity; region.forEach((p) => p.pts.forEach((q) => { m = Math.max(m, f.n.dot(q)); })); f.extra = Math.max(0, m - f.c);
      // where the wheel works on this face (the middle of the finished face), fixed for the whole cut
      const capF = clip(region, f.n, f.c, 99).find((p) => p.g === 99);
      f.mid = capF.pts.reduce((a, q) => a.add(q), new T.Vector3()).divideScalar(capF.pts.length);
    });

    const steel = new T.MeshStandardMaterial({ color: 0xaab2bd, metalness: 0.6, roughness: 0.38 });   // high speed steel: bright, slightly bluish silver
    const ground = new T.MeshStandardMaterial({ color: 0xd9dfe7, metalness: 0.7, roughness: 0.2 });
    const grinding = new T.MeshStandardMaterial({ color: 0xe9a44f, metalness: 0.25, roughness: 0.45 });   // the face being ground, lit up (not mirror-like, so it reads from every side)
    const tool = new T.Group(); scene.add(tool);
    const inner = new T.Group(); tool.add(inner);
    const pivot = new T.Vector3((XS + L) / 2, 0, 0); inner.position.copy(pivot).negate();   // the bar turns about the middle of the head
    const shank = new T.Mesh(new T.BufferGeometry(), [steel, ground, grinding]); inner.add(shank);
    const head = new T.Mesh(new T.BufferGeometry(), [steel, ground, grinding]); inner.add(head);

    // wheel head as on our machine: the spindle is horizontal (along x) and the tool is ground on the
    // periphery (the round outer surface) of a straight silicon carbide wheel; the face to grind looks up at it
    const R = 20, WW = 10;
    const wheel = new T.Group(); scene.add(wheel);
    const spin = new T.Group(); spin.rotation.z = -Math.PI / 2; wheel.add(spin);   // the wheel's own axis (y) along +x
    // dark grey wheel with a grainy look: speckles of abrasive grit (a small noise texture, repeated)
    const GS = 128, grit = new Uint8Array(GS * GS * 4);
    for (let i = 0; i < GS * GS; i++) {
      const r = Math.random(), v = r > 0.93 ? 200 + Math.random() * 55 : r < 0.12 ? 25 + Math.random() * 25 : 85 + Math.random() * 60;
      grit.set([v, v, Math.min(255, v * 1.02), 255], i * 4);
    }
    const gritTex = new T.DataTexture(grit, GS, GS); gritTex.wrapS = gritTex.wrapT = 1000; gritTex.repeat.set(6, 2); gritTex.needsUpdate = true;   // 1000 = repeat
    const wm = new T.MeshStandardMaterial({ color: 0x8a8d91, map: gritTex, metalness: 0.05, roughness: 1 });
    const cup = new T.Mesh(new T.CylinderGeometry(R, R, WW, 64), wm); spin.add(cup);
    const steelDark = new T.MeshStandardMaterial({ color: 0x5a5f66, metalness: 0.7, roughness: 0.4 });
    const flange = new T.Mesh(new T.CylinderGeometry(7, 7, WW + 3, 24), steelDark); spin.add(flange);
    const shaft = new T.Mesh(new T.CylinderGeometry(3, 3, 16, 20), steelDark); shaft.position.y = 12; spin.add(shaft);
    const motor = new T.Mesh(new T.CylinderGeometry(11, 11, 28, 32), new T.MeshStandardMaterial({ color: 0x8aa37c, metalness: 0.3, roughness: 0.6 })); motor.position.y = 34; spin.add(motor);

    // sparks: short glowing streaks
    const NS = 60, sp = new Float32Array(NS * 6), sv = [];
    for (let i = 0; i < NS; i++) sv.push({ p: new T.Vector3(), v: new T.Vector3(), life: 0 });
    const sGeo = new T.BufferGeometry(); sGeo.setAttribute('position', new T.BufferAttribute(sp, 3));
    const sparks = new T.LineSegments(sGeo, new T.LineBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.9 })); sparks.frustumCulled = false; scene.add(sparks);

    const camera = new T.PerspectiveCamera(30, 16 / 9, 1, 800);
    const CAM0 = new T.Vector3(70, 58, 110).multiplyScalar(1.35);
    camera.position.copy(CAM0); camera.lookAt(0, 12, 0);
    const toCam = camera.position.clone().sub(new T.Vector3(0, 6, 0)).normalize();
    function size() {
      const w = host.clientWidth, h = Math.round(w * (w < 560 ? 0.8 : 0.52));
      renderer.setSize(w, h, false); renderer.domElement.style.height = h + 'px';
      camera.aspect = w / h;
      // narrow screens: move back so the whole bar and the wheel stay in the picture, below the caption
      const far = Math.max(1, Math.pow(1.6 / camera.aspect, 0.9));
      camera.position.copy(CAM0).multiplyScalar(far); camera.lookAt(0, 12 + (far - 1) * 6, 0);
      camera.updateProjectionMatrix();
    }
    size(); window.addEventListener('resize', size);

    // rotation that turns the bar's vector n to world vector v, keeping the bar's length (x) as close to world x as it can
    const qOf = (n, v, aux) => {
      const xl = Math.abs(n.x) > 0.9 ? new T.Vector3(0, 0, 1) : new T.Vector3(1, 0, 0);
      const b0 = xl.clone().addScaledVector(n, -xl.dot(n)).normalize(), b2 = new T.Vector3().crossVectors(b0, n);
      const xw = aux || (Math.abs(n.x) > 0.9 ? new T.Vector3(0, 0, 1) : new T.Vector3(1, 0, 0));
      const c0 = xw.clone().addScaledVector(v, -xw.dot(v)).normalize(), c2 = new T.Vector3().crossVectors(c0, v);
      const Ml = new Mat4().makeBasis(b0, n, b2), Mw = new Mat4().makeBasis(c0, v, c2);
      return new Quat().setFromRotationMatrix(Mw.multiply(Ml.transpose()));
    };
    const UP = new T.Vector3(0, 1, 0);
    const qRest = new Quat();
    // to show a face the bar is turned like the finished-tool view: a 3/4 view from the front, from the side or from the tip
    const view = (yaw, tilt) => new Quat().setFromAxisAngle(UP, yaw).multiply(new Quat().setFromAxisAngle(new T.Vector3(1, 0, 0), tilt));
    const VIEWS = [view(-0.35, 0.45), view(Math.PI - 0.15, 0.1), view(-0.85, 0.2)];   // top face, side flank, end flank
    // top face and side flank: the shank lies about parallel to the spindle (x) and moves to and fro along it;
    // end flank: the bar lies across the wheel, tip away from the viewer
    const ALONG = new T.Vector3(1, 0, 0), ACROSS = new T.Vector3(0, 0, -1);
    FACES.forEach((f, i) => { f.qSet = qOf(f.n, UP, i < 2 ? ALONG : ACROSS); f.qShow = VIEWS[i]; });

    // timeline (seconds): per face – set the vice, bring the wheel to 1 mm, grind, move back, show the face
    const SET = 1.5, APP = 0.7, GR = 3.4, RET = 0.5, SHOW = 2.4, FACE = SET + APP + GR + RET + SHOW, FIN = 7, TOTAL = FACES.length * FACE + FIN;
    const ease = (u) => (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2), cl = (u) => Math.min(1, Math.max(0, u));
    let lastKey = '';
    const contact = new T.Vector3();
    function pose(t, dt) {
      const k = Math.min(FACES.length, Math.floor(t / FACE)), u = t - k * FACE;
      // depth reached on each face
      const TOUCH = 0.7;   // after stopping 1 mm away, the wheel first just touches the high point, then cuts in slowly
      const depth = FACES.map((f, i) => (i < k ? 1 : i > k ? 0 : cl((u - SET - APP - TOUCH) / (GR - TOUCH))));
      const off = (i) => FACES[i].c + (1 - depth[i]) * (FACES[i].extra + 0.6);
      let poly = box(XS, L), polyS = box(-L, XS);
      FACES.forEach((f, i) => { poly = clip(poly, f.n, off(i), i + 1); if (i) polyS = clip(polyS, f.n, off(i), i + 1); });
      const active = k < FACES.length && u > SET ? k + 1 : -9;   // the face being ground, and then shown, is lit up
      const key = depth.map((d) => d.toFixed(3)).join() + k + active;
      if (key !== lastKey) {
        head.geometry.dispose(); head.geometry = toGeometry(poly, active);
        shank.geometry.dispose(); shank.geometry = toGeometry(polyS, active); lastKey = key;
      }

      let q, wheelOn = false, grindingNow = false, text, centre = 1;
      if (k >= FACES.length) {                            // finished tool: turn slowly and list the angles
        const w = t - k * FACE;
        q = view(Math.PI - 0.55 + w * 0.3, 0.3);   // tip to the left, as in the 3D model, turning slowly
        text = '<b>Finished tool</b>Tool signature ' + AB + '° – ' + AS + '° – ' + RE + '° – ' + RS + '° – ' + CE + '° – ' + CS + '°';
      } else {
        const f = FACES[k], prev = k ? FACES[k - 1].qShow : qRest;
        const head1 = '<b>' + (k + 1) + ' · ' + f.name + '</b>' + f.a.join(' · ');
        if (u < SET) { q = prev.clone().slerp(f.qSet, ease(u / SET)); centre = 1 - ease(u / SET); text = head1 + '<i>Set the angles on the universal vice</i>'; }
        else if (u < SET + APP + GR + RET) {
          q = f.qSet; wheelOn = true; centre = 0;
          const g = u - SET;
          text = head1 + (g < APP ? '<i>Bring the wheel to about 1 mm</i>' : g < APP + GR ? '<i>Grind with small, even cuts</i>' : '<i>Move back to a safe distance</i>');
          grindingNow = g >= APP && g < APP + GR;
        } else { const e = ease(cl((u - SET - APP - GR - RET) / 1.1)); q = f.qSet.clone().slerp(f.qShow, e); centre = e; text = head1 + '<i>The ground face</i>'; }
      }
      tool.quaternion.copy(q);
      // while grinding the bar turns about its head (kept near the wheel); when shown, the whole bar is centred
      tool.position.copy(pivot).multiplyScalar(0.8 * centre).applyQuaternion(q); tool.position.y += 9 * centre;   // centred a little higher, in the middle of the picture
      tool.updateMatrixWorld(true);

      // the wheel sits on the face being ground, 1 mm away until the grinding starts, and moves to and fro across it
      wheel.visible = wheelOn;
      if (wheelOn) {
        const f = FACES[k], g = u - SET;
        // the wheel follows the plane being ground: it starts at the highest point and goes down with the cut
        const local = f.mid.clone().addScaledVector(f.n, (1 - depth[k]) * (f.extra + 0.6));
        const pw = inner.localToWorld(local);
        const TOUCH = 0.7;
        const gap = g < APP ? 11 * (1 - ease(g / APP)) + 1 : g < APP + TOUCH ? 1 - ease((g - APP) / TOUCH) : g < APP + GR ? 0 : 1 + 12 * ease((g - APP - GR) / RET);
        // the periphery touches the face from above; the tool moves to and fro across the width of the wheel
        // on the rake face the wheel keeps to the tip side, clear of the step behind it
        wheel.position.set(pw.x + (k === 0 ? 3 : 0) + Math.sin(t * 2.4) * (g >= APP + TOUCH && g < APP + GR ? (k === 0 ? 1.5 : 3) : 0), pw.y + R + gap, pw.z);
        contact.copy(pw);
        cup.rotation.y += dt * 25;
      }
      // sparks fly down and forward from the contact while grinding
      for (let i = 0; i < NS; i++) {
        const s = sv[i];
        if (s.life <= 0 && grindingNow && Math.random() < 0.35) {
          s.p.set(contact.x, contact.y + (Math.random() - 0.5) * 4, contact.z + (Math.random() - 0.5) * 4);
          s.v.set((Math.random() - 0.5) * 10, -5 - Math.random() * 15, 30 + Math.random() * 30);   // thrown off along the turning periphery s.life = 0.25 + Math.random() * 0.25;
        }
        if (!wheelOn) s.life = 0;
        if (s.life > 0) { s.life -= dt; s.v.y -= 60 * dt; s.p.addScaledVector(s.v, dt); }
        const a = s.life > 0 ? s.p : { x: 0, y: -999, z: 0 }, k2 = s.life > 0 ? 0.02 : 0;
        sp.set([a.x, a.y, a.z, a.x - s.v.x * k2, a.y - s.v.y * k2, a.z - s.v.z * k2], i * 6);
      }
      sGeo.attributes.position.needsUpdate = true;
      if (cap.dataset.t !== text) { cap.innerHTML = text; cap.dataset.t = text; }
    }

    // controls: play / pause, replay, and a jump to each step
    const bar = document.createElement('div'); bar.className = 'tcg-bar';
    const mk = (label, fn, aria) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; if (aria) b.setAttribute('aria-label', aria); b.onclick = fn; bar.appendChild(b); return b; };
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let t = reduce ? FACES.length * FACE + 0.01 : 0, playing = !reduce;
    const playBtn = mk(playing ? '❚❚ Pause' : '▶ Play', () => { playing = !playing; playBtn.textContent = playing ? '❚❚ Pause' : '▶ Play'; });
    mk('↺ Replay', () => { t = 0; playing = true; playBtn.textContent = '❚❚ Pause'; });
    ['1', '2', '3'].forEach((s, i) => mk(s, () => { t = i * FACE; }, 'Step ' + s + ': ' + FACES[i].name));
    mk('Final', () => { t = FACES.length * FACE; });
    fig.insertBefore(bar, host.nextSibling);

    let last = performance.now(), on = true;
    new IntersectionObserver((e) => { on = e[0].isIntersecting; last = performance.now(); }).observe(host);
    (function loop(now) {
      requestAnimationFrame(loop);
      if (!on) return;
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (playing) { t += dt; if (t > TOTAL) t = 0; }
      pose(t, playing ? dt : 0); renderer.render(scene, camera);
    })(last);
  }

  new IntersectionObserver((e, o) => { if (e[0].isIntersecting) { o.disconnect(); need3D(start); } }, { rootMargin: '300px' }).observe(fig);
})();
