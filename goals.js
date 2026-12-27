// GOALS: daily missions, the daily reward and achievements.
//
// The game reports what happens with one call, count("coins", 1). This file
// adds it up twice: for today (missions) and for ever (achievements).
const COUNTERS = ["coins", "metres", "jumps", "slides", "abilities", "roofs", "runs", "missions"];

// { counter, target, reward }. Three are picked for each day.
const MISSIONS = [
  { counter: "coins", target: 150, reward: 60, text: "Collect 150 coins" },
  { counter: "coins", target: 300, reward: 110, text: "Collect 300 coins" },
  { counter: "metres", target: 1500, reward: 60, text: "Run 1,500 metres" },
  { counter: "metres", target: 3000, reward: 110, text: "Run 3,000 metres" },
  { counter: "jumps", target: 20, reward: 80, text: "Jump over 20 barriers" },
  { counter: "slides", target: 20, reward: 80, text: "Slide under 20 barriers" },
  { counter: "abilities", target: 5, reward: 70, text: "Pick up 5 abilities" },
  { counter: "roofs", target: 2, reward: 100, text: "Land on 2 train roofs" },
  { counter: "runs", target: 5, reward: 50, text: "Finish 5 runs" },
];
const DAILY_REWARDS = [20, 30, 40, 60, 80, 100, 150];     // day 1 to day 7, then 150 every day
const ACHIEVEMENTS = [
  { id: "far", counter: "metres", target: 5000, reward: 100, name: "Warmed up", text: "Run 5 km in total" },
  { id: "farther", counter: "metres", target: 42195, reward: 500, name: "Marathon", text: "Run 42.2 km in total" },
  { id: "saver", counter: "coins", target: 1000, reward: 100, name: "Coin collector", text: "Collect 1,000 coins" },
  { id: "rich", counter: "coins", target: 10000, reward: 600, name: "Treasure hunter", text: "Collect 10,000 coins" },
  { id: "hurdles", counter: "jumps", target: 100, reward: 150, name: "Hurdler", text: "Jump over 100 barriers" },
  { id: "low", counter: "slides", target: 100, reward: 150, name: "Smooth slider", text: "Slide under 100 barriers" },
  { id: "roof", counter: "roofs", target: 25, reward: 250, name: "Roof runner", text: "Land on 25 train roofs" },
  { id: "regular", counter: "runs", target: 50, reward: 200, name: "Regular", text: "Finish 50 runs" },
  { id: "missions", counter: "missions", target: 15, reward: 300, name: "On a mission", text: "Complete 15 daily missions" },
];

const zeros = () => Object.fromEntries(COUNTERS.map((c) => [c, 0]));
Object.assign(save, {
  today: { date: "", counts: zeros(), done: [] },
  total: zeros(),
  badges: [],
  streak: { date: "", days: 0 },
});

// Dates as "2026-12-24", in the player's own time zone.
function dayText(daysAgo = 0) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
}

// The date decides the missions, so they stay the same all day.
function missionsFor(date) {
  let seed = 0;
  for (const letter of date) seed = (seed * 31 + letter.charCodeAt(0)) % 100003;
  const left = [...MISSIONS], chosen = [];
  while (chosen.length < 3) {
    seed = (seed * 7919 + 13) % 100003;
    const [m] = left.splice(seed % left.length, 1);
    if (!chosen.some((c) => c.counter === m.counter)) chosen.push(m);
  }
  return chosen;
}

function checkNewDay() {
  if (save.today.date !== dayText()) save.today = { date: dayText(), counts: zeros(), done: [] };
}

const messages = [];                     // waiting to be shown at the top of the screen
function reward(coins, text) {
  save.coins += coins;
  heard("reward");
  messages.push(`${text}. +${coins} coins`);
}

function count(counter, amount = 1) {
  save.today.counts[counter] += amount;
  save.total[counter] += amount;
  missionsFor(save.today.date).forEach((m, i) => {
    if (save.today.done.includes(i) || save.today.counts[m.counter] < m.target) return;
    save.today.done.push(i);
    reward(m.reward, `Mission done: ${m.text}`);
    count("missions");
  });
  for (const a of ACHIEVEMENTS) {
    if (save.badges.includes(a.id) || save.total[a.counter] < a.target) continue;
    save.badges.push(a.id);
    reward(a.reward, `Achievement: ${a.name}`);
  }
}

// Read the saved goals back, keeping only what makes sense.
function loadGoals(old) {
  if (!old) return;
  const counts = (from) => Object.fromEntries(COUNTERS.map((c) => [c, Number.isFinite(from?.[c]) ? Math.max(0, from[c]) : 0]));
  save.total = counts(old.total);
  if (Array.isArray(old.badges)) save.badges = ACHIEVEMENTS.map((a) => a.id).filter((id) => old.badges.includes(id));
  if (typeof old.today?.date === "string" && Array.isArray(old.today.done)) save.today = { date: old.today.date, counts: counts(old.today.counts), done: old.today.done.filter((i) => [0, 1, 2].includes(i)) };
  if (typeof old.streak?.date === "string" && Number.isFinite(old.streak.days)) save.streak = { date: old.streak.date, days: old.streak.days };
}

// DAILY REWARD. Yesterday collected too? The streak grows. Missed a day? Back to day 1.
const rewardWaiting = () => save.streak.date !== dayText();
const rewardDay = () => (rewardWaiting() ? (save.streak.date === dayText(1) ? save.streak.days : 0) + 1 : save.streak.days);
const rewardFor = (day) => DAILY_REWARDS[Math.min(day, DAILY_REWARDS.length) - 1];
function collectDaily() {
  if (!rewardWaiting()) return;
  const day = rewardDay();
  save.coins += rewardFor(day);
  save.streak = { date: dayText(), days: day };
  storeSave();
}

// ---------- The goals screen ----------
function drawGoals() {
  checkNewDay();
  const make = (tag, className, text = "") => Object.assign(document.createElement(tag), { className, textContent: text });
  const row = (title, about, now, target, coins, done) => {
    const item = make("li", "item"), words = make("div", "words"), bar = make("em", "bar");
    bar.style.setProperty("--done", Math.min(1, now / target));
    words.append(make("b", "", title));
    if (about) words.append(make("span", "", about));
    words.append(bar, make("span", "", `${Math.floor(Math.min(now, target)).toLocaleString("en-IN")} of ${target.toLocaleString("en-IN")}`));
    const prize = make("p", done ? "prize done" : "prize", done ? "Done" : "");
    if (!done) prize.append(make("i", "coin"), String(coins));
    item.append(words, prize);
    return item;
  };
  const day = rewardDay(), waiting = rewardWaiting(), week = make("ol", "week");
  const first = day <= 7 ? 1 : day - 6;
  for (let d = first; d < first + 7; d++) {
    const got = d < day || (d === day && !waiting), box = make("li", got ? "got" : d === day ? "now" : "");
    box.append(make("b", "", `Day ${d}`), make("span", "", got ? "Got it" : String(rewardFor(d))));
    week.append(box);
  }
  const collect = make("button", "buy wide", waiting ? `Collect ${rewardFor(day)} coins` : "Come back tomorrow");
  collect.id = "collectDaily";
  collect.disabled = !waiting;
  collect.addEventListener("click", () => { collectDaily(); drawGoals(); });
  const missions = make("ul", "items"), badges = make("ul", "items");
  missions.append(...missionsFor(save.today.date).map((m, i) => row(m.text, "", save.today.counts[m.counter], m.target, m.reward, save.today.done.includes(i))));
  badges.append(...ACHIEVEMENTS.map((a) => row(a.name, a.text, save.total[a.counter], a.target, a.reward, save.badges.includes(a.id))));
  document.getElementById("goalsList").replaceChildren(make("h3", "", "Daily reward"), week, collect, make("h3", "", "Today's missions"), missions, make("h3", "", "Achievements"), badges);
  document.getElementById("goalsPurse").textContent = save.coins.toLocaleString("en-IN");
}
