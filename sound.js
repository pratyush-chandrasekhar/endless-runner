// SOUND: every sound is made by the browser itself (Web Audio), so there are
// no sound files to download. The rules only write down what happened, for
// example heard("coin"). This file turns that into sound.
const noises = [];
const heard = (name) => { if (noises.length < 12) noises.push(name); };

const sound = (() => {
  let audio = null, out = null, music = null, effects = null, hiss = null;
  let volumes = { music: 0.7, effects: 0.8 };
  let nextNote = 0, step = 0, coinRow = 0, lastCoin = 0, on = true;

  // One note: "from" and "to" are pitches in hertz.
  function note(from, to, length, volume, type = "sine", at = audio.currentTime, target = effects) {
    const wave = audio.createOscillator(), level = audio.createGain();
    wave.type = type;
    wave.frequency.setValueAtTime(from, at);
    wave.frequency.exponentialRampToValueAtTime(to, at + length);
    level.gain.setValueAtTime(0.0001, at);
    level.gain.exponentialRampToValueAtTime(volume, at + 0.008);
    level.gain.exponentialRampToValueAtTime(0.0001, at + length);
    wave.connect(level).connect(target);
    wave.start(at);
    wave.stop(at + length + 0.02);
  }
  // A burst of hiss, filtered: whooshes, shakers and crashes
  function rush(from, to, length, volume, at = audio.currentTime, target = effects) {
    const source = audio.createBufferSource(), filter = audio.createBiquadFilter(), level = audio.createGain();
    source.buffer = hiss;
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(from, at);
    filter.frequency.exponentialRampToValueAtTime(to, at + length);
    level.gain.setValueAtTime(volume, at);
    level.gain.exponentialRampToValueAtTime(0.0001, at + length);
    source.connect(filter).connect(level).connect(target);
    source.start(at, Math.random() * 0.5, length + 0.02);
  }

  function mix() {
    music.gain.value = volumes.music * 0.8;
    effects.gain.value = volumes.effects * 1.25;
  }

  const EFFECTS = {
    coin() {                                     // coins in a row climb in pitch
      const now = audio.currentTime;
      coinRow = now - lastCoin < 0.5 ? Math.min(coinRow + 1, 12) : 0;
      lastCoin = now;
      const pitch = 880 * 2 ** (coinRow / 24);
      note(pitch, pitch, 0.07, 0.12, "triangle");
      note(pitch * 1.5, pitch * 1.5, 0.16, 0.12, "triangle", now + 0.05);
    },
    jump() { rush(500, 1800, 0.22, 0.25); note(260, 520, 0.16, 0.08); },
    slide() { rush(1400, 350, 0.42, 0.3); },
    land() { note(130, 60, 0.09, 0.22); },
    bump() { note(170, 60, 0.18, 0.4, "square"); rush(900, 200, 0.16, 0.3); },
    crash() { note(190, 38, 0.5, 0.6, "sawtooth"); rush(2400, 120, 0.6, 0.7); },
    shield() { note(1200, 300, 0.35, 0.2, "triangle"); rush(3500, 800, 0.35, 0.35); },
    ability() { [523, 659, 784, 1047].forEach((p, i) => note(p, p, 0.16, 0.14, "triangle", audio.currentTime + i * 0.06)); },
    reward() { [784, 988, 1175, 1568].forEach((p, i) => note(p, p, 0.22, 0.12, "triangle", audio.currentTime + i * 0.09)); },
    horn() { for (const p of [311, 370, 466]) note(p, p * 0.98, 0.7, 0.07, "sawtooth"); },
  };

  // Music: a drum pattern and a tune picked note by note from a scale, so it
  // never repeats exactly. Each place has its own scale and speed.
  const TUNES = {
    bazaar: { beat: 0.27, root: 196, scale: [0, 1, 4, 5, 7, 8, 11, 12], voice: "sawtooth" },
    tokyo: { beat: 0.23, root: 220, scale: [0, 2, 3, 7, 8, 12, 14, 15], voice: "square" },
    beach: { beat: 0.29, root: 262, scale: [0, 2, 4, 7, 9, 12, 14, 16], voice: "triangle" },
    market: { beat: 0.25, root: 175, scale: [0, 2, 3, 5, 7, 9, 10, 12], voice: "triangle" },
  };
  let place = "bazaar", degree = 3;
  function playMusic(running) {
    const tune = TUNES[place];
    if (nextNote < audio.currentTime) nextNote = audio.currentTime + 0.05;
    while (nextNote < audio.currentTime + 0.25) {          // always a little ahead
      const at = nextNote, s = step % 16;
      if (running) {
        if ([0, 6, 10].includes(s)) note(130, 48, 0.2, 0.42, "sine", at, music);
        if ([4, 12].includes(s)) { note(330, 190, 0.09, 0.16, "sine", at, music); rush(1900, 1300, 0.08, 0.14, at, music); }
        if (s % 2) rush(7000, 6000, 0.035, 0.09, at, music);
      }
      if (s % 8 === 0) note(tune.root / 2, tune.root / 2, tune.beat * 6, 0.12, "triangle", at, music);
      if (s % 2 === 0 && Math.random() < (running ? 0.72 : 0.45)) {
        degree = Math.max(0, Math.min(7, degree + Math.floor(Math.random() * 5) - 2));
        const pitch = tune.root * 2 ** (tune.scale[degree] / 12);
        note(pitch, pitch, tune.beat * 2.2, tune.voice === "triangle" ? 0.13 : 0.045, tune.voice, at, music);
      }
      nextNote += tune.beat / (running ? 1.15 : 0.8);
      step += 1;
    }
  }

  return {
    // Browsers only allow sound after a tap or key press, so this runs then.
    wake() {
      if (!audio) {
        const Audio = window.AudioContext || window.webkitAudioContext;
        if (!Audio) return;
        audio = new Audio();
        out = audio.createDynamicsCompressor();
        out.connect(audio.destination);
        const soften = audio.createBiquadFilter();
        soften.type = "lowpass";
        soften.frequency.value = 2600;
        music = audio.createGain();
        music.connect(soften).connect(out);
        effects = audio.createGain();
        effects.connect(out);
        mix();
        hiss = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
        const data = hiss.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      }
      if (audio.state === "suspended" && on) audio.resume().catch(() => {});
    },
    set(isOn) {
      on = isOn;
      if (audio) (on ? audio.resume() : audio.suspend()).catch(() => {});
    },
    setPlace(id) { place = id; },
    // Two volume knobs, 0 to 100. Music and effects pass through their own.
    setVolumes(musicLevel, effectsLevel) {
      volumes = { music: musicLevel / 100, effects: effectsLevel / 100 };
      if (audio) mix();
    },
    preview() { if (audio && on && audio.state === "running") EFFECTS.coin(); },
    // Called once per picture with everything that was heard since the last one
    play(running) {
      const names = noises.splice(0);
      if (!audio || !on || audio.state !== "running") return;
      for (const name of new Set(names)) EFFECTS[name]();
      playMusic(running);
    },
  };
})();
