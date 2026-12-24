"use strict";
// ---------- small pieces ----------
function pic(t) {
  const own = my(t.id).photo;
  if (!own && t.custom) return `<span class="pic none" aria-hidden="true">${cupIcon(CAFFEINE[t.caffeine][1])}</span>`;
  const official = !own && OFFICIAL.has(t.id);
  return `<img class="pic ${official ? "" : "own"}" src="${own || (official ? "product-images" : "images") + "/" + t.id + ".jpg"}" alt="" loading="lazy">`;
}
const cupIcon = fill => `<svg viewBox="0 0 22 20" aria-hidden="true"><clipPath id="c"><path d="M2 3h14v8a5 5 0 0 1-5 5H7a5 5 0 0 1-5-5z"/></clipPath><rect x="2" y="${16 - 13 * fill}" width="14" height="${13 * fill}" fill="var(--tea)" clip-path="url(#c)"/><path d="M2 3h14v8a5 5 0 0 1-5 5H7a5 5 0 0 1-5-5zM16 5h1.500a3 3 0 0 1 0 6H16" fill="none" stroke="currentColor" stroke-width="1.500"/></svg>`;
const cup = t => `<span class="cup small">${cupIcon(CAFFEINE[t.caffeine][1])}${CAFFEINE[t.caffeine][0]}</span>`; // the cup fills up with the amount of caffeine
const cautions = t => window.CAUTIONS.filter(c => t.ingredients.some(i => c.match.test(i)) || (t.custom && c.match.test(t.name)));
const bestBadge = t => inStock(t) && bestText(t) ? `<span class="small soon">${bestText(t)}</span>` : "";
const cupOnly = t => `<span class="cup" role="img" aria-label="${CAFFEINE[t.caffeine][0]}" title="${CAFFEINE[t.caffeine][0]}">${cupIcon(CAFFEINE[t.caffeine][1])}</span>`;
const heart = t => my(t.id).fav ? ' <span class="fav" title="Favorite">♥</span>' : "";
const tile = t => `<button class="t ${inStock(t) ? "" : "out"}" data-open="${t.id}">${pic(t)}<span class="txt"><span class="small soft">${esc(t.brand)}${heart(t)}</span><b>${esc(t.name)}</b>${bestBadge(t)}<span class="foot small"><span class="left ${isLow(t) ? "low" : ""}">${my(t.id).hidden ? "Hidden" : leftText(t).replace(" left", "")}</span>${cupOnly(t)}</span></span></button>`;
const optionList = (pairs, cur) => pairs.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(cur) ? "selected" : ""}>${esc(l)}</option>`).join("");
const stars = (n, attr) => `<div class="stars">${[1,2,3,4,5].map(i => `<button data-rate="${i}" ${attr} class="${i <= n ? "on" : ""}" aria-label="${i} out of 5" aria-pressed="${i === n}">★</button>`).join("")}</div>`;
const starRows = (rec, key, attr = "") => { const people = settings().people; return people.length ? `<div class="rates">${people.map(p => `<div class="rate" role="group" aria-label="${esc(p)}"><b>${esc(p)}</b>${stars(ratingOf(rec, p), `${attr} data-person="${esc(p)}" data-key="${esc(key + "/" + p)}"`)}</div>`).join("")}</div>` : stars(rec.rating, `${attr} data-key="${esc(key)}"`); };
const chip = (attr, on, label, n) => `<button class="chip" ${attr} aria-pressed="${on}">${label}${n === undefined ? "" : `<small>${n}</small>`}</button>`;

const ui = { tab:"today", kind:"one", chosen:null, pick:null, invented:null, q:"", type:"", mood:"", brand:"", stock:"", amount:"", sort:"brand", panel:false, mode:"",
  month:0, day:null, forgot:false, whose:"", phone:null };
