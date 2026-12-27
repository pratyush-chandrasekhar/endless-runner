// CITY: an Indian bazaar street at golden hour.
// A theme gives the sky, the light and a list of street pieces. Another city,
// such as Tokyo, can be added later as a second theme with the same parts.
async function buildIndianStreet(light) {      // light = fewer small parts, for phones
  const { add, paint, box, cube, surface, ball, rod, pill, lathe, ring, cable, slab, leaves, bush, picture, bake, dice } = kit;
  const PIECE = 18;      // length of one street piece in metres
  const FRONT = 6.9;     // distance from the middle of the track to the shopfronts
  const metal = paint(0x8d949c, 0.4, 0.6);
  // Shallow puddles left by the rain, as smooth wavy blobs that repeat cleanly
  const puddle = (x, y) => {
    const t = Math.PI * 2;
    const v = Math.sin(x * t + Math.sin(y * t * 2) * 1.3) + Math.sin(y * t * 2 + Math.sin(x * t) * 1.7) * 0.8 + Math.sin((x * 3 + y * 2) * t) * 0.35;
    return THREE.MathUtils.smoothstep(v, 0.75, 1.15);
  };

  // ---------- Painted surfaces ----------
  // Real photographed surfaces (Poly Haven). Three copies fill a 6 m square,
  // then puddles are added: darker, flat and shiny.
  const photo = (file) => new THREE.ImageLoader().loadAsync(`textures/${file}.webp`);
  async function ground(name, tint) {
    const size = light ? 1024 : 2048, tile = size / 3;
    const [color, bumps, shine] = await Promise.all(["diff", "nor", "arm"].map(async (kind) => {
      const image = await photo(`${name}-${kind}`), canvas = document.createElement("canvas");
      canvas.width = canvas.height = size;
      const p = canvas.getContext("2d", { willReadFrequently: true });
      for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) p.drawImage(image, x * tile, y * tile, tile + 1, tile + 1);
      return p;
    }));
    const c = color.getImageData(0, 0, size, size), b = bumps.getImageData(0, 0, size, size), a = shine.getImageData(0, 0, size, size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const wet = puddle(x / size, y / size), i = (y * size + x) * 4;
      for (let k = 0; k < 3; k++) c.data[i + k] *= tint[k] * (1 - 0.45 * wet);
      b.data[i] += (128 - b.data[i]) * wet * 0.9; b.data[i + 1] += (128 - b.data[i + 1]) * wet * 0.9; b.data[i + 2] += (255 - b.data[i + 2]) * wet * 0.9;
      a.data[i + 1] += (16 - a.data[i + 1]) * wet; a.data[i + 2] = 0;
    }
    const maps = [[color, c], [bumps, b], [shine, a]].map(([p, data], i) => {
      p.putImageData(data, 0, 0);
      const t = new THREE.CanvasTexture(p.canvas);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 8;
      if (!i) t.colorSpace = THREE.SRGBColorSpace;
      return t;
    });
    return new THREE.MeshStandardMaterial({ map: maps[0], normalMap: maps[1], roughnessMap: maps[2], roughness: 1 });
  }
  const [gravel, paving, plaster] = await Promise.all([ground("gravel", [1.75, 1.55, 1.32]), ground("paving", [1.08, 0.98, 0.86]), photo("plaster-diff")]);

  // One wall picture covers two windows across and two floors up (6 m x 6 m).
  const WALLS = [
    { wall: "#e8743b", trim: "#fff0d2", shutter: "#17777a" },
    { wall: "#f3b63f", trim: "#fff7e2", shutter: "#2f7d4f" },
    { wall: "#e98a9b", trim: "#fff1ea", shutter: "#3b5ba9" },
    { wall: "#3fa7a3", trim: "#fdf3dc", shutter: "#8c3b2a" },
    { wall: "#4b7fc4", trim: "#f5efe0", shutter: "#d9762b" },
    { wall: "#f0dcb4", trim: "#c8553d", shutter: "#1f6f78" },
  ];
  // "once" paints a picture the first time it is needed, and then keeps it. A
  // player who starts in Tokyo never waits for the bazaar walls.
  const once = (make) => { const made = {}; return (n = 0) => (made[n] = made[n] || make(n)); };
  const wallSurface = once((n) => { const { wall, trim, shutter } = WALLS[n]; return surface(picture(1024, 1024, (p, w, h) => {
    const roll = dice(20 + n);
    p.fillStyle = wall; p.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) {               // patchy old paint
      const x = roll() * w, y = roll() * h, r = 40 + roll() * 150;
      const g = p.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, roll() > 0.5 ? "#ffffff1c" : "#4a20101c"); g.addColorStop(1, "#ffffff00");
      p.fillStyle = g; p.fillRect(x - r, y - r, r * 2, r * 2);
    }
    p.globalCompositeOperation = "soft-light";     // photographed plaster over the paint
    for (let k = 0; k < 4; k++) p.drawImage(plaster, (k % 2) * 512, (k >> 1) * 512, 512, 512);
    p.globalCompositeOperation = "source-over";
    for (let floor = 0; floor < 2; floor++) {
      const top = floor * 512;
      p.fillStyle = trim; p.fillRect(0, top + 470, w, 30);
      p.fillStyle = "#00000038"; p.fillRect(0, top + 500, w, 12);
      p.fillStyle = "#ffffff50"; p.fillRect(0, top + 470, w, 5);
      for (let bay = 0; bay < 2; bay++) {
        const cx = bay * 512 + 256, y = top + 110, ww = 170, hh = 285;
        for (let i = 0; i < 9; i++) {            // rain stains under the sill
          const sx = cx - 130 + roll() * 260;
          const g = p.createLinearGradient(0, y + hh + 15, 0, y + hh + 95);
          g.addColorStop(0, "#3a1e1438"); g.addColorStop(1, "#3a1e1400");
          p.fillStyle = g; p.fillRect(sx, y + hh + 15, 4 + roll() * 12, 80);
        }
        const arch = (inset) => {
          p.beginPath();
          p.moveTo(cx - ww / 2 + inset, y + hh - inset);
          p.lineTo(cx - ww / 2 + inset, y + 50);
          p.quadraticCurveTo(cx - ww / 2 + inset, y - 12 + inset, cx, y - 34 + inset);
          p.quadraticCurveTo(cx + ww / 2 - inset, y - 12 + inset, cx + ww / 2 - inset, y + 50);
          p.lineTo(cx + ww / 2 - inset, y + hh - inset);
          p.closePath();
        };
        p.fillStyle = "#00000030"; p.save(); p.translate(10, 12); arch(-24); p.fill(); p.restore();
        p.fillStyle = trim; arch(-22); p.fill();
        const lit = roll() > 0.55;
        const glass = p.createLinearGradient(0, y, 0, y + hh);
        glass.addColorStop(0, lit ? "#ffcf6e" : "#35506b"); glass.addColorStop(1, lit ? "#c8692a" : "#1a2a3e");
        p.fillStyle = glass; arch(0); p.fill();
        if (!lit) { p.save(); arch(0); p.clip(); p.fillStyle = "#ffffff2e"; p.beginPath(); p.moveTo(cx - 85, y + 190); p.lineTo(cx + 40, y - 40); p.lineTo(cx + 85, y - 40); p.lineTo(cx - 85, y + 260); p.fill(); p.restore(); }
        p.strokeStyle = lit ? "#7a3415" : "#111c29"; p.lineWidth = 6;
        for (let i = -2; i <= 2; i++) { p.beginPath(); p.moveTo(cx + i * 30, y - 8 + Math.abs(i) * 12); p.lineTo(cx + i * 30, y + hh); p.stroke(); }
        for (const yy of [90, 190]) { p.beginPath(); p.moveTo(cx - 85, y + yy); p.lineTo(cx + 85, y + yy); p.stroke(); }
        p.fillStyle = trim; p.fillRect(cx - 200, y + hh, 400, 18);
        p.fillStyle = "#00000040"; p.fillRect(cx - 200, y + hh + 18, 400, 7);
      }
    }
    const image = p.getImageData(0, 0, w, h);      // fine plaster grain
    for (let i = 0; i < image.data.length; i += 4) {
      const grain = (roll() - 0.5) * 14;
      for (let c = 0; c < 3; c++) image.data[i + c] += grain;
    }
    p.putImageData(image, 0, 0);
  }, { repeat: true }), { relief: 2.2, shine: (l, x, y, red, blue) => (blue > red && l < 0.35 ? 0.12 : 0.88) }); });

  // Shop signs and shop windows, all in one picture each
  const SHOPS = [
    ["CHAI & COFFEE", "#c2182b", "#ffe9a8"], ["SWEETS", "#f08a10", "#5a1230"],
    ["SAREE PALACE", "#a3195b", "#ffd966"], ["GENERAL STORE", "#1d7a46", "#fff6d8"],
    ["MOBILE REPAIR", "#1450a3", "#ffffff"], ["BOOKS", "#ffd23f", "#7a1420"],
    ["FLOWERS", "#0f8f7f", "#fff0b0"], ["FRESH JUICE", "#e8541d", "#fff6d8"],
  ];
  const signs = once(() => surface(picture(1024, 2048, (p) => {
    SHOPS.forEach(([, ground, ink], i) => {
      const y = i * 256;
      p.fillStyle = ground; p.fillRect(0, y, 1024, 256);
      p.strokeStyle = ink; p.lineWidth = 8; p.strokeRect(16, y + 16, 992, 224);
      p.fillStyle = ink;                         // a row of diamonds and dots, no writing
      for (let k = 0; k < 7; k++) {
        const x = 128 + k * 128, size = k === 3 ? 74 : 44;
        p.beginPath();
        if (k % 2) { p.moveTo(x, y + 128 - size); p.lineTo(x + size, y + 128); p.lineTo(x, y + 128 + size); p.lineTo(x - size, y + 128); } else p.arc(x, y + 128, 20, 0, 7);
        p.fill();
      }
    });
  }), { roughness: 0.55 }));
  const GOODS = [
    ["#d9a066", "#f4e1c1", "#a4452c"], ["#ffb02e", "#ff7a2f", "#fff1cf"], ["#e0218a", "#ffcb2e", "#17a398", "#6a3fb5"],
    ["#e34b3b", "#ffd447", "#3f9e5a", "#f5f0e1"], ["#1b2a41", "#5ec8f2", "#f2f2f2"], ["#c8372d", "#2f6fb0", "#f2c14e", "#3f9e5a"],
    ["#ff8c1a", "#ffd23f", "#e0218a", "#fff"], ["#ff9f1c", "#8ac926", "#ff595e", "#ffca3a"],
  ];
  const shopWindows = once(() => { const windows = surface(picture(2048, 2048, (p) => {
    SHOPS.forEach((shop, i) => {
      const roll = dice(60 + i), x = (i % 2) * 1024, y = Math.floor(i / 2) * 512;
      const g = p.createLinearGradient(0, y, 0, y + 512);
      g.addColorStop(0, "#ffdf9a"); g.addColorStop(0.5, "#c97b3c"); g.addColorStop(1, "#5b2c1b");
      p.fillStyle = g; p.fillRect(x, y, 1024, 512);
      for (let s = 0; s < 4; s++) {              // shelves full of goods
        const base = y + 120 + s * 95;
        for (let gx = x + 40; gx < x + 970;) {
          const gw = 22 + roll() * 44, gh = 36 + roll() * 42;
          p.fillStyle = roll.pick(GOODS[i]);
          p.beginPath(); p.roundRect(gx, base - gh, gw, gh, i === 1 || i === 6 ? gw / 2 : 5); p.fill();
          p.fillStyle = "#ffffff45"; p.fillRect(gx + 4, base - gh + 6, 5, gh - 12);
          gx += gw + 5;
        }
        p.fillStyle = "#6b3a1e"; p.fillRect(x, base, 1024, 11);
        p.fillStyle = "#0000003a"; p.fillRect(x, base + 11, 1024, 14);
      }
      p.fillStyle = "#4a2413"; p.fillRect(x, y, 26, 512); p.fillRect(x + 998, y, 26, 512); p.fillRect(x + 503, y, 18, 512);
    });
  }), { roughness: 0.6, emissive: 0xffb060, emissiveIntensity: 0.12, relief: 2.5 });
  windows.emissiveMap = windows.map;             // at night the goods light up, not the whole wall
  return windows; });

  function panel(w, h, u0, v0, u1, v1) {        // flat panel showing part of a picture
    const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv;
    for (let i = 0; i < 4; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
    return g;
  }
  function tiled(geometry, sizes) {             // repeat a picture every "size" metres
    const uv = geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      const [sx, sy] = sizes[Math.floor(i / 4)];
      uv.setXY(i, uv.getX(i) * sx, uv.getY(i) * sy);
    }
    return geometry;
  }

  // ---------- Buildings (built facing +z, then turned to face the street) ----------
  function building(roll, w, floors, wallIndex, shopIndex) {
    const b = new THREE.Group(), d = 7, base = 3.4, h = floors * 3;
    const wall = wallSurface(wallIndex), trim = new THREE.Color(WALLS[wallIndex].trim).getHex();
    const u = Math.max(1, Math.round(w / 3)) / 2, v = floors / 2;
    add(b, tiled(cube(w, h, d), [[1, v], [1, v], [0.1, 0.02], [0.1, 0.02], [u, v], [u, v]]), wall, [0, base + h / 2, -d / 2]);
    // Shop at street level
    add(b, box(w, base, d - 0.5), 0x7b4a35, [0, base / 2, -d / 2 - 0.25]);
    const sx = (shopIndex % 2) / 2, sy = 1 - Math.floor(shopIndex / 2) / 4;
    add(b, panel(w - 0.7, 2.4, sx, sy - 0.25, sx + 0.5, sy), shopWindows(), [0, 1.25, 0.02]);
    for (const x of [-w / 2 + 0.18, w / 2 - 0.18]) {
      add(b, box(0.36, base, 0.5), trim, [x, base / 2, 0]);
      add(b, box(0.48, 0.22, 0.62), trim, [x, base - 0.12, 0]);
    }
    add(b, box(w - 0.4, 0.16, 1), 0x6e5140, [0, 0.08, 0.35]);
    // Baskets of goods on the step, so the shop is not just a picture
    for (let i = 0, n = Math.floor(w / 1.05); i < n; i++) {
      if (roll() < 0.2) continue;
      const x = -w / 2 + 0.95 + i * ((w - 1.9) / (n - 1)), color = roll.pick([0xffa21a, 0xd8321f, 0xffd23f, 0x6fae2e, 0xe0287f, 0xf4e3c0, 0xc9601c]);
      add(b, lathe([[0, 0.16], [0.24, 0.16], [0.36, 0.44], [0.33, 0.44], [0.3, 0.4], [0, 0.4]], 14), 0xa8743c, [x, 0, 0.5]);
      if (roll() < 0.4) add(b, lathe([[0.31, 0.42], [0.2, 0.62], [0.06, 0.82], [0, 0.85]], 16), color, [x, 0, 0.5]);   // heap of spice
      else for (let k = 0; k < 17; k++) {
        const level = k < 10 ? 0 : k < 16 ? 1 : 2, a = k * 2.4, r = [0.22, 0.12, 0][level];
        add(b, ball(0.085, light ? 6 : 8), color, [x + Math.cos(a) * r * (k % 3 ? 1 : 0.5), 0.46 + level * 0.11, 0.5 + Math.sin(a) * r * (k % 3 ? 1 : 0.5)]);
      }
    }
    add(b, box(w * 0.86, 0.82, 0.14), 0x3a2418, [0, base - 0.08, 0.42], [0.1, 0, 0]);
    add(b, panel(w * 0.84, 0.76, 0, 1 - (shopIndex + 1) / 8, 1, 1 - shopIndex / 8), signs(), [0, base - 0.08, 0.5], [0.1, 0, 0]);
    // Striped awning
    const cloth = roll.pick([[0xe2382d, 0xfff3dc], [0x0f8f7f, 0xfff3dc], [0xf6a70a, 0xc2185b], [0x1d5bb0, 0xfff3dc]]);
    const strips = Math.round(w / 0.55), sw = (w - 0.3) / strips;
    for (let i = 0; i < strips; i++) {
      const x = -w / 2 + 0.15 + sw * (i + 0.5);
      add(b, box(sw, 0.05, 1.5), cloth[i % 2], [x, 2.62, 0.72], [0.36, 0, 0]);
      add(b, rod(sw / 2, sw / 2, 0.05, 12), cloth[i % 2], [x, 2.32, 1.42], [Math.PI / 2, 0, 0]);
    }
    // Ledges, balconies, washing lines, air conditioners
    for (let f = 0; f < floors; f++) {
      const y = base + f * 3;
      add(b, box(w + 0.2, 0.14, 0.34), trim, [0, y + 0.1, 0.12]);
      const bays = Math.round(w / 3), bw = w / bays;
      for (let i = 0; i < bays; i++) {
        const x = -w / 2 + bw * (i + 0.5), kind = roll();
        if (kind < 0.42) {
          add(b, box(bw * 0.86, 0.13, 1.05), trim, [x, y + 0.42, 0.55]);
          if (f > 0) for (const s of [-1, 1]) add(b, box(0.12, 0.34, 0.6), trim, [x + s * bw * 0.32, y + 0.2, 0.32]);
          for (let k = 0; k <= 9; k++) add(b, rod(0.026, 0.026, 0.72, 5), 0x2c2320, [x - bw * 0.4 + (bw * 0.8 / 9) * k, y + 0.84, 1.02]);
          for (const s of [-1, 1]) add(b, box(0.05, 0.05, 1), 0x2c2320, [x + s * bw * 0.4, y + 1.2, 0.55]);
          add(b, box(bw * 0.84, 0.07, 0.07), 0x2c2320, [x, y + 1.22, 1.02]);
          if (roll() < 0.6) {
            for (let k = 0; k < 4; k++) add(b, box(0.42, 0.55 + roll() * 0.45, 0.03), roll.pick([0xe91e74, 0xffc21a, 0x19a7a0, 0xffffff, 0xf2682a, 0x5a4fcf]), [x - bw * 0.3 + k * bw * 0.2, y + 0.9, 1.09], [0.06, 0, 0]);
          } else {
            const green = [], pink = [];           // bougainvillea spilling over
            for (let k = 0; k < 6; k++) {
              const at = [x - bw * 0.36 + k * bw * 0.145, y + 1.05 + roll() * 0.25, 1.05];
              green.push(...bush(roll, light ? 24 : 42, 0.3, 0.1, at));
              at[1] -= 0.12; at[2] += 0.1;
              pink.push(...bush(roll, light ? 24 : 38, 0.3, 0.075, at));
            }
            add(b, leaves(green, [x, y + 0.9, 0.9]), 0x3f8a35);
            add(b, leaves(pink, [x, y + 0.9, 0.9], 0.7), 0xe0287f);
          }
        } else if (kind < 0.62) {
          add(b, box(0.85, 0.55, 0.4), 0xe9e6df, [x + bw * 0.3, y + 0.62, 0.28]);
          add(b, rod(0.2, 0.2, 0.03, 14), 0x6d7378, [x + bw * 0.22, y + 0.62, 0.49], [Math.PI / 2, 0, 0]);
        }
        add(b, box(bw * 0.62, 0.08, 0.55), trim, [x, y + 2.72, 0.25], [0.18, 0, 0]);
        // Window frame, sill and louvred shutters, standing out from the wall
        const leaf = new THREE.Color(WALLS[wallIndex].shutter).getHex(), half = bw * 0.166;
        add(b, box(half * 2 + 0.5, 0.11, 0.3), trim, [x, y + 0.64, 0.14]);
        for (const s of [-1, 1]) {
          add(b, box(0.12, 1.62, 0.16), trim, [x + s * (half + 0.05), y + 1.5, 0.07]);
          const hinge = new THREE.Group();
          hinge.position.set(x + s * (half + 0.12), y + 1.45, 0.1);
          hinge.rotation.y = -s * (0.25 + roll() * 0.55);
          b.add(hinge);
          for (const k of [0.04, 0.5]) add(hinge, box(0.06, 1.5, 0.05), leaf, [s * k, 0, 0]);
          for (const k of [-0.72, 0, 0.72]) add(hinge, box(0.5, 0.07, 0.05), leaf, [s * 0.27, k, 0]);
          const slats = light ? 6 : 10;
          for (let k = 0; k < slats; k++) add(hinge, cube(0.42, 1.1 / slats, 0.015), leaf, [s * 0.27, -0.66 + (k * 1.32) / (slats - 1), 0], [0.6, 0, 0]);
        }
      }
    }
    // Roof
    const roof = base + h;
    add(b, box(w + 0.35, 0.3, d + 0.35), trim, [0, roof + 0.1, -d / 2]);
    for (let i = 0, n = Math.round(w / 0.6); i <= n; i++) add(b, lathe([[0.05, 0], [0.12, 0.16], [0.05, 0.42], [0.08, 0.5]], light ? 4 : 6), trim, [-w / 2 + (w / n) * i, roof + 0.24, 0]);
    add(b, box(w + 0.3, 0.12, 0.26), trim, [0, roof + 0.78, 0]);
    const extra = roll();
    if (extra < 0.45) {                          // black water tank
      add(b, lathe([[0, 0], [0.72, 0], [0.72, 1.05], [0.3, 1.38], [0.3, 1.5], [0, 1.5]], 18), 0x23262b, [w * 0.2, roof + 0.55, -1.6]);
      for (const y of [0.3, 0.6, 0.9]) add(b, ring(0.725, 0.03), 0x33373d, [w * 0.2, roof + 0.55 + y, -1.6], [Math.PI / 2, 0, 0]);
    } else if (extra < 0.75) {                   // domed rooftop pavilion
      for (const x of [-0.7, 0.7]) for (const z of [-0.7, 0.7]) add(b, rod(0.09, 0.11, 1.4, 8), trim, [x, roof + 0.95, -1.3 + z]);
      add(b, box(2, 0.14, 2), trim, [0, roof + 1.7, -1.3]);
      add(b, lathe([[0.85, 0], [0.98, 0.3], [0.8, 0.75], [0.3, 1.15], [0.05, 1.4], [0, 1.75]], 20), new THREE.Color(WALLS[wallIndex].shutter).getHex(), [0, roof + 1.75, -1.3]);
    }
    return b;
  }

  // ---------- Things on the pavement ----------
  function autoRickshaw() {
    const a = new THREE.Group(), glass = paint(0x26394a, 0.12, 0.2);
    // Side outline: front of the vehicle is on the left
    const lower = slab([[-1.28, 0.42], [-1.1, 0.95], [-0.82, 1.08], [-0.6, 0.62], [0.25, 0.56], [0.35, 0.98], [1.2, 0.98], [1.24, 0.42], [0.9, 0.34], [-1, 0.34]], 1.2, 0.05);
    add(a, lower, paint(0x138a4b, 0.35));
    add(a, slab([[-0.95, 1.78], [-0.72, 1.98], [0.9, 1.98], [1.22, 1.75], [1.24, 1], [1.08, 1], [1.02, 1.62], [-0.9, 1.7]], 1.24, 0.05), paint(0xffc814, 0.5));
    add(a, box(0.04, 0.78, 1.1), glass, [-0.98, 1.38, 0], [0, 0, -0.18]);
    add(a, box(0.05, 0.6, 1), glass, [1.17, 1.42, 0]);
    for (const z of [-0.6, 0.6]) {
      add(a, rod(0.03, 0.03, 0.8, 6), 0x202020, [-0.94, 1.38, z], [0, 0, -0.18]);
      add(a, rod(0.025, 0.025, 1.1, 6), 0x202020, [0.18, 1.2, z]);
      add(a, rod(0.26, 0.26, 0.16, 18), 0x1a1a1c, [0.82, 0.27, z], [Math.PI / 2, 0, 0]);
      add(a, rod(0.12, 0.12, 0.18, 12), metal, [0.82, 0.27, z], [Math.PI / 2, 0, 0]);
      add(a, box(1.5, 0.05, 0.02), paint(0xffc814, 0.4), [0.1, 0.5, z * 1.085]);
      add(a, ball(0.05, 8), 0xff6a1a, [-1.18, 0.86, z * 0.72]);
      add(a, box(0.03, 0.12, 0.16), 0xc2182b, [1.29, 0.72, z * 0.8]);
    }
    add(a, rod(0.26, 0.26, 0.14, 18), 0x1a1a1c, [-1, 0.27, 0], [Math.PI / 2, 0, 0]);
    add(a, slab([[-0.3, 0], [-0.24, 0.2], [0, 0.3], [0.24, 0.2], [0.3, 0]], 0.2, 0.02), paint(0xffc814, 0.4), [-1, 0.33, 0]);
    add(a, ball(0.12, 14), paint(0xfff6d0, 0.1), [-1.24, 0.78, 0]);
    add(a, box(0.65, 0.16, 1), 0x7a1420, [0.7, 1.05, 0]);
    add(a, box(0.14, 0.5, 1), 0x7a1420, [1.02, 1.3, 0]);
    add(a, box(0.03, 0.17, 0.62), 0xf7f4ea, [1.3, 0.52, 0]);
    return a;
  }
  function umbrella(parent, x, y, z, a, b) {
    add(parent, rod(0.035, 0.035, y, 8), metal, [x, y / 2, z]);
    for (let i = 0; i < 8; i++) {
      add(parent, new THREE.ConeGeometry(1.25, 0.55, 4, 1, true, (i * Math.PI) / 4, Math.PI / 4), i % 2 ? a : b, [x, y, z]);
      parent.children[parent.children.length - 1].material = kit.paint(i % 2 ? a : b);
    }
    add(parent, ball(0.06, 8), a, [x, y + 0.29, z]);
  }
  function cart(roll, kind) {
    const c = new THREE.Group();
    add(c, box(1.9, 0.12, 1.05), 0x8a4d26, [0, 0.86, 0]);
    add(c, box(1.8, 0.4, 0.95), kind === "chai" ? 0x1d6fb8 : 0xc2182b, [0, 0.62, 0]);
    for (const z of [-0.5, 0.5]) add(c, box(1.8, 0.05, 0.02), 0xffd23f, [0, 0.74, z * 0.98]);
    for (const x of [-0.65, 0.65]) for (const z of [-0.5, 0.5]) {
      add(c, ring(0.27, 0.035), 0x1c1c1c, [x, 0.3, z]);
      for (let i = 0; i < 4; i++) add(c, rod(0.01, 0.01, 0.52, 4), metal, [x, 0.3, z], [0, 0, (i * Math.PI) / 4]);
    }
    if (kind === "chai") {
      add(c, lathe([[0, 0], [0.24, 0], [0.27, 0.14], [0.2, 0.32], [0.08, 0.37], [0.05, 0.44], [0, 0.46]], 18), paint(0xcfd4d8, 0.2, 0.8), [-0.5, 0.95, 0]);
      add(c, ring(0.15, 0.02, Math.PI), 0x1c1c1c, [-0.5, 1.3, 0]);
      add(c, rod(0.025, 0.05, 0.3, 8), paint(0xcfd4d8, 0.2, 0.8), [-0.22, 1.16, 0], [0, 0, -0.9]);
      for (let i = 0; i < 10; i++) add(c, rod(0.05, 0.038, 0.12, 8), paint(0xc77a35, 0.2), [0.1 + (i % 5) * 0.15, 0.98, -0.15 + Math.floor(i / 5) * 0.22]);
      for (let i = 0; i < 3; i++) add(c, rod(0.1, 0.1, 0.26, 12), [0xffd23f, 0xe2382d, 0xf5efe0][i], [-0.1 + i * 0.26, 1.05, 0.36]);
    } else {
      const heaps = [0xff9a1f, 0xffd12e, 0xd62b2b, 0x7ab82e];
      heaps.forEach((color, i) => {
        for (let k = 0; k < 14; k++) {
          const level = k < 9 ? 0 : k < 13 ? 1 : 2, n = [3, 2, 1][level], j = k - [0, 9, 13][level];
          add(c, ball(0.085, 9), paint(color, 0.45), [-0.68 + i * 0.45 + ((j % n) - (n - 1) / 2) * 0.15, 1 + level * 0.12, 0.1 + (Math.floor(j / n) - (n - 1) / 2) * 0.17]);
        }
      });
    }
    umbrella(c, 0, 2.5, 0.05, kind === "chai" ? 0xff8c1a : 0x12a594, 0xfff3dc);
    return c;
  }
  function cow() {
    const c = new THREE.Group(), hide = 0xf3eadb, dark = 0x5b4436;
    add(c, pill(0.36, 0.85, 18), hide, [0, 1.02, 0], [0, 0, Math.PI / 2], [1.08, 1, 0.92]);
    add(c, ball(0.24, 14), hide, [-0.42, 1.36, 0], [0, 0, 0], [1.1, 0.95, 0.8]);
    add(c, pill(0.17, 0.34, 14), hide, [-0.82, 1.3, 0], [0, 0, 0.85]);
    add(c, pill(0.145, 0.24, 14), hide, [-1.1, 1.42, 0], [0, 0, 2.05]);
    add(c, ball(0.12, 12), 0xd99a86, [-1.27, 1.31, 0], [0, 0, 0], [0.9, 0.85, 1.05]);
    for (const z of [-1, 1]) {
      add(c, ball(0.028, 8), 0x120c09, [-1.12, 1.5, z * 0.125]);
      add(c, ball(0.1, 10), hide, [-0.93, 1.5, z * 0.22], [z * 0.5, 0, 0], [0.5, 0.5, 1.4]);
      add(c, cable([[-0.98, 1.56, z * 0.08], [-0.98, 1.72, z * 0.18], [-1.06, 1.86, z * 0.14]], 0.028, 7), z > 0 ? 0x1d6fb8 : 0xe2382d);
      for (const x of [-0.5, 0.5]) {
        add(c, pill(0.085, 0.55, 10), hide, [x, 0.45, z * 0.2]);
        add(c, rod(0.09, 0.1, 0.12, 10), dark, [x, 0.06, z * 0.2]);
      }
    }
    for (let i = 0; i < 12; i++) add(c, ball(0.055, 8), i % 2 ? 0xffc21a : 0xff7a1a, [-0.72 + Math.cos(i / 12 * 6.28) * 0.12, 1.24 + Math.cos(i / 12 * 6.28) * -0.16, Math.sin(i / 12 * 6.28) * 0.23]);
    add(c, cable([[0.8, 1.2, 0], [0.95, 0.95, 0.03], [0.9, 0.55, 0]], 0.025, 6), hide);
    add(c, ball(0.07, 8), dark, [0.9, 0.5, 0], [0, 0, 0], [0.7, 1.5, 0.7]);
    return c;
  }
  function tree(roll, kind, pot = true) {
    const t = new THREE.Group();
    if (kind === "palm") {
      add(t, cable([[0, 0, 0], [0.12, 2, 0], [0.35, 4, 0.05], [0.4, 6, 0]], 0.14, 9), 0x8f6a49);
      for (let i = 0; i < 11; i++) {
        const frond = new THREE.Group();
        frond.position.set(0.4, 6, 0);
        frond.rotation.set(0, (i / 11) * 6.28, 0);
        t.add(frond);
        const spine = (k) => [k * 2.3, 0.75 * k - 1.9 * k * k, 0], leaflets = [];
        add(frond, cable([0, 0.33, 0.66, 1].map(spine), 0.022, 5), 0x7d9a3f);
        for (let k = 0; k < 30; k++) for (const s of [-1, 1]) {
          const [lx, ly] = spine(0.1 + k * 0.03), long = 0.36 * Math.sin(Math.PI * (0.18 + k * 0.026));
          leaflets.push([lx + 0.1, ly - 0.07, s * long * 0.8, long, s * 0.35, s * 0.55]);
        }
        add(frond, leaves(leaflets, [0.6, -0.9, 0], 0.13), i % 2 ? 0x4b8f38 : 0x5fa53f);
      }
      for (let i = 0; i < 4; i++) add(t, ball(0.13, 8), 0x9a6a2e, [0.4 + Math.cos(i * 1.6) * 0.2, 5.8, Math.sin(i * 1.6) * 0.2]);
    } else {                                     // gulmohar, the flame tree
      add(t, cable([[0, 0, 0], [0.06, 1.2, 0], [-0.05, 2.6, 0]], 0.17, 9), 0x6a4a35);
      for (const s of [-1, 1]) add(t, cable([[0, 1.9, 0], [s * 0.5, 2.7, 0.1], [s * 0.95, 3.2, 0]], 0.08, 7), 0x6a4a35);
      for (let i = 0; i < 46; i++) {
        if (i > 13) break;
        const a = roll() * 6.28, r = Math.sqrt(roll()) * 1.35;
        const at = [Math.cos(a) * r, 3.25 + (1 - r / 1.6) * 0.8 + roll() * 0.25, Math.sin(a) * r], heart = [0, 3, 0];
        add(t, leaves(bush(roll, light ? 50 : 95, 0.62, light ? 0.21 : 0.16, at), heart), i % 2 ? 0x3f8433 : 0x5a9c3a);
        at[1] += 0.14;
        add(t, leaves(bush(roll, light ? 34 : 65, 0.68, light ? 0.17 : 0.13, at), heart, 0.7), i % 3 ? 0xf0401c : 0xff7a26);
      }
    }
    if (!pot) return t;
    add(t, rod(0.55, 0.62, 0.4, 14), 0xc8553d, [0, 0.2, 0]);
    add(t, ring(0.56, 0.05), 0xfff3dc, [0, 0.4, 0], [Math.PI / 2, 0, 0]);
    return t;
  }

  // ---------- One street piece ----------
  function track(g, roll) {                      // the same in every place
    // Track bed, rails, sleepers
    add(g, tiled(cube(9, 0.2, PIECE), [[1, 1], [1, 1], [2, 4], [1, 1], [1, 1], [1, 1]]), gravel, [0, -0.12, 0]);
    for (const lane of [-2.4, 0, 2.4]) {
      for (let i = 0; i < 20; i++) add(g, box(1.75, 0.11, 0.36), roll.pick([0x5c4334, 0x6b4f3d, 0x54402f]), [lane, 0.01, -PIECE / 2 + 0.45 + i * 0.9]);
      for (const s of [-0.6, 0.6]) {
        add(g, box(0.17, 0.05, PIECE), 0x6a4635, [lane + s, 0.08, 0]);
        add(g, box(0.05, 0.12, PIECE), 0x7a5a48, [lane + s, 0.13, 0]);
        add(g, box(0.09, 0.045, PIECE), 0xd5dade, [lane + s, 0.205, 0]);
      }
    }
  }
  async function piece(n) {
    const roll = dice(n + 1), g = new THREE.Group();
    track(g, roll);
    for (const s of [-1, 1]) {
      add(g, tiled(cube(6, 0.4, PIECE), [[1, 1], [1, 1], [2, 6], [1, 1], [1, 1], [1, 1]]), paving, [s * 7.6, 0.08, 0]);
      for (let i = 0; i < 12; i++) add(g, box(0.26, 0.46, 1.5), i % 2 ? 0x24211f : 0xffc814, [s * 4.52, 0.1, -PIECE / 2 + 0.75 + i * 1.5]);

      // Two buildings on each side
      const street = new THREE.Group();
      street.rotation.y = s < 0 ? Math.PI / 2 : -Math.PI / 2;
      street.position.set(s * FRONT, 0.28, 0);
      g.add(street);
      const split = roll.pick([-1, 0, 1]) * 0.7;
      const widths = [PIECE / 2 + split - 0.25, PIECE / 2 - split - 0.25];
      const first = building(roll, widths[0], 2 + Math.floor(roll() * 3), (n + (s > 0 ? 3 : 0)) % 6, (n * 2 + (s > 0 ? 4 : 0)) % 8);
      first.position.x = -PIECE / 2 + widths[0] / 2 + 0.12;
      const second = building(roll, widths[1], 1 + Math.floor(roll() * 3), (n + (s > 0 ? 1 : 4)) % 6, (n * 2 + (s > 0 ? 5 : 1)) % 8);
      second.position.x = PIECE / 2 - widths[1] / 2 - 0.12;
      street.add(first, second);

      // Pavement life
      const place = (object, z, x = 5.45, turn = Math.PI / 2) => {
        object.position.set(s * x, 0.28, z);
        object.rotation.y = turn;
        g.add(object);
      };
      const slot = (n + (s > 0 ? 2 : 0)) % 4;
      if (slot === 0) place(autoRickshaw(), -4, 5.35, s < 0 ? Math.PI / 2 : -Math.PI / 2);
      if (slot === 1) place(cart(roll, "chai"), -4);
      if (slot === 2) place(cart(roll, "fruit"), -4);
      if (slot === 3) place(cow(), -4, 5.4, s < 0 ? -0.7 + Math.PI : 0.7);
      place(tree(roll, roll() < 0.5 ? "palm" : "flame"), 4.2, 5.35, roll() * 6);
    }

    // Electric poles with sagging cables, and flower garlands over the street
    for (const s of [-1, 1]) {
      add(g, rod(0.08, 0.12, 7.4, 10), 0x7c7f84, [s * 4.95, 3.8, 8.4]);
      add(g, box(1.3, 0.1, 0.1), 0x4d4038, [s * 4.95, 7, 8.4]);
      add(g, rod(0.2, 0.2, 0.55, 12), 0x5d646b, [s * 5.2, 6.1, 8.4]);
      for (const [x, y, sag] of [[-0.55, 7.05, 0.7], [0, 7.05, 0.95], [0.55, 7.05, 0.8], [0.1, 6.3, 1.1]]) {
        add(g, cable([[s * 4.95 + x, y, 8.4], [s * 4.95 + x, y - sag, -0.6], [s * 4.95 + x, y, -9.6]], 0.022), 0x1b1a1c);
      }
    }
    const flags = n % 2 === 0;
    for (const z of [2, -6]) {
      const at = (t) => [-6.6 + t * 13.2, 6.7 - Math.sin(t * Math.PI) * 1.15, z];
      add(g, cable([at(0), at(0.25), at(0.5), at(0.75), at(1)], 0.018), 0x3a2418);
      if (flags) {
        for (let i = 1; i < 26; i++) {
          const [x, y] = at(i / 26);
          add(g, rod(0.27, 0, 0.44, 3), [0xff7a1a, 0xffffff, 0x1d9a55, 0xe91e74, 0xffd23f, 0x1d8fd0][i % 6], [x, y - 0.22, z], [0, 0, 0], [0.9, 1, 0.08]);
        }
      } else {
        for (let i = 1; i < 52; i++) {
          const [x, y] = at(i / 52);
          add(g, new THREE.IcosahedronGeometry(0.115, light ? 0 : 1), i % 6 < 3 ? 0xff8a0f : 0xffc414, [x, y - 0.06, z]);
          if (i % 8 === 0) for (let k = 1; k < 6; k++) add(g, new THREE.IcosahedronGeometry(0.1, light ? 0 : 1), k === 5 ? 0xe2382d : 0xffa312, [x, y - 0.06 - k * 0.17, z]);
        }
      }
    }
    return bake(g);
  }

  // ---------- A local train that passes on the left track ----------
  // Its front stands at z = 0 and the cars stretch away behind it.
  let livery = null;                             // painted once, shared by all trains
  function train(cars) {
    const t = new THREE.Group(), len = 13;
    livery = livery || paintTrain();
    const { side, board } = livery;
    for (let i = 0; i < cars; i++) {
      const z = -i * (len + 0.5);
      const profile = slab([[-0.98, 0.55], [-1, 2.7], [-0.75, 3.05], [0, 3.2], [0.75, 3.05], [1, 2.7], [0.98, 0.55]], len, 0.05);
      add(t, profile, paint(i ? 0xb9b2a6 : 0xffb81c, 0.4), [0, 0, z]);
      for (const s of [-1, 1]) {
        add(t, new THREE.PlaneGeometry(len, 2.1), side, [s * 1.06, 1.62, z], [0, s * Math.PI / 2, 0]);
        for (const wz of [-4.6, -3.4, 3.4, 4.6]) add(t, rod(0.36, 0.36, 0.12, 16), 0x2a2a2d, [s * 0.62, 0.52, z + wz], [0, 0, Math.PI / 2]);
      }
      add(t, box(1.5, 0.35, len - 1), 0x2a2a2d, [0, 0.42, z]);
      for (const k of [-3, 0, 3]) add(t, box(0.9, 0.2, 1.6), 0x8f8a80, [0, 3.25, z + k]);
    }
    const f = len / 2 + 0.06;                    // the front faces the player
    add(t, box(1.86, 1, 0.06), 0x8e1f3f, [0, 1.05, f]);
    for (const x of [-0.46, 0.46]) add(t, box(0.76, 0.72, 0.06), paint(0x1b2c3a, 0.1, 0.3), [x, 2.05, f]);
    add(t, new THREE.PlaneGeometry(1.3, 0.32), board, [0, 2.68, f + 0.03]);
    for (const x of [-0.65, 0.65]) add(t, rod(0.13, 0.13, 0.08, 16), paint(0xfff6d8, 0.1), [x, 1.28, f + 0.05], [Math.PI / 2, 0, 0]);
    add(t, box(1.7, 0.14, 0.24), 0x2a2a2d, [0, 0.62, f + 0.08]);
    for (let i = 0; i < 15; i++) add(t, ball(0.09, 8), i % 2 ? 0xff8a0f : 0xffc414, [-0.84 + i * 0.12, 1.72 - Math.sin((i / 14) * Math.PI) * 0.28, f + 0.09]);
    const whole = bake(t);
    for (const mesh of whole.children) mesh.position.z -= f + 0.2;
    return whole;
  }

  function paintTrain() {
    const side = surface(picture(2048, 512, (p) => {
      p.fillStyle = "#f4ead2"; p.fillRect(0, 0, 2048, 512);
      p.fillStyle = "#8e1f3f"; p.fillRect(0, 300, 2048, 212);
      p.fillStyle = "#ffb81c"; p.fillRect(0, 286, 2048, 22);
      for (let i = 0; i < 4; i++) {
        const x = i * 512;
        p.fillStyle = "#2a1c1c"; p.fillRect(x + 30, 80, 130, 400);
        p.fillStyle = "#ffd98a"; p.fillRect(x + 42, 92, 106, 180);
        for (let k = 0; k < 3; k++) {
          p.fillStyle = "#3c2a26"; p.fillRect(x + 192 + k * 104, 92, 88, 150);
          p.fillStyle = "#7fb0c9"; p.fillRect(x + 200 + k * 104, 100, 72, 134);
          p.fillStyle = "#3c2a26"; for (let b = 1; b < 4; b++) p.fillRect(x + 200 + k * 104, 98 + b * 34, 72, 5);
        }
      }
    }), { roughness: 0.45 });
    const board = surface(picture(512, 128, (p) => {
      p.fillStyle = "#17120f"; p.fillRect(0, 0, 512, 128);
      p.fillStyle = "#ffb52e"; for (let k = 0; k < 9; k++) p.fillRect(56 + k * 46, 52, 30, 24);   // row of lamps
    }), { emissive: 0xffa020, emissiveIntensity: 0.15 });
    return { side, board };
  }

  // ---------- Things to dodge ----------
  // Striped board with arrows instead of words. up: yellow, jump over it.
  // Down: blue, slide under it.
  function arrows(up) {
    return surface(picture(1024, 256, (p) => {
      p.fillStyle = up ? "#ffc21a" : "#1450c8"; p.fillRect(0, 0, 1024, 256);
      p.fillStyle = up ? "#d3202c" : "#ffffff";
      for (const x of [170, 512, 854]) {
        const tip = up ? 34 : 222, wide = up ? 142 : 114, end = up ? 222 : 34;
        p.beginPath();
        for (const [dx, y] of [[0, tip], [104, wide], [46, wide], [46, end], [-46, end], [-46, wide], [-104, wide]]) p.lineTo(x + dx, y);
        p.fill();
      }
    }), { roughness: 0.5 });
  }
  function lowBarrier() {                        // jump over
    const t = new THREE.Group();
    add(t, box(1.94, 0.5, 0.1), 0xffc21a, [0, 0.6, 0]);
    add(t, new THREE.PlaneGeometry(1.88, 0.46), arrows(true), [0, 0.6, 0.056]);
    for (const s of [-1, 1]) {
      add(t, box(0.09, 0.8, 0.09), 0x3b3f45, [s * 0.8, 0.42, 0.02]);
      add(t, box(0.1, 0.08, 0.7), 0x3b3f45, [s * 0.8, 0.1, 0]);
    }
    return bake(t);
  }
  function highBarrier() {                       // slide under
    const t = new THREE.Group();
    add(t, box(2.1, 0.62, 0.12), 0x1450c8, [0, 1.5, 0]);
    add(t, new THREE.PlaneGeometry(2.04, 0.58), arrows(false), [0, 1.5, 0.066]);
    for (const s of [-1, 1]) {
      add(t, rod(0.06, 0.06, 2, 12), 0x3b3f45, [s * 1.02, 1, 0]);
      add(t, box(0.24, 0.1, 0.6), 0x3b3f45, [s * 1.02, 0.08, 0]);
      add(t, ball(0.11, 12), paint(0xe02418, 0.25), [s * 1.02, 2.06, 0]);
    }
    return bake(t);
  }

  // The guard's cap, measured from the head bone
  function cap() {
    const t = new THREE.Group();
    const oval = [1, 1, 1.2];
    add(t, lathe([[0.108, 0.1], [0.108, 0.16], [0.135, 0.185], [0.142, 0.205], [0.1, 0.23], [0, 0.235]], 32), 0x8a6d35, [0, -0.04, -0.012], [0, 0, 0], oval);
    add(t, new THREE.CylinderGeometry(0.111, 0.111, 0.03, 32, 1, true), 0x6e1a26, [0, 0.09, -0.012], [0, 0, 0], oval);
    add(t, box(0.17, 0.014, 0.1), 0x1c1714, [0, 0.065, -0.165], [0.25, 0, 0]);
    return t;
  }

  // Abilities to pick up
  function pickup(id) {
    const t = new THREE.Group(), gloss = (c) => paint(c, 0.3);
    if (id === "magnet") {
      add(t, new THREE.TorusGeometry(0.3, 0.12, 12, 24, Math.PI), gloss(0xe0202c), [0, -0.02, 0], [0, 0, Math.PI]);
      for (const x of [-0.3, 0.3]) { add(t, rod(0.12, 0.12, 0.2, 16), gloss(0xe0202c), [x, 0.08, 0]); add(t, rod(0.12, 0.12, 0.18, 16), gloss(0xf5f5f5), [x, 0.27, 0]); }
    }
    if (id === "jump") {
      for (const y of [-0.24, 0.16]) add(t, slab([[-0.4, y - 0.12], [0, y + 0.2], [0.4, y - 0.12], [0.4, y + 0.1], [0, y + 0.42], [-0.4, y + 0.1]], 0.16, 0.03), gloss(0x19b35a));
    }
    if (id === "shield") {
      const outline = (k) => [[0, 0.48], [0.4, 0.34], [0.38, -0.05], [0.24, -0.32], [0, -0.5], [-0.24, -0.32], [-0.38, -0.05], [-0.4, 0.34]].map(([x, y]) => [x * k, y * k]);
      add(t, slab(outline(1), 0.12, 0.03), gloss(0xf5f5f5));
      add(t, slab(outline(0.78), 0.2, 0.03), gloss(0x1f78e0));
    }
    if (id === "jetpack") t.add(jetpack());
    return bake(t);
  }
  function jetpack() {
    const t = new THREE.Group();
    for (const x of [-0.13, 0.13]) {
      add(t, pill(0.1, 0.34, 18), paint(0xd8dde2, 0.3, 0.5), [x, 0, 0]);
      add(t, rod(0.1, 0.1, 0.07, 18), paint(0xe0202c, 0.3), [x, 0.06, 0], [0, 0, 0], [1.05, 1, 1.05]);
      add(t, rod(0.05, 0.085, 0.1, 16), 0x2a2a2d, [x, -0.31, 0]);
    }
    add(t, box(0.2, 0.26, 0.09), 0x2a2a2d, [0, 0, -0.03]);
    return t;
  }
  // Points along -z, the way he runs
  function hoverboard() {
    const t = new THREE.Group(), edge = [];
    for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); edge.push([0.24 * Math.sign(c) * Math.abs(c) ** 0.6, 0.84 * Math.sign(s) * Math.abs(s) ** 0.6]); }
    add(t, slab(edge, 0.03, 0.02), paint(0xffb81c, 0.35), [0, 0, 0], [Math.PI / 2, 0, 0]);
    add(t, slab(edge.map(([x, y]) => [x * 0.55, y * 0.8]), 0.05, 0.015), paint(0xc2185b, 0.35), [0, 0.012, 0], [Math.PI / 2, 0, 0]);
    const glow = new THREE.MeshStandardMaterial({ color: 0x0b2a4a, emissive: 0x35c8ff, emissiveIntensity: 3 });
    for (const z of [-0.5, 0.5]) add(t, rod(0.13, 0.09, 0.05, 20), glow, [0, -0.05, z]);
    return t;
  }

  // A coin seen from the side: raised rim, flat middle.
  const coinShape = () => lathe([[0, -0.035], [0.22, -0.035], [0.24, -0.06], [0.32, -0.06], [0.34, -0.03], [0.34, 0.03], [0.32, 0.06], [0.24, 0.06], [0.22, 0.035], [0, 0.035]], light ? 16 : 28).rotateX(Math.PI / 2);

  // ---------- Sky painted behind everything ----------
  const sky = once(() => picture(2048, 2048, (p, w, h) => {
    const roll = dice(77), horizon = h * 0.5;
    const g = p.createLinearGradient(0, 0, 0, horizon);
    g.addColorStop(0, "#2f7fc4"); g.addColorStop(0.4, "#6fb4dc"); g.addColorStop(0.72, "#f7cfa0"); g.addColorStop(1, "#ffb877");
    p.fillStyle = g; p.fillRect(0, 0, w, h);
    const sunX = w * 0.535, sunY = horizon - 235;
    const glow = p.createRadialGradient(sunX, sunY, 0, sunX, sunY, 520);
    glow.addColorStop(0, "#fff8dcff"); glow.addColorStop(0.08, "#fff0bdf0"); glow.addColorStop(0.3, "#ffdc9670"); glow.addColorStop(1, "#ffc88200");
    p.fillStyle = glow; p.fillRect(0, 0, w, h);
    for (let c = 0; c < 26; c++) {               // soft clouds
      const cx = roll() * w, cy = horizon - 330 - roll() * 620, size = 0.5 + roll() * 0.9;
      for (let i = 0; i < 26; i++) {
        const x = cx + (roll() - 0.5) * 300 * size, y = cy + (roll() - 0.5) * 34 * size, r = (18 + roll() * 46) * size;
        const cloud = p.createRadialGradient(x, y - r * 0.2, 0, x, y, r);
        cloud.addColorStop(0, "#fff4e23a"); cloud.addColorStop(1, "#ffe0c000");
        p.fillStyle = cloud; p.fillRect(x - r, y - r, r * 2, r * 2);
      }
    }
    // Hazy skyline: temple towers, domes and minarets
    const temple = (x, y, s) => { for (let i = 0; i < 9; i++) { const ww = (120 - i * 11) * s; p.fillRect(x - ww / 2, y - (i + 1) * 21 * s, ww, 22 * s); } p.beginPath(); p.ellipse(x, y - 196 * s, 22 * s, 20 * s, 0, 0, 7); p.fill(); p.fillRect(x - 2 * s, y - 240 * s, 4 * s, 40 * s); };
    const dome = (x, y, s) => {
      p.fillRect(x - 90 * s, y - 70 * s, 180 * s, 75 * s);
      p.beginPath(); p.moveTo(x - 50 * s, y - 70 * s); p.bezierCurveTo(x - 82 * s, y - 135 * s, x - 22 * s, y - 158 * s, x, y - 196 * s); p.bezierCurveTo(x + 22 * s, y - 158 * s, x + 82 * s, y - 135 * s, x + 50 * s, y - 70 * s); p.fill();
      for (const k of [-1, 1]) { p.fillRect(x + k * 118 * s - 7 * s, y - 185 * s, 14 * s, 190 * s); p.beginPath(); p.arc(x + k * 118 * s, y - 188 * s, 12 * s, 0, 7); p.fill(); }
    };
    for (const [tint, lift, scale] of [["#f3b98c", 45, 0.75], ["#d99478", 10, 1]]) {
      p.fillStyle = tint;
      for (let x = 0; x < w; x += 34 + roll() * 40) p.fillRect(x, horizon - lift - 30 - roll() * 70 * scale, 60, 900);
      temple(w * (scale < 1 ? 0.47 : 0.41), horizon - lift - 45, scale * 0.95);
      dome(w * (scale < 1 ? 0.6 : 0.51), horizon - lift - 30, scale * 0.8);
    }
    p.fillStyle = "#e0a282"; p.fillRect(0, horizon + 25, w, h);
  }));

  return { PIECE, track, panel, tiled, tree, cart, umbrella, paving, piece, train, lowBarrier, highBarrier, coinShape, pickup, cap, jetpack, hoverboard, get windows() { return [shopWindows()]; }, roads: [gravel, paving], sky, haze: 0xf3bd92 };
}
