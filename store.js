/* The saved data, shared by the app window, the Windows side (main.js) and the phone page.
   Every record carries m = when it last changed. Merging keeps the newest record, so the PC
   and the phone can both make changes. Deleted things stay as { gone:true } so they don't come back. */
(function (root, make) {
  if (typeof module === "object" && module.exports) module.exports = make(); else root.TeaStore = make();
})(this, function () {
  "use strict";
  const KINDS = ["teas", "custom", "mixes", "diary", "shop", "settings"];
  const ID = /^[a-z0-9][a-z0-9-]{0,79}$/, PHOTO = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/;
  const MOODS = ["night", "energy", "focus", "calm", "food", "throat", "cozy", "fresh"];
  const FLAVOURS = ["mint", "citrus", "spice", "floral", "fruit", "grassy", "malty", "roasted", "sweet", "earthy", "honey"];
  const TYPES = ["Green", "Black", "White", "Herbal", "Fruit", "Spice", "Cold brew", "Coffee"];
  const CAFFEINE = ["none", "trace", "low", "medium", "high"];
  const AVOID = ["caffeine", "liquorice", "chamomile", "hibiscus", "turmeric", "ashwagandha", "valerian"];
  const SOUNDS = ["blackbird", "robin", "greattit", "nightingale", "cuckoo", "chime"]; // the birds are in data/birds.js
  const num = (v, max = 999) => Math.min(max, Math.max(0, Math.floor(Number(v)) || 0));
  const str = (v, max) => typeof v === "string" ? v.slice(0, max) : "";
  const list = (v, allowed) => Array.isArray(v) ? allowed.filter(x => v.includes(x)) : [];
  const ids = v => Array.isArray(v) ? v.filter(x => typeof x === "string" && ID.test(x)).slice(0, 4) : [];
  const photo = v => typeof v === "string" && v.length < 400000 && PHOTO.test(v) ? v : "";
  const date = v => typeof v === "string" && /^\d{4}-\d\d-\d\d$/.test(v) && !isNaN(new Date(v + "T12:00")) ? v : "";

  const CLEAN = {
    teas: r => ({ counted:!!r.counted, boxes:num(r.boxes), loose:num(r.loose), fav:!!r.fav, rating:num(r.rating, 5), notes:str(r.notes, 2000),
      last:num(r.last, 1e14), best:r.best == null ? null : date(r.best), hidden:!!r.hidden, photo:photo(r.photo) }),
    custom: r => {
      const name = str(r.name, 80).trim(); if (!name) return null;
      const caffeine = CAFFEINE.includes(r.caffeine) ? r.caffeine : "none", moods = {};
      for (const m of MOODS) if (r.moods && num(r.moods[m], 3) && !(m === "night" && caffeine !== "none")) moods[m] = num(r.moods[m], 3);
      return { name, brand:str(r.brand, 40).trim() || "Other", type:TYPES.includes(r.type) ? r.type : "Herbal", caffeine, moods, flavours:list(r.flavours, FLAVOURS),
        ingredients:(Array.isArray(r.ingredients) ? r.ingredients : []).map(x => str(x, 80).trim()).filter(Boolean).slice(0, 40), pack:num(r.pack, 200) || null, minutes:num(r.minutes, 30), about:str(r.about, 300) };
    },
    mixes: r => { const teas = ids(r.teas); return teas.length < 2 ? null : { name:str(r.name, 60).trim() || "My mix", teas, mood:MOODS.includes(r.mood) ? r.mood : "calm", why:str(r.why, 300), rating:num(r.rating, 5) }; },
    diary: r => { const teas = ids(r.teas); return teas.length ? { at:num(r.at, 1e14), teas, mix:str(r.mix, 60) } : null; },
    shop: r => ({ text:str(r.text, 80).trim(), off:!!r.off }),
    settings: r => ({ avoid:list(r.avoid, AVOID), caffeineUntil:r.caffeineUntil ? Math.min(22, Math.max(10, num(r.caffeineUntil, 24))) : 0, sound:SOUNDS.includes(r.sound) ? r.sound : SOUNDS[0] })
  };

  const empty = () => Object.fromEntries(KINDS.map(k => [k, {}]));
  function clean(d) {
    const out = empty(), limit = Date.now() + 60000; // a wrong clock must not make a record win forever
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
  return { KINDS, MOODS, FLAVOURS, TYPES, CAFFEINE, SOUNDS, clean, merge, empty };
});
