'use strict';
// ===== Fælles admin-panel til alle spillene =====
// Den der kender koden, bliver admin (huskes i browseren) og kan give sig selv mønter, købe hele butikken,
// slå "god mode" til og bruge spillets egne snyde-knapper. Det er IKKE rigtig sikkerhed – alt kører i browseren –
// men koden står ikke i klartekst her. Den nuværende kode er BRAINS (skift CODE_HASH for at få en anden kode).
//
// Brug i et spil:
//   Admin.on / Admin.god                    – er man admin? er god mode slået til?
//   Admin.ask(onOk)                         – kode-boks; onOk() kaldes når koden er rigtig
//   Admin.open({ title, shop, actions, onClose })
//      actions: [{ label: 'Kill all', fn: () => ..., toggle: () => bool (valgfri, viser ON/OFF) }]

const Admin = (() => {
  const CODE_HASH = 3884820228;                                     // = hash('BRAINS')
  const hash = s => { let x = 7; for (const c of s) x = (Math.imul(x, 31) + c.codePointAt(0)) >>> 0; return x; };
  const get = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const put = (k, v) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} };

  let on = get('admin_on') === '1';
  let god = on && get('admin_god') === '1';

  function tryCode(s) {
    if (typeof s !== 'string' || hash(s.trim().toUpperCase()) !== CODE_HASH) return false;
    on = true; put('admin_on', '1');
    return true;
  }
  function logout() { on = false; god = false; put('admin_on', null); put('admin_god', null); }
  function setGod(b) { god = !!b && on; put('admin_god', god ? '1' : null); }

  // ---------- selve boksen (én fælles DOM-boks oven over alt andet) ----------
  let box = null, view = null, msg = '', confirmReset = false, confirmT = 0;
  function ensureBox() {
    if (box) return box;
    if (!document.getElementById('admin-css')) {
      const st = document.createElement('style');
      st.id = 'admin-css';
      st.textContent = `
        #admin-box { position: fixed; inset: 0; z-index: 1000; display: none; align-items: center; justify-content: center;
          background: rgba(0,0,0,.6); font: 15px system-ui, -apple-system, 'Segoe UI', sans-serif; color: #eee; }
        #admin-box .adm { background: #15181d; border: 2px solid #4ad0ff; border-radius: 14px; padding: 18px 22px;
          width: min(560px, 92vw); max-height: 90vh; overflow-y: auto; box-shadow: 0 0 40px rgba(74,208,255,.35); text-align: left; }
        #admin-box h3 { margin: 0 0 4px; font-size: 22px; color: #4ad0ff; letter-spacing: 1px; }
        #admin-box .sub { color: #8a96a3; font-size: 13px; margin-bottom: 10px; }
        #admin-box .sec { color: #8a96a3; font-size: 12px; text-transform: uppercase; letter-spacing: 1px; margin: 12px 0 6px; }
        #admin-box .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 7px; }
        #admin-box button { all: unset; box-sizing: border-box; cursor: pointer; padding: 9px 12px; border-radius: 8px;
          background: #232a33; border: 1px solid #3a4652; color: #eee; text-align: center; font: inherit; }
        #admin-box button:hover { background: #2e3844; border-color: #4ad0ff; }
        #admin-box button.on { background: #12405a; border-color: #4ad0ff; color: #fff; }
        #admin-box button.warn { border-color: #a04040; color: #ffb0b0; }
        #admin-box button.main { background: #1d6f99; border-color: #4ad0ff; font-weight: 700; }
        #admin-box .msg { min-height: 20px; margin-top: 10px; color: #9fdf6a; font-size: 14px; }
        #admin-box .msg.bad { color: #ff7a7a; }
        #admin-box input { box-sizing: border-box; width: 100%; padding: 10px 12px; margin: 6px 0 10px; border-radius: 8px;
          border: 1px solid #3a4652; background: #0d1014; color: #fff; font: 18px system-ui, sans-serif; letter-spacing: 2px; }
        #admin-box .row { display: flex; gap: 8px; justify-content: flex-end; margin-top: 12px; }`;
      document.head.appendChild(st);
    }
    box = document.createElement('div');
    box.id = 'admin-box';
    document.body.appendChild(box);
    box.onclick = e => {
      const b = e.target && e.target.closest ? e.target.closest('[data-adm]') : null;
      if (b) press(b.dataset.adm);
    };
    // tasterne må ikke nå spillet, mens man skriver koden (fx Enter = start spil)
    box.onkeydown = e => {
      e.stopPropagation();
      if (e.key === 'Enter' && view && view.kind === 'ask') press('ok');
      if (e.key === 'Escape') press(view && view.kind === 'ask' ? 'cancel' : 'close');
    };
    box.onkeyup = e => e.stopPropagation();
    return box;
  }
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const btn = (key, label, cls = '') => `<button data-adm="${key}"${cls ? ` class="${cls}"` : ''}>${label}</button>`;
  const fmt = n => n.toLocaleString('en-US');

  function render() {
    const b = ensureBox();
    if (!view) { b.style.display = 'none'; b.innerHTML = ''; return; }
    b.style.display = 'flex';
    if (view.kind === 'ask') {
      b.innerHTML = `<div class="adm"><h3>🔑 ADMIN</h3><div class="sub">Type the admin code</div>
        <input type="password" autocomplete="off" spellcheck="false" placeholder="code">
        <div class="msg${msg ? ' bad' : ''}">${esc(msg)}</div>
        <div class="row">${btn('cancel', 'Cancel')}${btn('ok', 'OK', 'main')}</div></div>`;
      const inp = b.querySelector('input'); if (inp) { inp.value = ''; inp.focus(); }
      return;
    }
    const o = view.opts, s = o.shop;
    b.innerHTML = `<div class="adm"><h3>🛠 ADMIN · ${esc(o.title || '')}</h3>
      <div class="sub">Shop upgrades work from your next run.</div>
      ${s ? `<div class="sec">Coins & shop · you have 🪙 ${fmt(s.coins)}</div><div class="grid">
        ${btn('coins1k', '🪙 +1,000 coins')}${btn('coins10k', '🪙 +10,000 coins')}
        ${btn('max', '⭐ Max out shop')}${btn('reset', confirmReset ? '⚠ Click again to reset' : '🗑 Reset shop', 'warn')}</div>` : ''}
      <div class="sec">Cheats</div><div class="grid">
        ${btn('god', `🛡 God mode: ${god ? 'ON' : 'OFF'}`, god ? 'on' : '')}
        ${(o.actions || []).map((a, i) => {
          const t = a.toggle ? a.toggle() : null;
          return btn('a' + i, esc(a.label) + (t === null ? '' : `: ${t ? 'ON' : 'OFF'}`), t ? 'on' : '');
        }).join('')}</div>
      <div class="msg">${esc(msg)}</div>
      <div class="row">${btn('logout', '🚪 Log out', 'warn')}${btn('close', 'Close', 'main')}</div></div>`;
  }

  function press(key) {
    if (!view) return;
    const was = msg; msg = '';
    if (view.kind === 'ask') {
      if (key === 'cancel') return close();
      if (key === 'ok') {
        const inp = box.querySelector('input'), ok = tryCode(inp ? inp.value : '');
        if (!ok) { msg = 'Wrong code'; render(); return; }
        const cb = view.onOk; view = null; render();
        if (cb) cb();
      }
      return;
    }
    const o = view.opts, s = o.shop;
    if (key !== 'reset') confirmReset = false;
    if (key === 'close') return close();
    if (key === 'logout') { logout(); return close(); }
    if (key === 'god') { setGod(!god); msg = god ? 'God mode is ON – nothing can hurt you' : 'God mode is OFF'; }
    else if (key === 'coins1k' && s) { s.earn(1000); msg = '+1,000 coins'; }
    else if (key === 'coins10k' && s) { s.earn(10000); msg = '+10,000 coins'; }
    else if (key === 'max' && s) { s.maxAll(); msg = 'Every upgrade is maxed out'; }
    else if (key === 'reset' && s) {
      if (!confirmReset) { confirmReset = true; clearTimeout(confirmT); confirmT = setTimeout(() => { confirmReset = false; if (view) render(); }, 3000); }
      else { confirmReset = false; s.reset(); msg = 'The shop is reset'; }
    } else if (key[0] === 'a') {
      const a = (o.actions || [])[+key.slice(1)];
      if (a) { try { a.fn(); msg = '✓ ' + a.label; } catch (e) { msg = 'Error: ' + e.message; } }
    } else msg = was;
    render();
  }

  function close() {
    const cb = view && view.kind === 'panel' ? view.opts.onClose : view && view.onCancel;
    view = null; confirmReset = false; msg = ''; render();
    if (cb) cb();
  }
  function ask(onOk, onCancel) { msg = ''; view = { kind: 'ask', onOk, onCancel }; render(); }
  function open(opts) { msg = ''; confirmReset = false; view = { kind: 'panel', opts: opts || {} }; render(); }
  const isOpen = () => !!view;

  return { get on() { return on; }, get god() { return god; }, tryCode, logout, setGod, ask, open, close, isOpen };
})();
