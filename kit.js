// KIT: small helpers that every 3D model in the game is made from.
const kit = (() => {
  // Bend the world: things far away sink a little, like the curve of the Earth.
  // It hides the far end of the street. (Shadows are drawn unbent.)
  THREE.ShaderChunk.project_vertex = THREE.ShaderChunk.project_vertex.replace(
    "gl_Position = projectionMatrix * mvPosition;",
    `if (projectionMatrix[2][3] == -1.0) {
       float bend = max(0.0, -mvPosition.z - 10.0);
       mvPosition.y -= bend * bend * 0.0011;
     }
     gl_Position = projectionMatrix * mvPosition;`
  );

  // One broken pixel would spread through the glow and blacken the screen,
  // so any impossible brightness is replaced before the picture is finished.
  THREE.ShaderChunk.opaque_fragment = `if (!(outgoingLight.r + outgoingLight.g + outgoingLight.b < 5000.0)) outgoingLight = diffuseColor.rgb * 0.3;
    ` + THREE.ShaderChunk.opaque_fragment;

  const paints = {};
  function paint(color, roughness = 0.75, metalness = 0) {
    const key = [color, roughness, metalness].join();
    return (paints[key] = paints[key] ||
      new THREE.MeshStandardMaterial({ color, roughness, metalness }));
  }

  // Add one shape to a parent. "at" and "rot" are [x, y, z].
  function add(parent, geometry, material, at = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) {
    const mesh = new THREE.Mesh(geometry, typeof material === "number" ? paint(material) : material);
    mesh.position.set(...at);
    mesh.rotation.set(...rot);
    mesh.scale.set(...scale);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  // A box with softened edges, so light catches the corners.
  function box(w, h, d) {
    const half = [w / 2, h / 2, d / 2], r = Math.min(0.045, Math.min(w, h, d) * 0.28);
    const position = [], normal = [], index = [];
    const id = (corner, axis) => corner * 3 + axis;
    for (let c = 0; c < 8; c++) {
      const sign = [c & 1 ? 1 : -1, c & 2 ? 1 : -1, c & 4 ? 1 : -1];
      for (let axis = 0; axis < 3; axis++) for (let k = 0; k < 3; k++) {
        position.push(sign[k] * (k === axis ? half[k] : half[k] - r));
        normal.push(k === axis ? sign[k] : 0);
      }
    }
    const at = (list, i) => new THREE.Vector3(list[i * 3], list[i * 3 + 1], list[i * 3 + 2]);
    function tri(a, b, c) {
      const [p, q, s] = [a, b, c].map((i) => at(position, i));
      const outward = p.clone().add(q).add(s);
      const facing = q.clone().sub(p).cross(s.clone().sub(p)).dot(new THREE.Vector3(outward.x / w, outward.y / h, outward.z / d));
      if (facing >= 0) index.push(a, b, c); else index.push(a, c, b);
    }
    const quad = (a, b, c, e) => { tri(a, b, c); tri(b, e, c); };
    for (let axis = 0; axis < 3; axis++) {
      const u = (axis + 1) % 3, v = (axis + 2) % 3, bit = (k) => 1 << k;
      for (const s of [0, bit(axis)]) quad(id(s, axis), id(s | bit(u), axis), id(s | bit(v), axis), id(s | bit(u) | bit(v), axis));
      for (const a of [0, bit(u)]) for (const b of [0, bit(v)]) {   // the edge running along "axis"
        const c0 = a | b, c1 = c0 | bit(axis);
        quad(id(c0, u), id(c1, u), id(c0, v), id(c1, v));
      }
    }
    for (let c = 0; c < 8; c++) tri(id(c, 0), id(c, 1), id(c, 2));
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(new Array(48).fill(0), 2));
    g.setIndex(index);
    return g;
  }
  const cube = (w, h, d) => new THREE.BoxGeometry(w, h, d);   // sharp box, for pictures
  const ball = (r, detail = 14) => new THREE.SphereGeometry(r, detail, Math.ceil(detail * 0.7));
  const rod = (r1, r2, h, sides = 10) => new THREE.CylinderGeometry(r1, r2, h, sides);
  const pill = (r, h, sides = 12) => new THREE.CapsuleGeometry(r, h, 5, sides);
  const lathe = (points, sides = 20) =>
    new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), sides);
  const ring = (r, tube, arc = Math.PI * 2, sides = 20) => new THREE.TorusGeometry(r, tube, 8, sides, arc);
  function cable(points, r = 0.02, sides = 4) {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
    return new THREE.TubeGeometry(curve, 14, r, sides);
  }
  // A flat outline given thickness, with soft edges. Centred on its depth.
  function slab(outline, depth, bevel = 0.05) {
    const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
    const g = new THREE.ExtrudeGeometry(shape, {
      depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2,
    });
    g.translate(0, 0, -depth / 2);
    return g;
  }

  // Lots of small leaves in one shape. Each leaf is [x, y, z, size, tilt, turn],
  // and is lit as if it sat on a round bush, which makes the tree look soft.
  function leaves(list, centre = [0, 0, 0], thin = 0.42) {
    const position = [], normal = [], index = [];
    const spin = new THREE.Euler(), v = new THREE.Vector3(), out = new THREE.Vector3();
    for (const [x, y, z, size, tilt, turn] of list) {
      spin.set(tilt, turn, tilt * 0.6, "YXZ");
      const base = position.length / 3;
      for (const [a, b] of [[0, -1], [thin, 0], [0, 1], [-thin, 0]]) {
        v.set(a * size, 0, b * size).applyEuler(spin);
        out.set(x - centre[0] + v.x, (y - centre[1] + v.y) * 1.2 + 0.25, z - centre[2] + v.z).normalize();
        position.push(x + v.x, y + v.y, z + v.z);
        normal.push(out.x, out.y, out.z);
      }
      for (const [a, b, c] of [[0, 1, 2], [0, 2, 3], [2, 1, 0], [3, 2, 0]]) index.push(base + a, base + b, base + c);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
    g.setIndex(index);
    return g;
  }
  // A round clump of leaves
  function bush(roll, count, r, size, centre = [0, 0, 0]) {
    const list = [];
    for (let i = 0; i < count; i++) {
      const a = roll() * 6.283, up = roll() * 2 - 1, ring = Math.sqrt(1 - up * up), far = r * (0.55 + 0.5 * Math.sqrt(roll()));
      list.push([centre[0] + Math.cos(a) * ring * far, centre[1] + up * far * 0.8, centre[2] + Math.sin(a) * ring * far, size * (0.6 + roll() * 0.7), (roll() - 0.5) * 2.6, roll() * 6.283]);
    }
    return list;
  }

  // Paint a picture in code and use it as a surface.
  function picture(w, h, draw, options = {}) {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    draw(canvas.getContext("2d"), w, h);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    if (options.repeat) texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    return texture;
  }

  // Turn a flat painted picture into a surface with depth and shine: bright
  // paint stands out, dark paint sits back, and wet or glassy parts reflect.
  function surface(map, { relief = 0, shine = null, ...extra } = {}) {
    const material = new THREE.MeshStandardMaterial({ map, roughness: 0.85, ...extra });
    if (!relief) return material;
    // Depth and shine are worked out dot by dot, so phones use half the size.
    let from = map.image;
    if (kit.light && from.width > 512) {
      from = Object.assign(document.createElement("canvas"), { width: map.image.width / 2, height: map.image.height / 2 });
      from.getContext("2d").drawImage(map.image, 0, 0, from.width, from.height);
    }
    const w = from.width, h = from.height;
    const pixels = from.getContext("2d").getImageData(0, 0, w, h).data;
    const light = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) light[i] = (pixels[i * 4] * 0.3 + pixels[i * 4 + 1] * 0.59 + pixels[i * 4 + 2] * 0.11) / 255;
    const make = (fill) => {
      const texture = picture(w, h, (p) => { const image = p.createImageData(w, h); fill(image.data); p.putImageData(image, 0, 0); }, { repeat: map.wrapS === THREE.RepeatWrapping });
      texture.colorSpace = THREE.NoColorSpace;
      return texture;
    };
    material.normalMap = make((out) => {
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = y * w + x, l = light[y * w + ((x + w - 1) % w)], r = light[y * w + ((x + 1) % w)];
        const u = light[((y + h - 1) % h) * w + x], d = light[((y + 1) % h) * w + x];
        const nx = (l - r) * relief, ny = (d - u) * relief, n = 1 / Math.hypot(nx, ny, 1);
        out[i * 4] = 128 + nx * n * 127; out[i * 4 + 1] = 128 + ny * n * 127; out[i * 4 + 2] = 128 + n * 127; out[i * 4 + 3] = 255;
      }
    });
    if (shine) {
      material.roughness = 1;
      material.roughnessMap = make((out) => {
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          const i = y * w + x;
          out[i * 4] = out[i * 4 + 2] = 0; out[i * 4 + 3] = 255;
          out[i * 4 + 1] = 255 * shine(light[i], x / w, y / h, pixels[i * 4], pixels[i * 4 + 2]);
        }
      });
    }
    return material;
  }

  // Join hundreds of small shapes into a few big ones. Phones draw a few big
  // shapes much faster than hundreds of small ones.
  const blended = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 });
  function bake(group) {
    group.updateMatrixWorld(true);
    const inverse = group.matrixWorld.clone().invert();
    const buckets = new Map();
    group.traverse((mesh) => {
      if (!mesh.isMesh) return;
      const textured = Boolean(mesh.material.map) || mesh.material.emissive?.getHex() > 0;     // pictures and glowing paint keep their own material
      // Things smaller than 40 cm go in a shape of their own, "fine", which can
      // be left out far away, where they would be a few pixels.
      if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
      const fine = !textured && mesh.geometry.boundingSphere.radius * mesh.matrixWorld.getMaxScaleOnAxis() < 0.4;
      const key = fine ? "fine" : textured ? mesh.material : blended;
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(mesh);
    });
    const result = new THREE.Group();
    for (const [key, meshes] of buckets) {
      const material = key === "fine" ? blended : key;
      // Count first, so every list can be made at its full size at once.
      let count = 0, corners = 0;
      for (const { geometry: g } of meshes) { count += g.attributes.position.count; corners += (g.index || g.attributes.position).count; }
      const position = new Float32Array(count * 3), normal = new Float32Array(count * 3), uv = new Float32Array(count * 2);
      const color = material === blended ? new Float32Array(count * 3) : null, index = new Uint32Array(corners);
      let v = 0, c = 0;
      for (const mesh of meshes) {
        const { attributes, index: old } = mesh.geometry, n = attributes.position.count, tint = mesh.material.color;
        const p = attributes.position.array, q = attributes.normal.array, t = attributes.uv?.array;
        const move = new THREE.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld), m = move.elements, r = new THREE.Matrix3().getNormalMatrix(move).elements;
        for (let i = 0; i < n; i++) {
          const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2], a = q[i * 3], b = q[i * 3 + 1], d = q[i * 3 + 2], o = (v + i) * 3;
          for (let k = 0; k < 3; k++) position[o + k] = m[k] * x + m[4 + k] * y + m[8 + k] * z + m[12 + k];
          const nx = r[0] * a + r[3] * b + r[6] * d, ny = r[1] * a + r[4] * b + r[7] * d, nz = r[2] * a + r[5] * b + r[8] * d, long = Math.hypot(nx, ny, nz) || 1;
          normal[o] = nx / long; normal[o + 1] = ny / long; normal[o + 2] = nz / long;
          if (color) { color[o] = tint.r; color[o + 1] = tint.g; color[o + 2] = tint.b; }
          if (t) { uv[(v + i) * 2] = t[i * 2]; uv[(v + i) * 2 + 1] = t[i * 2 + 1]; }
        }
        const total = old ? old.count : n;
        for (let i = 0; i < total; i++) index[c + i] = v + (old ? old.array[i] : i);
        v += n;
        c += total;
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
      geometry.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
      geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
      if (color) geometry.setAttribute("color", new THREE.BufferAttribute(color, 3));
      geometry.setIndex(new THREE.BufferAttribute(index, 1));
      const mesh = new THREE.Mesh(geometry, material);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.userData.fine = key === "fine";
      result.add(mesh);
    }
    return result;
  }

  // Random numbers that come out the same every time, so the city never changes.
  function dice(seed) {
    let s = seed * 7919 + 17;
    const roll = () => (s = (s * 16807) % 2147483647) / 2147483647;
    roll(); roll();
    roll.pick = (list) => list[Math.floor(roll() * list.length)];
    return roll;
  }

  return { paint, add, box, cube, surface, ball, rod, pill, lathe, ring, cable, slab, leaves, bush, picture, bake, dice };
})();
