// SETTINGS: graphics, sound, vibration, full screen and installing the game.
// The choices live in save.settings (see shop.js), so they are kept.
const GRAPHICS = {
  auto: { name: "Auto", about: "Finds the best picture this device can draw smoothly" },
  high: { name: "High", about: "Everything on" },
  medium: { name: "Medium", about: "Slightly softer picture, less detail far away" },
  low: { name: "Low", about: "Softest picture, no shadows or glow, for the smoothest run" },
};

// ---------- Vibration ----------
// Milliseconds on, off, on. iPhones do not let web pages vibrate.
const BUZZES = { crash: [70, 40, 130], shield: [60], bump: [45], ability: [25] };
const canVibrate = () => "vibrate" in navigator && matchMedia("(pointer: coarse)").matches;
function vibrateFor(names) {
  if (!save.settings.vibrate || !canVibrate()) return;
  const name = Object.keys(BUZZES).find((id) => names.includes(id));   // the strongest one wins
  if (name) navigator.vibrate(BUZZES[name]);
}

// ---------- Installing ----------
// "Installed" means an icon on the home screen, no browser bars, and playing
// without internet. sw.js does the offline part. Browsers allow it only on a
// real https address, so inside a preview this whole part stays quiet.
let installOffer = null;
const onOwnSite = () => window.top === window && window.isSecureContext && location.protocol.startsWith("http") && !window.claude;
const isInstalled = () => matchMedia("(display-mode: fullscreen), (display-mode: standalone)").matches || navigator.standalone === true;
const isApple = () => /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
function prepareInstall() {
  window.addEventListener("beforeinstallprompt", (event) => { event.preventDefault(); installOffer = event; });
  window.addEventListener("appinstalled", () => { installOffer = null; });
  if (onOwnSite() && "serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch((error) => console.warn("No offline play:", error.message));
}

// ---------- The settings screen ----------
function applySettings() {
  scene3d.setGraphics(save.settings.graphics);
  sound.setVolumes(save.settings.music, save.settings.effects);
}
function drawSettings() {
  const make = (tag, className, text = "") => Object.assign(document.createElement(tag), { className, textContent: text });
  const settings = save.settings, parts = [];
  const keep = () => { applySettings(); storeSave(); };

  parts.push(make("h3", "", "Graphics"));
  const about = make("p", "about", GRAPHICS[settings.graphics].about), levels = make("div", "choices");
  levels.setAttribute("role", "group");
  levels.setAttribute("aria-label", "Graphics quality");
  for (const [id, level] of Object.entries(GRAPHICS)) {
    const button = make("button", "", level.name);
    button.id = `graphics-${id}`;
    button.setAttribute("aria-pressed", String(settings.graphics === id));
    button.addEventListener("click", () => {
      settings.graphics = id;
      keep();
      for (const other of levels.children) other.setAttribute("aria-pressed", String(other === button));
      about.textContent = level.about;
    });
    levels.append(button);
  }
  parts.push(levels, about);

  parts.push(make("h3", "", "Volume"));
  for (const [id, name] of [["music", "Music"], ["effects", "Effects"]]) {
    const label = make("label", "slider", name), number = make("output", "", String(settings[id]));
    const slider = Object.assign(make("input", ""), { type: "range", min: 0, max: 100, step: 5, id: `volume-${id}` });
    slider.value = settings[id];
    slider.addEventListener("input", () => { settings[id] = Number(slider.value); number.textContent = slider.value; applySettings(); });
    slider.addEventListener("change", () => { storeSave(); if (id === "effects") sound.preview(); });
    label.append(slider, number);
    parts.push(label);
  }
  if (!save.sound) parts.push(make("p", "about", "Sound is off. Turn it on with the sound button."));

  const device = [];
  const toggle = (id, name, on, change) => {
    const button = make("button", "", name);
    button.id = id;
    button.setAttribute("aria-pressed", String(on));
    button.addEventListener("click", () => change(button));
    device.push(button);
  };
  if (canVibrate()) toggle("vibrate", settings.vibrate ? "Vibration on" : "Vibration off", settings.vibrate, (button) => {
    settings.vibrate = !settings.vibrate;
    storeSave();
    button.textContent = settings.vibrate ? "Vibration on" : "Vibration off";
    button.setAttribute("aria-pressed", String(settings.vibrate));
    vibrateFor(["bump"]);
  });
  if (document.fullscreenEnabled && !isInstalled()) toggle("fullscreen", document.fullscreenElement ? "Leave full screen" : "Full screen", Boolean(document.fullscreenElement), async () => {
    try { await (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()); } catch { /* the browser said no */ }
    drawSettings();
  });
  if (installOffer) toggle("install", "Install the game", false, async () => {
    const offer = installOffer;
    installOffer = null;                         // a browser lets us ask only once
    offer.prompt();
    await offer.userChoice;
    drawSettings();
  });
  if (device.length) {
    const row = make("div", "choices two");
    row.append(...device);
    parts.push(make("h3", "", "This device"), row);
  }
  if (onOwnSite() && isApple() && !isInstalled()) parts.push(make("p", "about", "To install on iPhone or iPad, open this page in Safari, tap Share, then Add to Home Screen."));
  byId("settingsList").replaceChildren(...parts);
}
