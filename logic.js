/* The rules of the app: counting, dates, brewing times, what to leave out, how to choose.
   Nothing here knows about the screen or the saved data, so tools/test_logic.js can test it on its own. */
(function (root, make) {
  if (typeof module === "object" && module.exports) module.exports = make(); else root.TeaLogic = make();
})(/** @type {any} */ (this), function () {
  "use strict";
  const DAY = 864e5;

  // ---------- bags ----------
  const total = (rec, pack) => rec.boxes * (pack || 0) + rec.loose;
  /* Takes bags off the count, one per cup: single bags first, then a new box is opened. Never goes below zero. */
  function takeBags({ boxes, loose }, pack, n = 1) {
    while (n-- > 0) {
      if (loose > 0) loose--;
      else if (boxes > 0 && pack) { boxes--; loose = pack - 1; }
    }
    return { boxes, loose };
  }

  // ---------- dates and times ----------
  const startOfDay = d => new Date(d).setHours(0, 0, 0, 0);
  const weekStart = (now, back = 0) => { const d = new Date(startOfDay(now)); d.setDate(d.getDate() - (d.getDay() + 6) % 7 - 7 * back); return +d; }; // Monday
  const monthStart = (d, add = 0) => { const x = new Date(d); return +new Date(x.getFullYear(), x.getMonth() + add, 1); };
  const daysLeft = (best, now = Date.now()) => best ? Math.round((+new Date(best + "T12:00") - new Date(now).setHours(12, 0, 0, 0)) / DAY) : Infinity;
  /** @type {[string, string, number, number][]} */
  const PARTS = [["Morning", "5:00 to 12:00", 5, 12], ["Afternoon", "12:00 to 17:00", 12, 17], ["Evening", "17:00 to 22:00", 17, 22], ["Night", "22:00 to 5:00", 22, 5]];
  const partOf = at => { const h = new Date(at).getHours(); return PARTS.findIndex(([, , a, b]) => a < b ? h >= a && h < b : h >= a || h < b); };
  /* The caffeine time counts until 5 in the morning. 0 means any time is fine. */
  const pastCaffeine = (until, now = Date.now()) => { const h = new Date(now).getHours(); return !!until && (h >= until || h < 5); };
  const nextMorning = (now = Date.now()) => { const d = new Date(now); if (d.getHours() >= 5) d.setDate(d.getDate() + 1); return d.setHours(5, 0, 0, 0); };

  // ---------- what to leave out ----------
  const AVOID = { caffeine:["Caffeine", t => t.caffeine !== "none"], liquorice:["Liquorice", /liquorice|licorice|regaliz|alcaçuz/i], chamomile:["Chamomile", /chamomile|camomile|manzanilla|camomila/i],
    hibiscus:["Hibiscus", /hibiscus|hibisco|karkad/i], turmeric:["Turmeric", /turmeric|curcuma|cúrcuma/i], ashwagandha:["Ashwagandha", /ashwagandha/i], valerian:["Valerian", /valerian/i] };
  const allowed = (tea, avoid) => avoid.every(k => { const test = AVOID[k][1]; return typeof test === "function" ? !test(tea) : !test.test(tea.name) && !tea.ingredients.some(i => test.test(i)); });

  // ---------- brewing ----------
  const GUIDE = { Green:"About 80 °C, 2–3 min", White:"About 80 °C, 2–4 min", Black:"Freshly boiled water, 3–5 min", Coffee:"Just-boiled water, about 4 min, then squeeze the bag", "Cold brew":"Cold water; leave it until it tastes right" };
  const brew = t => t.brew ? { text:t.brew, general:false } : { text:GUIDE[t.type] || "Freshly boiled water, covered, 5–8 min", general:true };
  const minutesFor = t => {
    if (t.type === "Cold brew" || /cold water/i.test(t.brew || "")) return 0;
    const m = brew(t).text.match(/(\d+)(?:–(\d+))?\s*min/); return m ? Math.round((+m[1] + +(m[2] || m[1])) / 2) : 0; // instant coffee needs no timer
  };
  const isReal = t => ["Green", "Black", "White"].includes(t.type);
  /* How long to brew: the middle of the time the brand gives, or the usual time for that type of tea.
     In a mix, real tea turns bitter, so the shortest time wins; with only herbs it is the longest. */
  function brewPlan(teas) {
    const mins = teas.map(minutesFor).filter(Boolean), t = teas[0];
    if (!mins.length) return null;
    if (teas.length === 1) return { min:mins[0], how:brew(t).text, why:brew(t).general ? "Usual time for this type of tea." : t.custom ? "The time you set for this tea." : "Time given by the brand." };
    const real = teas.some(isReal), cool = teas.some(x => ["Green", "White"].includes(x.type));
    return { min:real ? Math.min(...mins) : Math.max(...mins), how:cool ? "Water at about 80 °C" : "Freshly boiled water", why:real ? "Shortest time in the mix, so the tea doesn’t turn bitter." : "Longest time in the mix, so every herb gets enough." };
  }

  // ---------- choosing ----------
  const LIKING = [1, .1, .4, 1, 2, 3]; // by stars; 0 is not rated yet
  /* How much the people having it like it. With two people a tea that one of them dislikes stays low. */
  const liking = stars => stars.length ? stars.reduce((n, r) => n * LIKING[r], 1) ** (1 / stars.length) : 1;
  function weighted(list, weight, random = Math.random) {
    let r = random() * list.reduce((n, x) => n + weight(x), 0);
    return list.find(x => (r -= weight(x)) <= 0) || list[list.length - 1];
  }

  // ---------- search ----------
  const plain = s => String(s).normalize("NFD").replace(/\p{M}/gu, "").toLowerCase(); // "Té" is found by typing "te"
  const matches = (query, text) => { const inside = plain(text); return plain(query).split(/\s+/).filter(Boolean).every(w => inside.includes(w)); };

  return { DAY, total, takeBags, startOfDay, weekStart, monthStart, daysLeft, PARTS, partOf, pastCaffeine, nextMorning, AVOID, allowed, brew, minutesFor, brewPlan, liking, weighted, plain, matches };
});
