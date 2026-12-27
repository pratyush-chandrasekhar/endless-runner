// WEATHER: day, evening, night and rain. Each place has its own order.
// Nothing in the street is rebuilt. We only change the colour and strength of
// the lights, the haze and the sky, and add falling rain.
const WEATHER = {
  evening: { sun: 0xffd09a, sunPower: 4.6, sky: 0xbfdcff, ground: 0xc98f62, fill: 0.55, reflect: 0.75, haze: 0xf3bd92, backdrop: 0xffffff, near: 28, far: 120, windows: 0, wet: 1, rain: 0, lamp: 0 },
  night: { sun: 0x8fb0ff, sunPower: 1.25, sky: 0x5673c9, ground: 0x4b3550, fill: 0.95, reflect: 0.2, haze: 0x1d2450, backdrop: 0x36427c, near: 24, far: 110, windows: 1.5, wet: 0.8, rain: 0, lamp: 9 },
  day: { sun: 0xfff1d6, sunPower: 5, sky: 0xbfe6ff, ground: 0xd8c49a, fill: 1.1, reflect: 0.6, haze: 0xcfeaf2, backdrop: 0xffffff, near: 34, far: 135, windows: 0, wet: 1, rain: 0, lamp: 0 },
  nightRain: { sun: 0x9fb2ff, sunPower: 0.9, sky: 0x6f80c8, ground: 0x51425a, fill: 1.15, reflect: 0.28, haze: 0x2a2f55, backdrop: 0x4a5080, near: 14, far: 85, windows: 1.25, wet: 0.28, rain: 1, lamp: 9 },
  rain: { sun: 0xd4dde6, sunPower: 1.5, sky: 0xc3d2dd, ground: 0x77706a, fill: 1.35, reflect: 0.5, haze: 0x9aa7b0, backdrop: 0xa3b0ba, near: 14, far: 85, windows: 0.55, wet: 0.35, rain: 1, lamp: 3 },
};
const WEATHER_METRES = 700;              // how long each one lasts
const WEATHER_CHANGE = 130;              // metres it takes to turn into the next

// Which weather is it at this distance, and how far into the change are we?
function weatherAt(metres, order) {
  const part = Math.floor(metres / WEATHER_METRES), into = metres - part * WEATHER_METRES;
  const mix = Math.max(0, (into - (WEATHER_METRES - WEATHER_CHANGE)) / WEATHER_CHANGE);
  const name = (n) => order[n % order.length];
  return { from: name(part), to: name(part + 1), mix: mix * mix * (3 - 2 * mix) };
}

function createWeather({ scene, sun, sky, backdrop, lamp, roads }) {
  // Rain: short lines. The graphics chip moves them, so they cost almost nothing.
  const DROPS = 1100, at = new Float32Array(DROPS * 6), end = new Float32Array(DROPS * 2);
  for (let i = 0; i < DROPS; i++) {
    const p = [(Math.random() - 0.5) * 22, Math.random() * 14, 5 - Math.random() * 34];
    at.set([...p, ...p], i * 6);
    end.set([0, 1], i * 2);
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute("position", new THREE.BufferAttribute(at, 3));
  shape.setAttribute("end", new THREE.BufferAttribute(end, 1));
  const rain = new THREE.LineSegments(shape, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { time: { value: 0 }, amount: { value: 0 }, run: { value: 0 } },
    vertexShader: `uniform float time, run; attribute float end;
      void main() {
        vec3 p = position;
        p.y = mod(p.y - time * 19.0, 14.0) + end * 0.6;
        p.z = mod(p.z + run + 29.0, 34.0) - 29.0 - end * 0.22;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: "uniform float amount; void main() { gl_FragColor = vec4(0.82, 0.9, 1.0, 0.42 * amount); }",
  }));
  rain.frustumCulled = false;
  rain.visible = false;
  scene.add(rain);

  const first = new THREE.Color(), second = new THREE.Color();
  return function setWeather(place, metres, clock) {
    const { from, to, mix } = weatherAt(metres, place.order);
    const a = { ...WEATHER[from], ...place.palette[from] }, b = { ...WEATHER[to], ...place.palette[to] };
    const number = (key) => a[key] + (b[key] - a[key]) * mix;
    const color = (key, target) => target.copy(first.set(a[key]).lerp(second.set(b[key]), mix));
    color("sun", sun.color);
    sun.intensity = number("sunPower");
    color("sky", sky.color);
    color("ground", sky.groundColor);
    sky.intensity = number("fill");
    scene.environmentIntensity = number("reflect");
    color("haze", scene.fog.color);
    scene.background.copy(scene.fog.color);
    scene.fog.near = number("near");
    scene.fog.far = number("far");
    color("backdrop", backdrop.material.color);
    for (const m of place.glow) m.emissiveIntensity = (m.userData.day ?? 0.12) + number("windows") * (m.userData.night ?? 1);
    for (const m of roads) m.roughness = number("wet");
    lamp.intensity = number("lamp");
    rain.material.uniforms.amount.value = number("rain");
    rain.visible = number("rain") > 0.02;
    rain.material.uniforms.time.value = clock % 1000;
    rain.material.uniforms.run.value = metres % 34;
  };
}
