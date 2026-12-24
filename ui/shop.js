"use strict";
// ---------- Shopping list ----------
function shopItems() {
  const rec = id => { const r = store.shop[id]; return r && !r.gone ? r : null; };
  const auto = TEAS.filter(t => !my(t.id).hidden && liked(t) && isLow(t) && !rec(t.id)).map(t => ({ id:t.id, tea:t, auto:true }));
  return [...auto, ...live("shop").filter(([id, r]) => !r.off && (BY[id] || r.text)).map(([id, r]) => ({ id, tea:BY[id], text:r.text }))];
}
const shopText = () => "Tea shopping list\n" + shopItems().map(x => "- " + (x.tea ? x.tea.brand + " " + x.tea.name : x.text)).join("\n");
function shop() {
  const items = shopItems();
  main.innerHTML = `<div class="head"><div><h1>Shopping list</h1><p class="soft">Favorites and teas rated 4 or 5 add themselves when 3 bags or fewer are left. For the others, Today asks at the last bag.</p></div>${items.length ? `<div class="row"><button class="btn" data-copy>Copy the list</button>${pc ? '<button class="btn" data-listqr>Show as QR code</button>' : ""}</div>` : ""}</div>
  <form class="row block" data-form="shop"><input name="text" maxlength="80" required placeholder="Something else to buy" aria-label="Something else to buy"><button class="btn">Add</button></form><div id="listqr"></div>
  ${items.length ? `<div class="list">${items.map(x => `<div class="item shop">${x.tea ? pic(x.tea) : "<span></span>"}<div>${x.tea ? `<span class="small soft">${esc(x.tea.brand)}</span><h3>${esc(x.tea.name)}</h3><span class="small soft">${leftText(x.tea)}${x.auto ? ", added automatically" : ""}</span>` : `<h3>${esc(x.text)}</h3>`}</div><div class="row"><button class="btn" data-bought="${x.id}">${x.tea && x.tea.pack ? "Bought a box" : "Bought"}</button><button class="btn" data-offlist="${x.id}">Remove</button></div></div>`).join("")}</div>` : `<p class="empty">Nothing to buy. Open any tea and press “Add to shopping list”.</p>`}`;
}
