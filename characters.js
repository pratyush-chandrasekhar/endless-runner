// CHARACTERS: the runner. His body, clothes and textures are prepared by
// tools/make-man.js. This file loads him, dresses him in materials and
// moves his bones.
let manFiles = null;                             // both runners share one download
async function loadMan() {
  const response = await fetch("models/man.bin");
  if (!response.ok) throw new Error("Could not load the runner");
  const data = await response.arrayBuffer(), size = new DataView(data).getUint32(0, true), start = 4 + size;
  const info = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, size)));
  const list = (Type, at, n) => new Type(data.slice(start + at, start + at + n * Type.BYTES_PER_ELEMENT));
  const loader = new THREE.TextureLoader();
  const picture = async (file, isColor) => {
    const t = await loader.loadAsync(`models/man-${file}.webp`);
    t.flipY = false;
    t.anisotropy = 8;
    if (isColor) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  info.meshes = await Promise.all(info.parts.map(async ({ name, look, count, indices, ...at }) => {
    const g = new THREE.BufferGeometry();
    // The file holds whole numbers, because they are smaller to download.
    // Dividing by "most" turns them back into metres and shares.
    for (const [key, attribute, width, Type, most] of [
      ["position", "position", 3, Int16Array, 32767 / at.size], ["normal", "normal", 3, Int8Array, 127],
      ["uv", "uv", 2, Uint16Array, 65535], ["weight", "skinWeight", 4, Uint16Array, 65535],
    ]) g.setAttribute(attribute, new THREE.BufferAttribute(Float32Array.from(list(Type, at[key], count * width), (v) => v / most), width));
    g.setAttribute("skinIndex", new THREE.BufferAttribute(list(Uint8Array, at.joint, count * 4), 4));
    g.setIndex(new THREE.BufferAttribute(list(Uint16Array, at.index, indices), 1));
    const material = new THREE.MeshPhysicalMaterial({ map: await picture(name, true), roughness: look.roughness });
    if (look.normal) {
      material.normalMap = await picture(`${name}-normal`);
      material.normalScale.set(1.2, 1.2);
    }
    if (look.cut) Object.assign(material, { alphaTest: look.cut, transparent: true });           // hair and lashes: see-through between strands
    if (look.flat) Object.assign(material, { depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    if (look.both) material.side = THREE.DoubleSide;
    // The clothes picture has the T-shirt at the top and the jeans below, so
    // split them into two materials. That lets each have its own colour.
    if (name === "clothes") {
      const uv = g.attributes.uv, old = g.index.array, shirt = [], jeans = [];
      for (let i = 0; i < old.length; i += 3) (uv.getY(old[i]) < 0.415 ? shirt : jeans).push(old[i], old[i + 1], old[i + 2]);
      g.setIndex([...shirt, ...jeans]);
      g.addGroup(0, shirt.length, 0);
      g.addGroup(shirt.length, jeans.length, 1);
      return { name, geometry: g, material: [material, material.clone()] };
    }
    if (look.skin) Object.assign(material, { sheen: 0.25, sheenRoughness: 0.4, sheenColor: new THREE.Color(0xff8a66) });
    return { name, geometry: g, material };
  }));
  return info;
}

// One running step cycle, from slow-motion studies of real runners. Angles in
// degrees at ten evenly spaced moments, starting when the foot lands.
const GAIT = {
  hip: [32, 22, 4, -10, -14, 4, 32, 48, 50, 41],
  knee: [16, 38, 34, 20, 26, 72, 104, 98, 60, 22],
  ankle: [4, 18, 18, -6, -24, -12, 0, 4, 5, 6],
};
function gait(name, moment) {                    // smooth curve through those points
  const list = GAIT[name], x = (((moment % 1) + 1) % 1) * 10, i = Math.floor(x), t = x - i;
  const [a, b, c, d] = [-1, 0, 1, 2].map((k) => list[(i + k + 10) % 10]);
  return THREE.MathUtils.degToRad(b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))));
}

async function buildRunner() {
  manFiles = manFiles || loadMan();
  const loaded = await manFiles, root = new THREE.Group(), b = {}, world = [], bones = [];
  const down = new THREE.Vector3(0, -1, 0);
  // Same shapes, but own materials, so each can wear his own colours.
  const own = (m) => (Array.isArray(m) ? m.map((x) => x.clone()) : m.clone());
  const info = { bones: loaded.bones, meshes: loaded.meshes.map((m) => ({ ...m, material: own(m.material) })) };
  info.bones.forEach(([name, parent, at, aim], i) => {
    const bone = Object.assign(new THREE.Bone(), { name });
    b[name] = bones[i] = bone;
    // Limb bones are turned so that zero rotation means "hanging straight down".
    world[i] = new THREE.Quaternion();
    if (aim) world[i].setFromUnitVectors(down, new THREE.Vector3(...aim));
    bone.position.set(...at);
    bone.quaternion.copy(world[i]);
    if (parent < 0) { root.add(bone); return; }
    const back = world[parent].clone().invert();
    bone.position.sub(new THREE.Vector3(...info.bones[parent][2])).applyQuaternion(back);
    bone.quaternion.premultiply(back);
    bones[parent].add(bone);
  });
  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  for (const { geometry, material } of info.meshes) {
    const mesh = new THREE.SkinnedMesh(geometry, material);
    mesh.bind(skeleton, new THREE.Matrix4());
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    root.add(mesh);
  }
  const rest = b.hips.position.y;
  // Points under each shoe: heel, ball of the foot and toe tip
  const soles = ["L", "R"].flatMap((s) => {
    const y = (name) => -info.bones.find((x) => x[0] === name)[2][1];
    return [["foot" + s, 0, y("foot" + s), 0.07], ["toe" + s, 0, y("toe" + s), 0], ["toe" + s, 0, y("toe" + s), -0.07]];
  }).map(([bone, ...at]) => [b[bone], new THREE.Vector3(...at)]);
  const spot = new THREE.Vector3();
  function lowestSole() {
    b.hips.updateMatrixWorld(true);
    const ground = root.getWorldPosition(spot).y;
    return Math.min(...soles.map(([bone, at]) => spot.copy(at).applyMatrix4(bone.matrixWorld).y)) - ground;
  }
  const SIDES = [["L", 1], ["R", -1]];           // which way is "inwards" on each side

  function fingers(side, inward, curl) {
    for (let f = 1; f <= 5; f++) for (let k = 1; k <= 3; k++) {
      const bend = f === 1 ? curl * 0.35 : curl * (k === 1 ? 0.75 : 1) * (0.9 + f * 0.05);
      b[`f${f}${k}${side}`].rotation.set(f === 1 ? -0.35 * (k === 1) : 0, 0, inward * bend);
    }
  }

  // Running. "stride" grows with distance, so faster running means faster steps.
  function run(stride) {
    const cycle = stride / (Math.PI * 2);
    const swing = Math.sin(stride), bounce = Math.cos((cycle - 0.45) * Math.PI * 4);
    b.hips.position.y = rest;
    b.hips.rotation.set(-0.12, swing * 0.13, Math.cos(stride - 0.6) * 0.05);
    b.spine.rotation.set(-0.05, -swing * 0.14, -Math.cos(stride - 0.6) * 0.04);
    b.chest.rotation.set(-0.04, -swing * 0.2, -Math.cos(stride - 0.6) * 0.03);
    b.neck.rotation.set(0.08, swing * 0.08, 0);
    b.head.rotation.set(0.1 + bounce * 0.012, swing * 0.12, 0);
    for (const [side, inward] of SIDES) {
      const moment = cycle + (side === "L" ? 0 : 0.5), hip = gait("hip", moment);
      b["leg" + side].rotation.set(hip + 0.1, 0, inward * 0.035);
      b["shin" + side].rotation.set(-gait("knee", moment), 0, 0);
      b["foot" + side].rotation.set(gait("ankle", moment), 0, 0);
      b["toe" + side].rotation.x = 0.5 * Math.max(0, Math.sin((((moment % 1) + 1) % 1 - 0.22) / 0.22 * Math.PI)) * (((moment % 1) + 1) % 1 < 0.44 ? 1 : 0);
      const arm = -(gait("hip", moment + 0.04) - 0.32);   // arms swing opposite to the legs
      b["clav" + side].rotation.set(0, inward * arm * 0.1, inward * 0.1);
      b["arm" + side].rotation.set(arm * 1.1 + 0.1, 0, -inward * 0.2);
      b["fore" + side].rotation.set(1.88 + arm * 0.4, -inward * 0.55, inward * (0.2 + Math.max(0, arm) * 0.3));
      b["hand" + side].rotation.set(0.05, -inward * 0.6, inward * 0.1);
      fingers(side, inward, 1.0);
    }
    // Keep the landing foot exactly on the ground, with a small hop between steps.
    const half = ((cycle % 0.5) + 0.5) % 0.5;
    b.hips.position.y = rest - lowestSole() + (half > 0.38 ? 0.05 * Math.sin((half - 0.38) / 0.12 * Math.PI) : 0);
  }

  // Whole-body poses. Each line is a bone and its turn in radians.
  const JUMP = {
    hips: [-0.2, 0, 0], spine: [-0.1, 0.05, 0], chest: [-0.05, 0.1, 0], neck: [0.1, 0, 0], head: [0.12, -0.1, 0],
    legL: [1.45, 0, -0.05], shinL: [-1.5, 0, 0], footL: [-0.15, 0, 0], toeL: [0, 0, 0],
    legR: [-0.1, 0, 0.05], shinR: [-1.25, 0, 0], footR: [-0.55, 0, 0], toeR: [0, 0, 0],
    armL: [-0.55, 0, -0.55], foreL: [1.3, -0.5, 0.1], armR: [1.35, 0, 0.35], foreR: [1.15, 0.5, -0.1],
  };
  const SLIDE = {
    hips: [0.75, 0.12, 0.05], spine: [-0.05, 0, 0], chest: [-0.15, 0.1, 0], neck: [-0.25, -0.1, 0], head: [-0.3, -0.1, 0],
    legL: [0.8, 0, -0.08], shinL: [-0.2, 0, 0], footL: [0.15, 0, 0], toeL: [0, 0, 0],
    legR: [0.7, 0, 0.3], shinR: [-2.5, 0, 0], footR: [-0.9, 0, 0], toeR: [0, 0, 0],
    armL: [0.35, 0, -0.75], foreL: [0.8, -0.5, 0.1], armR: [-0.95, 0, 0.6], foreR: [0.35, 0.5, -0.1],
  };
  const FALL = {                                 // flat on his back after a crash
    hips: [1.4, 0.15, 0], spine: [-0.05, 0, 0], chest: [-0.05, 0, 0], neck: [-0.2, 0.1, 0], head: [-0.2, 0.2, 0],
    legL: [0.75, 0, -0.12], shinL: [-1.15, 0, 0], footL: [-0.1, 0, 0], toeL: [0, 0, 0],
    legR: [0.12, 0, 0.16], shinR: [-0.1, 0, 0], footR: [-0.3, 0, 0], toeR: [0, 0, 0],
    armL: [0.1, 0, -1.15], foreL: [0.5, -0.5, 0.1], armR: [0.15, 0, 0.8], foreR: [0.7, 0.5, -0.1],
  };
  const RIDE = {                                 // sideways on the hoverboard, knees bent
    hips: [-0.12, -1.05, 0], spine: [-0.1, 0.25, 0], chest: [-0.05, 0.3, 0], neck: [0.05, 0.25, 0], head: [0.05, 0.3, 0],
    legL: [0.55, 0, -0.36], shinL: [-0.8, 0, 0], footL: [0.25, 0, 0.3], toeL: [0, 0, 0],
    legR: [0.55, 0, 0.36], shinR: [-0.8, 0, 0], footR: [0.25, 0, -0.3], toeR: [0, 0, 0],
    armL: [0.15, 0, -1.0], foreL: [0.45, -0.5, 0.1], armR: [0.15, 0, 0.95], foreR: [0.5, 0.5, -0.1],
  };
  const FLY = {                                  // leaning forward under the jetpack
    hips: [-0.62, 0, 0], spine: [-0.05, 0, 0], chest: [0.05, 0, 0], neck: [0.2, 0, 0], head: [0.25, 0, 0],
    legL: [0.1, 0, -0.06], shinL: [-0.35, 0, 0], footL: [-0.6, 0, 0], toeL: [0, 0, 0],
    legR: [0.4, 0, 0.06], shinR: [-0.8, 0, 0], footR: [-0.6, 0, 0], toeR: [0, 0, 0],
    armL: [0.35, 0, -0.35], foreL: [1.2, -0.5, 0.1], armR: [0.35, 0, 0.35], foreR: [1.2, 0.5, -0.1],
  };
  function mixIn(pose, amount, hipHeight) {
    if (amount <= 0) return;
    const soft = amount * amount * (3 - 2 * amount);
    for (const [name, turn] of Object.entries(pose)) {
      const now = b[name].rotation;
      now.set(...[now.x, now.y, now.z].map((v, i) => v + (turn[i] - v) * soft));
    }
    b.hips.position.y += (hipHeight - b.hips.position.y) * soft;
  }

  // The last five say how much of each pose to use, from 0 to 1.
  function move(stride, { air = 0, slide = 0, fallen = 0, ride = 0, fly = 0 }) {
    run(stride);
    mixIn(JUMP, air * (1 - ride) * (1 - fly), rest);
    if (ride > 0) {
      mixIn(RIDE, ride, rest);
      b.hips.position.y -= lowestSole() * ride;
    }
    mixIn(FLY, fly, rest);
    mixIn(SLIDE, slide, 0.27);
    mixIn(FALL, fallen, 0.17);
  }

  // Standing on the start screen: breathing and shifting weight.
  function stand(time) {
    const breath = Math.sin(time * 1.7), sway = Math.sin(time * 0.6);
    b.hips.position.y = rest - 0.006;
    b.hips.rotation.set(0, 0.05, 0.03 + sway * 0.008);
    b.spine.rotation.set(0.01, -0.02, -0.03 - sway * 0.008);
    b.chest.rotation.set(0.012 * breath, -0.03, -0.015);
    b.neck.rotation.set(-0.02, sway * 0.05, 0);
    b.head.rotation.set(-0.02 + 0.01 * breath, sway * 0.09, 0.015);
    for (const [side, inward] of SIDES) {
      const relaxed = side === "L";
      b["leg" + side].rotation.set(relaxed ? 0.13 : 0, relaxed ? 0.2 : -0.1, -inward * (relaxed ? 0.05 : 0.03) - 0.03);
      b["shin" + side].rotation.set(relaxed ? -0.2 : -0.02, 0, 0);
      b["foot" + side].rotation.set(relaxed ? 0.07 : 0.02, 0, inward * 0.05);
      b["toe" + side].rotation.set(0, 0, 0);
      b["clav" + side].rotation.set(0, 0, inward * (0.12 + 0.012 * breath));
      b["arm" + side].rotation.set(0.03 + 0.012 * breath, 0, -inward * 0.2);
      b["fore" + side].rotation.set(0.24, -inward * 0.6, inward * 0.05);
      b["hand" + side].rotation.set(0.04, -inward * 0.6, inward * 0.05);
      fingers(side, inward, 0.38);
    }
  }
  function dress({ shirt, jeans, shoes }) {
    const part = (name) => info.meshes.find((m) => m.name === name).material;
    part("clothes")[0].color.set(shirt);
    part("clothes")[1].color.set(jeans);
    part("shoes").color.set(shoes);
  }
  return { root, head: b.head, chest: b.chest, run: move, stand, dress };
}
