// PLACES: the streets you can run through. The track, trains and barriers are
// the same everywhere. Each place brings its own buildings, sky and weather,
// and is only built when you choose it, so a phone never holds all of them.
//
// A place is { name, order, palette, sky(), piece(n), glow }:
//   order   = which weather comes first, second, third
//   palette = small colour changes to that weather
//   glow    = materials that shine at night
function createPlaces(bazaar, small) {
  const { add, paint, box, cube, surface, ball, rod, pill, lathe, ring, cable, slab, leaves, bush, picture, bake, dice } = kit;
  const { PIECE, track, panel, tiled, tree, cart, umbrella, paving } = bazaar;
  const SIDES = [-1, 1];

  // Shining paint. "day" is how bright it is by day, "night" how much is added after dark.
  function neon(list) {
    const made = {};
    return (color, day = 0.35, night = 1.3) => {
      const key = [color, day, night].join();
      if (!made[key]) {
        made[key] = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: day, roughness: 0.5 });
        made[key].userData = { day, night };
        list.push(made[key]);
      }
      return made[key];
    };
  }
  // A painted picture whose bright parts light up at night.
  function litPicture(list, w, h, draw, lamps, options = {}, more = {}) {
    const material = surface(picture(w, h, draw, options), more);
    material.emissive.set(0xffffff);
    material.emissiveMap = picture(w, h, lamps, options);
    material.userData = { day: 0.12, night: 0.95 };
    list.push(material);
    return material;
  }
  // A group turned to face the track, standing at the back of the pavement.
  function shopfront(g, s, x = 6.9) {
    const street = new THREE.Group();
    street.rotation.y = s < 0 ? Math.PI / 2 : -Math.PI / 2;
    street.position.set(s * x, 0.28, 0);
    g.add(street);
    return street;
  }
  const put = (g, object, x, y, z, turn = 0) => { object.position.set(x, y, z); object.rotation.y = turn; g.add(object); };
  function kerb(g, s, a, b) {
    for (let i = 0; i < 12; i++) add(g, box(0.26, 0.46, 1.5), i % 2 ? a : b, [s * 4.52, 0.1, -PIECE / 2 + 0.75 + i * 1.5]);
  }
  const pavement = (g, s, material = paving) => add(g, tiled(cube(6, 0.4, PIECE), [[1, 1], [1, 1], [2, 6], [1, 1], [1, 1], [1, 1]]), material, [s * 7.6, 0.08, 0]);
  // Something hanging on a sagging wire across the street
  function overStreet(g, z, height, count, hang) {
    const at = (t) => [-6.6 + t * 13.2, height - Math.sin(t * Math.PI) * 1.0, z];
    add(g, cable([0, 0.25, 0.5, 0.75, 1].map(at), 0.018), 0x241c1a);
    for (let i = 1; i < count; i++) hang(...at(i / count), i);
  }

  // ---------- Skies ----------
  function paintSky({ colors, sun, clouds, cloud, far, near, ground, skyline }) {
    return picture(2048, 2048, (p, w, h) => {
      const roll = dice(91), horizon = h * 0.5;
      const g = p.createLinearGradient(0, 0, 0, horizon);
      colors.forEach((c, i) => g.addColorStop(i / (colors.length - 1), c));
      p.fillStyle = g; p.fillRect(0, 0, w, h);
      if (sun) {
        const [x, y] = [w * sun.x, horizon - sun.up], glow = p.createRadialGradient(x, y, 0, x, y, 460);
        glow.addColorStop(0, `${sun.color}ff`); glow.addColorStop(0.08, `${sun.color}e0`); glow.addColorStop(0.3, `${sun.color}50`); glow.addColorStop(1, `${sun.color}00`);
        p.fillStyle = glow; p.fillRect(0, 0, w, h);
      }
      for (let c = 0; c < clouds; c++) {
        const cx = roll() * w, cy = horizon - 260 - roll() * 640, size = 0.6 + roll();
        for (let i = 0; i < 28; i++) {
          const x = cx + (roll() - 0.5) * 280 * size, y = cy + (roll() - 0.5) * 40 * size, r = (20 + roll() * 46) * size;
          const puff = p.createRadialGradient(x, y - r * 0.2, 0, x, y, r);
          puff.addColorStop(0, `${cloud}40`); puff.addColorStop(1, `${cloud}00`);
          p.fillStyle = puff; p.fillRect(x - r, y - r, r * 2, r * 2);
        }
      }
      skyline(p, w, horizon, roll, far, near);
      p.fillStyle = ground; p.fillRect(0, horizon + 25, w, h);
    });
  }
  function towers(p, w, horizon, roll, color, lift, tall) {
    p.fillStyle = color;
    for (let x = 0; x < w; x += 26 + roll() * 46) p.fillRect(x, horizon - lift - roll() * tall, 34 + roll() * 40, 900);
  }

  // ==================== TOKYO ====================
  function tokyo() {
    const glow = [], shine = neon(glow);
    // Three kinds of wall, 6 m wide and two floors high
    const WALLS = [["#c9cdd2", "#8a9199"], ["#a4573f", "#d8c9b6"], ["#4d5868", "#8fa0b4"], ["#e6e1d6", "#9a948a"]];
    const walls = WALLS.map(([wall, trim], n) => {
      const windows = (p, w, h, lampsOnly) => {
        const roll = dice(300 + n), across = n === 2 ? 6 : 4;
        for (let f = 0; f < 2; f++) for (let k = 0; k < across; k++) {
          const ww = w / across, x = k * ww + ww * 0.12, y = f * h / 2 + h * 0.09, wide = ww * 0.76, high = h * 0.29, lit = roll() < 0.42, warm = roll() < 0.6;
          if (lampsOnly) { if (lit) { p.fillStyle = warm ? "#ffd694" : "#cfe6ff"; p.fillRect(x, y, wide, high); } continue; }
          p.fillStyle = trim; p.fillRect(x - 9, y - 9, wide + 18, high + 24);
          const glass = p.createLinearGradient(0, y, 0, y + high);
          glass.addColorStop(0, lit ? (warm ? "#ffe2ac" : "#dcecff") : "#86a9c6"); glass.addColorStop(1, lit ? (warm ? "#d8a05a" : "#93b4d6") : "#33475c");
          p.fillStyle = glass; p.fillRect(x, y, wide, high);
          p.fillStyle = "#1d2630"; p.fillRect(x + wide / 2 - 3, y, 6, high);
          if (roll() < 0.4) { p.fillStyle = "#f1ece0b0"; p.fillRect(x, y, wide, high * (0.2 + roll() * 0.4)); }
        }
      };
      return litPicture(glow, 1024, 1024, (p, w, h) => {
        const roll = dice(310 + n);
        p.fillStyle = wall; p.fillRect(0, 0, w, h);
        p.strokeStyle = "#0000001c"; p.lineWidth = 2;     // tile joints
        for (let y = 0; y < h; y += 32) { p.beginPath(); p.moveTo(0, y); p.lineTo(w, y); p.stroke(); }
        for (let x = 0; x < w; x += 64) { p.beginPath(); p.moveTo(x, 0); p.lineTo(x, h); p.stroke(); }
        for (let i = 0; i < 60; i++) { p.fillStyle = roll() < 0.5 ? "#ffffff10" : "#00000010"; p.fillRect(roll() * w, roll() * h, 60 + roll() * 200, 20 + roll() * 60); }
        p.fillStyle = trim; for (const y of [h / 2 - 34, h - 34]) p.fillRect(0, y, w, 26);
        windows(p, w, h, false);
      }, (p, w, h) => { p.fillStyle = "#000"; p.fillRect(0, 0, w, h); windows(p, w, h, true); }, { repeat: true }, { relief: 1.8, shine: (l, x, y, red, blue) => (blue > red + 12 && l < 0.6 ? 0.12 : 0.8) });
    });
    // Bright shop windows: shelves, counters and posters
    const shop = (p, w, h) => {
      const roll = dice(330);
      for (let i = 0; i < 4; i++) {
        const y = i * 256, g = p.createLinearGradient(0, y, 0, y + 256);
        g.addColorStop(0, "#fffdf2"); g.addColorStop(1, ["#cfe4ea", "#ffd9a0", "#e9d7f2", "#ffe6c2"][i]);
        p.fillStyle = g; p.fillRect(0, y, w, 256);
        for (let r = 0; r < 3; r++) for (let x = 20; x < w - 40;) {
          const ww = 16 + roll() * 30, hh = 28 + roll() * 26;
          p.fillStyle = roll.pick(["#e2483d", "#2f8fd0", "#3aa66a", "#ffc21a", "#f5f2ea", "#7b4fc0", "#ff8fb3"]);
          p.fillRect(x, y + 88 + r * 66 - hh, ww, hh); x += ww + 5;
        }
        p.fillStyle = "#39424c"; for (let r = 0; r < 3; r++) p.fillRect(0, y + 88 + r * 66, w, 7);
        for (const x of [0, w / 2 - 8, w - 16]) p.fillRect(x, y, 16, 256);
      }
    };
    const shops = litPicture(glow, 1024, 1024, shop, shop, {}, { roughness: 0.35 });
    shops.userData = { day: 0.3, night: 0.5 };
    // Tall signs: circles, bars and waves, no writing
    const SIGNS = [["#ff2e7e", "#fff"], ["#12d6e8", "#052a3a"], ["#ffd21f", "#c3122e"], ["#7c3cff", "#fff"], ["#ff5a1f", "#fff3d0"], ["#16c172", "#fff"]];
    const sign = (p, w, h) => SIGNS.forEach(([back, ink], i) => {
      const x = i * w / 6, c = x + w / 12;
      p.fillStyle = back; p.fillRect(x, 0, w / 6, h);
      p.strokeStyle = ink; p.fillStyle = ink; p.lineWidth = 12; p.strokeRect(x + 14, 14, w / 6 - 28, h - 28);
      for (let k = 0; k < 5; k++) {
        const y = 110 + k * (h - 220) / 4;
        p.beginPath();
        if ((k + i) % 3 === 0) p.arc(c, y, 40, 0, 7); else if ((k + i) % 3 === 1) { p.moveTo(c, y - 46); p.lineTo(c + 46, y + 34); p.lineTo(c - 46, y + 34); } else p.roundRect(c - 48, y - 18, 96, 36, 18);
        p.fill();
      }
    });
    const signs = litPicture(glow, 1536, 1024, sign, sign, {}, { roughness: 0.4 });
    signs.userData = { day: 0.4, night: 0.7 };
    const signPart = (w, h, i) => panel(w, h, i / 6, 0, (i + 1) / 6, 1);

    function block(roll, w, floors, wall, shopIndex) {
      const b = new THREE.Group(), base = 3.4, h = floors * 3, d = 8, dark = 0x2b3139;
      add(b, tiled(cube(w, h, d), [[1, floors / 2], [1, floors / 2], [0.1, 0.02], [0.1, 0.02], [Math.max(1, Math.round(w / 6)), floors / 2], [1, 1]]), walls[wall], [0, base + h / 2, -d / 2]);
      add(b, box(w, base, d - 0.4), 0x59616b, [0, base / 2, -d / 2 - 0.2]);
      add(b, panel(w - 0.6, 2.4, 0, 1 - (shopIndex + 1) / 4, 1, 1 - shopIndex / 4), shops, [0, 1.35, 0.03]);
      const band = roll.pick([[0x14934f, 0xff7a1a, 0xe2231a], [0x1b6fd0, 0xffffff, 0x1b6fd0], [0xe2231a, 0xffffff, 0xe2231a]]);
      if (shopIndex % 2 === 0) band.forEach((c, i) => add(b, box(w - 0.1, 0.24, 0.5), shine(c, 0.25, 0.7), [0, 3.18 - i * 0.24, 0.22]));
      else {                                       // noodle bar: dark wood, cloth curtain, red lanterns
        add(b, box(w - 0.1, 0.4, 1.2), 0x4a2a1c, [0, 3.05, 0.5]);
        for (let i = 0; i < 7; i++) add(b, box((w - 1.4) / 7 - 0.05, 0.62, 0.03), i % 2 ? 0x1f3c78 : 0x274b93, [-(w - 1.4) / 2 + (i + 0.5) * (w - 1.4) / 7, 2.55, 1.02], [0.08, 0, 0]);
        for (const x of [-w / 2 + 0.45, w / 2 - 0.45]) {
          add(b, new THREE.SphereGeometry(0.27, 16, 12), shine(0xf0301c, 0.45, 1.1), [x, 2.3, 1.1], [0, 0, 0], [1, 1.3, 1]);
          for (const y of [-0.34, 0.34]) add(b, rod(0.13, 0.13, 0.07, 14), 0x1a1412, [x, 2.3 + y, 1.1]);
        }
      }
      for (let f = 0; f < floors; f++) {
        const y = base + f * 3;
        add(b, box(w + 0.12, 0.12, 0.22), dark, [0, y + 0.02, 0.08]);
        if (roll() < 0.45) for (const x of [-w / 4, w / 4]) { add(b, box(0.8, 0.55, 0.36), 0xe6e6e2, [x, y + 0.45, 0.24]); add(b, rod(0.19, 0.19, 0.03, 14), 0x6d7378, [x - 0.12, y + 0.45, 0.43], [Math.PI / 2, 0, 0]); }
      }
      // Signs sticking out over the pavement
      const count = 1 + Math.floor(roll() * 2);
      for (let i = 0; i < count; i++) {
        const x = (i ? 1 : -1) * (w / 2 - 0.7), high = Math.min(h - 0.6, 3.6 + roll() * 3), y = base + 0.5 + high / 2 + roll() * Math.max(0, h - high - 1), kind = Math.floor(roll() * 6);
        add(b, box(0.26, high, 1.1), dark, [x, y, 0.75]);
        for (const s of SIDES) add(b, signPart(1, high - 0.1, kind), signs, [x + s * 0.14, y, 0.75], [0, s * Math.PI / 2, 0]);
        add(b, box(0.3, 0.06, 1.14), shine(0xffffff, 0.5, 1.2), [x, y + high / 2 + 0.03, 0.75]);
      }
      if (roll() < 0.55 && floors > 3) {           // big screen
        add(b, box(w * 0.62, 2.7, 0.24), dark, [0, base + 5.2, 0.2]);
        const k = Math.floor(roll() * 6), g = signPart(2.5, w * 0.6, k);
        add(b, g, signs, [0, base + 5.2, 0.34], [0, 0, Math.PI / 2]);
      }
      const roof = base + h;
      add(b, box(w + 0.2, 0.7, 0.2), dark, [0, roof + 0.3, 0]);
      add(b, rod(0.75, 0.75, 1.3, 18), 0xb9c0c6, [w * 0.2, roof + 0.7, -2]);
      add(b, rod(0.03, 0.05, 3, 6), 0xd23a2a, [-w * 0.3, roof + 1.5, -1.5]);
      return b;
    }
    function vending() {
      const v = new THREE.Group();
      for (let i = 0; i < 3; i++) {
        const c = [0xd8232a, 0xf4f5f2, 0x1b62c4][i], x = (i - 1) * 0.98;
        add(v, box(0.94, 1.85, 0.72), paint(c, 0.4), [x, 0.93, 0]);
        add(v, box(0.8, 0.85, 0.03), shine(0xeaf6ff, 0.35, 0.75), [x, 1.3, 0.37]);
        for (let r = 0; r < 2; r++) for (let k = 0; k < 6; k++) add(v, rod(0.045, 0.045, 0.2, 8), [0xe2231a, 0x1b8f4d, 0xffb51a, 0x2b7fd8, 0x6a3b1e, 0xf2f2f2][(k + r * 2 + i) % 6], [x - 0.31 + k * 0.125, 1.1 + r * 0.36, 0.41]);
        add(v, box(0.62, 0.2, 0.03), 0x22262b, [x, 0.36, 0.37]);
      }
      return v;
    }
    function cherry(roll) {
      const t = new THREE.Group();
      add(t, cable([[0, 0, 0], [0.08, 1.1, 0], [-0.08, 2.3, 0]], 0.15, 8), 0x4b352e);
      for (const s of SIDES) add(t, cable([[0, 1.7, 0], [s * 0.5, 2.5, 0.15], [s * 1.05, 3.1, -0.1]], 0.07, 6), 0x4b352e);
      for (let i = 0; i < 13; i++) {
        const a = roll() * 6.28, r = Math.sqrt(roll()) * 1.45, at = [Math.cos(a) * r, 3.05 + (1 - r / 1.7) * 0.9 + roll() * 0.2, Math.sin(a) * r];
        add(t, leaves(bush(roll, small ? 60 : 120, 0.66, small ? 0.17 : 0.13, at), [0, 2.9, 0], 0.7), [0xffc4d8, 0xff9fc0, 0xffe0ea][i % 3]);
      }
      add(t, box(1.1, 0.35, 1.1), 0x6b727a, [0, 0.17, 0]);
      return t;
    }
    return {
      name: "Tokyo", order: ["night", "nightRain", "evening"], glow,
      palette: { night: { haze: 0x241c4a, backdrop: 0x6a5f9c, windows: 1.25, fill: 1.15 }, evening: { haze: 0xe8b0b4, sky: 0xd8d2ff, ground: 0x9a7a80 } },
      sky: () => paintSky({
        colors: ["#4b6fb8", "#8fa6dc", "#e9b7c9", "#ffd0ae"], sun: { x: 0.36, up: 200, color: "#fff0d8" }, clouds: 16, cloud: "#ffe6ea", far: "#c9a2b8", near: "#a07f9f", ground: "#a07f9f",
        skyline(p, w, horizon, roll, far, near) {
          p.fillStyle = "#b9a6cc"; p.beginPath(); p.moveTo(w * 0.36, horizon); p.lineTo(w * 0.478, horizon - 225); p.lineTo(w * 0.512, horizon - 225); p.lineTo(w * 0.64, horizon); p.fill();   // snowy mountain
          p.fillStyle = "#fff6f4"; p.beginPath(); p.moveTo(w * 0.446, horizon - 164); p.lineTo(w * 0.478, horizon - 225); p.lineTo(w * 0.512, horizon - 225); p.lineTo(w * 0.546, horizon - 164); p.lineTo(w * 0.52, horizon - 180); p.lineTo(w * 0.497, horizon - 158); p.lineTo(w * 0.474, horizon - 182); p.fill();
          towers(p, w, horizon, roll, far, 25, 120); towers(p, w, horizon, roll, near, 5, 75);
          const x = w * 0.565; p.fillStyle = "#e0553c";     // red lattice tower
          p.beginPath(); p.moveTo(x - 46, horizon); p.quadraticCurveTo(x - 9, horizon - 120, x - 4, horizon - 290); p.lineTo(x + 4, horizon - 290); p.quadraticCurveTo(x + 9, horizon - 120, x + 46, horizon); p.fill();
          p.fillStyle = "#fff3ea"; p.fillRect(x - 22, horizon - 112, 44, 12); p.fillRect(x - 12, horizon - 200, 24, 9);
        },
      }),
      piece(n) {
        const roll = dice(n + 401), g = new THREE.Group();
        track(g, roll);
        for (const s of SIDES) {
          pavement(g, s);
          kerb(g, s, 0xc9ccd0, 0x8b9299);
          const street = shopfront(g, s), split = roll.pick([-1, 0, 1]) * 0.8;
          [PIECE / 2 + split - 0.15, PIECE / 2 - split - 0.15].forEach((w, i) => put(street, block(roll, w, 3 + Math.floor(roll() * 4), (n + i * 2 + (s > 0 ? 1 : 0)) % 4, (n + i + (s > 0 ? 2 : 0)) % 4), (i ? 1 : -1) * (PIECE / 2 - w / 2 - 0.05), 0, 0));
          const turn = s < 0 ? Math.PI / 2 : -Math.PI / 2;
          if ((n + (s > 0 ? 1 : 0)) % 2) put(g, vending(), s * 6.35, 0.28, -4.5, turn);
          else for (let i = 0; i < 5; i++) { add(g, rod(0.05, 0.05, 0.95, 10), 0xe9ecee, [s * 4.95, 0.75, -6 + i * 1.3]); add(g, rod(0.055, 0.055, 0.12, 10), 0xff7a1a, [s * 4.95, 1.05, -6 + i * 1.3]); }
          put(g, cherry(roll), s * 5.4, 0.28, 3.4, roll() * 6);
          add(g, rod(0.11, 0.15, 8, 12), 0x8d8f90, [s * 5, 4.2, 8.3]);
          add(g, box(1.7, 0.1, 0.1), 0x6b6f73, [s * 5, 7.4, 8.3]);
          add(g, rod(0.24, 0.24, 0.7, 14), 0xa8adb0, [s * 5.35, 6.5, 8.3]);
          for (const [x, y, sag] of [[-0.75, 7.45, 0.7], [-0.25, 7.45, 0.95], [0.3, 7.45, 0.8], [0.75, 7.45, 0.6], [0.1, 6.2, 1.1]]) add(g, cable([[s * 5 + x, y, 8.3], [s * 5 + x, y - sag, -0.7], [s * 5 + x, y, -9.7]], 0.022), 0x17181a);
        }
        for (const z of [3, -6]) overStreet(g, z, 6.9, 12, (x, y, zz, i) => {
          const red = (i + n) % 2;
          add(g, new THREE.SphereGeometry(0.2, 12, 9), shine(red ? 0xf0301c : 0xfff0d2, 0.35, red ? 1.2 : 0.8), [x, y - 0.32, zz], [0, 0, 0], [1, 1.25, 1]);
          add(g, rod(0.09, 0.09, 0.05, 10), 0x1a1412, [x, y - 0.08, zz]);
        });
        return bake(g);
      },
    };
  }

  // ==================== BEACH ====================
  function beach() {
    const glow = [], shine = neon(glow);
    const sand = surface(picture(512, 512, (p, w, h) => {
      const roll = dice(500), image = p.createImageData(w, h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4, wave = Math.sin((y + Math.sin(x / w * 6.283 * 2) * 14) / h * 6.283 * 9) * 7, grain = (roll() - 0.5) * 26;
        [236, 204, 150].forEach((c, k) => { image.data[i + k] = c + wave + grain; }); image.data[i + 3] = 255;
      }
      p.putImageData(image, 0, 0);
    }, { repeat: true }), { relief: 1.6, roughness: 0.95 });
    const sea = surface(picture(512, 512, (p, w, h) => {
      const image = p.createImageData(w, h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const a = x / w * 6.283, b = y / h * 6.283, i = (y * w + x) * 4;
        const v = Math.sin(a * 3 + Math.sin(b * 2) * 1.6) + Math.sin(b * 5 + Math.sin(a * 2) * 1.4) * 0.8 + Math.sin((a + b) * 7) * 0.35;
        [26 + v * 14, 160 + v * 16, 178 + v * 15].forEach((c, k) => { image.data[i + k] = c; }); image.data[i + 3] = 255;
      }
      p.putImageData(image, 0, 0);
    }, { repeat: true }), { relief: 3, roughness: 0.16 });
    const planks = surface(picture(512, 512, (p, w, h) => {
      const roll = dice(505);
      for (let i = 0; i < 8; i++) {
        p.fillStyle = roll.pick(["#c79a68", "#bb8c5a", "#d2a877", "#b58453"]); p.fillRect(0, i * 64, w, 64);
        for (let k = 0; k < 14; k++) { p.fillStyle = roll() < 0.5 ? "#7a512c22" : "#ffffff18"; p.fillRect(roll() * w, i * 64 + roll() * 58, 60 + roll() * 220, 2 + roll() * 3); }
        p.fillStyle = "#4a2f1a"; p.fillRect(0, i * 64, w, 4);
      }
    }, { repeat: true }), { relief: 2, roughness: 0.8 });

    function hut(roll, w, color) {
      const b = new THREE.Group(), white = 0xfff8ec, h = 3.1;
      add(b, box(w, h, 4), color, [0, h / 2 + 0.35, -2]);
      for (let i = 0; i < Math.floor(w / 0.42); i++) add(b, box(0.04, h, 0.05), white, [-w / 2 + 0.25 + i * 0.42, h / 2 + 0.35, 0]);
      add(b, slab([[-w / 2 - 0.4, 0], [0, 1.5], [w / 2 + 0.4, 0]], 4.5, 0.04), 0xb8864f, [0, h + 0.35, -1.9]);
      for (const s of SIDES) add(b, box(Math.hypot(w / 2 + 0.55, 1.65), 0.16, 0.2), white, [s * (w / 4 + 0.13), h + 1.15, 0.42], [0, 0, -s * Math.atan2(1.5, w / 2 + 0.4)]);
      add(b, box(w - 1, 1.25, 0.1), 0x3b2a20, [0, 1.95, 0.04]);           // open counter
      add(b, box(w - 1.2, 1.05, 0.06), shine(0xffcf86, 0.2, 0.6), [0, 2, 0.08]);
      add(b, box(w - 0.7, 0.12, 0.75), white, [0, 1.3, 0.3]);
      const n = Math.round((w - 0.6) / 0.5), cloth = roll.pick([0xff6b5a, 0x18a7b5, 0xffc21a]);
      for (let i = 0; i < n; i++) add(b, box((w - 0.6) / n, 0.05, 1.25), i % 2 ? white : cloth, [-(w - 0.6) / 2 + (i + 0.5) * (w - 0.6) / n, 2.75, 0.6], [0.38, 0, 0]);
      for (let i = 0; i < 6; i++) add(b, ball(0.12, 10), roll.pick([0xff9a1f, 0xffd12e, 0x7ab82e, 0xe2483d]), [-w / 2 + 1 + i * (w - 2) / 5, 1.47, 0.4]);
      for (const s of SIDES) {                     // surfboards leaning on the wall
        const c = roll.pick([0xff7a59, 0x25b6c2, 0xffd23f, 0xf25f9a]);
        add(b, new THREE.SphereGeometry(1, 16, 12), paint(c, 0.25), [s * (w / 2 - 0.28), 1.35, 0.3], [-0.14, 0, s * 0.05], [0.25, 1.15, 0.045]);
        add(b, new THREE.SphereGeometry(1, 16, 12), paint(0xffffff, 0.25), [s * (w / 2 - 0.28), 1.35, 0.32], [-0.14, 0, s * 0.05], [0.07, 1.05, 0.045]);
      }
      add(b, box(w + 0.6, 0.35, 5.2), 0xa8794a, [0, 0.17, -1.6]);
      return b;
    }
    function lounger(color) {
      const l = new THREE.Group();
      add(l, box(0.7, 0.07, 1.3), 0xfff8ec, [0, 0.34, 0.2]);
      add(l, box(0.62, 0.07, 1.25), color, [0, 0.4, 0.2]);
      add(l, box(0.62, 0.07, 0.8), color, [0, 0.63, -0.72], [0.7, 0, 0]);
      for (const x of SIDES) for (const z of [-0.3, 0.7]) add(l, rod(0.03, 0.03, 0.34, 6), 0x9a6d42, [x * 0.3, 0.17, z]);
      return l;
    }
    function tower() {                             // lifeguard hut on legs
      const t = new THREE.Group();
      for (const x of SIDES) for (const z of SIDES) add(t, rod(0.07, 0.09, 2.2, 8), 0xfff8ec, [x * 0.8, 1.1, z * 0.8], [z * 0.08, 0, -x * 0.08]);
      add(t, box(2, 0.12, 2), 0xfff8ec, [0, 2.2, 0]);
      add(t, box(1.6, 1.4, 1.5), 0xe8402f, [0, 2.95, 0]);
      add(t, box(0.05, 0.7, 1.1), 0x244255, [0.82, 3.1, 0]);
      add(t, slab([[-1.2, 0], [0, 0.6], [1.2, 0]], 2.1, 0.03), 0xfff8ec, [0, 3.66, 0]);
      add(t, box(0.7, 0.07, 2.6), 0xc79a68, [0, 1.1, 1.85], [0.95, 0, 0]);
      return t;
    }
    function boat(color) {
      const b = new THREE.Group();
      add(b, slab([[-1.5, 0.55], [-1.05, -0.1], [1.05, -0.1], [1.9, 0.62]], 1, 0.06), color);
      add(b, box(2.5, 0.08, 0.9), 0xc79a68, [0.05, 0.5, 0]);
      add(b, rod(0.04, 0.05, 4.2, 8), 0x8a5a33, [0.1, 2.5, 0]);
      const sail = new THREE.Shape([[0.15, 0.9], [0.15, 4.4], [1.8, 1.1]].map(([x, y]) => new THREE.Vector2(x, y)));
      const back = new THREE.Shape([[0.02, 0.9], [-1.1, 1.1], [0.02, 3.9]].map(([x, y]) => new THREE.Vector2(x, y)));
      for (const [k, c] of [[sail, 0xfff8ec], [back, 0xffc21a]]) add(b, new THREE.ExtrudeGeometry(k, { depth: 0.03, bevelEnabled: false }), c);
      return b;
    }
    return {
      name: "Beach", order: ["day", "evening", "night"], glow,
      palette: { night: { haze: 0x1b3157, backdrop: 0x3d5590, fill: 1.25 } },
      sky: () => paintSky({
        colors: ["#1f7fd6", "#4fa9ea", "#9bd6f4", "#e6f6f8"], sun: { x: 0.62, up: 420, color: "#fffbe6" }, clouds: 22, cloud: "#ffffff", far: "#8fc0c4", near: "#5fa58f", ground: "#e5cf9f",
        skyline(p, w, horizon, roll, far, near) {
          p.fillStyle = "#38a9c4"; p.fillRect(0, horizon - 20, w * 0.5, 80);
          for (const [color, lift, tall, from] of [[far, 0, 120, 0.44], [near, 0, 62, 0.5]]) {       // hills behind the huts
            p.fillStyle = color; p.beginPath(); p.moveTo(w * from, horizon + 30);
            for (let x = w * from; x <= w; x += 12) p.lineTo(x, horizon - lift - tall * Math.min(1, (x - w * from) / 200) * (0.65 + 0.35 * Math.sin(x / 90) * Math.sin(x / 47 + 1)));
            p.lineTo(w, horizon + 30); p.fill();
          }
        },
      }),
      piece(n) {
        const roll = dice(n + 501), g = new THREE.Group();
        track(g, roll);
        // Left: sand, then the sea
        add(g, tiled(cube(13, 0.4, PIECE), [[1, 1], [1, 1], [4, 6], [1, 1], [1, 1], [1, 1]]), sand, [-11, -0.03, 0]);
        add(g, tiled(cube(26, 0.4, PIECE), [[1, 1], [1, 1], [9, 6], [1, 1], [1, 1], [1, 1]]), sand, [-23.5, -0.62, 0], [0, 0, 0.055]);
        add(g, tiled(cube(110, 0.2, PIECE), [[1, 1], [1, 1], [14, 2], [1, 1], [1, 1], [1, 1]]), sea, [-73.5, -0.55, 0]);
        const foam = (x, width) => { for (let i = 0; i < 18; i++) { const z = -PIECE / 2 + 0.5 + i; add(g, new THREE.SphereGeometry(0.62, 8, 5), 0xffffff, [x + Math.sin(z / PIECE * 6.283 * 2) * 0.35, -0.44, z], [0, 0, 0], [width, 0.09, 1.05]); } };
        foam(-18.6, 0.55); foam(-22.5, 0.35); foam(-28, 0.3);
        // Right: wooden promenade with huts
        add(g, tiled(cube(8, 0.4, PIECE), [[1, 1], [1, 1], [2, 4.5], [1, 1], [1, 1], [1, 1]]), planks, [8.6, 0.08, 0]);
        add(g, tiled(cube(40, 0.3, PIECE), [[1, 1], [1, 1], [12, 6], [1, 1], [1, 1], [1, 1]]), sand, [32, -0.05, 0]);
        for (const s of SIDES) kerb(g, s, 0xfff8ec, 0x25a5b5);
        const street = shopfront(g, 1, 7.6);
        const colors = [0xff8f7a, 0x7fd0c7, 0xffd98a, 0x8fbff0, 0xf5a3c0];
        put(street, hut(roll, 6.6, colors[n % 5]), -4.6, 0, 0);
        if (n % 4 === 1) put(g, tower(), 8.4, 0.28, 5, Math.PI / 2); else put(street, hut(roll, 6, colors[(n + 2) % 5]), 4.4, 0, -0.3);
        for (let k = 0; k < 3; k++) put(g, tree(roll, "palm", false), 14.5 + roll() * 5, -0.1, -6 + k * 6, roll() * 6);
        put(g, tree(roll, "palm", false), 5.5, 0.28, 0.2, roll() * 6);
        // Sunbathing spots, palms and boats
        for (let k = 0; k < 2; k++) {
          const x = -8.3 - roll() * 2.5 - k * 2.6, z = -5 + k * 8 + roll() * 2, c = roll.pick([0xff6b5a, 0x18a7b5, 0xffc21a, 0xf25f9a]);
          const spot = new THREE.Group();
          umbrella(spot, 0, 2.3, 0, c, 0xfff8ec);
          put(spot, lounger(c), -0.85, 0, 0.3, 0.1); put(spot, lounger(c), 0.85, 0, 0.3, -0.1);
          put(g, spot, x, 0.16, z, Math.PI / 2 + (roll() - 0.5) * 0.6);
        }
        put(g, tree(roll, "palm", false), -5.7, 0.15, 6 - roll() * 2, roll() * 6);
        if (n % 2) put(g, tree(roll, "palm", false), -13.5, 0.1, -6, roll() * 6);
        if (n % 3 === 0) put(g, boat(roll.pick([0xe8402f, 0x1b6fd0, 0xfff8ec])), -34 - roll() * 14, -0.35, roll() * 8 - 4, 0.6 + roll());
        for (let i = 0; i < 9; i++) { const z = -8 + i * 2; add(g, rod(0.05, 0.06, 1, 8), 0xfff8ec, [-4.95, 0.6, z]); add(g, cable([[-4.95, 1, z], [-4.95, 0.78, z + 1], [-4.95, 1, z + 2]], 0.025), 0xc9a56a); }
        // Bulbs and pennants
        for (const s of SIDES) add(g, rod(0.07, 0.09, 6.4, 10), 0xfff8ec, [s * 4.95, 3.3, 2]);
        for (let i = 0; i <= 14; i++) {
          const t = i / 14, x = -4.95 + t * 9.9, y = 6.4 - Math.sin(t * Math.PI) * 0.8;
          if (i % 2) add(g, ball(0.09, 8), shine(0xffe2a0, 0.5, 2), [x, y - 0.1, 2]);
          else if (i && i < 14) add(g, rod(0.27, 0, 0.44, 3), [0xff6b5a, 0x18a7b5, 0xffc21a, 0xffffff][(i / 2) % 4], [x, y - 0.22, 2], [0, 0, 0], [0.9, 1, 0.08]);
        }
        add(g, cable([0, 0.25, 0.5, 0.75, 1].map((t) => [-4.95 + t * 9.9, 6.4 - Math.sin(t * Math.PI) * 0.8, 2]), 0.018), 0x5a4a3a);
        return bake(g);
      },
    };
  }

  // ==================== NIGHT MARKET ====================
  function market() {
    const glow = [], shine = neon(glow);
    const CLOTH = [[0xc2185b, 0xffc21a], [0x0f8f7f, 0xfff0d2], [0xe2502d, 0xfff0d2], [0x3b3fa8, 0xff9ac0], [0x7a2a9a, 0xffc21a]];
    function tent(roll, w, pair, goods) {
      const b = new THREE.Group(), wood = 0x7a4a2c, d = 2.6;
      for (const x of SIDES) for (const z of [0, -d]) add(b, rod(0.06, 0.07, 2.7, 8), wood, [x * (w / 2 - 0.1), 1.35, z]);
      add(b, box(w - 0.1, 0.9, 0.12), wood, [0, 0.45, 0]);
      add(b, box(w, 0.09, 1), 0x9a6238, [0, 0.95, -0.35]);
      add(b, box(w - 0.3, 1.9, 0.08), pair[0], [0, 1.7, -d]);
      for (let i = 0; i < 6; i++) add(b, box((w - 0.2) / 6 - 0.04, 0.7, 0.03), i % 2 ? pair[0] : pair[1], [-(w - 0.2) / 2 + (i + 0.5) * (w - 0.2) / 6, 0.5, 0.08]);
      // Peaked cloth roof with a scalloped edge
      const n = Math.round(w / 0.5), sw = w / n;
      for (let i = 0; i < n; i++) {
        const c = i % 2 ? pair[0] : pair[1], x = -w / 2 + sw * (i + 0.5);
        add(b, box(sw + 0.005, 0.05, 1.8), c, [x, 3.05, -0.35], [0.5, 0, 0]);
        add(b, box(sw + 0.005, 0.05, 1.8), c, [x, 3.05, -1.9], [-0.5, 0, 0]);
        add(b, rod(sw / 2, sw / 2, 0.05, 12), c, [x, 2.6, 0.43], [Math.PI / 2, 0, 0]);
      }
      for (let i = 0; i <= 5; i++) add(b, ball(0.085, 8), shine(0xffd68a, 0.6, 2.2), [-w / 2 + (i * w) / 5, 2.42, 0.5]);
      // Goods on the counter
      for (let i = 0; i < Math.floor(w / 0.62); i++) {
        const x = -w / 2 + 0.45 + i * 0.62, z = -0.3;
        if (goods === 0) {                         // spice heaps
          add(b, rod(0.26, 0.2, 0.12, 14), 0xb9813f, [x, 1.06, z]); add(b, new THREE.ConeGeometry(0.22, 0.32, 16), roll.pick([0xe2861a, 0xc22a1c, 0xf2c21a, 0x8a5a2c, 0x5f8f2a]), [x, 1.27, z]);
        } else if (goods === 1) {                  // steaming pots
          add(b, rod(0.24, 0.21, 0.26, 16), paint(0xb9c0c4, 0.25, 0.7), [x, 1.12, z]); add(b, rod(0.2, 0.2, 0.03, 16), roll.pick([0xd9742a, 0xf0c868, 0xa83a22]), [x, 1.26, z]);
        } else if (goods === 2) {                  // fruit
          for (let k = 0; k < 7; k++) add(b, ball(0.1, 8), [0xff9a1f, 0xd62b2b, 0x7ab82e, 0xffd12e][i % 4], [x + Math.cos(k) * 0.14 * (k > 0), 1.08 + (k === 0 ? 0.13 : 0), z + Math.sin(k) * 0.14 * (k > 0)]);
        } else {                                   // lamps for sale
          add(b, new THREE.SphereGeometry(0.17, 12, 9), shine(roll.pick([0xff7a3c, 0x35c8b8, 0xff4f8a, 0xffc94a, 0x7a7cff]), 0.45, 1.3), [x, 1.22, z], [0, 0, 0], [1, 1.15, 1]);
          add(b, rod(0.07, 0.1, 0.08, 10), 0x3a2418, [x, 1.03, z]);
        }
      }
      for (let i = 0; i < 4; i++) {                // things hanging at the back
        add(b, box(0.42, 0.75 + roll() * 0.4, 0.03), roll.pick([0xffc21a, 0xff5a7a, 0x25b6a8, 0xffffff, 0xff8a2a]), [-w / 2 + 0.7 + i * (w - 1.4) / 3, 1.75, -d + 0.12]);
      }
      return b;
    }
    function lantern(g, x, y, z, size, color) {
      add(g, new THREE.SphereGeometry(size, 14, 10), shine(color, 0.4, 1.15), [x, y, z], [0, 0, 0], [1, 0.92, 1]);
      for (const k of SIDES) add(g, rod(size * 0.42, size * 0.42, size * 0.16, 12), 0x3a2418, [x, y + k * size * 0.9, z]);
    }
    return {
      name: "Night market", order: ["night", "nightRain", "evening"], glow,
      palette: { night: { haze: 0x2a1a44, backdrop: 0x7a6ab0, sky: 0x7a6fd0, ground: 0x7a4a3a, fill: 1.3, lamp: 16, windows: 1.3 }, nightRain: { lamp: 13 } },
      sky: () => paintSky({
        colors: ["#2a2f6e", "#5a4a9a", "#b0608e", "#ff9f6e"], sun: { x: 0.44, up: 150, color: "#ffdca8" }, clouds: 12, cloud: "#e8a0b8", far: "#8a4f80", near: "#5c3566", ground: "#5c3566",
        skyline(p, w, horizon, roll, far, near) {
          towers(p, w, horizon, roll, far, 30, 60);
          const x = w * 0.535, y = horizon - 150, r = 118;   // big wheel
          p.strokeStyle = "#ffcf7a"; p.lineWidth = 6; p.beginPath(); p.arc(x, y, r, 0, 7); p.stroke(); p.lineWidth = 3; p.beginPath(); p.arc(x, y, r * 0.8, 0, 7); p.stroke();
          for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283, cx = x + Math.cos(a) * r, cy = y + Math.sin(a) * r; p.beginPath(); p.moveTo(x, y); p.lineTo(cx, cy); p.stroke(); p.fillStyle = ["#ff5a7a", "#ffd23f", "#3fd0c0", "#ffffff"][i % 4]; p.beginPath(); p.arc(cx, cy + 6, 11, 0, 7); p.fill(); }
          p.lineWidth = 8; p.strokeStyle = far; p.beginPath(); p.moveTo(x - 60, horizon); p.lineTo(x, y); p.lineTo(x + 60, horizon); p.stroke();
          p.fillStyle = near;                          // tents
          for (let k = 0; k < w; k += 90) { p.beginPath(); p.moveTo(k - 60, horizon + 30); p.lineTo(k, horizon - 26 - roll() * 34); p.lineTo(k + 60, horizon + 30); p.fill(); }
        },
      }),
      piece(n) {
        const roll = dice(n + 601), g = new THREE.Group();
        track(g, roll);
        for (const s of SIDES) {
          add(g, tiled(cube(30, 0.4, PIECE), [[1, 1], [1, 1], [10, 6], [1, 1], [1, 1], [1, 1]]), paving, [s * 19.6, 0.08, 0]);
          kerb(g, s, 0xffc21a, 0xb3234d);
          const front = shopfront(g, s, 6.4), k = s > 0 ? 2 : 0;
          for (let i = 0; i < 4; i++) put(front, tent(roll, 3.9, CLOTH[(n * 2 + i + k) % 5], (n + i + k) % 4), -6.7 + i * 4.45, 0, 0);
          const behind = shopfront(g, s, 11.4);        // taller tents behind
          for (let i = 0; i < 3; i++) {
            const c = CLOTH[(n + i * 2 + k) % 5], h = 4.4 + roll() * 1.6, x = -6 + i * 6;
            for (let q = 0; q < 8; q++) add(behind, new THREE.ConeGeometry(3.3, 2.6, 2, 1, true, (q * Math.PI) / 4, Math.PI / 4), kit.paint(c[q % 2]), [x, h + 1.3, -2.4]);
            add(behind, rod(2.75, 2.75, h, 16), c[0], [x, h / 2, -2.4]);
            add(behind, ball(0.16, 10), shine(0xffd23f, 0.5, 1.6), [x, h + 2.7, -2.4]);
            for (let q = 0; q < 9; q++) { const a = -0.2 + q * 0.44; add(behind, ball(0.1, 8), shine(0xffd68a, 0.6, 2.2), [x + Math.cos(a) * 3.25, h + 0.02, -2.4 + Math.sin(a) * 3.25]); }
          }
          add(g, rod(0.08, 0.11, 6.6, 10), 0x5a3a2a, [s * 5, 3.4, 8.4]);
          const flame = tree(roll, "flame"); flame.scale.setScalar(0.86);
          put(g, flame, s * 5.35, 0.28, s > 0 ? 0.1 : -8.4, roll() * 6);
        }
        overStreet(g, 5, 6.7, 9, (x, y, z, i) => lantern(g, x, y - 0.42, z, 0.36, [0xff7a3c, 0xffc94a, 0xff4f8a, 0x35c8b8][(i + n) % 4]));
        overStreet(g, -4, 6.9, 22, (x, y, z) => add(g, ball(0.09, 8), shine(0xffe0a0, 0.6, 2.2), [x, y - 0.1, z]));
        return bake(g);
      },
    };
  }

  const makers = {
    bazaar: () => ({ name: "Indian bazaar", order: ["evening", "night", "rain"], palette: {}, glow: bazaar.windows, sky: bazaar.sky, piece: bazaar.piece }),
    tokyo, beach, market,
  };
  const ready = {};
  return (id) => {
    if (!ready[id]) { ready[id] = makers[id](); ready[id].picture = ready[id].sky(); }
    return ready[id];
  };
}
const PLACE_NAMES = { bazaar: "Indian bazaar", tokyo: "Tokyo", beach: "Beach", market: "Night market" };
