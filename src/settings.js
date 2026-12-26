export const choices = {
  theme: ["System", "Light", "Dark"],
  artwork: ["Small", "Medium", "Large"],
  sort: ["Title", "Artist", "Album", "Date added"],
  speed: [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2],
  interval: [5, 10, 15, 30],
  fade: [0, 2, 4, 6, 8, 12],
  eq: ["Flat", "Bass boost", "Vocal", "Treble boost", "Warm"],
  balance: [-100, -75, -50, -25, 0, 25, 50, 75, 100],
  previous: ["Restart after 3s", "Always previous"],
};
export const defaults = {
  theme: "System",
  artwork: "Large",
  compact: false,
  tint: false,
  remember: true,
  preload: true,
  fade: 0,
  speed: 1,
  interval: 5,
  previous: "Restart after 3s",
  eq: "Flat",
  balance: 0,
  level: false,
  swipe: true,
  remote: true,
  sort: "Title",
  history: true,
  duplicates: true,
};
export function validate(data) {
  const result = { ...defaults };
  for (const [key, value] of Object.entries(defaults)) {
    const v = data?.[key];
    if (choices[key] ? choices[key].includes(v) : typeof v === typeof value)
      result[key] = v;
  }
  return result;
}
const storageKey = "loop.preferences.v1";
function load() {
  try {
    return validate(JSON.parse(localStorage.getItem(storageKey)));
  } catch {
    return { ...defaults };
  }
}
export const prefs = load();
export function change(data) {
  Object.assign(prefs, validate({ ...prefs, ...data }));
  try {
    localStorage.setItem(storageKey, JSON.stringify(prefs));
    return true;
  } catch {
    return false;
  }
}
export function compare(a, b) {
  if (prefs.sort === "Date added") return b.added - a.added;
  const field = prefs.sort.toLowerCase();
  return a[field].localeCompare(b[field]) || a.title.localeCompare(b.title);
}
