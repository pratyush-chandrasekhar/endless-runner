// SCENE: puts the city, the light, the camera and the runner together,
// then draws them. It only reads the game state. It never changes it.
async function loadSkyLight() {
  // A real photographed sunset (Poly Haven, CC0). It lights every surface.
  try { return await new THREE.EXRLoader().loadAsync("lib/sunset.exr"); } catch { return null; }
}

async function createScene(view, skyLightComing) {
  const smallScreen = Math.min(screen.width, screen.height) < 600;
  const renderer = new THREE.WebGLRenderer({ antialias: false, stencil: false, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NoToneMapping;     // done at the end, see "finish"
  view.prepend(renderer.domElement);

  kit.light = smallScreen;
  const [theme, skyLight, man, guard] = await Promise.all([buildIndianStreet(smallScreen), skyLightComing, buildRunner(), buildRunner()]);
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(theme.haze, 28, 120);
  scene.background = new THREE.Color(theme.haze);
  const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 400);

  const backdrop = new THREE.Mesh(
    new THREE.PlaneGeometry(330, 330),
    new THREE.MeshBasicMaterial({ fog: false, toneMapped: false })
  );
  backdrop.position.set(0, 12, -140);
  scene.add(backdrop);

  // Low warm sun, cool light from the sky, and soft reflections
  const skyGlow = new THREE.HemisphereLight(0xbfdcff, 0xc98f62, 0.55);
  scene.add(skyGlow);
  const sun = new THREE.DirectionalLight(0xffd09a, 4.6);
  sun.position.set(-9, 17, 9);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(smallScreen ? 1024 : 2560);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 34, bottom: -14, near: 1, far: 75 });
  scene.add(sun);
  sun.target.position.set(0, 0, 0);
  scene.add(sun.target);
  const portrait = new THREE.PointLight(0xffe2c4, 9, 7, 1.6);   // lights the face on the menu
  portrait.position.set(-0.9, 2.1, 2.6);
  scene.add(portrait);
  const lamp = new THREE.PointLight(0xffb866, 0, 16, 1.4);      // street lamp glow at night
  lamp.position.set(0, 5, 1.5);
  scene.add(lamp);
  const room = new THREE.Scene();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(20, 24, 16), new THREE.MeshBasicMaterial({ side: THREE.BackSide, vertexColors: true }));
  const tints = [], up = dome.geometry.attributes.position;
  for (let i = 0; i < up.count; i++) {
    const c = new THREE.Color(0xc98f62).lerp(new THREE.Color(0xffd3a0), THREE.MathUtils.smoothstep(up.getY(i), -8, 1)).lerp(new THREE.Color(0x78b4e6), THREE.MathUtils.smoothstep(up.getY(i), 2, 15));
    tints.push(c.r, c.g, c.b);
  }
  dome.geometry.setAttribute("color", new THREE.Float32BufferAttribute(tints, 3));
  room.add(dome);
  const maker = new THREE.PMREMGenerator(renderer);
  if (skyLight) {
    skyLight.mapping = THREE.EquirectangularReflectionMapping;
    scene.environment = maker.fromEquirectangular(skyLight).texture;
  } else {
    scene.environment = maker.fromScene(room).texture;
  }

  const setWeather = createWeather({ scene, sun, sky: skyGlow, backdrop, lamp, roads: theme.roads });
  const places = createPlaces(theme, smallScreen);
  let place = null;

  // Street pieces laid end to end
  const PIECES = 8, LOOP = PIECES * theme.PIECE;
  const pieces = [];
  // Take the old street away, then build the new one piece by piece. The short
  // wait after each piece lets the browser breathe, so the page never freezes.
  // The nearest four pieces come first. The far ones follow while the start
  // screen is already showing.
  let building = 0;                              // goes up with every change of place
  async function setPlace(id, onPiece = () => {}) {
    const mine = ++building, next = places(id);
    for (const old of pieces.splice(0).filter(Boolean)) {
      scene.remove(old);
      for (const mesh of old.children) mesh.geometry.dispose();
    }
    const build = async (i) => {
      const piece = await next.piece(i);
      if (mine === building) scene.add(pieces[i] = piece);
      await new Promise((done) => setTimeout(done, 0));
    };
    for (let i = PIECES - 1; i >= PIECES - 4; i--) { await build(i); onPiece(); }
    place = next;
    backdrop.material.map = next.picture;
    backdrop.material.needsUpdate = true;
    (async () => { for (let i = PIECES - 5; i >= 0 && mine === building; i--) await build(i); if (mine === building) built = mine; })();
  }
  let built = 0;                                 // the place whose far pieces are all there
  // Translate all shaders (the small programs that colour each surface) in one
  // go. The graphics chip can then work on several at the same time.
  async function prepare() {
    renderer.setRenderTarget(composer.inputBuffer);
    const ready = renderer.compileAsync(scene, camera);
    renderer.setRenderTarget(null);
    await Promise.race([ready, new Promise((done) => setTimeout(done, 6000))]).catch(() => {});
  }

  // Obstacles. We build one model of each kind, then copy it when more are
  // needed. Copies that are out of sight are hidden and used again.
  const models = { low: theme.lowBarrier(), high: theme.highBarrier() };
  for (const cars of [1, 2, 3]) models[`train${cars}`] = theme.train(cars);
  const copies = {};
  for (const name of Object.keys(models)) copies[name] = [];
  function placeObstacles(state) {
    const used = {};
    for (const o of state.obstacles) {
      const name = o.kind === "train" ? `train${o.cars}` : o.kind, n = used[name] || 0;
      used[name] = n + 1;
      if (!copies[name][n]) scene.add(copies[name][n] = models[name].clone());
      copies[name][n].position.set(o.lane * LANE_WIDTH, 0, state.distance - o.at);
    }
    for (const [name, list] of Object.entries(copies)) list.forEach((copy, i) => { copy.visible = i < (used[name] || 0); });
  }

  // Coins. All of them are drawn in one go (an "instanced" mesh): one shape,
  // plus a list of places to put it. It costs little more than a single coin.
  const MOST_COINS = 240;
  const coins = new THREE.InstancedMesh(theme.coinShape(), new THREE.MeshStandardMaterial({ color: 0xffb81c, metalness: 0.85, roughness: 0.28, emissive: 0xff9a00, emissiveIntensity: 0.22 }), MOST_COINS);
  coins.castShadow = true;
  coins.frustumCulled = false;
  scene.add(coins);
  const spot = new THREE.Object3D();
  function placeCoins(state) {
    let n = 0;
    for (const c of state.coins) {
      if (n === MOST_COINS) break;
      spot.position.set(c.x, c.height, state.distance - c.at);
      spot.rotation.y = state.clock * 3.5 + c.at * 0.25;
      spot.updateMatrix();
      coins.setMatrixAt(n++, spot.matrix);
    }
    coins.count = n;
    coins.instanceMatrix.needsUpdate = true;
  }

  // Abilities lying on the street, turning and bobbing so you notice them
  const pickupModels = {};
  for (const id of Object.keys(ABILITIES)) {
    pickupModels[id] = [theme.pickup(id)];
    pickupModels[id].push(pickupModels[id][0].clone());
    scene.add(...pickupModels[id]);
  }
  function placePickups(state) {
    for (const [id, models] of Object.entries(pickupModels)) {
      const here = state.pickups.filter((p) => p.id === id);
      models.forEach((model, i) => {
        model.visible = Boolean(here[i]);
        if (!here[i]) return;
        model.position.set(here[i].lane * LANE_WIDTH, 1.05 + Math.sin(state.clock * 3) * 0.1, state.distance - here[i].at);
        model.rotation.y = Math.sin(state.clock * 2) * 0.7;
      });
    }
  }

  // The runner
  const runner = new THREE.Group();
  scene.add(runner);
  runner.add(man.root);
  // The guard who chases him: the same body, in uniform and a cap
  guard.dress({ shirt: 0xa98545, jeans: 0x9a8a72, shoes: 0x3a2a22 });
  guard.head.add(theme.cap());
  scene.add(guard.root);
  function placeGuard(state) {
    const at = state.distance - state.guardGap;
    const then = state.trail.findLast((p) => p.at <= at) || state.trail[0];
    guard.root.visible = Boolean(then) && state.guardGap < 6.5 && then.height < 5;
    if (!guard.root.visible) return;
    guard.root.position.set(then.x, then.height, state.guardGap);
    if (state.screen === "crashed" && state.crashTime > 0.7) guard.stand(state.clock);
    else guard.run(state.stride + 2 + state.crashTime * 9, { air: airborne(then), slide: Math.min(1, then.slideLeft / 0.18) });
  }

  const bubble = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), new THREE.MeshPhysicalMaterial({ color: 0x5cb8ff, emissive: 0x2a8cff, emissiveIntensity: 0.5, transparent: true, opacity: 0.26, roughness: 0.1, depthWrite: false }));
  bubble.position.y = 0.95;
  bubble.scale.set(0.8, 1.12, 0.8);
  runner.add(bubble);
  const board = theme.hoverboard();
  runner.add(board);
  const pack = theme.jetpack(), flames = [];
  pack.position.set(0, 0.1, 0.2);
  for (const x of [-0.13, 0.13]) {
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.5, 14).rotateX(Math.PI).translate(0, -0.25, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 1.7, 0.4), transparent: true, opacity: 0.85, depthWrite: false }));
    flame.position.set(x, -0.34, 0);
    pack.add(flame);
    flames.push(flame);
  }
  man.chest.add(pack);
  let ride = 0, fly = 0;                         // these fade in and out over a few frames
  let lift = 0;                                  // the camera climbs with him onto roofs

  // Finish: what a film crew does after shooting. Soft contact shadows, glow
  // around bright light, film-like colour, smooth edges.
  const composer = new THREE.EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType });
  composer.addPass(new THREE.RenderPass(scene, camera));
  const contact = new THREE.N8AOPostPass(scene, camera, 100, 100);
  Object.assign(contact.configuration, { aoRadius: 1.3, distanceFalloff: 0.8, intensity: 3.2, halfRes: true, gammaCorrection: false });
  contact.setQualityMode(smallScreen ? "Performance" : "Medium");
  composer.addPass(contact);
  const film = () => [
    new THREE.ToneMappingEffect({ mode: THREE.ToneMappingMode.ACES_FILMIC }),
    new THREE.HueSaturationEffect({ saturation: 0.08 }),
    new THREE.VignetteEffect({ offset: 0.28, darkness: 0.42 }),
  ];
  const glowing = new THREE.EffectPass(camera, new THREE.BloomEffect({ mipmapBlur: true, luminanceThreshold: 0.95, luminanceSmoothing: 0.25, intensity: 0.55 }), ...film());
  const plain = new THREE.EffectPass(camera, ...film());
  const smooth = new THREE.EffectPass(camera, new THREE.SMAAEffect({ preset: smallScreen ? THREE.SMAAPreset.LOW : THREE.SMAAPreset.HIGH }));
  for (const pass of [glowing, plain, smooth]) composer.addPass(pass);

  // GRAPHICS STEPS, from the richest to the lightest.
  //   pixels: most pixels to draw, in millions      contact: soft contact shadows
  //   glow:   light spreads around lamps            smooth:  clean, even edges
  //   shadow, detail: how far away shadows and small things are drawn, in metres
  const STEPS = [
    { pixels: 9, contact: true, glow: true, smooth: true, shadow: 48, detail: 200 },
    { pixels: 2.2, contact: false, glow: true, smooth: true, shadow: 48, detail: 70 },
    { pixels: 1.4, contact: false, glow: true, smooth: true, shadow: 30, detail: 45 },
    { pixels: 0.9, contact: false, glow: true, smooth: true, shadow: 18, detail: 30 },
    { pixels: 0.65, contact: false, glow: false, smooth: true, shadow: 12, detail: 22 },
    { pixels: 0.5, contact: false, glow: false, smooth: false, shadow: 0, detail: 16 },
    { pixels: 0.35, contact: false, glow: false, smooth: false, shadow: 0, detail: 8 },
  ];
  const LEVELS = { high: 0, medium: 2, low: 5 }, AUTO_START = smallScreen ? 3 : 0;
  let level = "auto", step = AUTO_START;
  function resize() {
    const w = view.clientWidth, h = view.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2.25, Math.sqrt((STEPS[step].pixels * 1e6) / (w * h))));
    composer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  function useStep(n) {
    step = n;
    const now = STEPS[step];
    contact.enabled = now.contact;
    glowing.enabled = now.glow;
    plain.enabled = !now.glow;
    smooth.enabled = now.smooth;
    // The last pass in use is the one that paints the screen
    glowing.renderToScreen = plain.renderToScreen = !now.smooth;
    smooth.renderToScreen = now.smooth;
    sun.castShadow = now.shadow > 0;
    resize();
  }
  function setGraphics(name) {
    if (name === level) return;                      // keep what "auto" has learned
    level = name;
    useStep(LEVELS[level] ?? AUTO_START);
    restart();
    tried = [];
    settled = false;
  }

  // AUTO. Measure the average frame time for 0.7 seconds. Too slow? Take a step
  // down, or two when it is very slow, and measure again.
  let time = 0, frames = 0, rest = 1, tried = [], settled = false;
  const restart = () => { time = 0; frames = 0; rest = 0.4; };       // let a change sink in first
  function noteFrameTime(dt) {
    if (level !== "auto" || settled || dt > 0.6 || built !== building) return;
    if (rest > 0) { rest -= dt; return; }
    time += dt;
    frames += 1;
    if (time < 0.7) return;
    const average = time / frames;
    restart();
    if (average < 1 / 50) { tried = []; return; }
    // Three steps that did not help mean something else sets the pace, such as
    // battery saving. Then go back and keep the nicer picture.
    tried.push({ step, average });
    if (tried.length > 3 && average > tried[tried.length - 4].average * 0.93) {
      useStep(tried[tried.length - 4].step);
      settled = true;
      return;
    }
    if (step < STEPS.length - 1) useStep(Math.min(STEPS.length - 1, step + (average > 1 / 28 ? 2 : 1)));
  }
  useStep(AUTO_START);

  // A sharp picture for the score card, whatever the graphics level. The canvas
  // is copied straight away, because the browser empties it after showing it.
  function photo(state, w, h) {
    const copy = Object.assign(document.createElement("canvas"), { width: w, height: h });
    const before = step;
    useStep(1);
    renderer.setPixelRatio(1);
    composer.setSize(w, h, false);
    camera.aspect = w / h;
    show(state);
    copy.getContext("2d").drawImage(renderer.domElement, 0, 0, w, h);
    useStep(before);                                 // back to the player's screen
    return copy;
  }

  // Camera: close to the runner's face on the menu, behind them in the game.
  const MENU = { eye: [0.25, 1.5, 2.75], look: [0, 0.98, 0] };
  const RUN = { eye: [0, 3.45, 4.9], look: [0, 1.5, -5] };
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

  // How much of the jump and slide poses to mix in, from 0 to 1
  const airborne = (state) => Math.min(1, Math.max(0, state.height - state.floor) / 0.45);
  const sliding = (state) => Math.min(1, state.slideLeft / 0.18, Math.max(0, SLIDE_TIME - state.slideLeft + 0.016) / 0.1);

  function show(state) {
    if (!place) return;
    for (let i = 0; i < PIECES; i++) {
      if (!pieces[i]) continue;                  // still being built
      // The remainder (%) sends a piece back to the far end once it passes us.
      const travelled = (state.distance + i * theme.PIECE) % LOOP;
      pieces[i].position.z = travelled - LOOP + theme.PIECE * 1.2;
      // Far shadows and far small things are hard to see, so skip that work.
      const near = theme.PIECE / 2 - pieces[i].position.z, now = STEPS[step];
      for (const mesh of pieces[i].children) {
        mesh.visible = !mesh.userData.fine || near - theme.PIECE < now.detail;
        mesh.castShadow = near - theme.PIECE < now.shadow && !(mesh.userData.fine && step > 1);
      }
    }

    setWeather(place, state.distance, state.clock);
    placeObstacles(state);
    placeCoins(state);
    placePickups(state);

    const t = state.menuToRun * state.menuToRun * (3 - 2 * state.menuToRun);
    const tall = camera.aspect < 0.8;
    camera.fov = (tall ? 66 : 56) + 9 * Math.min(1, state.speed / TOP_SPEED) * state.menuToRun;   // a wider view feels faster
    const eye = mix(MENU.eye, RUN.eye, t), look = mix(MENU.look, RUN.look, t);
    if (tall) { eye[2] += 0.3 * (1 - t); look[1] -= 0.25 * (1 - t); }
    // Follow him across the tracks and a little way up, but softer than he moves
    eye[0] += state.x * 0.78;
    look[0] += state.x * 0.72;
    lift = t === 0 ? 0 : lift + ((state.powers.jetpack > 0 ? state.height : state.floor) - lift) * 0.12;
    const up = lift * (0.8 + 0.2 * fly) + Math.max(0, state.height - lift) * 0.22;
    eye[1] += up;
    look[1] += up;
    if (["shop", "goals", "settings"].includes(state.screen)) {               // leave room for the shop beside or below him
      if (tall) { eye[2] += 1.5; look[1] -= 1.15; } else { look[0] += 0.85; eye[0] += 0.3; }
    }
    if (state.screen === "crashed") eye[2] += 1.6 * Math.min(1, state.crashTime / 0.6);   // step back to see the fall
    camera.position.set(...eye);
    camera.lookAt(...look);
    camera.updateProjectionMatrix();

    portrait.intensity = 20 * (1 - t);
    runner.rotation.y = Math.PI * (1 - t) + 0.12 * (1 - t);
    const shielded = state.powers.shield, last = state.safeTime || (shielded < 2 ? shielded : 0);
    bubble.visible = shielded > 2 || (last > 0 && Math.sin(last * 22) > -0.2);       // blinks before it goes
    const crashed = state.screen === "crashed", fallen = crashed ? Math.min(1, state.crashTime / 0.4) : 0;
    fly += (Number(state.powers.jetpack > 0) - fly) * 0.2;
    ride += (Number(state.powers.board > 0 && !crashed && fly < 0.5) - ride) * 0.25;
    board.visible = ride > 0.05;
    board.position.y = 0.16 * ride + Math.sin(state.clock * 5) * 0.015;
    board.scale.setScalar(Math.max(0.01, ride));
    man.root.position.y = 0.19 * ride;
    pack.visible = fly > 0.05;
    for (const flame of flames) flame.scale.y = 0.75 + Math.random() * 0.5;
    runner.position.set(state.x, state.height, 0.9 * fallen * (2 - fallen));      // thrown back a little
    const toGo = crashed ? 0 : state.lane * LANE_WIDTH - state.x;      // lean and look towards the new track
    runner.rotation.y -= toGo * 0.16;
    runner.rotation.z = -toGo * 0.07;
    if (t > 0.35) man.run(state.stride, { air: airborne(state), slide: sliding(state), fallen, ride, fly });
    else man.stand(state.clock);
    placeGuard(state);
    composer.render();
  }

  const dress = (outfit) => man.dress(outfit);
  return { show, dress, setPlace, prepare, setGraphics, photo, resize, noteFrameTime, renderer, scene };
}
