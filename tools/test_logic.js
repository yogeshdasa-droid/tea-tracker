// The rules in logic.js: bags, dates, what to leave out, brewing times, search.
const { test } = require("node:test"), assert = require("node:assert/strict"), L = require("../logic.js");
global.window = {}; require("../data/teas.js");
const { TEAS, MIXES } = window, BY = Object.fromEntries(TEAS.map(t => [t.id, t]));
const at = (h, m = 0, d = 15, mo = 5) => +new Date(2026, mo, d, h, m);

test("bags: single ones first, then a new box, never below zero", () => {
  assert.deepEqual(L.takeBags({ boxes:1, loose:2 }, 15), { boxes:1, loose:1 });
  assert.deepEqual(L.takeBags({ boxes:1, loose:0 }, 15), { boxes:0, loose:14 });
  assert.deepEqual(L.takeBags({ boxes:1, loose:1 }, 15, 2), { boxes:0, loose:14 });
  assert.deepEqual(L.takeBags({ boxes:0, loose:1 }, 15, 3), { boxes:0, loose:0 });
  assert.deepEqual(L.takeBags({ boxes:2, loose:0 }, null), { boxes:2, loose:0 }); // unknown box size: a box can't be opened into bags
  assert.deepEqual(L.takeBags({ boxes:2, loose:0 }, 1, 2), { boxes:0, loose:0 });
  for (let n = 0; n <= 32; n++) assert.equal(L.total(L.takeBags({ boxes:2, loose:1 }, 15, n), 15), Math.max(0, 31 - n));
});
test("days left counts whole days, at any hour and across the clock change", () => {
  for (const h of [0, 12, 23]) { assert.equal(L.daysLeft("2026-06-15", at(h)), 0); assert.equal(L.daysLeft("2026-06-16", at(h)), 1); assert.equal(L.daysLeft("2026-06-14", at(h)), -1); }
  assert.equal(L.daysLeft("2026-03-30", +new Date(2026, 2, 28, 23, 30)), 2); assert.equal(L.daysLeft("2026-10-26", +new Date(2026, 9, 24, 0, 30)), 2);
  assert.equal(L.daysLeft("", at(9)), Infinity);
});
test("caffeine time lasts until 5 in the morning", () => {
  assert.deepEqual([13, 14, 23, 0, 4, 5].map(h => L.pastCaffeine(14, at(h))), [false, true, true, true, true, false]);
  assert.equal(L.pastCaffeine(0, at(23)), false);
  assert.equal(L.nextMorning(at(23)), at(5, 0, 16)); assert.equal(L.nextMorning(at(2)), at(5)); assert.equal(L.nextMorning(at(5)), at(5, 0, 16));
});
test("weeks start on Monday, months cross the year, every hour has its part of the day", () => {
  assert.equal(L.weekStart(at(9, 0, 21)), +new Date(2026, 5, 15)); assert.equal(L.weekStart(at(0, 0, 15)), +new Date(2026, 5, 15)); assert.equal(L.weekStart(at(9), 1), +new Date(2026, 5, 8));
  assert.equal(L.monthStart(+new Date(2026, 11, 31), 1), +new Date(2027, 0, 1)); assert.equal(L.monthStart(+new Date(2026, 0, 31), -1), +new Date(2025, 11, 1));
  assert.deepEqual([4, 5, 11, 12, 16, 17, 21, 22, 0].map(h => L.partOf(at(h))), [3, 0, 0, 1, 1, 2, 2, 3, 3]);
});
test("leaving something out really leaves it out", () => {
  for (const t of TEAS) {
    const all = [t.name, ...t.ingredients].join(" ").toLowerCase();
    for (const k of ["liquorice", "chamomile", "hibiscus", "turmeric", "ashwagandha", "valerian"]) if (all.includes(k)) assert.equal(L.allowed(t, [k]), false, `${t.id} has ${k}`);
    assert.equal(L.allowed(t, ["caffeine"]), t.caffeine === "none", t.id); assert.equal(L.allowed(t, []), true);
  }
  const own = { name:"Manzanilla con miel", ingredients:[], caffeine:"none" }; assert.equal(L.allowed(own, ["chamomile"]), false); assert.equal(L.allowed(own, ["liquorice", "chamomile"]), false);
});
test("brewing time", () => {
  const tea = (type, brew, more) => ({ type, brew, ...more });
  assert.equal(L.minutesFor(tea("Herbal", "Freshly boiled water, 2–3 min")), 3); assert.equal(L.minutesFor(tea("Herbal", "7 min")), 7); assert.equal(L.minutesFor(tea("Black")), 4);
  assert.equal(L.minutesFor(tea("Cold brew")), 0); assert.equal(L.minutesFor(tea("Fruit", "Cold water, 10 min")), 0); assert.equal(L.minutesFor(tea("Coffee", "Stir into hot water")), 0);
  assert.equal(L.brewPlan([tea("Coffee", "Stir into hot water")]), null);
  assert.equal(L.brewPlan([tea("Green"), tea("Herbal")]).min, 3); assert.match(L.brewPlan([tea("Green"), tea("Herbal")]).how, /80/); // the green tea decides
  assert.equal(L.brewPlan([tea("Herbal", "5 min"), tea("Herbal", "9 min")]).min, 9);
  for (const t of TEAS) { const p = L.brewPlan([t]); assert(!p || (p.min >= 1 && p.min <= 30), t.id); }
  for (const m of MIXES) assert(L.brewPlan(m.teas.map(id => BY[id])), m.name);
});
test("choosing: a tea one of two people dislikes stays low", () => {
  assert.equal(L.liking([]), 1); assert.equal(L.liking([0, 0]), 1); assert(L.liking([5]) > L.liking([4])); assert(L.liking([5, 1]) < L.liking([3, 3]));
  assert.equal(L.weighted(["a", "b", "c"], () => 1, () => 0), "a"); assert.equal(L.weighted(["a", "b", "c"], () => 1, () => .999), "c"); assert.equal(L.weighted(["a", "b"], x => x === "b" ? 1 : 0, () => .5), "b"); assert.equal(L.weighted([], () => 1), undefined);
});
test("search ignores accents and capitals, and wants every word", () => {
  assert(L.matches("te rojo", "Artemis Bio Pu-erh (Té rojo)")); assert(L.matches("TÉ", "te")); assert(L.matches("yogi ginger", "Yogi Ginger Orange")); assert(!L.matches("yogi mint", "Yogi Ginger Orange")); assert(L.matches("  ", "anything"));
});
