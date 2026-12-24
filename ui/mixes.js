"use strict";
// ---------- mixes ----------
const PAIRS = {
  "grassy+mint":"Mint takes the bitter edge off green, grassy flavours, like Moroccan tea.", "floral+mint":"Mint wakes up soft flowers so they don’t taste flat.",
  "citrus+mint":"Citrus and mint are both bright, so together they taste extra clean.", "fruit+mint":"Cool mint balances tart fruit. Try it iced.",
  "malty+spice":"Strong black tea can carry spice. That’s the whole idea of chai.", "fruit+spice":"Fruit and warm spice taste like something from the oven.",
  "roasted+spice":"Toasty tea makes spice taste baked.", "citrus+spice":"Citrus lifts warm spice so it doesn’t feel heavy.",
  "citrus+floral":"Lemony notes keep flowers light and fresh.", "citrus+grassy":"Lemon brightens green flavours and hides bitterness.",
  "floral+grassy":"Flowers and green tea are a classic, like jasmine tea.", "floral+fruit":"Soft flowers round off tart fruit.",
  "citrus+earthy":"Citrus freshens up earthy roots and herbs.", "earthy+mint":"Mint lightens deep, earthy flavours.",
  "citrus+malty":"Black tea with lemon, done with a second bag.", "roasted+sweet":"Toasty and sweet, a bit like caramel.",
  "spice+sweet":"Sweetness softens the heat of the spice.", "honey+spice":"Honeyed notes calm down strong spice.", "citrus+honey":"Honey and lemon, without the jar.", "floral+spice":"Soft flowers mellow warm spice."
};
const pairKey = (a, b) => { for (const x of a.flavours) for (const y of b.flavours) { const k = [x, y].sort().join("+"); if (x !== y && PAIRS[k]) return k; } };
const has = (t, re) => t.ingredients.some(i => re.test(i));
function possible(mood) {
  const list = TEAS.filter(t => !t.solo && fits(t)), out = [], known = [...MIXES, ...live("mixes").map(x => x[1])];
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i], b = list[j], m = mood || Object.keys(a.moods).find(k => a.moods[k] >= 2 && b.moods[k]);
    if (!m || !a.moods[m] || !b.moods[m] || a.moods[m] + b.moods[m] < 4) continue;
    if (m === "night" && (a.caffeine !== "none" || b.caffeine !== "none")) continue;
    if (has(a, AVOID.liquorice[1]) && has(b, AVOID.liquorice[1])) continue;
    const key = pairKey(a, b);
    if (key && !known.some(x => x.teas.includes(a.id) && x.teas.includes(b.id))) out.push({ mood:m, teas:[a.id, b.id], why:PAIRS[key], score:(a.moods[m] + b.moods[m]) ** 2 * taste(a) * taste(b) * hurry(a) * hurry(b) });
  }
  return out;
}
const mixOk = m => m.teas.every(id => BY[id] && fits(BY[id]));
const pairHtml = m => `<div class="pair">${m.teas.map(id => BY[id] ? `<button data-open="${id}">${pic(BY[id])}<span>1 bag<br><b>${esc(BY[id].brand)} ${esc(BY[id].name)}</b></span></button>` : `<p class="small soft">A tea you deleted</p>`).join("")}</div>`;
const mixSub = m => MOODS[m.mood] + (m.teas.some(id => !BY[id] || BY[id].caffeine !== "none") ? "" : ", no caffeine");
const mixCard = m => `<article class="mix"><div><h3>${esc(m.name)}</h3><p class="small soft">${mixSub(m)}</p></div>${pairHtml(m)}<p class="small">${esc(m.why)}</p><button class="btn small" data-drink="${m.teas.join(",")}" data-name="${esc(m.name)}">${brewLabel(m.teas)}</button></article>`;
const myMixCard = ([id, m]) => { const missing = m.teas.filter(x => !BY[x] || !inStock(BY[x]));
  return `<article class="mix"><div><h3>${esc(m.name)}</h3><p class="small soft">${mixSub(m)}</p></div>${pairHtml(m)}<p class="small">${esc(m.why)}</p>${missing.length ? `<p class="small soon">You’re out of ${missing.map(x => BY[x] ? esc(BY[x].name) : "a deleted tea").join(" and ")}.</p>` : ""}${starRows(m, id, `data-mix="${id}"`)}
  <div class="row"><button class="btn small" data-drink="${m.teas.join(",")}" data-name="${esc(m.name)}" ${missing.length ? "disabled" : ""}>Brew this</button><button class="btn small" data-delmix="${id}">Delete</button></div></article>`; };
function mixShelf() { // under the suggestion: your own mixes, then everything you can make now
  const mine = live("mixes").sort((a, b) => average(b[1]) - average(a[1])), ready = MIXES.filter(mixOk);
  return (mine.length ? `<section class="also"><h2>My mixes</h2><div class="mixes">${mine.map(myMixCard).join("")}</div></section>` : "") + (ready.length ? `<section class="also"><h2>All ready-made mixes <span class="small soft">${ready.length} you can make now</span></h2><div class="mixes">${ready.map(mixCard).join("")}</div></section>` : "");
}
