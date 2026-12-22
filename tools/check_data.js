// Run with: node tools/check_data.js
const fs = require("fs"), path = require("path"), root = path.join(__dirname, "..");
global.window = {}; require("../data/teas.js");
const { TEAS, MIXES, CAUTIONS } = window, by = Object.fromEntries(TEAS.map(t => [t.id, t])), bad = [];
const MOODS = ["night","energy","focus","calm","food","throat","cozy","fresh"];
if (Object.keys(by).length !== TEAS.length) bad.push("duplicate id");
for (const t of TEAS) {
  if (!["images", "product-images"].some(d => fs.existsSync(path.join(root, d, t.id + ".jpg")))) bad.push("no image " + t.id);
  if (!["none","trace","low","medium","high"].includes(t.caffeine)) bad.push("caffeine " + t.id);
  if (Object.keys(t.moods).some(m => !MOODS.includes(m))) bad.push("mood " + t.id);
  if (t.moods.night && t.caffeine !== "none") bad.push("night caffeine " + t.id);
  if (t.have !== "loose" && !t.pack) bad.push("pack " + t.id);
  if (!["label","web","check"].includes(t.source) || (t.source === "web" && !t.url)) bad.push("source " + t.id);
}
const has = (id, re) => by[id].ingredients.some(i => re.test(i));
for (const m of MIXES) {
  const missing = m.teas.filter(id => !by[id]); if (missing.length) { bad.push(m.name + " unknown " + missing); continue; }
  if (m.teas.some(id => by[id].solo)) bad.push(m.name + " uses solo tea");
  if (m.mood === "night" && m.teas.some(id => by[id].caffeine !== "none")) bad.push(m.name + " caffeine at night");
  if (m.teas.filter(id => has(id, /liquorice/i)).length > 1) bad.push(m.name + " double liquorice");
}
const count = f => TEAS.filter(f).length;
console.log({ teas: TEAS.length, web: count(t=>t.source==="web"), label: count(t=>t.source==="label"), check: count(t=>t.source==="check"), mixes: MIXES.length, cautions: CAUTIONS.length });
console.log(bad.length ? bad : "All good"); process.exit(bad.length ? 1 : 0);
