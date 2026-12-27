// THE GAME: the loop, and how the runner moves
// Read this file first. The other files only build the 3D models.
//
// A game repeats three jobs, many times a second:
//   1. readInput()  what is the player doing?
//   2. update(dt)   change the numbers that describe the world
//   3. draw()       turn those numbers into a picture

// ---------- The game state: the numbers that describe the world ----------
const START_SPEED = 15.5;   // metres per second
const TOP_SPEED = 27;
const COIN_POINTS = 10;
const LANE_WIDTH = 2.4;   // metres between the middles of two tracks
const JUMP_SPEED = 9;     // upward speed at take-off
const SUPER_JUMP_SPEED = 13.6;
const GRAVITY = 26;       // real gravity is 9.8, but games use more so jumps feel quick
const DIVE_SPEED = 16;
const SLIDE_TIME = 0.75;  // seconds
const JUMP_MEMORY = 0.15;
const TRAIN_SPEED = 8;    // how fast oncoming trains move
const TRAIN_CAR = 13.5;   // length of one train car in metres
const FLY_HEIGHT = 8.2;   // the jetpack goes above the flags and cables
const BOARD_TIME = 20;    // seconds a hoverboard lasts
const CHASE_TIME = 7;     // seconds the guard stays close after a stumble
const ROOF = 3.25;        // height of a train roof

// How every run begins
const atStart = () => ({
  speed: 0,
  distance: 0,            // metres run so far
  stride: 0,              // where he is in his running step
  coins: [],              // coins on the street
  coinCount: 0,           // coins collected in this run
  lane: 0,                // -1 = left track, 0 = middle, 1 = right
  x: 0,                   // where he is across the street, in metres
  height: 0,              // how high his feet are, in metres
  rise: 0,                // upward speed (negative while falling)
  slideLeft: 0,           // seconds of sliding left
  slideOnLanding: false,
  jumpWanted: 0,          // counts down after jump is pressed
  menuToRun: 0,           // 0 = menu camera, 1 = running camera
  lastLane: 0,            // the track he came from, in case he bumps into a train
  obstacles: [],          // everything on the tracks near him
  builtTo: 42,            // obstacles exist up to this many metres
  crashTime: 0,           // seconds since the crash
  floor: 0,               // height of what is under him: 0 = street, 3.25 = train roof
  pickups: [],            // abilities lying on the street
  nextPickup: 110,        // metres until the next one is placed
  powers: { jump: 0, magnet: 0, shield: 0, jetpack: 0, board: 0 },       // seconds left of each ability
  powerLength: { jump: 1, magnet: 1, shield: 1, jetpack: 1, board: 1 },  // seconds it started with
  safeTime: 0,            // a moment without crashes after a shield breaks
  coinWorth: 1,
  points: 0,
  cleanMetres: 0,         // metres since the last stumble
  chase: 3.5,             // seconds the guard stays close behind him
  stumbleRest: 0,         // so one bump is never counted twice
  guardGap: 2.3,          // metres between the guard and him
  trail: [],              // his last few metres, which the guard copies
  caught: false,
  banked: 0,              // coins of this run already in the purse
  chanceUsed: false,
});

const state = {
  screen: "menu",         // "menu", "running", "paused", "crashed", "shop" or "goals"
  clock: 0,               // seconds since the page opened
  frame: 0,               // pictures drawn so far
  ...atStart(),
};

const byId = (id) => document.getElementById(id);
const view = byId("view");
let scene3d;

// ---------- 1. Read input ----------
// The browser tells us when a key goes down or a finger swipes. We only
// note it here. The loop reads the notes once per frame, then clears them.
const input = { moves: [] };       // moves: "left", "right", "jump", "slide"

function readInput() {
  const controls = { moves: input.moves };
  input.moves = [];
  return controls;
}

// ---------- 2. Update the world ----------
// dt ("delta time") is how many seconds passed since the last frame.
// distance = speed x time, so the runner covers the same ground each
// second whether the device draws 60 frames or only 3.
function update(dt, controls) {
  state.clock += dt;
  if (["menu", "shop", "goals", "settings"].includes(state.screen)) {
    Object.assign(state, atStart());
    return;
  }
  // Work in small steps of 1/60 second. With one big step he could pass
  // straight through a thin barrier between two frames.
  const steps = Math.max(1, Math.ceil(dt * 60 - 0.01));
  for (let i = 0; i < steps; i++) smallStep(dt / steps, i === 0 ? controls.moves : []);
}

function smallStep(dt, moves) {
  if (state.screen === "crashed") {
    state.crashTime += dt;
    updateJump(dt);                      // if he crashed in the air, he still falls
    updateGuard(dt);
    return;
  }
  state.menuToRun = Math.min(1, state.menuToRun + dt * 1.1);
  state.speed += (speedAt(state.distance) - state.speed) * Math.min(1, dt * 5);
  const before = { distance: state.distance, obstacles: state.obstacles.map((o) => o.at) };
  state.distance += state.speed * dt;
  state.cleanMetres += state.speed * dt;
  state.points += state.speed * dt * multiplier();
  count("metres", state.speed * dt);
  // Real runners take longer steps when they speed up, not only quicker ones.
  state.stride += state.speed * dt * 1.02 * (9 / Math.max(9, state.speed)) ** 0.45;

  for (const move of moves) startMove(move);
  updateLane(dt);
  updateJump(dt);
  state.slideLeft = Math.max(0, state.slideLeft - dt);
  moveTrains(dt);
  updatePowers(dt);
  collectCoins();
  collectPickups();
  checkHits(before);
  updateGuard(dt);
  countCleared();
  tidyStreet();
}

// SPEED. It climbs quickly at first, then more and more gently towards the top.
// A tall, narrow phone screen shows less of the street rushing past, so the same
// speed feels slower there. On phones he runs a little faster.
const PHONE = typeof screen === "object" && Math.min(screen.width, screen.height) < 600;
const PACE = PHONE ? 1.65 : 1;
const speedAt = (metres) => PACE * (TOP_SPEED - (TOP_SPEED - START_SPEED) * Math.exp(-metres / 1100));

// SCORE. One point for each metre and ten for each coin, times the multiplier.
// The multiplier goes up by one every 300 clean metres, to 5 at most, and
// falls back to 1 when he stumbles.
const multiplier = () => Math.min(5, 1 + Math.floor(state.cleanMetres / 300));
const score = () => Math.floor(state.points);

// THE GUARD. Bumping into a train makes him stumble, and the guard catches up.
// A second stumble while the guard is close, and he is caught.
function stumble() {
  if (state.stumbleRest > 0) return;
  state.stumbleRest = 0.5;
  heard("bump");
  state.cleanMetres = 0;
  if (state.chase > 0 && state.distance > 60) { state.caught = true; crash(null); } else state.chase = CHASE_TIME;
}
function updateGuard(dt) {
  state.stumbleRest = Math.max(0, state.stumbleRest - dt);
  if (state.screen === "running") {
    state.chase = Math.max(0, state.chase - dt);
    // Remember his last moves. The guard makes the same ones a moment later.
    state.trail.push({ at: state.distance, x: state.x, height: state.height, floor: state.floor, slideLeft: state.slideLeft });
    while (state.trail.length > 2 && state.trail[1].at < state.distance - 9) state.trail.shift();
  }
  const goal = state.screen === "crashed" ? 1.9 : state.chase > 0 ? 2.3 : 8;
  state.guardGap += (goal - state.guardGap) * (1 - Math.exp(-dt * 2.5));
}

// Missions want to know how many barriers he got past.
function countCleared() {
  for (const o of state.obstacles) {
    if (o.passed || o.kind === "train" || o.at + o.length > state.distance - BODY) continue;
    o.passed = true;
    if (Math.abs(state.x - o.lane * LANE_WIDTH) < 1.1 && !state.powers.jetpack) count(o.kind === "low" ? "jumps" : "slides");
  }
}

function startMove(move) {
  // Math.max and Math.min stop him leaving the three tracks.
  if (move === "left" || move === "right") state.lastLane = state.lane;
  if (move === "left") state.lane = Math.max(-1, state.lane - 1);
  if (move === "right") state.lane = Math.min(1, state.lane + 1);
  if (move === "jump") state.jumpWanted = JUMP_MEMORY;
  if (move === "board") useBoard();
  if (move === "slide") {
    state.jumpWanted = 0;
    if (state.height > state.floor) {    // in the air: dive down, then slide
      state.rise = -DIVE_SPEED;
      state.slideOnLanding = true;
    } else { state.slideLeft = SLIDE_TIME; heard("slide"); }
  }
}

// LANES. "lane" changes at once, but "x" (where he really is) glides there.
// Each frame he covers a share of the gap that is left: fast first, then gentle.
function updateLane(dt) {
  const goal = state.lane * LANE_WIDTH;
  state.x += (goal - state.x) * (1 - Math.exp(-dt * 12));
}

// JUMP. A jump is one push upwards. After that gravity takes a little off his
// upward speed every moment, until he slows, stops and falls back down.
function updateJump(dt) {
  if (state.powers.jetpack > 0) {        // flying: glide up to a fixed height and stay there
    state.height += (FLY_HEIGHT - state.height) * (1 - Math.exp(-dt * 3));
    Object.assign(state, { rise: 0, floor: 0, slideLeft: 0, jumpWanted: 0, slideOnLanding: false });
    return;
  }
  state.wasOnRoof = state.wasOnRoof && state.height > ROOF - 0.5;    // jumping on one roof is not a new roof
  state.floor = floorUnderHim();
  let standing = state.rise <= 0 && state.height <= state.floor;
  // Pressing jump slightly before landing still counts. It feels fairer.
  if (state.jumpWanted > 0 && standing) {
    // On a roof he uses the normal jump, or he would hit the flags.
    state.rise = state.powers.jump > 0 && state.floor === 0 ? SUPER_JUMP_SPEED : JUMP_SPEED;
    state.jumpWanted = 0;
    state.slideLeft = 0;
    standing = false;
    heard("jump");
  }
  state.jumpWanted = Math.max(0, state.jumpWanted - dt);
  if (standing) { state.height = state.floor; state.wasOnRoof = state.floor === ROOF; state.rise = 0; return; }

  state.height += state.rise * dt - 0.5 * GRAVITY * dt * dt;
  state.rise -= GRAVITY * dt;
  if (state.height <= state.floor && state.rise < 0) {     // landed
    heard(state.slideOnLanding ? "slide" : "land");
    state.height = state.floor;
    state.rise = 0;
    if (state.floor === ROOF && !state.wasOnRoof) count("roofs");
    if (state.slideOnLanding) state.slideLeft = SLIDE_TIME;
    state.slideOnLanding = false;
  }
}

// What would he land on right now? A train roof if he is above one, else the street.
function floorUnderHim() {
  const onRoof = state.obstacles.some((o) => o.kind === "train" && state.height > ROOF - 0.5
    && state.distance + BODY > o.at && state.distance - BODY < o.at + o.length
    && Math.abs(state.x - o.lane * LANE_WIDTH) < 1.2);
  return onRoof ? ROOF : 0;
}

// OBSTACLES. Each one is a small record, for example
//   { kind: "low", lane: -1, at: 120, length: 0.3 }
// which means: a low barrier, on the left track, 120 metres down the street.
//   low   = jump over it      high  = slide under it
//   train = change track      (moving: true means it comes towards you)
const chance = (p) => Math.random() < p;
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const shuffledLanes = () => [-1, 0, 1].sort(() => Math.random() - 0.5);

function addBarrier(lane, at) {
  const barrier = { kind: pick(["low", "high"]), lane, at, length: 0.3 };
  state.obstacles.push(barrier);
  return barrier;
}
function addTrain(lane, at, cars, moving) {
  state.obstacles.push({ kind: "train", lane, at, cars, length: cars * TRAIN_CAR, moving });
}

// COINS. Each one is { x, at, height }: across, along and up, in metres.
const COIN_GAP = 1.8;                    // metres between coins in a line
function addCoin(lane, at, height) {
  state.coins.push({ x: lane * LANE_WIDTH, at, height });
}
function coinLine(lane, from, to, height = 0.9) {
  for (let at = from; at <= to; at += COIN_GAP) addCoin(lane, at, height);
}
// Coins show the way past a barrier: a curve over a low one (the same curve
// as his jump at that speed) or a flat line under a high one.
function coinsPast(barrier) {
  const speed = speedAt(barrier.at), top = JUMP_SPEED ** 2 / (2 * GRAVITY);
  for (const t of [-0.24, -0.12, 0, 0.12, 0.24]) {
    const height = barrier.kind === "low" ? top - 0.5 * GRAVITY * t * t + 0.9 : 0.5;
    addCoin(barrier.lane, barrier.at + 0.15 + speed * t, height);
  }
}

// He picks up every coin his body touches. Sliding makes his body shorter.
function collectCoins() {
  const tall = state.slideLeft > 0 ? 0.9 : 1.8;
  state.coins = state.coins.filter((c) => {
    const touching = Math.abs(c.at - state.distance) < 0.7
      && Math.abs(c.x - state.x) < 0.85
      && c.height > state.height - 0.3 && c.height < state.height + tall + 0.3;
    if (touching) {
      state.coinCount += state.coinWorth;
      state.points += COIN_POINTS * state.coinWorth * multiplier();
      count("coins", state.coinWorth);
      heard("coin");
    }
    return !touching;
  });
}

// ABILITIES. Picking one up starts a countdown. While it is above zero, one
// rule of the game is different: see updateJump, crash and the magnet below.
function startPower(id) {
  state.powers[id] = state.powerLength[id] = abilitySeconds(id);
}
// The hoverboard is bought in the shop and used whenever you like.
function useBoard() {
  if (save.boosts.board < 1 || state.powers.board > 0 || state.powers.jetpack > 0) return;
  save.boosts.board -= 1;
  storeSave();
  state.powers.board = state.powerLength.board = BOARD_TIME;
}
// A long line of coins at flying height that changes track now and then.
function coinsInTheAir() {
  let lane = state.lane;
  const from = state.distance + 14, to = state.distance + state.speed * state.powers.jetpack - 4;
  for (let at = from, n = 1; at < to; at += COIN_GAP * 1.2, n++) {
    if (n % 9 === 0) { lane = lane === 0 ? pick([-1, 1]) : 0; at += 7; }
    addCoin(lane, at, FLY_HEIGHT + 0.9);
  }
}
function collectPickups() {
  state.pickups = state.pickups.filter((p) => {
    const touching = Math.abs(p.at - state.distance) < 0.9
      && Math.abs(p.lane * LANE_WIDTH - state.x) < 1 && state.height < 1.9;
    if (touching) {
      startPower(p.id);
      heard("ability");
      count("abilities");
      if (p.id === "jetpack") coinsInTheAir();
    }
    return !touching && p.at > state.distance - 3;
  });
}
function updatePowers(dt) {
  const flying = state.powers.jetpack > 0;
  for (const id in state.powers) state.powers[id] = Math.max(0, state.powers[id] - dt);
  state.safeTime = Math.max(0, state.safeTime - dt);
  if (flying && state.powers.jetpack === 0) state.safeTime = 2.5;      // time to land and look around
  if (state.powers.magnet <= 0) return;
  // The magnet: every nearby coin moves part of the way towards him, each step.
  for (const c of state.coins) {
    const ahead = c.at - state.distance;
    if (ahead < -1 || ahead > 16) continue;
    const pull = 1 - Math.exp(-dt * 8);
    c.x += (state.x - c.x) * pull;
    c.height += (state.height + 0.9 - c.height) * pull;
  }
}

// The street is made of short scenes, placed one after another. Every scene
// leaves a way through. "z" is where the scene starts; it returns its length.
const SCENES = {
  barriers(z) {                          // one, two or three barriers in a row
    const howMany = state.builtTo < 150 ? 1 : pick([1, 2, 2, 3]);
    const lanes = shuffledLanes();
    const barriers = lanes.slice(0, howMany).map((lane) => addBarrier(lane, z));
    if (chance(0.65)) coinsPast(pick(barriers));
    else if (howMany < 3) coinLine(lanes[2], z - 5, z + 6);
    return 0;
  },
  parkedTrains(z) {                      // one or two tracks blocked by standing trains
    const [free, first, second] = shuffledLanes();
    const cars = pick([1, 2]);
    addTrain(first, z, cars, false);
    if (chance(0.4)) coinLine(first, z + 2, z + cars * TRAIN_CAR - 2, ROOF + 0.9);   // needs a super jump
    if (chance(0.6)) addTrain(second, z, cars, false);
    const end = z + cars * TRAIN_CAR;
    if (chance(0.5)) coinsPast(addBarrier(free, z + cars * TRAIN_CAR * 0.6));
    else coinLine(free, z + 1, end - 1);
    return cars * TRAIN_CAR;
  },
  oncomingTrain(z) {                     // a train drives at you, so its own track stays empty
    const [trainLane, a, b] = shuffledLanes();
    const apart = Math.max(24, speedAt(z) * 1.2);          // always 1.2 seconds between barriers
    const front = z + 14 + apart * 2, cars = pick([2, 3]);
    addTrain(trainLane, front, cars, true);
    for (const row of [z + 8, z + 8 + apart, z + 8 + apart * 2]) {
      const barrier = addBarrier(chance(0.5) ? a : b, row);
      if (chance(0.6)) coinsPast(barrier);
      else coinLine(barrier.lane === a ? b : a, row - 4, row + 6);
    }
    return front - z + cars * TRAIN_CAR;
  },
};

// Keep about 170 metres of street ready ahead, and forget what is behind.
function tidyStreet() {
  while (state.builtTo < state.distance + 170) {
    const scene = state.builtTo < 90 ? "barriers"
      : pick(["barriers", "barriers", "parkedTrains", "parkedTrains", "oncomingTrain"]);
    state.builtTo += SCENES[scene](state.builtTo);
    // Leave time to react: the faster he runs there, the longer the gap.
    const gap = 6 + speedAt(state.builtTo) * 1.3 + Math.random() * 8;
    if (state.builtTo > state.nextPickup) {        // abilities lie in the free space between scenes
      state.pickups.push({ id: pick(Object.keys(ABILITIES)), lane: pick([-1, 0, 1]), at: state.builtTo + gap / 2 });
      state.nextPickup = state.builtTo + 170 + Math.random() * 130;
    }
    state.builtTo += gap;
  }
  state.obstacles = state.obstacles.filter((o) => !o.broken && o.at + o.length > state.distance - 8);
  state.coins = state.coins.filter((c) => c.at > state.distance - 1.5);
}

function moveTrains(dt) {
  for (const o of state.obstacles) {
    if (!o.moving || o.at - state.distance > 110) continue;
    o.at -= TRAIN_SPEED * dt;
    if (!o.horn && o.at - state.distance < 55) { o.horn = true; heard("horn"); }
  }
}

// COLLISION. He touches something only if all three are true at once:
// same place along the street, same place across it, and not high or low
// enough to clear it.
const BODY = 0.3;                        // from his middle to his edge, in metres
function checkHits(before) {
  if (state.powers.jetpack > 0) return;
  state.obstacles.forEach((o, i) => {
    const along = (distance, at) => distance + BODY > at && distance - BODY < at + o.length;
    if (!along(state.distance, o.at)) return;
    const halfWidth = o.kind === "train" ? 1.1 : 0.85;
    if (Math.abs(state.x - o.lane * LANE_WIDTH) > halfWidth + BODY) return;
    if (o.kind === "low" && state.height > 0.65) return;
    if (o.kind === "high" && state.slideLeft > 0 && state.height === 0) return;
    if (o.kind === "high" && state.height > 1.9) return;       // over the top with a super jump
    if (o.kind === "train" && state.height > ROOF - 0.5) return;
    if (o.broken) return;

    // Already beside this train a moment ago? Then he hit its side while
    // changing track: bounce back and lose speed. Otherwise it is a crash.
    if (o.kind === "train" && along(before.distance, before.obstacles[i])) {
      state.lane = state.lastLane;
      state.speed *= 0.6;
      const side = Math.sign(state.x - o.lane * LANE_WIDTH);
      state.x = o.lane * LANE_WIDTH + side * (halfWidth + BODY);
      stumble();
    } else crash(o);
  });
}

function crash(obstacle) {
  if (state.screen !== "running" && state.screen !== "paused") return;
  if (state.safeTime > 0 || state.powers.shield > 0 || state.powers.board > 0) {
    // The shield or the board takes the hit. The obstacle breaks and he runs on.
    if (obstacle) obstacle.broken = true;
    heard("shield");
    state.caught = false;
    state.chase = 0;
    if (state.safeTime <= 0) {
      if (state.powers.board > 0) state.powers.board = 0; else state.powers.shield = 0;
      state.safeTime = 1.2;
    }
    return;
  }
  state.speed = 0;
  state.slideLeft = 0;
  state.jumpWanted = 0;
  state.rise = Math.min(0, state.rise);
  heard("crash");
  count("runs");
  goTo("crashed");
  showResult();
}

// ---------- 3. Draw ----------
// Nothing here changes the game. It only shows the current state.
function draw() {
  scene3d.show(state);
  state.frame += 1;
}

// ---------- The loop ----------
let smoothTime = 1 / 60;             // average time between pictures
let targetFps = 60;
let changingPlace = false;
let settingsFrom = "menu";              // settings open from the start screen or from pause
let lastTime = null;

function runOneFrame(dt) {
  const controls = readInput();
  update(dt, controls);
  draw();
  showNumbers(dt, controls);
  vibrateFor(noises);
  sound.play(state.screen === "running");
}

function loop(now) {
  requestAnimationFrame(loop);          // ask the browser to call us again
  if (lastTime === null) lastTime = now;
  const frozen = state.screen === "paused" || (state.screen === "settings" && settingsFrom === "paused");
  if (frozen || changingPlace) { lastTime = now; return; }

  const dt = (now - lastTime) / 1000;   // milliseconds to seconds
  // Too early for the next frame? Wait. (At 60 we draw every time.)
  if (targetFps < 60 && dt < 1 / targetFps) return;
  lastTime = now;
  if (targetFps === 60) scene3d.noteFrameTime(dt);

  // After switching tabs dt could be huge, so limit it to half a second.
  runOneFrame(Math.min(dt, 0.5));
}

// ---------- Buttons and keys ----------
function showNumbers(dt, controls) {
  byId("score").textContent = score().toLocaleString("en-IN");
  byId("coins").textContent = state.coinCount;
  const boards = save.boosts.board;
  byId("board").hidden = boards < 1 || state.powers.board > 0 || state.powers.jetpack > 0;
  byId("board").textContent = `Hoverboard (${boards})`;
  byId("times").textContent = `×${multiplier()}`;
  showMessages();
  for (const id in state.powers) {                  // the shrinking bars
    const bar = byId(`power-${id}`), left = state.powers[id];
    bar.hidden = left <= 0;
    bar.style.setProperty("--left", left / state.powerLength[id]);
  }
  byId("outInput").textContent = controls.moves.join(", ") || "nothing";
  const next = Math.min(...state.obstacles.map((o) => o.at - state.distance).filter((gap) => gap > 0));
  byId("outUpdate").textContent = next < Infinity ? `next obstacle in ${next.toFixed(0)} m` : "waiting";
  if (dt > 0) smoothTime += (dt - smoothTime) * 0.05;
  byId("outDraw").textContent = `frame ${state.frame}, ${Math.round(1 / smoothTime)} each second`;
}

// Move the coins of this run into the purse. "banked" remembers how many are
// already there, so no coin is ever counted twice.
function bankCoins() {
  const fresh = state.coinCount - state.banked;
  if (fresh > 0) {
    save.coins += fresh;
    state.banked = state.coinCount;
  }
  storeSave();
  byId("wallet").textContent = save.coins.toLocaleString("en-IN");
}

function goTo(screenName) {
  state.screen = screenName;
  document.body.dataset.screen = screenName;
  input.moves = [];
  if (screenName !== "running") bankCoins();
  byId("goalsDot").hidden = !rewardWaiting();
  byId("pause").textContent = screenName === "paused" ? "Resume" : "Pause";
  if (screenName === "paused") byId("smooth").textContent = `Drawing ${Math.round(1 / smoothTime)} pictures each second`;
}

// Missions and achievements, one message at a time.
let messageUntil = 0;
function showMessages() {
  const now = performance.now(), toast = byId("toast");
  if (now < messageUntil) return;
  toast.hidden = messages.length === 0;
  if (toast.hidden) return;
  toast.textContent = messages.shift();
  messageUntil = now + 2800;
}

// The best score is saved in the browser, so it is still there tomorrow.
function showResult() {
  const points = score();
  let best = 0;
  try { best = Number(localStorage.getItem("best-score")) || 0; } catch { /* private window */ }
  byId("overTitle").textContent = state.caught ? "Caught!" : "Crashed!";
  byId("result").textContent = points.toLocaleString("en-IN");
  byId("detail").textContent = `${Math.floor(state.distance)} m and ${state.coinCount} ${state.coinCount === 1 ? "coin" : "coins"}`;
  byId("best").textContent = points > best ? "New best score!" : `Best score: ${best.toLocaleString("en-IN")}`;
  const chances = save.boosts.secondChance;
  byId("chance").hidden = state.chanceUsed || chances < 1;
  byId("chance").textContent = `Use second chance (${chances})`;
  try { localStorage.setItem("best-score", String(Math.max(best, points))); } catch { /* private window */ }
}

function startRun() {
  if (changingPlace) return;
  Object.assign(state, atStart());
  checkNewDay();
  // Boosts bought in the shop are used up here.
  if (save.boosts.startShield > 0) { save.boosts.startShield -= 1; startPower("shield"); }
  if (save.boosts.doubleCoins > 0) { save.boosts.doubleCoins -= 1; state.coinWorth = 2; }
  storeSave();
  goTo("running");
}

// Second chance: clear the street around him and let him run on, once per run.
function useSecondChance() {
  if (state.screen !== "crashed" || state.chanceUsed || save.boosts.secondChance < 1) return;
  save.boosts.secondChance -= 1;
  storeSave();
  state.chanceUsed = true;
  state.obstacles = state.obstacles.filter((o) => o.at > state.distance + 30);
  Object.assign(state, { crashTime: 0, height: 0, rise: 0, safeTime: 2, chase: 0, caught: false });
  goTo("running");
}

// Build the chosen street. Only one is ever kept, so the first visit takes a moment.
async function choosePlace(id, onPiece) {
  if (changingPlace) return;
  changingPlace = true;
  byId("placeName").textContent = "Loading";
  for (const name of ["run", "placeBack", "placeNext"]) byId(name).disabled = true;
  await new Promise((done) => setTimeout(done, 30));
  try {
    await scene3d.setPlace(id, onPiece);
    save.place = id;
    storeSave();
    sound.setPlace(id);
  } finally {
    changingPlace = false;
    byId("placeName").textContent = PLACE_NAMES[save.place];
    for (const name of ["run", "placeBack", "placeNext"]) byId(name).disabled = false;
  }
}
function nextPlace(steps) {
  const ids = Object.keys(PLACE_NAMES);
  return choosePlace(ids[(ids.indexOf(save.place) + steps + ids.length) % ids.length]);
}
function showSound() {
  sound.set(save.sound);
  for (const id of ["sound", "soundPaused"]) {
    byId(id).textContent = save.sound ? "Sound on" : "Sound off";
    byId(id).setAttribute("aria-pressed", String(save.sound));
  }
}
function toggleSound() {
  save.sound = !save.sound;
  storeSave();
  showSound();
}

function openSettings() {
  if (state.screen === "running") return;
  settingsFrom = state.screen === "paused" ? "paused" : "menu";
  goTo("settings");
  drawSettings();
  byId("settingsClose").focus({ preventScroll: true });
}
function closeSettings() {
  goTo(settingsFrom);
  scene3d.show(state);
}

function openGoals() {
  goTo("goals");
  drawGoals();
  byId("goalsClose").focus({ preventScroll: true });
}
function openShop() {
  goTo("shop");
  drawShop(() => scene3d.dress(OUTFITS[save.wearing]));
  byId("shopClose").focus({ preventScroll: true });
}

function connectControls() {
  // Fingers and mouse: a swipe is a move.
  const SWIPE = 28;                      // pixels before we call it a swipe
  let touch = null, lastTap = -1000;
  const letGo = () => { touch = null; };
  view.addEventListener("pointerdown", (event) => {
    if (state.screen !== "running" || event.target.closest("button, #lesson")) return;
    touch = { id: event.pointerId, x: event.clientX, y: event.clientY };
  });
  window.addEventListener("pointermove", (event) => {
    if (!touch || event.pointerId !== touch.id) return;
    const across = event.clientX - touch.x, down = event.clientY - touch.y;
    if (Math.max(Math.abs(across), Math.abs(down)) < SWIPE) return;
    if (Math.abs(across) > Math.abs(down)) input.moves.push(across < 0 ? "left" : "right");
    else input.moves.push(down < 0 ? "jump" : "slide");
    letGo();                             // one move per swipe
  });
  for (const name of ["pointerup", "pointercancel"]) window.addEventListener(name, (event) => {
    if (touch?.id !== event.pointerId) return;
    letGo();                             // a tap without a swipe: two quick ones bring the hoverboard
    if (name === "pointerup" && event.timeStamp - lastTap < 320) { input.moves.push("board"); lastTap = -1000; } else lastTap = event.timeStamp;
  });
  window.addEventListener("blur", letGo);

  const KEYS = {
    ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right",
    ArrowUp: "jump", KeyW: "jump", Space: "jump", ArrowDown: "slide", KeyS: "slide", KeyH: "board",
  };
  window.addEventListener("keydown", (event) => {
    const onButton = event.target.tagName === "BUTTON";
    if (state.screen === "menu") {
      if (event.code === "ArrowLeft") nextPlace(-1);
      if (event.code === "ArrowRight") nextPlace(1);
      if ((event.code === "Enter" || event.code === "Space") && !onButton) { event.preventDefault(); if (!event.repeat) startRun(); }
      return;
    }
    if (state.screen === "settings") {
      if (event.code === "Escape") closeSettings();
      return;
    }
    if (state.screen === "shop" || state.screen === "goals") {
      if (event.code === "Escape") goTo("menu");
      return;
    }
    if (state.screen === "crashed") {
      if (byId("shareBox").open) return;
      if ((event.code === "Enter" || event.code === "Space") && !onButton && !event.repeat && state.crashTime > 0.6) { event.preventDefault(); startRun(); }
      return;
    }
    const move = KEYS[event.code];
    if (move && state.screen === "running" && !(event.code === "Space" && onButton)) {
      event.preventDefault();
      if (!event.repeat) input.moves.push(move);
    }
    if ((event.code === "Escape" || event.code === "KeyP") && !event.repeat) goTo(state.screen === "paused" ? "running" : "paused");
  });
  document.addEventListener("visibilitychange", () => { if (document.hidden && state.screen === "running") goTo("paused"); sound.set(save.sound && !document.hidden); });

  const click = (id, action) => byId(id).addEventListener("click", (event) => { action(); event.currentTarget.blur(); });
  click("run", startRun);
  click("pause", () => goTo(state.screen === "paused" ? "running" : "paused"));
  click("resume", () => goTo("running"));
  click("leave", () => goTo("menu"));
  click("again", startRun);
  click("board", () => input.moves.push("board"));
  click("chance", useSecondChance);
  click("shop", openShop);
  click("shopAfter", openShop);
  click("shopClose", () => goTo("menu"));
  click("placeBack", () => nextPlace(-1));
  click("placeNext", () => nextPlace(1));
  click("sound", toggleSound);
  click("soundPaused", toggleSound);
  click("settings", openSettings);
  click("settingsPaused", openSettings);
  click("settingsClose", closeSettings);
  click("share", openShare);
  click("shareSend", sendPicture);
  click("shareSave", savePicture);
  click("shareClose", () => byId("shareBox").close());
  for (const name of ["pointerup", "keydown"]) window.addEventListener(name, () => sound.wake());
  click("goals", openGoals);
  click("goalsClose", () => goTo("menu"));
  click("home", () => goTo("menu"));
  click("how", () => {
    const open = byId("lesson").hidden;
    byId("lesson").hidden = !open;
    byId("how").setAttribute("aria-expanded", String(open));
  });
  click("step", () => { goTo("paused"); runOneFrame(1 / targetFps); });
  for (const button of document.querySelectorAll("[data-fps]")) {
    button.addEventListener("click", () => {
      targetFps = Number(button.dataset.fps);
      for (const other of document.querySelectorAll("[data-fps]")) other.setAttribute("aria-pressed", String(other === button));
      if (state.screen === "paused") goTo("running");
      button.blur();
    });
  }
  new ResizeObserver(() => { scene3d.resize(); scene3d.show(state); }).observe(view);
}

// ---------- Start ----------
async function start() {
  // The bar moves with the files that arrive, then with the street pieces.
  const progress = (share) => byId("loading").style.setProperty("--done", share);
  progress(0.15);                                      // the scripts are here
  THREE.DefaultLoadingManager.onProgress = (file, done, total) => progress(0.15 + 0.4 * Math.min(1, done / Math.max(total, 14)));
  await new Promise((done) => setTimeout(done, 0));
  try {
    scene3d = await createScene(view, loadSkyLight());
  } catch (error) {
    byId("loading").textContent = "This browser could not start 3D graphics. Try the latest Chrome, Edge or Safari.";
    console.error(error);
    return;
  }
  loadSave();
  scene3d.dress(OUTFITS[save.wearing]);
  let pieces = 0;
  await choosePlace(save.place, () => progress(0.55 + 0.08 * ++pieces));
  await scene3d.prepare();
  progress(0.95);
  showSound();
  applySettings();
  prepareInstall();
  connectControls();
  goTo("menu");
  runOneFrame(0);
  byId("loading").remove();
  requestAnimationFrame(loop);
}
start();
