"use strict";
// ---------- Today: one tea or a mix ----------
const candidates = mood => TEAS.filter(t => t.moods[mood] && fits(t) && !(mood === "night" && t.caffeine !== "none"));
/* How much the people having it like it. With two people a tea that one of them dislikes stays low. */
const liking = rec => { const who = drinking(), people = settings().people; return TeaLogic.liking(ratingsOf(rec, who.length ? who : people)); };
const taste = t => liking(my(t.id)) * (my(t.id).fav ? 1.6 : 1);
const hurry = t => { const n = daysLeft(t); return n <= 30 ? 3 : n <= 90 ? 1.8 : 1; };
const weightFor = mood => t => t.moods[mood] ** 3 * taste(t) * hurry(t) * (Date.now() - my(t.id).last < DAY ? .3 : 1);
const mixWeight = m => m.teas.reduce((n, id) => n * taste(BY[id]) * hurry(BY[id]), m.mine ? liking(m) * 1.5 : 1);
const mixChoices = mood => [...live("mixes").map(([id, m]) => ({ ...m, id, mine:true })), ...MIXES].filter(m => m.mood === mood && mixOk(m));
const choices = mood => ui.kind === "mix" ? mixChoices(mood) : candidates(mood);
const keyOf = x => x.teas ? x.teas.join("+") : x.id;

/* The mood follows the clock, but only to one with a real choice: after the caffeine time "Focus" may have a single tea left.
   A mood you press yourself counts for two hours. */
function autoMood() {
  const h = new Date().getHours(), first = h >= 20 || h < 5 ? "night" : h < 11 ? "energy" : h < 16 ? "focus" : "calm";
  return [first, "calm", "cozy", "fresh"].find(m => choices(m).length >= (ui.kind === "mix" ? 2 : 3)) || first;
}
const moodNow = () => ui.chosen && Date.now() - ui.chosen.at < 72e5 ? ui.chosen.mood : autoMood();
/* Picks one to show large and up to three others next to it. */
function choose(skip) {
  const mood = moodNow(), all = choices(mood), weight = ui.kind === "mix" ? mixWeight : weightFor(mood), keys = [];
  let pool = all.length > 1 ? all.filter(x => keyOf(x) !== skip) : all;
  while (pool.length && keys.length < 4) { const x = weighted(pool, weight); keys.push(keyOf(x)); pool = pool.filter(y => keyOf(y) !== keyOf(x)); }
  if (skip && keys.length < 4 && !keys.includes(skip) && all.some(x => keyOf(x) === skip)) keys.push(skip);
  ui.pick = { mood, kind:ui.kind, keys };
}
function picked() {
  const mood = moodNow(), all = choices(mood), find = k => all.find(x => keyOf(x) === k);
  if (!ui.pick || ui.pick.mood !== mood || ui.pick.kind !== ui.kind || !find(ui.pick.keys[0])) choose();
  return ui.pick.keys.map(find).filter(Boolean);
}

/* "How was it?" once per person and tea, from ten minutes to three days after the cup. */
const asks = () => { const seen = new Set(), people = settings().people, now = Date.now(); return drunk().filter(x => {
  const id = x.teas[0], key = id + "/" + x.who; if (x.teas.length > 1 || x.asked || !BY[id] || now - x.at < 6e5 || now - x.at > 3 * DAY || seen.has(key) || (people.length ? !people.includes(x.who) : x.who)) return false;
  seen.add(key); return !ratingOf(my(id), x.who);
}).slice(0, 3); };
/* "Buy again?" for the last bag and for what ran out, until you answer. */
const lastBags = () => TEAS.filter(t => !my(t.id).hidden && my(t.id).counted && total(t) <= 1 && !liked(t) && !(store.shop[t.id] && !store.shop[t.id].gone)).sort((a, b) => total(b) - total(a));

const partOfDay = () => { const h = new Date().getHours(); return h < 5 || h >= 22 ? "tonight" : h < 12 ? "this morning" : h < 17 ? "this afternoon" : "this evening"; };
const brewLabel = ids => brewPlan(ids) ? "Brew this" : "I’m having this";
const whoRow = () => { const people = settings().people, who = drinking(); return people.length ? `<div class="row" role="group" aria-label="Who is having it?"><span class="small soft">For</span>${people.map(p => chip(`data-for="${esc(p)}"`, who.includes(p), esc(p))).join("")}</div>` : ""; };
function teaCard(t, many) {
  const strong = cautions(t).filter(c => c.strong);
  return `<section class="pickcard">${pic(t)}<div class="body"><div><p class="soft small">${esc(t.brand)}${heart(t)}</p><h2>${esc(t.name)}</h2></div><p class="about">${esc(t.about || t.ingredients.join(", "))}</p>
    <div class="row">${cup(t)}<span class="small left ${isLow(t) ? "low" : ""}">${leftText(t)}</span>${bestBadge(t)}</div><p class="small soft">${esc(brew(t).text)}</p>${strong.length ? `<div class="warn">${strong.map(c => esc(c.text)).join("<br>")}</div>` : ""}${whoRow()}
    <div class="row"><button class="btn main" data-drink="${t.id}">${brewLabel([t.id])}</button>${many ? '<button class="btn" data-another>Another</button>' : ""}<button class="btn" data-open="${t.id}">Details</button></div>${many ? "" : '<p class="small soft">The only one that fits this mood right now.</p>'}</div></section>`;
}
function mixMain(m, many) {
  const invented = m === ui.invented;
  return `<section class="pickcard ${invented ? "invent" : ""}"><div class="duo">${m.teas.map(id => pic(BY[id])).join("")}</div><div class="body"><div><p class="soft small">${invented ? "Just invented" : m.mine ? "Your own mix" : "Mix"}, ${mixSub(m).toLowerCase()}</p><h2>${esc(m.name || "Try this one")}</h2></div>
    <p>${m.teas.map(id => `<button class="link" data-open="${id}">${esc(BY[id].brand)} ${esc(BY[id].name)}</button>`).join(" + ")}</p><p class="about">${esc(m.why)}</p><p class="small soft">${m.tip ? esc(m.tip) + " " : ""}One bag of each in a big mug or small pot, about 400 ml.</p>${whoRow()}
    <div class="row"><button class="btn main" data-drink="${m.teas.join(",")}" data-name="${esc(m.name || "")}">${brewLabel(m.teas)}</button>${many && !invented ? '<button class="btn" data-another>Another</button>' : ""}<button class="btn" data-invent>${invented ? "Another idea" : "Invent one"}</button></div>
    ${invented ? '<form class="row" data-form="mix"><input name="name" maxlength="60" required placeholder="Name it to keep it" aria-label="Name for this mix"><button class="btn">Save this mix</button></form>' : ""}</div></section>`;
}
const otherLine = (x, i) => `<button class="line" data-swap="${i}">${x.teas ? `<span class="pics">${x.teas.map(id => pic(BY[id])).join("")}</span>` : pic(x)}<span><span class="small soft">${x.teas ? x.teas.map(id => esc(BY[id].brand)).join(" + ") : esc(x.brand)}</span><b>${esc(x.name)}</b><span class="small ${x.teas ? "soft" : isLow(x) ? "left low" : "soft"}">${x.teas ? (x.mine ? "Your own mix" : "Two bags") : leftText(x)}</span></span></button>`;
function limits() { // what is being left out, and a way to change it
  const s = settings(), out = s.avoid.map(k => AVOID[k][0].toLowerCase());
  return (!pastCaffeine() ? "" : isLate() ? `<p class="small soft">It’s past ${s.caffeineUntil}:00, so caffeine is left out. <button class="link" data-anyway>Include it today</button></p>` : `<p class="small soft">Caffeine is included until tomorrow. <button class="link" data-anyway>Leave it out</button></p>`)
    + (out.length ? `<p class="small soft">Also leaving out ${out.join(", ")}. <button class="link" data-tab="settings">Change</button></p>` : "");
}
function nothing(mood) {
  const caffeine = isLate() && ui.kind === "one" && TEAS.some(t => t.moods[mood] && inStock(t) && allowed(t));
  return `<div class="none-fits"><p class="soft">${caffeine ? `Everything for this mood has caffeine, and it’s past ${settings().caffeineUntil}:00.` : ui.kind === "mix" ? "No ready-made mix fits this mood right now." : "Nothing in stock fits this mood."} Try another mood${ui.kind === "mix" ? ", or invent one" : ""}.</p>${ui.kind === "mix" ? '<button class="btn main" data-invent>Invent one</button>' : ""}</div>`;
}
let shownKey = "", allEnds = false;
const todayKey = () => [moodNow(), isLate(), partOfDay(), ...asks().map(x => x.id)].join();
function today() {
  const mix = ui.kind === "mix", mood = moodNow();
  if (ui.invented && !(mix && ui.invented.mood === mood && mixOk(ui.invented))) ui.invented = null;
  const list = picked(), many = choices(mood).length > 1, first = ui.invented || list[0], others = list.map((x, i) => [x, i]).slice(ui.invented ? 0 : 1).slice(0, 3), wait = asks(), ends = lastBags(), cupsNow = drunk();
  shownKey = todayKey();
  const soon = mix ? [] : TEAS.filter(t => useSoon(t) && allowed(t) && !tooLate(t) && t !== first).sort((a, b) => daysLeft(a) - daysLeft(b)).slice(0, 6), last = cupsNow.filter(x => x.teas.every(id => BY[id])).slice(0, 3), n = cupsNow.filter(x => x.at >= startOfDay(Date.now())).length;
  main.innerHTML = `<div class="ask"><h1>What do you fancy ${partOfDay()}?</h1><div class="chips" role="group" aria-label="One tea or a mix">${chip('data-kind="one"', !mix, "One tea")}${chip('data-kind="mix"', mix, "A mix")}</div></div>
  <div class="chips scroll" id="moods" role="group" aria-label="Mood">${Object.entries(MOODS).map(([k, v]) => chip(`data-mood="${k}"`, k === mood, v)).join("")}</div>
  <div class="today">${first ? (mix ? mixMain(first, many) : teaCard(first, many)) : nothing(mood)}<div class="or">${others.map(([x, i]) => otherLine(x, i)).join("")}${limits()}</div></div>
  ${wait.length ? `<section class="also"><h2>How was it?</h2><div class="hows">${wait.map(x => { const t = BY[x.teas[0]]; return `<div class="how">${pic(t)}<div><p>${x.who ? `<b>${esc(x.who)}</b>, ` : ""}${esc(t.name)}</p>${stars(0, `data-ask="${x.id}"`)}</div><button class="link small" data-skip="${x.id}">Skip</button></div>`; }).join("")}</div></section>` : ""}
  ${!mix && undated().length ? `<p class="small soft gap">${undated().length} ${undated().length === 1 ? "tea has" : "teas have"} no best-before date. With dates, this page tells you what to drink first. <button class="link" data-mode="dates">Add dates</button></p>` : ""}
  ${mix ? mixShelf() : `<div class="lower"><div>${soon.length ? `<section><h2>Use these first</h2><div class="dense">${soon.map(tile).join("")}</div></section>` : ""}
    ${ends.length ? `<section><h2>Down to the last bag. Buy again?</h2><div class="ends">${(allEnds ? ends : ends.slice(0, 6)).map(t => `<div class="end">${pic(t)}<button class="plain" data-open="${t.id}"><span class="small soft">${esc(t.brand)}${total(t) ? "" : ", ran out"}</span><b>${esc(t.name)}</b></button><div class="row"><button class="btn" data-buy="${t.id}" aria-label="Buy ${esc(t.name)} again">Buy again</button><button class="btn" data-nobuy="${t.id}" aria-label="Don’t buy ${esc(t.name)} again">No</button></div></div>`).join("")}</div>${ends.length > 6 && !allEnds ? `<button class="btn small gap" data-allends>Show ${ends.length - 6} more</button>` : ""}</section>` : ""}</div>
    ${last.length ? `<section><h2>Latest cups${n ? ` <span class="small soft">${cups(n)} today</span>` : ""}</h2><div class="list">${last.map(x => `<div class="entry two"><p>${x.who ? `<b>${esc(x.who)}</b> had ` : ""}${esc(x.mix || x.teas.map(id => BY[id].name).join(" + "))}<br><span class="small soft">${dayName(startOfDay(x.at))}, ${clock(x.at)}</span></p>${x.teas.every(id => inStock(BY[id])) ? `<button class="btn small" data-again="${x.id}">Again</button>` : ""}</div>`).join("")}</div></section>` : ""}</div>`}`;
}
