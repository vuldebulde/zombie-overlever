'use strict';
// ===== Fælles butik til alle spillene: mønter der gemmes, og opgraderinger man køber for dem =====
// Hvert spil har sin egen pung (sin egen nøgle i browserens hukommelse), fx Shop.create('mb_shop', VARER).
// En vare: { id, icon, name, desc, cost: [pris for trin 1, trin 2, ...] } – antal trin = antal priser.
// Eller uendelig: { id, icon, name, desc, endless: { base, mul } } – ingen top, pris = base · mul^trin (trin højst 999).
// Valgfrit group: 'Navn' – så viser butikken en overskrift før første vare i hver gruppe.

const Shop = (() => {
  const nat = v => (typeof v === 'number' && Number.isFinite(v) && v > 0) ? Math.floor(v) : 0;   // et helt tal ≥ 0
  const top = it => it.endless ? 999 : it.cost.length;                                     // højeste trin

  // læs det gemte – alt der ser forkert ud, bliver til 0 i stedet for at få spillet til at gå ned
  function read(key) {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(key)); } catch (e) { d = null; }
    const out = { coins: 0, lv: {} };
    if (!d || typeof d !== 'object') return out;
    out.coins = nat(d.coins);
    if (d.lv && typeof d.lv === 'object') for (const id in d.lv) { const n = nat(d.lv[id]); if (n) out.lv[id] = n; }
    return out;
  }

  function create(key, items) {
    const data = read(key);
    for (const id in data.lv) {                                    // fjern trin der ikke findes (længere)
      const it = items.find(i => i.id === id);
      if (!it) delete data.lv[id]; else data.lv[id] = Math.min(data.lv[id], top(it));
    }
    const save = () => { try { localStorage.setItem(key, JSON.stringify(data)); } catch (e) {} };
    const lv = id => data.lv[id] || 0;
    const find = id => items.find(i => i.id === id);
    function price(id) {
      const it = find(id);
      if (!it || (!it.endless && lv(id) >= it.cost.length)) return null;   // uendelige varer har altid en pris
      return it.endless ? Math.round(it.endless.base * Math.pow(it.endless.mul, lv(id))) : it.cost[lv(id)];
    }
    function buy(id) {
      const p = price(id);
      if (p === null || data.coins < p) return false;
      data.coins -= p; data.lv[id] = lv(id) + 1; save();
      return true;
    }
    function earn(n) { n = nat(n); if (n) { data.coins += n; save(); } }
    // til admin-panelet: køb alt med det samme, eller start forfra med en helt tom butik
    function maxAll() { for (const it of items) data.lv[it.id] = it.endless ? Math.max(lv(it.id), 25) : it.cost.length; save(); }
    function reset() { data.coins = 0; data.lv = {}; save(); }
    const fmt = n => n.toLocaleString('en-US');
    // hele kortet er én knap, så det er nemt at ramme med et almindeligt klik
    function html() {
      let group = null;
      return `<div class="shop-grid">${items.map(it => {
        const n = lv(it.id), p = price(it.id);
        const pips = it.endless ? `Lv ${n}` : '■'.repeat(n) + '□'.repeat(it.cost.length - n);
        const head = it.group && it.group !== group ? `<div class="shop-group">${(group = it.group)}</div>` : '';
        const cls = p === null ? ' max' : data.coins < p ? ' poor' : '';
        return `${head}<button class="shop-item${cls}" data-buy="${it.id}">
          <span class="shop-ic">${it.icon}</span>
          <span class="shop-txt"><b>${it.name}</b><span class="shop-desc">${it.desc}</span></span>
          <span class="shop-pips">${pips}</span>
          <span class="shop-price">${p === null ? 'MAX' : fmt(p) + ' 🪙'}</span>
        </button>`;
      }).join('')}</div>`;
    }
    return { items, get coins() { return data.coins; }, lv, price, buy, earn, maxAll, reset, html };
  }

  // tegn butikken i et element og køb når der klikkes på et kort
  function bind(el, shop, onBuy) {
    el.innerHTML = shop.html();
    el.onclick = e => {
      const b = e.target && e.target.closest ? e.target.closest('[data-buy]') : null;
      if (!b) return;
      const id = b.dataset.buy, ok = shop.buy(id);
      el.innerHTML = shop.html();
      if (onBuy) onBuy(id, ok);
    };
  }

  // fælles udseende – hvert spil kan give sin egen farve med --shop-accent
  if (typeof document !== 'undefined' && document.head && !document.getElementById('shop-css')) {
    const st = document.createElement('style');
    st.id = 'shop-css';
    st.textContent = `
      .shop-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 8px;
        width: min(1000px, 94vw); max-height: 62vh; overflow-y: auto; padding: 4px; margin: 8px 0 14px; }
      .shop-grid .shop-item { all: unset; box-sizing: border-box; display: grid; grid-template-columns: 40px 1fr auto;
        grid-template-rows: auto auto; column-gap: 10px; align-items: center; cursor: pointer; text-align: left;
        padding: 9px 12px; border-radius: 8px; background: rgba(0,0,0,.55); border: 2px solid var(--shop-accent, #c33);
        font: 14px system-ui, -apple-system, 'Segoe UI', sans-serif; color: #eee; letter-spacing: 0; }
      .shop-grid .shop-item:hover { background: rgba(255,255,255,.08); }
      .shop-grid .shop-item.poor { border-color: #444; opacity: .7; }
      .shop-grid .shop-item.max { border-color: #8a7a30; background: rgba(60,50,10,.5); cursor: default; }
      .shop-ic { grid-row: 1 / 3; font-size: 28px; text-align: center; }
      .shop-txt b { display: block; font-size: 15px; color: #fff; }
      .shop-desc { color: #bbb; font-size: 12.5px; }
      .shop-pips { grid-column: 3; grid-row: 1; color: var(--shop-accent, #c33); font-size: 13px; letter-spacing: 1px; text-align: right; }
      .shop-price { grid-column: 3; grid-row: 2; font-weight: 700; color: #ffd860; text-align: right; white-space: nowrap; }
      .shop-item.poor .shop-price { color: #999; }
      .shop-item.max .shop-price, .shop-item.max .shop-pips { color: #ffd860; }
      .shop-grid .shop-group { grid-column: 1 / -1; margin: 8px 2px 0; font: 700 13px system-ui, -apple-system, 'Segoe UI', sans-serif;
        letter-spacing: 2px; text-transform: uppercase; color: var(--shop-accent, #c33); }`;
    document.head.appendChild(st);
  }

  // samlet virkning af en uendelig vare: stiger hvert trin, men når aldrig loftet
  const asymp = (n, cap, r = 0.96) => cap * (1 - Math.pow(r, n));
  return { create, read, bind, asymp };
})();
