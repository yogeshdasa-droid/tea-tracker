/* The saved data, shared by the app window, the Windows side (main.js) and the phone page.
   Every record carries m = when it last changed. Merging keeps the newest record, so the PC
   and the phone can both make changes. Deleted things stay as { gone:true } so they don't come back. */
(function (root, make) {
  if (typeof module === "object" && module.exports) module.exports = make(); else root.TeaStore = make();
})(/** @type {any} */ (this), function () {
  "use strict";
  const KINDS = ["teas", "custom", "mixes", "diary", "shop", "settings"];
  const ID = /^[a-z0-9][a-z0-9-]{0,79}$/, PHOTO = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/;
  const MOODS = ["night", "energy", "focus", "calm", "food", "throat", "cozy", "fresh"];
  const FLAVOURS = ["mint", "citrus", "spice", "floral", "fruit", "grassy", "malty", "roasted", "sweet", "earthy", "honey"];
  const TYPES = ["Green", "Black", "White", "Herbal", "Fruit", "Spice", "Cold brew", "Coffee"];
  const CAFFEINE = ["none", "trace", "low", "medium", "high"];
  const AVOID = ["caffeine", "liquorice", "chamomile", "hibiscus", "turmeric", "ashwagandha", "valerian"];
  const num = (v, max = 999) => Math.min(max, Math.max(0, Math.floor(Number(v)) || 0));
  const str = (v, max) => typeof v === "string" ? v.slice(0, max) : "";
  const list = (v, allowed) => Array.isArray(v) ? allowed.filter(x => v.includes(x)) : [];
  const ids = v => Array.isArray(v) ? v.filter(x => typeof x === "string" && ID.test(x)).slice(0, 4) : [];
  const ratings = v => { const out = {}; for (const [k, n] of Object.entries(v && typeof v === "object" ? v : {}).slice(0, 12)) if (str(k, 20).trim()) out[str(k, 20).trim()] = num(n, 5); return out; }; // stars per person
  const photo = v => typeof v === "string" && v.length < 400000 && PHOTO.test(v) ? v : "";
  const date = v => typeof v === "string" && /^\d{4}-\d\d-\d\d$/.test(v) && !isNaN(+new Date(v + "T12:00")) ? v : "";

  const CLEAN = {
    teas: r => ({ counted:!!r.counted, boxes:num(r.boxes), loose:num(r.loose), fav:!!r.fav, rating:num(r.rating, 5), ratings:ratings(r.ratings), notes:str(r.notes, 2000),
      last:num(r.last, 1e14), best:r.best == null ? null : date(r.best), hidden:!!r.hidden, photo:photo(r.photo) }),
    custom: r => {
      const name = str(r.name, 80).trim(); if (!name) return null;
      const caffeine = CAFFEINE.includes(r.caffeine) ? r.caffeine : "none", moods = {};
      for (const m of MOODS) if (r.moods && num(r.moods[m], 3) && !(m === "night" && caffeine !== "none")) moods[m] = num(r.moods[m], 3);
      return { name, brand:str(r.brand, 40).trim() || "Other", type:TYPES.includes(r.type) ? r.type : "Herbal", caffeine, moods, flavours:list(r.flavours, FLAVOURS),
        ingredients:(Array.isArray(r.ingredients) ? r.ingredients : []).map(x => str(x, 80).trim()).filter(Boolean).slice(0, 40), pack:num(r.pack, 200) || null, minutes:num(r.minutes, 30), about:str(r.about, 300) };
    },
    mixes: r => { const teas = ids(r.teas); return teas.length < 2 ? null : { name:str(r.name, 60).trim() || "My mix", teas, mood:MOODS.includes(r.mood) ? r.mood : "calm", why:str(r.why, 300), rating:num(r.rating, 5), ratings:ratings(r.ratings) }; },
    diary: r => { const teas = ids(r.teas); return teas.length ? { at:num(r.at, 1e14), teas, mix:str(r.mix, 60), who:str(r.who, 20).trim(), asked:!!r.asked } : null; },
    shop: r => ({ text:str(r.text, 80).trim(), off:!!r.off }),
    settings: r => ({ avoid:list(r.avoid, AVOID), noTimer:!!r.noTimer, people:[...new Set((Array.isArray(r.people) ? r.people : []).map(x => str(x, 20).trim()).filter(Boolean))].slice(0, 6), caffeineUntil:r.caffeineUntil ? Math.min(22, Math.max(10, num(r.caffeineUntil, 24))) : 0 })
  };

  const empty = () => Object.fromEntries(KINDS.map(k => [k, {}]));
  /* limit: the latest time a change may have. A wrong clock must not make a record win forever, so the PC never takes one from the future.
     A phone passes Infinity for what the PC sent: if the phone's own clock is slow, cutting those times would make its next change look older than it is. */
  function clean(d, limit = Date.now() + 60000) {
    const out = empty();
    if (!d || typeof d !== "object") return out;
    if (Array.isArray(d.avoid) && !d.settings) d = { ...d, settings:{ main:{ avoid:d.avoid, m:1 } } }; // version 1.0 files
    for (const k of KINDS) for (const [id, r] of Object.entries(d[k] && typeof d[k] === "object" ? d[k] : {})) {
      if (!ID.test(id) || !r || typeof r !== "object" || (k === "settings" && id !== "main")) continue;
      const m = Math.min(limit, num(r.m, 1e14) || 1), rec = r.gone ? { gone:true } : CLEAN[k](r);
      if (rec) out[k][id] = { ...rec, m };
    }
    return out;
  }
  /* puts the newer records of patch into base; both must be clean. Says if anything changed. */
  function merge(base, patch) {
    let changed = false;
    for (const k of KINDS) for (const [id, r] of Object.entries(patch[k] || {}))
      if (!Object.hasOwn(base[k], id) || r.m > base[k][id].m) { base[k][id] = r; changed = true; }
    return changed;
  }
  /* Reads a best-before date the way packs print it, day first: 15.03.2028, 15/3/28, 03/2028, 3 28, MAR 2028, 150328, 2028-03-15.
     Only a month means the last day of that month. Gives "2028-03-31", or "" if it isn't a date. */
  const NAMES = { jan:1, ene:1, feb:2, mar:3, apr:4, abr:4, may:5, mai:5, jun:6, jul:7, aug:8, ago:8, sep:9, oct:10, okt:10, nov:11, dec:12, dic:12, dez:12 };
  function readDate(text) {
    const parts = String(text).toLowerCase().match(/[a-z]+|\d+/g) || [], word = parts.map(x => NAMES[x.slice(0, 3)]).find(Boolean), n = parts.filter(x => /\d/.test(x));
    const make = (y, m, d) => {
      y = Number(y); m = Number(m); if (String(y).length < 3) y += 2000; const last = m >= 1 && m <= 12 && y >= 2000 && y <= 2099 ? new Date(y, m, 0).getDate() : 0; d = d === undefined ? last : Number(d);
      return last && d >= 1 && d <= last ? `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}` : "";
    };
    if (word) return n.length === 1 ? make(n[0], word) : n.length === 2 ? (n[0].length === 4 ? make(n[0], word, n[1]) : make(n[1], word, n[0])) : "";
    if (n.length === 3) return n[0].length === 4 ? make(n[0], n[1], n[2]) : make(n[2], n[1], n[0]);
    if (n.length === 2) return n[0].length === 4 ? make(n[0], n[1]) : make(n[1], n[0]);
    if (n.length !== 1) return "";
    const x = n[0], cut = (...at) => at.map(([a, b]) => x.slice(a, b));
    if (x.length === 4) return make(...cut([2, 4], [0, 2]));
    if (x.length === 6) return make(...cut([4, 6], [2, 4], [0, 2])) || make(...cut([2, 6], [0, 2]));
    if (x.length === 8) return make(...cut([4, 8], [2, 4], [0, 2])) || make(...cut([0, 4], [4, 6], [6, 8]));
    return "";
  }
  return { readDate, KINDS, MOODS, FLAVOURS, TYPES, CAFFEINE, clean, merge, empty };
});
