// SHOP: what coins can buy, and the saved purse.
//
// Everything the player keeps between runs lives in one object, "save". It is
// stored in the browser as text (localStorage), so it is still there tomorrow,
// but only on this device and in this browser.
const SAVE_KEY = "runner-save";

const ABILITIES = {
  jump: { name: "Super jump", about: "Jump high enough to run on train roofs", start: 8, perLevel: 2 },
  magnet: { name: "Coin magnet", about: "Pulls in coins from all three tracks", start: 8, perLevel: 2 },
  shield: { name: "Shield", about: "Saves you from one crash", start: 12, perLevel: 4 },
  jetpack: { name: "Jetpack", about: "Fly above everything and collect coins", start: 6, perLevel: 1 },
};
const LEVEL_COSTS = [50, 120, 250, 500, 900];    // price of level 1, 2, 3, 4, 5
const BOOSTS = {
  board: { name: "Hoverboard", about: "Double tap or press H while running. It takes one crash for you", cost: 60 },
  secondChance: { name: "Second chance", about: "Carry on once after a crash", cost: 120 },
  startShield: { name: "Starting shield", about: "Begin your next run with a shield", cost: 40 },
  doubleCoins: { name: "Double coins", about: "Each coin counts as two in your next run", cost: 80 },
};
// Colours are multiplied with the photographed cloth, so white means "as it is".
const OUTFITS = {
  teal: { name: "Teal tee", cost: 0, shirt: 0x2f6a6e, jeans: 0xffffff, shoes: 0xffffff },
  maroon: { name: "Maroon tee", cost: 150, shirt: 0x8c1f2b, jeans: 0xffffff, shoes: 0xffffff },
  white: { name: "White tee, dark jeans", cost: 250, shirt: 0xf4f1ea, jeans: 0x59606e, shoes: 0xffffff },
  marigold: { name: "Marigold tee", cost: 400, shirt: 0xf09a12, jeans: 0xaab4c4, shoes: 0xffffff },
  black: { name: "All black", cost: 700, shirt: 0x1b1b1f, jeans: 0x2e3036, shoes: 0x3a3a3f },
};

const save = {
  coins: 0,
  levels: { jump: 0, magnet: 0, shield: 0, jetpack: 0 },
  boosts: { board: 0, secondChance: 0, startShield: 0, doubleCoins: 0 },
  owned: ["teal"],
  wearing: "teal",
  place: "bazaar",
  sound: true,
  settings: { graphics: "auto", music: 70, effects: 80, vibrate: true },
};

// Read the saved text back. Anything missing or strange keeps its starting value.
function loadSave() {
  let old = null;
  try { old = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch { /* private window */ }
  if (!old) return;
  const whole = (v, most = 1e9) => (Number.isFinite(v) ? Math.min(most, Math.max(0, Math.floor(v))) : 0);
  save.coins = whole(old.coins);
  for (const id in save.levels) save.levels[id] = whole(old.levels?.[id], LEVEL_COSTS.length);
  for (const id in save.boosts) save.boosts[id] = whole(old.boosts?.[id]);
  if (Array.isArray(old.owned)) save.owned = ["teal", ...old.owned.filter((id) => id !== "teal" && OUTFITS[id])];
  if (save.owned.includes(old.wearing)) save.wearing = old.wearing;
  if (PLACE_NAMES[old.place]) save.place = old.place;
  save.sound = old.sound !== false;
  const chosen = old.settings || {};
  if (["auto", "high", "medium", "low"].includes(chosen.graphics)) save.settings.graphics = chosen.graphics;
  for (const id of ["music", "effects"]) if (Number.isFinite(chosen[id])) save.settings[id] = whole(chosen[id], 100);
  save.settings.vibrate = chosen.vibrate !== false;
  loadGoals(old);
}
function storeSave() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* private window */ }
}

const abilitySeconds = (id) => ABILITIES[id].start + ABILITIES[id].perLevel * save.levels[id];

// Every purchase goes through here: check the price, take the coins, hand over.
function buy(cost, handOver) {
  if (save.coins < cost) return false;
  save.coins -= cost;
  handOver();
  storeSave();
  return true;
}

// ---------- The shop screen ----------
// "onChange" runs after a purchase, so the game can dress the runner.
function drawShop(onChange) {
  const list = document.getElementById("shopList");
  const price = (n) => n.toLocaleString("en-IN");
  const make = (tag, className, text = "") => Object.assign(document.createElement(tag), { className, textContent: text });

  function row(id, name, about, button, extra) {
    const item = make("li", "item"), words = make("div", "words");
    words.append(make("b", "", name), make("span", "", about));
    if (extra) words.append(extra);
    item.append(words, button);
    button.id = `buy-${id}`;
    return item;
  }
  function buyButton(name, cost, handOver) {
    const short = cost - save.coins, button = make("button", short > 0 ? "buy short" : "buy");
    button.append(make("i", "coin"), price(cost));
    button.disabled = short > 0;
    button.setAttribute("aria-label", short > 0 ? `${name}, ${price(cost)} coins. You need ${price(short)} more` : `Buy ${name} for ${price(cost)} coins`);
    button.addEventListener("click", () => { if (buy(cost, handOver)) refresh(button.id); });
    return button;
  }
  function refresh(focusId) {
    drawShop(onChange);
    document.getElementById(focusId)?.focus({ preventScroll: true });
    onChange();
  }

  const parts = [make("h3", "", "Longer abilities")];
  const group = () => { const ul = make("ul", "items"); parts.push(ul); return ul; };
  let ul = group();
  for (const [id, a] of Object.entries(ABILITIES)) {
    const level = save.levels[id], pips = make("em", "pips");
    for (let i = 0; i < LEVEL_COSTS.length; i++) pips.append(make("i", i < level ? "on" : ""));
    pips.setAttribute("aria-label", `Level ${level} of ${LEVEL_COSTS.length}`);
    pips.setAttribute("role", "img");
    const full = level === LEVEL_COSTS.length;
    const button = full ? Object.assign(make("button", "buy", "Full"), { disabled: true }) : buyButton(`longer ${a.name}`, LEVEL_COSTS[level], () => { save.levels[id] += 1; });
    ul.append(row(id, a.name, full ? `Lasts ${abilitySeconds(id)} seconds` : `Lasts ${abilitySeconds(id)} seconds, next ${abilitySeconds(id) + a.perLevel}`, button, pips));
  }
  parts.push(make("h3", "", "One-time boosts"));
  ul = group();
  for (const [id, b] of Object.entries(BOOSTS)) {
    const have = save.boosts[id];
    ul.append(row(id, b.name + (have ? ` (you have ${have})` : ""), b.about, buyButton(b.name, b.cost, () => { save.boosts[id] += 1; })));
  }
  parts.push(make("h3", "", "Outfits"));
  ul = group();
  for (const [id, o] of Object.entries(OUTFITS)) {
    let button;
    if (save.owned.includes(id)) {
      const on = save.wearing === id;
      button = make("button", on ? "buy worn" : "buy", on ? "Wearing" : "Wear");
      button.setAttribute("aria-pressed", String(on));
      button.addEventListener("click", () => { save.wearing = id; storeSave(); refresh(button.id); });
    } else button = buyButton(o.name, o.cost, () => { save.owned.push(id); save.wearing = id; });
    const swatch = make("em", "swatch");
    for (const c of [o.shirt, o.jeans === 0xffffff ? 0x4f74a3 : o.jeans]) { const i = make("i", ""); i.style.background = `#${c.toString(16).padStart(6, "0")}`; swatch.append(i); }
    ul.append(row(id, o.name, save.owned.includes(id) ? "Yours" : "Same runner, new clothes", button, swatch));
  }
  list.replaceChildren(...parts);
  document.getElementById("purse").textContent = price(save.coins);
}
