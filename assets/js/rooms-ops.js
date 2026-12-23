/* Rooms app – operations screen. Used by staff.html (Katalin, Hungarian) and admin/rooms.html (Aviel, Hebrew).
   window.OPS_MODE = 'staff' | 'admin' must be set before this file loads. */
(function () {
  const MODE = window.OPS_MODE || 'staff';
  const ADMIN = MODE === 'admin';
  if (ADMIN) document.body.classList.add('adm');
  const LG = ADMIN ? 'he' : 'hu';
  const { sb, esc, eur, huf, itemName, STATUS, KIND, ROOM_ITEMS, INTEREST, EMERG, sysTr, translateAll, chime, siren, unlockAudio } = OC;
  const UNITS = ['r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7', 'r8', 'c1', 'c2'];
  const ALL = ['av'].concat(UNITS); // av = Aviel's own private unit, not a guest room
  const rn = id => id === 'av' ? 'A' : (id || '').replace(/\D/g, '');
  const ESCALATE_MS = 3 * 60 * 1000;

  const T = {
    hu: {
      avOn: '🟢 Elérhető vagy – a vendégek ezt látják', avOff: '🟡 Nem vagy elérhető · vissza: {t}', setOff: 'Nem vagyok elérhető', setOn: 'Újra elérhető vagyok', backT: 'Mikor jössz vissza?', m30: '30 perc', h1: '1 óra', h2: '2 óra', morning: 'Holnap 8:00', backAt: 'Pontos idő',
      title: 'Ozora Camp – Katalin', login: 'Belépés', email: 'E-mail', pw: 'Jelszó', badLogin: 'Hibás e-mail vagy jelszó.', notStaff: 'Ehhez a fiókhoz nincs hozzáférés.', logout: 'Kilépés',
      tOrders: 'Rendelések', tPre: 'Előrendelések', tChat: 'Üzenetek', tRooms: 'Szobák', tMenu: 'Étlap',
      soundOn: '🔔 Koppints ide a hang és az értesítések bekapcsolásához', awake: 'Képernyő ébren', noOrders: 'Nincs nyitott rendelés.', noPre: 'Nincs előrendelés.',
      room: '{n}. szoba', caravan: '{n}. lakókocsi', seenBtn: '👁 Láttam', progress: 'Folyamatban', ready: 'Kész ✓', outBtn: 'Elfogyott', backIn: 'Újra van',
      editTotal: 'Összeg módosítása', laundryPrice: 'Mosás ára', priceEur: 'Ár (€)', priceHuf: 'Ár (Ft)', save: 'Mentés', cancel: 'Mégse', origWas: 'eredeti: {o}',
      note: 'Megjegyzés', origNote: 'eredeti', for: 'Mikorra', ordered: 'Rendelte', phone: 'Telefon', total: 'Összesen',
      optLbl: 'Kiegészítők', chatPh: 'Írj üzenetet…', send: 'Küldés', quick: ['Máris viszem! 👍', '10 perc és kész.', 'Rendben ✓', 'Rendben, most intézem.', 'Hamarosan ott vagyok.', 'A mosás kész.', 'A meleg víz működik, kb. 10 percet kell várni.', 'Sajnos ez most nincs.', 'Köszönöm, szép napot! ☀️'],
      guests: 'Vendégek', bill: 'Számla', toPay: 'Fizetendő', paidLbl: 'Fizetve', payStatus: 'Fizetés', pay_owing: 'Tartozik', pay_partial: 'Részben fizetve', pay_paid: 'Fizetve',
      addPay: 'Befizetés rögzítése', amount: 'Összeg', currency: 'Pénznem', method: 'Mód', cash: 'Készpénz', card: 'Kártya', transfer: 'Átutalás', checkoutReq: 'Kijelentkezést kért',
      empty: 'Üres', available: 'Elérhető', soldOut: 'Elfogyott', emergency: 'VÉSZHELYZET', emAck: 'Láttam – megyek', newGuest: 'Új vendég', chatWith: 'Beszélgetés',
      saved: 'Mentve ✓', err: 'Hiba történt, próbáld újra.', none: '—', by: 'Feladó', staffName: 'Katalin', adminName: 'Aviel', sysName: 'Rendszer', today: 'Ma', tomorrow: 'Holnap', edited: 'módosítva'
    },
    he: {
      avOn: '🟢 קטלין זמינה', avOff: '🟡 קטלין לא זמינה · חוזרת ב־{t}',
      title: 'Ozora Camp – חדרים', login: 'כניסה', email: 'מייל', pw: 'סיסמה', badLogin: 'המייל או הסיסמה שגויים.', notStaff: 'לחשבון הזה אין הרשאה.', logout: 'יציאה',
      tOrders: 'הזמנות', tPre: 'הזמנות מראש', tChat: 'שיחות', tRooms: 'חדרים', tMenu: 'תפריט', tSettings: 'הגדרות', tQR: 'קודי QR',
      soundOn: '🔔 לחצו כאן כדי להפעיל צליל והתראות', awake: 'מסך ער', noOrders: 'אין הזמנות פתוחות.', noPre: 'אין הזמנות מראש.',
      room: 'חדר {n}', caravan: 'קרוואן {n}', seenBtn: '👁 ראיתי', progress: 'בטיפול', ready: 'מוכן ✓', outBtn: 'אזל', backIn: 'חזר למלאי',
      editTotal: 'שינוי סכום', laundryPrice: 'מחיר כביסה', priceEur: 'מחיר (€)', priceHuf: 'מחיר (Ft)', save: 'שמירה', cancel: 'ביטול', origWas: 'מקורי: {o}',
      note: 'הערה', origNote: 'מקור', for: 'לזמן', ordered: 'הזמין/ה', phone: 'טלפון', total: 'סה״כ',
      chatPh: 'כתבו הודעה…', send: 'שליחה', quick: ['אני בודק ✓', 'בסדר גמור ✓', 'קטלין בדרך'],
      guests: 'אורחים', bill: 'חשבון', toPay: 'לתשלום', paidLbl: 'שולם', payStatus: 'תשלום', pay_owing: 'חייב', pay_partial: 'חלקי', pay_paid: 'שולם',
      addPay: 'רישום תשלום', amount: 'סכום', currency: 'מטבע', method: 'אמצעי', cash: 'מזומן', card: 'כרטיס', transfer: 'העברה', checkoutReq: 'ביקשו צ׳ק־אאוט',
      empty: 'פנוי', available: 'זמין', soldOut: 'אזל', emergency: 'חירום', emAck: 'ראיתי', newGuest: 'אורח חדש התחבר', chatWith: 'שיחה',
      saved: 'נשמר ✓', err: 'משהו השתבש, נסו שוב.', none: '—', by: 'שולח', staffName: 'קטלין', adminName: 'אביאל', sysName: 'מערכת', today: 'היום', tomorrow: 'מחר', edited: 'שונה',
      okGuest: 'תקין', removeGuest: 'מחיקה', removeQ: 'להוציא את {n} מהחדר?', reset: 'איפוס חדר', resetQ: 'לאפס את {r}? כל האורחים יוצאו מהחדר. ההיסטוריה נשמרת בארכיון.',
      escalated: '🚨 קטלין לא אישרה כבר {m} דק׳!', lateT: '{n} הזמנות מחכות יותר מ־15 דק׳ וקטלין עוד לא ראתה', notSeenYet: 'קטלין עוד לא ראתה', seenBy: 'קטלין ראתה ✓', callK: 'התקשר לקטלין', callG: 'התקשר לאורח',
      menuT: 'ניהול תפריט', optT: 'תוספות לבחירה', optHint: 'למשל: גבינה, חמאה, סלט. לכל תוספת אפשר מחיר, גם 0. הלקוח בוחר תוספות כשמזמין את המנה.', optAdd: 'תוספת', optName: 'שם התוספת', optDel: 'מחיקה', addItem: 'פריט חדש', cat: 'קטגוריה', cat_food: 'אוכל', cat_drink: 'שתייה', cat_snack: 'חטיפים', cat_extra: 'אקסטרות', nameHe: 'שם בעברית', nameEn: 'אנגלית', nameEs: 'ספרדית', nameHu: 'הונגרית', autoTr: 'תרגום אוטומטי מעברית', activeLbl: 'מוצג בתפריט', del: 'הסתרה',
      infoT: 'מידע לאורחים', kPhone: 'טלפון קטלין', aPhone: 'טלפון אביאל', rate: 'שער: פורינט ליורו', wifiName: 'שם Wi‑Fi', wifiPass: 'סיסמת Wi‑Fi', festival: 'הפסטיבל', hot_water: 'מים חמים', fan: 'מאוורר', checkout: 'צ׳ק־אאוט', visitors: 'מבקרים', trash: 'פחים', shop: 'מאפייה וסופר', taxi: 'מוניות והסעות', langHe: 'עברית', langEn: 'English', langEs: 'Español',
      qrT: 'קודי QR לחדרים', qrP: 'הדפיסו ותלו בכל חדר. האורח סורק עם המצלמה, כותב שם וטלפון ונכנס.', print: 'הדפסה', archive: 'ארכיון'
    }
  };
  const t = (k, v) => { let s = (T[LG][k] ?? T.hu[k] ?? k); if (v && typeof s === 'string') for (const x in v) s = s.split('{' + x + '}').join(v[x]); return s; };
  const unitName = id => { if (id === 'av') return LG === 'he' ? 'אביאל (פרטי)' : 'Aviel (tulajdonos)'; const n = (id || '').replace(/\D/g, ''); return id && id[0] === 'c' ? t('caravan', { n }) : t('room', { n }); };
  const $ = id => document.getElementById(id);

  let D = { stays: [], guests: [], orders: [], messages: [], payments: [], menu: [], info: {} };
  const lateNotified = new Set(); let view = ADMIN ? 'home' : 'orders', chatStay = null, soundOk = false, wake = null, lastSeen = { orders: null, msgs: null, guests: null }, sirenTimer = null, booted = false;

  /* ---------- UI shell ---------- */
  function toast(m, err) { const el = $('toast'); el.textContent = m; el.className = 'toast' + (err ? ' err' : ''); el.hidden = false; clearTimeout(toast._t); toast._t = setTimeout(() => el.hidden = true, 3200); }
  function modal(title, html, onMount) {
    const r = $('modal'); r.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><div class="pane"><div class="hd"><h2 style="margin:0">${esc(title)}</h2><button class="x" data-close aria-label="close">×</button></div>${html}</div></div>`;
    const ov = r.firstElementChild; ov.addEventListener('click', e => { if (e.target === ov || e.target.closest('[data-close]')) r.innerHTML = ''; }); if (onMount) onMount(ov);
  }
  const closeModal = () => $('modal').innerHTML = '';
  /* keyboard shortcuts on a computer: 1–5 switch tabs, Esc closes a window, / jumps to the message box (never while typing) */
  document.addEventListener('keydown', e => {
    if (ADMIN && (e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) { e.preventDefault(); palette(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target || {}).tagName || '');
    if (e.key === 'Escape' && $('modal').innerHTML) { closeModal(); return; }
    if (typing) return;
    const tabs = [...document.querySelectorAll('#nav [data-v]')];
    if (/^[1-9]$/.test(e.key) && tabs[+e.key - 1]) { e.preventDefault(); tabs[+e.key - 1].click(); return; }
    if (e.key === '/' && $('cf')) { e.preventDefault(); $('cf').msg.focus(); }
  });
  /* in-app question instead of the browser's pop-up */
  const ask = (text, okLabel) => new Promise(res => modal('', `<p style="margin:2px 0 16px;font-size:17px;font-weight:400">${esc(text)}</p><div class="two"><button class="btn b-ghost" data-close>${esc(t('cancel'))}</button><button class="btn b-red" id="askOk">${esc(okLabel)}</button></div>`, ov => { ov.querySelector('#askOk').onclick = () => { closeModal(); res(true); }; }));
  function setBadge(n) { try { if (!('setAppBadge' in navigator)) return; n ? navigator.setAppBadge(n) : navigator.clearAppBadge(); } catch (e) { } }

  /* ---------- auth ---------- */
  async function boot() {
    document.title = t('title');
    if (!sb) { $('app').innerHTML = '<div class="card">Offline</div>'; return; }
    const { data } = await sb.auth.getSession();
    if (!data.session) return loginView();
    const { data: ok } = await sb.rpc(ADMIN ? 'is_admin' : 'is_staff');
    if (!ok) { await sb.auth.signOut(); return loginView(t('notStaff')); }
    $('app').innerHTML = '<div class="sk" style="height:56px"></div><div class="sk" style="height:150px"></div><div class="sk" style="height:150px"></div><div class="sk" style="height:150px"></div>';
    start();
  }
  function loginView(msg) {
    $('nav').hidden = true;
    $('app').innerHTML = `<form class="card" id="lf" style="max-width:420px;margin:0 auto"><h2>${esc(t('login'))}</h2>
      <label class="field">${esc(t('email'))}<input class="in" name="email" type="email" autocomplete="username" dir="ltr" required></label>
      <label class="field">${esc(t('pw'))}<input class="in" name="pw" type="password" autocomplete="current-password" dir="ltr" required></label>
      <div class="small" style="color:var(--bad);margin-top:8px" id="lerr">${esc(msg || '')}</div><button class="btn b-sage" style="margin-top:12px">${esc(t('login'))}</button></form>`;
    $('lf').addEventListener('submit', async e => {
      e.preventDefault(); const f = e.target; const { error } = await sb.auth.signInWithPassword({ email: f.email.value.trim(), password: f.pw.value });
      if (error) { $('lerr').textContent = t('badLogin'); return; } boot();
    });
  }

  /* ---------- data ---------- */
  async function load() {
    const { data: stays } = await sb.from('room_stays').select('*').is('ended_at', null);
    const ids = (stays || []).map(s => s.id); const inIds = ids.length ? ids : ['00000000-0000-0000-0000-000000000000'];
    const [g, o, m, p, mn, st, ks, cm, uc] = await Promise.all([
      sb.from('room_guests').select('*').in('stay_id', inIds).order('created_at'),
      sb.from('room_orders').select('*').in('stay_id', inIds).order('created_at', { ascending: false }),
      sb.from('room_messages').select('*').in('stay_id', inIds).order('created_at'),
      sb.from('room_payments').select('*').in('stay_id', inIds).order('created_at'),
      ADMIN ? sb.from('menu_items').select('*').order('category').order('sort').order('name_he') : sb.from('menu_items').select('*').eq('active', true).order('category').order('sort'),
      sb.from('app_settings').select('value').eq('key', 'room_info').maybeSingle(),
      sb.from('app_settings').select('value').eq('key', 'katalin_status').maybeSingle(),
      sb.from('community_messages').select('*').eq('removed', false).order('created_at').limit(200),
      sb.from('unit_clean').select('*')
    ]);
    D = { stays: stays || [], guests: g.data || [], orders: o.data || [], messages: m.data || [], payments: p.data || [], menu: mn.data || [], info: (st.data && st.data.value) || {}, status: (ks && ks.data && ks.data.value) || null, camp: (cm && cm.data) || [], clean: (uc && uc.data) || [] };
    alerts(); render();
  }
  let reloadT = null; const reload = () => { clearTimeout(reloadT); reloadT = setTimeout(load, 250); };

  /* ---------- alerts: sound, vibration, system notification ---------- */
  function notify(title, body, urgent) {
    try { navigator.vibrate && navigator.vibrate(urgent ? [400, 150, 400, 150, 400] : [150, 80, 150]); } catch (e) { }
    if (soundOk) urgent ? siren() : chime();
    if (document.visibilityState !== 'visible' && 'Notification' in window && Notification.permission === 'granted' && navigator.serviceWorker) {
      navigator.serviceWorker.ready.then(r => r.showNotification(title, { body, tag: urgent ? 'em' : 'oc' + Date.now(), renotify: true, requireInteraction: !!urgent, vibrate: urgent ? [400, 150, 400, 150, 400] : [150, 80, 150], icon: (ADMIN ? '../' : '') + 'assets/icons/icon-192.png', data: { url: location.href } })).catch(() => { });
    }
  }
  function alerts() {
    const ordersNow = new Set(D.orders.map(o => o.id)), msgsNow = new Set(D.messages.filter(m => m.sender === 'guest').map(m => m.id)), guestsNow = new Set(D.guests.map(g => g.id));
    if (booted) {
      for (const o of D.orders) if (!lastSeen.orders.has(o.id)) {
        const em = o.kind === 'emergency';
        if (!ADMIN || em) notify(em ? '🚨 ' + t('emergency') + ' – ' + unitName(o.unit_id) : unitName(o.unit_id) + ': ' + orderTitle(o), em ? (EMERG[o.subtype] || EMERG.urgent)[LG] : (o.note_tr && o.note_tr[LG]) || o.note || '', em);
      }
      for (const m of D.messages) if (m.sender === 'guest' && !lastSeen.msgs.has(m.id)) notify('💬 ' + unitName(m.unit_id), (m.tr && m.tr[LG]) || m.body);
      if (ADMIN) for (const g of D.guests) if (!lastSeen.guests.has(g.id)) notify('👤 ' + t('newGuest') + ' – ' + unitName(g.unit_id), g.name + ' · ' + g.phone);
    }
    if (ADMIN) for (const o of D.orders) if (o.kind !== 'emergency' && o.status === 'sent' && !o.seen_at && Date.now() - new Date(o.created_at) > 15 * 60e3 && !lateNotified.has(o.id)) { lateNotified.add(o.id); if (booted) notify('⏱ ' + unitName(o.unit_id), orderTitle(o)); }
    for (const o of D.orders) if (o.kind === 'emergency' && !o.seen_at && Date.now() - new Date(o.created_at) > ESCALATE_MS && ADMIN && !lateNotified.has('e' + o.id)) { lateNotified.add('e' + o.id); notify('🚨 ' + t('emergency') + ' – ' + unitName(o.unit_id), t('notSeenYet'), true); }
    lastSeen = { orders: ordersNow, msgs: msgsNow, guests: guestsNow }; booted = true;
    loopSiren();
  }
  function pendingEmergencies() {
    return D.orders.filter(o => o.kind === 'emergency' && !o.seen_at && o.status !== 'cancelled' && (!ADMIN || Date.now() - new Date(o.created_at) > ESCALATE_MS));
  }
  function loopSiren() {
    clearInterval(sirenTimer);
    if (pendingEmergencies().length) sirenTimer = setInterval(() => { if (!pendingEmergencies().length) return clearInterval(sirenTimer); if (soundOk) siren(); try { navigator.vibrate && navigator.vibrate([400, 150, 400]); } catch (e) { } render(); }, 5000);
  }

  /* ---------- helpers ---------- */
  const guestById = id => D.guests.find(g => g.id === id);
  const stayById = id => D.stays.find(s => s.id === id);
  const fTime = s => new Date(s).toLocaleTimeString(LG === 'he' ? 'he-IL' : 'hu-HU', { hour: '2-digit', minute: '2-digit' });
  function fWhen(s) {
    const d = new Date(s), n = new Date(); const day = d.toDateString() === n.toDateString() ? t('today') : (new Date(n.getTime() + 864e5).toDateString() === d.toDateString() ? t('tomorrow') : d.toLocaleDateString(LG === 'he' ? 'he-IL' : 'hu-HU', { weekday: 'short', day: 'numeric', month: 'numeric' }));
    return day + ' ' + fTime(s);
  }
  function orderTitle(o) {
    if (o.kind === 'menu') return (o.items || []).filter(i => !i.out).map(i => itemName(i, LG) + OC.optText(i, LG) + ' × ' + i.qty).join(', ');
    if (o.kind === 'room' || o.kind === 'task') return (o.items || []).map(i => itemName(i, LG) + (i.qty > 1 ? ' × ' + i.qty : '')).join(', ');
    if (o.kind === 'interest') return KIND.interest[LG] + ((INTEREST[o.subtype] || {})[LG] || '');
    if (o.kind === 'emergency') return (EMERG[o.subtype] || EMERG.urgent)[LG];
    return KIND[o.kind][LG];
  }
  const noteText = o => o.note ? ((o.note_tr && o.note_tr[LG]) || o.note) : '';
  function totals(stayId) {
    let e = 0, h = 0; for (const o of D.orders) { if (o.stay_id !== stayId || ['cancelled', 'out_of_stock'].includes(o.status)) continue; e += +o.total_eur || 0; h += +o.total_huf || 0; }
    let pe = 0, ph = 0; for (const p of D.payments) { if (p.stay_id !== stayId) continue; if (p.currency === 'EUR') pe += +p.amount; else ph += +p.amount; }
    const rate = +D.info.huf_per_eur || 400; const due = Math.max(0, e - pe - ph / rate); return { e, h, pe, ph, due, dueHuf: Math.round(due * rate) };
  }
  async function upd(table, id, patch) { const { error } = await sb.from(table).update(patch).eq('id', id); if (error) { toast(t('err'), true); throw error; } }
  async function sysMsg(o, key, vars) {
    const tr = sysTr(key, vars); await sb.from('room_messages').insert({ stay_id: o.stay_id, unit_id: o.unit_id, sender: 'system', lang: 'hu', body: tr.hu, tr });
  }

  /* ---------- render ---------- */
  function navItems() {
    const n = [['orders', t('tOrders')], ['pre', t('tPre')], ['chat', t('tChat')], ['camp', LG === 'he' ? 'צ׳אט המתחם' : 'Közös chat'], ['rooms', t('tRooms')], ['menu', t('tMenu')]];
    if (ADMIN) { n.unshift(['home', 'המתחם עכשיו']); n.push(['apts', '🏠 דירות'], ['rvs', '🚐 קרוואנים'], ['settings', t('tSettings')], ['qr', t('tQR')]); }
    return n;
  }
  // apartments (separate app, same admin): count what needs Aviel, shown on the "דירות" tab
  let aptCount = 0;
  async function aptBadge() {
    if (!ADMIN) return;
    try {
      const [i, m] = await Promise.all([
        sb.from('apt_issues').select('id', { count: 'exact', head: true }).eq('status', 'open'),
        sb.from('apt_messages').select('id', { count: 'exact', head: true }).in('channel', ['guest_admin', 'host_admin']).neq('sender', 'admin').is('seen_admin_at', null)]);
      const n = (i.count || 0) + (m.count || 0); if (n !== aptCount) { aptCount = n; if (D) render(); }
    } catch (e) { }
  }
  if (ADMIN) { setTimeout(aptBadge, 1500); setInterval(aptBadge, 60000); }
  function render() {
    const nav = $('nav'); nav.hidden = false;
    const preCount = D.orders.filter(o => o.scheduled_for && ['sent', 'in_progress'].includes(o.status)).length;
    setBadge(D.orders.filter(o => o.status === 'sent' && !o.seen_at).length + D.messages.filter(m => m.sender === 'guest' && 'read_at' in m && !m.read_at).length);
    const newMsgs = D.messages.filter(m => m.sender === 'guest' && Date.now() - new Date(m.created_at) < 15 * 60e3).length;
    nav.innerHTML = navItems().map(([k, l]) => `<button data-v="${k}" ${view === k ? 'aria-current="page"' : ''}>${esc(l)}${k === 'pre' && preCount ? ` <span class="cnt">${preCount}</span>` : ''}${k === 'chat' && newMsgs ? ` <span class="cnt">${newMsgs}</span>` : ''}${k === 'apts' && aptCount ? ` <span class="cnt">${aptCount}</span>` : ''}</button>`).join('');
    nav.querySelectorAll('[data-v]').forEach(b => b.onclick = () => { if (b.dataset.v === 'apts') { location.href = 'apts.html'; return; } if (b.dataset.v === 'rvs') { location.href = 'apts.html?k=mh'; return; } view = b.dataset.v; render(); scrollTo({ top: 0 }); const a = $('app'); a.classList.remove('enter'); void a.offsetWidth; a.classList.add('enter'); clearTimeout(render._t); render._t = setTimeout(() => a.classList.remove('enter'), 260); });
    $('sub').textContent = D.stays.filter(x => x.unit_id !== 'av').length + ' / ' + UNITS.length + ' · ' + new Date().toLocaleDateString(LG === 'he' ? 'he-IL' : 'hu-HU', { weekday: 'long', day: 'numeric', month: 'long' });
    let top = '';
    if (!soundOk && !(('Notification' in window) && Notification.permission === 'granted')) top += `<button class="banner" id="soundBtn" style="width:100%;border:0;text-align:start">${esc(t('soundOn'))}</button>`;
    top += statusBar() + emergencyBanner() + (ADMIN ? newGuestBanner() + (view === 'home' ? '' : lateBanner()) : '');
    const views = { camp: vCamp, home: vHome, orders: vOrders, pre: vPre, chat: vChat, rooms: vRooms, menu: ADMIN ? vMenuAdmin : vMenu, settings: vSettings, qr: vQR };
    OC.keepUI($('app'), () => { $('app').innerHTML = top + '<div id="v"></div>'; views[view]($('v')); });
    const sbn = $('soundBtn'); if (sbn) sbn.onclick = enableSound;
    const stb = $('stBtn'); if (stb) stb.onclick = () => available() ? awayModal() : setStatus(true, null);
    const spb = $('supBtn'); if (spb) spb.onclick = supplyModal;
    bindEmergency();
    if (ADMIN) bindNewGuest();
  }
  /* ---------- Katalin: available / back at ---------- */
  const available = () => { const st = D.status; return !st || st.available || (st.back_at && new Date(st.back_at) <= new Date()); };
  const fBack = iso => { const d = new Date(iso); return (d.toDateString() === new Date().toDateString() ? '' : d.toLocaleDateString(LG === 'he' ? 'he-IL' : 'hu-HU', { weekday: 'short' }) + ' ') + fTime(iso); };
  function statusBar() {
    const on = available();
    const last = ADMIN ? lastKatalin() : null;
    return `<div class="status ${on ? 'on' : 'off'}"><span style="flex:1">${esc(on ? t('avOn') : t('avOff', { t: fBack(D.status.back_at) }))}${last ? ` <span style="opacity:.8">· הגיבה לאחרונה ${esc(ago(last))}</span>` : ''}</span>${ADMIN ? '' : `<button class="btn b-ghost b-sm" id="stBtn">${esc(on ? t('setOff') : t('setOn'))}</button>`}</div>${ADMIN ? '' : `<button class="btn b-ghost" id="supBtn" style="width:100%;margin-bottom:12px">📦 ${HU ? 'Elfogyott valami – szólok Avielnek' : 'נגמר משהו במלאי'}</button>`}`;
  }
  async function setStatus(av, backAt) {
    D.status = { available: av, back_at: backAt }; closeModal(); render();
    const { error } = await sb.rpc('set_staff_status', { p_available: av, p_back_at: backAt }); if (error) toast(t('err'), true);
  }
  function awayModal() {
    const now = Date.now(); const morning = new Date(); morning.setDate(morning.getDate() + 1); morning.setHours(8, 0, 0, 0);
    const opts = [['m30', now + 30 * 60e3], ['h1', now + 60 * 60e3], ['h2', now + 120 * 60e3], ['morning', morning.getTime()]];
    modal(t('backT'), `<div class="chips">${opts.map(([k, v]) => `<button class="chip" data-back="${v}">${esc(t(k))}</button>`).join('')}</div>
      <label class="field">${esc(t('backAt'))}<input class="in" type="time" name="bt"></label><button class="btn b-sage" id="btSave" style="margin-top:12px;width:100%">${esc(t('save'))}</button>`, ov => {
      ov.querySelectorAll('[data-back]').forEach(b => b.onclick = () => setStatus(false, new Date(+b.dataset.back).toISOString()));
      ov.querySelector('#btSave').onclick = () => { const v = ov.querySelector('[name=bt]').value; if (!v) return; const [h, m] = v.split(':').map(Number); const d = new Date(); d.setHours(h, m, 0, 0); if (d < new Date()) d.setDate(d.getDate() + 1); setStatus(false, d.toISOString()); };
    });
  }
  function emergencyBanner() {
    const list = D.orders.filter(o => o.kind === 'emergency' && o.status !== 'cancelled' && (!o.seen_at || Date.now() - new Date(o.created_at) < 20 * 60e3));
    return list.map(o => {
      const g = guestById(o.guest_id) || {}; const mins = Math.floor((Date.now() - new Date(o.created_at)) / 60000);
      const esc8 = ADMIN && !o.seen_at && Date.now() - new Date(o.created_at) > ESCALATE_MS;
      const kp = (D.info.katalin_phone || '').replace(/[^\d+]/g, '');
      return `<div class="alert ${o.seen_at ? 'acked' : ''}"><div style="display:flex;justify-content:space-between;gap:8px"><b>🚨 ${esc(t('emergency'))} · ${esc(unitName(o.unit_id))}</b><span class="small">${fTime(o.created_at)}</span></div>
      <div>${esc((EMERG[o.subtype] || EMERG.urgent)[LG])} · ${esc(g.name || '')}</div>
      ${ADMIN ? `<div class="small">${o.seen_at ? esc(t('seenBy')) : esc(esc8 ? t('escalated', { m: mins }) : t('notSeenYet'))}</div>` : ''}
      <div class="bt">${!o.seen_at ? `<button class="btn" data-ack="${o.id}">${esc(t('emAck'))}</button>` : ''}${g.phone ? `<a class="btn" href="tel:${esc(g.phone.replace(/[^\d+]/g, ''))}">📞 ${esc(ADMIN ? t('callG') : g.name)}</a>` : ''}${ADMIN && kp ? `<a class="btn" href="tel:${esc(kp)}">📞 ${esc(t('callK'))}</a>` : ''}</div></div>`;
    }).join('');
  }
  function bindEmergency() { document.querySelectorAll('[data-ack]').forEach(b => b.onclick = async () => { b.disabled = true; const o = D.orders.find(x => x.id === b.dataset.ack); if (o) { o.seen_at = new Date().toISOString(); o.status = 'in_progress'; loopSiren(); render(); } await upd('room_orders', b.dataset.ack, { seen_at: new Date().toISOString(), status: 'in_progress', updated_at: new Date().toISOString() }); load(); }); }
  function lateBanner() {
    const late = D.orders.filter(o => o.kind !== 'emergency' && o.status === 'sent' && !o.seen_at && Date.now() - new Date(o.created_at) > 15 * 60e3);
    return late.length ? `<div class="banner" style="background:var(--bad-bg);color:var(--bad)">⏱ ${esc(t('lateT', { n: late.length }))}: ${late.map(o => esc(unitName(o.unit_id)) + ' · ' + esc(orderTitle(o))).join(' | ')}</div>` : '';
  }
  function newGuestBanner() {
    return D.guests.filter(g => !g.seen_by_admin && !g.removed).map(g => `<div class="banner" style="justify-content:space-between;flex-wrap:wrap"><span>👤 ${esc(t('newGuest'))}: <b style="font-weight:500">${esc(g.name)}</b> · ${esc(unitName(g.unit_id))} · <span class="num">${esc(g.phone)}</span> · ${g.people}</span><span style="display:flex;gap:6px"><button class="btn b-sage b-sm" data-gok="${g.id}">${esc(t('okGuest'))}</button><button class="btn b-red b-sm" data-gdel="${g.id}" data-n="${esc(g.name)}">${esc(t('removeGuest'))}</button></span></div>`).join('');
  }
  function bindNewGuest() {
    document.querySelectorAll('[data-gok]').forEach(b => b.onclick = async () => { await upd('room_guests', b.dataset.gok, { seen_by_admin: true }); load(); });
    document.querySelectorAll('[data-gdel]').forEach(b => b.onclick = async () => { if (!await ask(t('removeQ', { n: b.dataset.n }), t('removeGuest'))) return; await upd('room_guests', b.dataset.gdel, { removed: true, seen_by_admin: true }); load(); });
  }

  /* ================= Aviel: "the camp now" home, room panel, search ================= */
  const ago = iso => { const m = Math.max(0, Math.round((Date.now() - new Date(iso)) / 60000)); return m < 1 ? 'עכשיו' : m < 60 ? `לפני ${m} דק׳` : m < 1440 ? `לפני ${Math.round(m / 60)} שע׳` : `לפני ${Math.round(m / 1440)} ימים`; };
  function lastKatalin() {
    let t0 = 0;
    for (const m of D.messages) if (m.sender === 'staff') t0 = Math.max(t0, +new Date(m.created_at));
    for (const o of D.orders) { if (o.seen_at) t0 = Math.max(t0, +new Date(o.seen_at)); if (o.updated_at && o.status !== 'sent') t0 = Math.max(t0, +new Date(o.updated_at)); }
    return t0 ? new Date(t0).toISOString() : null;
  }
  const isOpenReq = o => ['sent', 'in_progress'].includes(o.status) && o.kind !== 'emergency' && !(o.scheduled_for && new Date(o.scheduled_for) > Date.now() + 30 * 60e3);
  function unitInfo(u) {
    const s = D.stays.find(x => x.unit_id === u); if (!s) return { u, st: 'free', gs: [], open: [], unread: 0, due: 0 };
    const gs = D.guests.filter(g => g.stay_id === s.id && !g.removed);
    const open = D.orders.filter(o => o.stay_id === s.id && isOpenReq(o));
    const em = D.orders.find(o => o.stay_id === s.id && o.kind === 'emergency' && o.status !== 'cancelled' && !o.seen_at);
    const unread = D.messages.filter(m => m.stay_id === s.id && m.sender === 'guest' && 'read_at' in m && !m.read_at).length;
    const due = totals(s.id).due;
    const st = em ? 'em' : (open.length || s.checkout_requested_at || unread) ? 'open' : 'busy';
    return { u, s, gs, open, em, unread, due, st };
  }
  function vHome(el) {
    const infos = ALL.map(unitInfo); const occ = infos.filter(i => i.s && i.u !== 'av');
    const open = D.orders.filter(isOpenReq); const oldest = open.reduce((m, o) => Math.max(m, Date.now() - new Date(o.created_at)), 0);
    const unreadU = occ.filter(i => i.unread); const unread = unreadU.reduce((n, i) => n + i.unread, 0);
    const dueU = occ.filter(i => i.due > 0.01); const due = dueU.reduce((n, i) => n + i.due, 0); const rate = +D.info.huf_per_eur || 400;
    const kpi = (lbl, big, sub, extra = '') => `<div class="kpi"><div class="kl">${esc(lbl)}</div><div class="kb">${big}</div>${extra}<div class="ks">${esc(sub)}</div></div>`;
    const tile = i => {
      const g = i.gs && i.gs[0];
      const meta = !i.s ? (cleanOf(i.u).needs_clean ? 'מחכה לניקיון' : 'מוכן לאורחים') : i.em ? 'חירום · ' + ago(i.em.created_at) : i.s.checkout_requested_at ? 'ביקש צ׳ק־אאוט' : i.open.length ? orderTitle(i.open[0]).slice(0, 34) + ' · ' + ago(i.open[0].created_at) : i.due > 0.01 ? 'חייב ' + eur(i.due) : 'שילם הכל';
      const badge = !i.s && cleanOf(i.u).needs_clean ? '🧹' : i.em ? '🚨' : i.s && i.s.checkout_requested_at ? '🧾' : i.open.length ? '⏱ ' + i.open.length : i.unread ? '💬 ' + i.unread : '';
      return `<button class="utile u-${i.st}" data-unit="${i.u}"><span class="ut"><b>${esc(unitName(i.u))}</b><span>${badge}</span></span><span class="ug">${i.s ? esc((g ? g.name : '') + ' · ' + i.gs.reduce((n, x) => n + (+x.people || 1), 0)) : 'פנוי'}</span><span class="um">${esc(meta)}</span></button>`;
    };
    el.innerHTML = `<div class="hhead"><div><h2 style="margin:0">${esc(greet())} אביאל</h2><div class="muted small">${esc(new Date().toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'long' }))} · ${occ.length} מתוך ${UNITS.length} יחידות תפוסות</div></div>
      <button class="search" id="pal"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg><span>חיפוש חדר, אורח, טלפון…</span><kbd>⌘K</kbd></button></div>
      <div class="kpis">${kpi('תפוסה', `${occ.length}<small> / ${UNITS.length}</small>`, occ.length ? `${occ.reduce((n, i) => n + i.gs.reduce((a, x) => a + (+x.people || 1), 0), 0)} אורחים במתחם` : 'המתחם ריק', `<div class="bar"><i style="width:${Math.round(occ.length / UNITS.length * 100)}%"></i></div>`)}
      ${kpi('בקשות פתוחות', open.length, open.length ? 'הוותיקה מחכה ' + Math.round(oldest / 60000) + ' דק׳' : 'הכל מטופל ✓')}
      ${kpi('הודעות שלא נקראו', unread, unread ? unreadU.map(i => unitName(i.u)).join(', ') : 'קטלין קראה הכל')}
      ${kpi('ממתין לגבייה', eur(due), due ? huf(Math.round(due * rate)) + ' · ' + dueU.length + ' יחידות' : 'אין חובות')}</div>
      <div class="hgrid"><section class="card hmap"><div class="hrow"><h3 style="margin:0">מפת המתחם</h3><span class="legend"><i class="u-free"></i>פנוי <i class="u-busy"></i>תפוס <i class="u-open"></i>בקשה פתוחה <i class="u-em"></i>חירום</span></div>
        <div class="umap">${infos.map(tile).join('')}</div></section>
        <section class="card hfeed"><div class="hrow"><h3 style="margin:0">מה קורה עכשיו</h3><span class="live"><i></i>חי</span></div>${feedHtml()}</section></div>`;
    el.querySelectorAll('[data-unit]').forEach(b => b.onclick = () => roomSheet(b.dataset.unit));
    el.querySelector('#pal').onclick = palette;
  }
  function greet() { const h = new Date().getHours(); return h < 5 ? 'לילה טוב' : h < 12 ? 'בוקר טוב' : h < 17 ? 'צהריים טובים' : h < 21 ? 'ערב טוב' : 'לילה טוב'; }
  function feedHtml() {
    const ev = [];
    const gName = id => (guestById(id) || {}).name || '';
    for (const c of D.clean) if (c.cleaned_at) ev.push({ t: c.cleaned_at, i: '✨', c: 'f-sage', u: c.unit_id, x: `${unitName(c.unit_id)} נוקה` });
    for (const g of D.guests) if (!g.removed) ev.push({ t: g.created_at, i: '👤', c: 'f-sage', u: g.unit_id, x: `${g.name} נכנס/ה ל${unitName(g.unit_id)} · ${g.people || 1} אנשים` });
    for (const o of D.orders) {
      if (o.kind === 'emergency') ev.push({ t: o.created_at, i: '🚨', c: 'f-red', u: o.unit_id, x: `${unitName(o.unit_id)} · חירום: ${orderTitle(o)}` });
      else if (o.kind === 'checkout') ev.push({ t: o.created_at, i: '🧾', c: 'f-amber', u: o.unit_id, x: `${unitName(o.unit_id)} ביקש צ׳ק־אאוט` });
      else ev.push({ t: o.created_at, i: o.kind === 'menu' ? '🍽' : o.kind === 'laundry' ? '👕' : o.kind === 'room' ? '🧺' : '❓', c: 'f-sage', u: o.unit_id, x: `${unitName(o.unit_id)} · ${gName(o.guest_id)}: ${orderTitle(o)}` });
      if (o.status === 'ready' && o.updated_at) ev.push({ t: o.updated_at, i: '✓', c: 'f-ok', u: o.unit_id, x: `קטלין סימנה מוכן: ${orderTitle(o)} · ${unitName(o.unit_id)}` });
      if (o.kind === 'emergency' && o.seen_at) ev.push({ t: o.seen_at, i: '✓', c: 'f-ok', u: o.unit_id, x: `קטלין אישרה את החירום ב${unitName(o.unit_id)}` });
    }
    for (const p of D.payments) { const s = stayById(p.stay_id); ev.push({ t: p.created_at, i: '💶', c: 'f-ok', u: s && s.unit_id, x: `${s ? unitName(s.unit_id) : ''} שילם ${p.currency === 'EUR' ? eur(p.amount) : huf(p.amount)}${p.method ? ' · ' + p.method : ''}` }); }
    for (const m of D.messages) if (m.sender === 'guest') ev.push({ t: m.created_at, i: '💬', c: 'f-blue', u: m.unit_id, x: `${unitName(m.unit_id)} · ${gName(m.guest_id)}: ״${((m.tr && m.tr.he) || m.body).slice(0, 60)}״` });
    ev.sort((a, b) => new Date(b.t) - new Date(a.t));
    const rows = ev.slice(0, 14);
    return rows.length ? rows.map(e => `<button class="frow" data-unit="${e.u || ''}"><span class="fi ${e.c}">${e.i}</span><span class="ft"><span>${esc(e.x)}</span><small>${esc(ago(e.t))}</small></span></button>`).join('') : `<div class="empty">עוד שקט במתחם.</div>`;
  }
  function roomSheet(u) {
    if (!u) return; const i = unitInfo(u);
    if (!i.s) { modal(unitName(u), `<div class="card empty">היחידה פנויה ומוכנה לאורחים.</div>`); return; }
    const x = totals(i.s.id); const g0 = i.gs[0] || {}; const phone = (g0.phone || '').replace(/[^\d+]/g, '');
    const msgs = D.messages.filter(m => m.stay_id === i.s.id && m.sender !== 'system').slice(-3);
    const since = new Date(i.s.started_at).toLocaleDateString('he-IL', { weekday: 'long' });
    modal(unitName(u), `<div class="rhead"><span class="rn big u-${i.st}">${esc(rn(u))}</span><div><div>${esc(i.gs.map(g => g.name + ' · ' + (g.people || 1)).join(', '))}</div><div class="small muted">${esc(i.gs.map(g => g.lang).join(', '))} · מאז ${esc(since)}</div></div></div>
      <div class="qacts">${phone ? `<a class="qa b-sage" href="tel:${esc(phone)}">📞<span>התקשר</span></a>` : ''}<button class="qa" id="rsMsg">💬<span>הודעה</span></button><button class="qa" id="rsPay">💶<span>רשום תשלום</span></button></div>
      ${i.em ? `<div class="alert"><b>🚨 ${esc(orderTitle(i.em))}</b><div class="small">${esc(ago(i.em.created_at))} · קטלין עוד לא אישרה</div></div>` : ''}
      ${i.open.length ? `<h3>בקשות פתוחות</h3>${i.open.map(o => orderCard(o) + (!o.seen_at ? `<button class="btn b-ghost b-sm nudge" data-nudge="${o.id}">🔔 תזכורת לקטלין</button>` : '')).join('')}` : ''}
      <h3>צ׳אט אחרון</h3>${msgs.length ? `<div class="msgs" style="max-height:none">${msgs.map(m => { const mine = m.sender !== 'guest'; return `<div class="m ${mine ? 'me' : 'them'}">${esc(mine ? m.body : ((m.tr && m.tr.he) || m.body))}<div class="meta">${mine ? (m.read_at ? '✓✓' : '✓') : ''} <span>${fTime(m.created_at)}</span></div></div>`; }).join('')}</div>` : '<p class="muted small">אין הודעות עדיין.</p>'}
      <h3>חשבון</h3><div class="card" style="padding:12px 14px">${billDetail(D.orders.filter(o => o.stay_id === i.s.id && !['cancelled', 'out_of_stock'].includes(o.status) && (+o.total_eur || +o.total_huf)))}<div class="ln"><span>סה״כ</span><span class="num">${eur(x.e)}</span></div><div class="ln"><span>שולם</span><span class="num">${eur(x.pe + x.ph / (+D.info.huf_per_eur || 400))}</span></div><div class="ln" style="border:0;font-size:17px"><b style="font-weight:500">לתשלום</b><span class="num">${eur(x.due)} · ${huf(x.dueHuf)}</span></div>
      ${i.s.checkout_requested_at ? `<div class="banner" style="margin-top:6px">🧾 ביקש צ׳ק־אאוט · ${fTime(i.s.checkout_requested_at)}</div>` : ''}</div>
      <div class="ln" style="margin-top:12px"><span>אורחים בחדר: ${i.gs.length} / ${(u === 'r8' ? 10 : u === 'av' ? 2 : 3) + (+i.s.extra_guests || 0)}</span><button class="btn b-ghost b-sm" id="rsSlot">➕ אישור אורח נוסף</button></div>
      <button class="btn b-ghost" id="rsReset" style="width:100%;margin-top:14px;color:var(--bad)">איפוס חדר (אחרי צ׳ק־אאוט)</button>`, ov => {
      bindOrders(ov);
      ov.querySelector('#rsMsg').onclick = () => { closeModal(); chatStay = i.s.id; view = 'chat'; render(); scrollTo({ top: 0 }); };
      ov.querySelector('#rsPay').onclick = () => payModal(i.s.id);
      ov.querySelectorAll('[data-nudge]').forEach(b => b.onclick = async () => { b.disabled = true; const { error } = await sb.rpc('admin_nudge', { p_order: b.dataset.nudge }); toast(error ? t('err') : 'נשלחה תזכורת לקטלין', !!error); });
      ov.querySelector('#rsSlot').onclick = async () => { const { error } = await sb.rpc('admin_add_guest_slot', { p_unit: u }); if (error) return toast(t('err'), true); i.s.extra_guests = (+i.s.extra_guests || 0) + 1; toast('אפשר להירשם עוד אורח אחד'); closeModal(); load(); };
      ov.querySelector('#rsReset').onclick = async () => { if (!await ask(t('resetQ', { r: unitName(u) }), t('reset'))) return; const { error } = await sb.rpc('room_reset', { p_unit: u }); if (error) return toast(t('err'), true); closeModal(); toast(t('saved')); load(); };
    });
  }
  function palette() {
    const acts = navItems().map(([k, l]) => ({ k: 'v:' + k, l: '→ ' + l, s: l }));
    const units = ALL.map(u => { const i = unitInfo(u); return { k: 'u:' + u, l: unitName(u) + (i.s ? ' · ' + i.gs.map(g => g.name).join(', ') : ' · פנוי'), s: unitName(u) + ' ' + u + ' ' + (i.gs || []).map(g => g.name + ' ' + g.phone).join(' ') }; });
    const all = units.concat(acts);
    modal('', `<input class="in" id="pq" placeholder="חדר, שם אורח, טלפון או מסך…" autocomplete="off" style="font-size:17px"><div id="pr" class="pres"></div>`, ov => {
      const q = ov.querySelector('#pq'), r = ov.querySelector('#pr'); let sel = 0, list = all;
      const go = it => { closeModal(); if (it.k.startsWith('u:')) roomSheet(it.k.slice(2)); else { view = it.k.slice(2); render(); scrollTo({ top: 0 }); } };
      const draw = () => { const v = q.value.trim().toLowerCase(); list = all.filter(it => !v || it.s.toLowerCase().includes(v) || it.l.toLowerCase().includes(v)).slice(0, 10); sel = Math.min(sel, Math.max(0, list.length - 1)); r.innerHTML = list.map((it, n) => `<button class="pitem ${n === sel ? 'on' : ''}" data-n="${n}">${esc(it.l)}</button>`).join('') || '<div class="muted small" style="padding:10px">לא נמצא</div>'; r.querySelectorAll('[data-n]').forEach(b => b.onclick = () => go(list[+b.dataset.n])); };
      q.oninput = () => { sel = 0; draw(); };
      q.onkeydown = e => { if (e.key === 'ArrowDown') { sel = Math.min(sel + 1, list.length - 1); draw(); e.preventDefault(); } else if (e.key === 'ArrowUp') { sel = Math.max(sel - 1, 0); draw(); e.preventDefault(); } else if (e.key === 'Enter' && list[sel]) go(list[sel]); };
      draw(); setTimeout(() => q.focus(), 30);
    });
  }

  /* ---------- order card ---------- */
  function orderCard(o) {
    const g = guestById(o.guest_id) || {}; const st = stayById(o.stay_id);
    const items = o.kind === 'menu' ? (o.items || []).map((i, idx) => `<div class="ln ${i.out ? 'strike' : ''}"><span>${esc(itemName(i, LG))}${esc(OC.optText(i, LG))} × <b>${i.qty}</b></span><span style="display:flex;gap:6px;align-items:center"><span class="num">${eur(i.eur * i.qty)}</span>${!i.out && ['sent', 'in_progress'].includes(o.status) ? `<button class="btn b-ghost b-xs" data-out="${o.id}" data-i="${idx}">${esc(t('outBtn'))}</button>` : ''}</span></div>`).join('') : '';
    const nt = noteText(o);
    const done = ['ready', 'cancelled', 'out_of_stock'].includes(o.status);
    return `<div class="card order ${o.kind === 'emergency' ? 'em' : ''} ${o.scheduled_for ? 'pre' : ''}">
      <div class="oh"><span class="rn">${esc(rn(o.unit_id))}</span><div style="flex:1"><b style="font-weight:500">${esc(unitName(o.unit_id))} · ${esc(KIND[o.kind][LG])}</b><div class="small muted">${fTime(o.created_at)} · ${esc(g.name || '')}${g.phone ? ` · <a class="num" href="tel:${esc(g.phone.replace(/[^\d+]/g, ''))}">${esc(g.phone)}</a>` : ''}</div></div><span class="tag st-${o.status}">${esc(STATUS[o.status][LG])}</span></div>
      ${o.scheduled_for ? `<div class="when">⏰ ${esc(t('for'))}: <b>${esc(fWhen(o.scheduled_for))}</b></div>` : ''}
      ${o.kind === 'menu' ? items : `<div class="big">${esc(orderTitle(o))}</div>`}
      ${nt ? `<div class="note">📝 ${esc(nt)}${nt !== o.note ? `<div class="small muted">${esc(t('origNote'))}: ${esc(o.note)}</div>` : ''}</div>` : ''}
      ${(o.kind === 'menu' || o.kind === 'laundry') && (+o.total_eur || +o.total_huf) ? `<div class="ln" style="border:0;font-size:17px"><b style="font-weight:500">${esc(t('total'))}</b><span class="num">${eur(o.total_eur)} · ${huf(o.total_huf)}${o.edited_by_staff ? ` <span class="small muted">(${esc(t('origWas', { o: eur(o.orig_total_eur) }))})</span>` : ''}</span></div>` : ''}
      ${st && st.checkout_requested_at && o.kind === 'checkout' ? `<div class="small muted">${esc(t('toPay'))}: <b class="num">${eur(totals(st.id).due)} · ${huf(totals(st.id).dueHuf)}</b></div>` : ''}
      ${!done ? `<div class="acts">${!o.seen_at ? `<button class="btn b-ghost" data-st="${o.id}" data-s="seen">${esc(t('seenBtn'))}</button>` : ''}${o.status === 'sent' ? `<button class="btn b-amber" data-st="${o.id}" data-s="in_progress">${esc(t('progress'))}</button>` : ''}
        ${o.kind === 'laundry' ? `<button class="btn b-sage" data-price="${o.id}">${esc(t('laundryPrice'))}</button>` : `<button class="btn b-sage" data-st="${o.id}" data-s="ready">${esc(t('ready'))}</button>`}
        ${o.kind === 'menu' ? `<button class="btn b-ghost" data-price="${o.id}">${esc(t('editTotal'))}</button>` : ''}</div>` : ''}
    </div>`;
  }
  function bindOrders(root) {
    root.querySelectorAll('[data-st]').forEach(b => b.onclick = async () => {
      b.disabled = true; const o = D.orders.find(x => x.id === b.dataset.st); const now = new Date().toISOString();
      const patch = { seen_at: o.seen_at || now, updated_at: now }; if (b.dataset.s !== 'seen') patch.status = b.dataset.s;
      Object.assign(o, patch); render();
      try { await upd('room_orders', o.id, patch); } catch (e) { } load();
    });
    root.querySelectorAll('[data-out]').forEach(b => b.onclick = async () => {
      b.disabled = true; const o = D.orders.find(x => x.id === b.dataset.out); const items = JSON.parse(JSON.stringify(o.items)); const it = items[+b.dataset.i]; it.out = true;
      const live = items.filter(i => !i.out); const e = live.reduce((s, i) => s + i.eur * i.qty, 0), h = live.reduce((s, i) => s + i.huf * i.qty, 0);
      await upd('room_orders', o.id, { items, total_eur: e, total_huf: h, status: live.length ? o.status : 'out_of_stock', seen_at: o.seen_at || new Date().toISOString(), updated_at: new Date().toISOString() });
      if (it.id) await sb.from('menu_items').update({ available: false }).eq('id', it.id);
      const names = {}; for (const l of ['he', 'en', 'es', 'hu']) names[l] = it[l] || it.en || it.he;
      const tr = {}; for (const l of ['he', 'en', 'es', 'hu']) tr[l] = OC.fill(OC.SYS.out[l], { item: names[l] });
      await sb.from('room_messages').insert({ stay_id: o.stay_id, unit_id: o.unit_id, sender: 'system', lang: 'hu', body: tr.hu, tr });
      toast(t('saved')); load();
    });
    root.querySelectorAll('[data-price]').forEach(b => b.onclick = () => priceModal(D.orders.find(x => x.id === b.dataset.price)));
  }
  function priceModal(o) {
    const rate = +D.info.huf_per_eur || 400; const laundry = o.kind === 'laundry';
    modal(laundry ? t('laundryPrice') : t('editTotal'), `<div class="card"><div class="two"><label class="field">${esc(t('priceEur'))}<input class="in" name="e" type="number" step="0.5" min="0" inputmode="decimal" value="${+o.total_eur || ''}"></label><label class="field">${esc(t('priceHuf'))}<input class="in" name="h" type="number" step="100" min="0" inputmode="numeric" value="${+o.total_huf || ''}"></label></div>
      ${!laundry ? `<p class="small muted">${esc(t('origWas', { o: eur(o.orig_total_eur ?? o.total_eur) + ' · ' + huf(o.orig_total_huf ?? o.total_huf) }))}</p>` : ''}</div><button class="btn b-sage" id="ps" style="margin-top:12px">${esc(t('save'))}</button>`, ov => {
      const e = ov.querySelector('[name=e]'), h = ov.querySelector('[name=h]');
      e.oninput = () => { if (e.value !== '') h.value = Math.round(+e.value * rate / 100) * 100; };
      h.oninput = () => { if (h.value !== '') e.value = Math.round(+h.value / rate * 2) / 2; };
      ov.querySelector('#ps').onclick = async () => {
        const ve = +e.value || 0, vh = Math.round(+h.value || 0); const now = new Date().toISOString();
        const patch = { total_eur: ve, total_huf: vh, seen_at: o.seen_at || now, updated_at: now };
        if (laundry) patch.status = 'ready'; else { patch.edited_by_staff = true; if (o.orig_total_eur == null) { patch.orig_total_eur = o.total_eur; patch.orig_total_huf = o.total_huf; } }
        await upd('room_orders', o.id, patch);
        await sysMsg(o, laundry ? 'laundry' : 'total', { price: eur(ve) + ' / ' + huf(vh) });
        closeModal(); toast(t('saved')); load();
      };
    });
  }

  /* ---------- views ---------- */
  const cleanOf = u => D.clean.find(c => c.unit_id === u) || {};
  const HU = LG !== 'he';
  function cleanRow(u) {
    if (u === 'av') return '';
    const c = cleanOf(u);
    return `<div class="ln" style="margin-top:8px;border:0">${c.needs_clean ? `<span class="tag" style="background:#FBEFD9;color:#8A5A00">🧹 ${HU ? 'Takarításra vár' : 'מחכה לניקיון'}</span>` : `<span class="small muted">${c.cleaned_at ? '✨ ' + (HU ? 'Kitakarítva ' : 'נוקה ') + fWhen(c.cleaned_at) : ''}</span>`}<button class="btn ${c.needs_clean ? 'b-sage' : 'b-ghost'} b-sm" data-clean="${u}">✨ ${HU ? 'Kitakarítva' : 'נוקה'}</button></div>`;
  }
  const SUPPLY = { toilet_paper: ['WC-papír', 'נייר טואלט'], towels: ['Törölköző', 'מגבות'], sheets: ['Ágynemű', 'מצעים'], coffee: ['Kávé', 'קפה'], soap: ['Szappan / sampon', 'סבון / שמפו'], cleaning: ['Tisztítószer', 'חומרי ניקוי'], trash: ['Szemeteszsák', 'שקיות זבל'], gas: ['Gáz', 'גז'] };
  function supplyModal() {
    const sel = new Set();
    modal('📦 ' + (HU ? 'Elfogyott valami' : 'נגמר במלאי'), `<p class="small muted">${HU ? 'Aviel azonnal értesítést kap.' : 'אביאל יקבל התראה מיד.'}</p><div class="chips">${Object.entries(SUPPLY).map(([k, v]) => `<button type="button" class="chip" aria-pressed="false" data-sup="${k}">${esc(HU ? v[0] : v[1])}</button>`).join('')}</div>
      <label class="field" style="margin-top:10px">${HU ? 'Megjegyzés (nem kötelező)' : 'הערה (לא חובה)'}<textarea class="in" id="supNote" maxlength="500"></textarea></label><button class="btn b-sage" id="supSend" style="width:100%;margin-top:12px">${HU ? 'Küldés Avielnek' : 'שליחה'}</button>`, ov => {
      ov.querySelectorAll('[data-sup]').forEach(b => b.onclick = () => { const k = b.dataset.sup; sel.has(k) ? sel.delete(k) : sel.add(k); b.setAttribute('aria-pressed', String(sel.has(k))); });
      ov.querySelector('#supSend').onclick = async e => {
        const note = ov.querySelector('#supNote').value.trim(); if (!sel.size && !note) return; e.target.disabled = true;
        let he = ''; if (note) { try { he = (await OC.translateAll(note, LG, ['he'])).he || ''; } catch (x) { } }
        const { error } = await sb.rpc('staff_supply', { p_items: [...sel], p_note: note, p_note_he: he });
        if (error) { e.target.disabled = false; return toast(t('err'), true); }
        closeModal(); toast(HU ? 'Elküldve Avielnek ✓' : 'נשלח ✓');
      };
    });
  }
  function avCard() {
    if (ADMIN) return '';
    const s = D.stays.find(x => x.unit_id === 'av'); if (!s) return '';
    const op = D.orders.filter(o => o.stay_id === s.id && ['sent', 'in_progress'].includes(o.status)).length;
    const un = D.messages.filter(m => m.stay_id === s.id && m.sender === 'guest' && !m.read_at).length;
    return `<div class="card avc"><span class="rn" style="background:#22302B;color:#fff">A</span><div style="flex:1"><b style="font-weight:500">Aviel</b><div class="small muted">${op ? `🔔 ${op} nyitott rendelés` : 'Nincs nyitott rendelés'}${un ? ` · 💬 ${un} új üzenet` : ''}</div></div>
      ${(() => { const g = D.guests.find(x => x.stay_id === s.id && !x.removed); const ph = g && (g.phone || '').replace(/[^\d+]/g, ''); return ph && ph.length > 5 ? `<a class="btn b-ghost b-sm" href="tel:${esc(ph)}">📞</a>` : ''; })()}
      <button class="btn ${un ? 'b-sage' : 'b-ghost'} b-sm" data-avchat="${s.id}">💬 Chat${un ? ` (${un})` : ''}</button><button class="btn b-ghost b-sm" data-avbill>🧾</button></div>`;
  }
  function bindAv(el) {
    el.querySelectorAll('[data-avchat]').forEach(b => b.onclick = () => { chatStay = b.dataset.avchat; view = 'chat'; render(); scrollTo({ top: 0 }); });
    el.querySelectorAll('[data-avbill]').forEach(b => b.onclick = () => { view = 'rooms'; render(); scrollTo({ top: 0 }); });
  }
  function vOrders(el) {
    const isPre = o => o.scheduled_for && new Date(o.scheduled_for) > Date.now() + 30 * 60e3;
    const open = D.orders.filter(o => ['sent', 'in_progress'].includes(o.status) && !isPre(o) && o.kind !== 'emergency');
    const pre = D.orders.filter(o => ['sent', 'in_progress'].includes(o.status) && isPre(o)).sort((a, b) => new Date(a.scheduled_for) - new Date(b.scheduled_for));
    const done = D.orders.filter(o => !['sent', 'in_progress'].includes(o.status) && o.kind !== 'emergency' && Date.now() - new Date(o.updated_at) < 6 * 3600e3).slice(0, 15);
    el.innerHTML = `${avCard()}<div class="cols"><section><h2>${esc(t('tOrders'))} <span class="cnt">${open.length}</span></h2>${open.length ? open.map(orderCard).join('') : `<div class="card empty">${esc(t('noOrders'))}</div>`}
      ${done.length ? `<details class="card" style="margin-top:4px"><summary class="muted">${esc(STATUS.ready[LG])} / ${esc(STATUS.cancelled[LG])} (${done.length})</summary>${done.map(orderCard).join('')}</details>` : ''}</section>
      <section class="precol"><h2>⏰ ${esc(t('tPre'))} <span class="cnt">${pre.length}</span></h2>${pre.length ? pre.map(orderCard).join('') : `<div class="card empty">${esc(t('noPre'))}</div>`}</section></div>`;
    bindOrders(el); bindAv(el);
  }
  function vPre(el) {
    const pre = D.orders.filter(o => o.scheduled_for && ['sent', 'in_progress'].includes(o.status)).sort((a, b) => new Date(a.scheduled_for) - new Date(b.scheduled_for));
    el.innerHTML = `<h2>⏰ ${esc(t('tPre'))}</h2>` + (pre.length ? pre.map(orderCard).join('') : `<div class="card empty">${esc(t('noPre'))}</div>`); bindOrders(el);
  }
  const TICK1 = '<svg aria-label="sent" width="12" height="11" viewBox="0 0 12 11" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M1.5 6l3 3L10.5 2"/></svg>';
  const TICK2 = '<svg aria-label="read" width="17" height="11" viewBox="0 0 17 11" fill="none" stroke="#9FD3B4" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M1 6l3 3L10 2"/><path d="M7 9l7-7"/></svg>';
  const CLOCK = '<svg aria-label="sending" width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="6" cy="6" r="4.5"/><path d="M6 3.5V6l1.6 1"/></svg>';
  const SEND_IC = '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h15"/><path d="M13 6l6 6-6 6"/></svg>';
  let pendingMsgs = [];
  function dayLabel(d) { const n = new Date(); const a = new Date(d).toDateString(); if (a === n.toDateString()) return t('today'); if (a === new Date(n - 864e5).toDateString()) return LG === 'he' ? 'אתמול' : 'Tegnap'; return new Date(d).toLocaleDateString(LG === 'he' ? 'he-IL' : 'hu-HU', { weekday: 'long', day: 'numeric', month: 'numeric' }); }
  /* the guest's messages in this room count as read once Katalin / Aviel has the chat open */
  function markRead(stayId) {
    const un = D.messages.filter(m => m.stay_id === stayId && m.sender === 'guest' && !m.read_at && 'read_at' in m); if (!un.length) return;
    const now = new Date().toISOString(); un.forEach(m => m.read_at = now);
    sb.from('room_messages').update({ read_at: now }).in('id', un.map(m => m.id)).then(() => { }, () => { });
  }
  function vChat(el) {
    const stays = D.stays.slice().sort((a, b) => { if ((a.unit_id === 'av') !== (b.unit_id === 'av')) return a.unit_id === 'av' ? -1 : 1; const la = D.messages.filter(m => m.stay_id === a.id).pop(), lb = D.messages.filter(m => m.stay_id === b.id).pop(); return new Date(lb ? lb.created_at : 0) - new Date(la ? la.created_at : 0); });
    if (!chatStay || !stayById(chatStay)) { const f = stays.find(x => x.unit_id !== 'av') || stays[0]; chatStay = f && f.id; }
    const list = stays.map(s => { const last = D.messages.filter(m => m.stay_id === s.id).pop(); return `<button class="chatrow ${s.id === chatStay ? 'on' : ''}" data-cs="${s.id}"><span class="rn">${esc(rn(s.unit_id))}</span><span style="flex:1;text-align:start"><b style="font-weight:500">${esc(unitName(s.unit_id))}</b><span class="small muted" style="display:block">${esc(last ? ((last.tr && last.tr[LG]) || last.body).slice(0, 60) : D.guests.filter(g => g.stay_id === s.id && !g.removed).map(g => g.name).join(', '))}</span></span>${last ? `<span class="small muted">${fTime(last.created_at)}</span>` : ''}</button>`; }).join('');
    const s = stayById(chatStay);
    const msgs = s ? D.messages.filter(m => m.stay_id === s.id) : [];
    if (s && document.visibilityState === 'visible') markRead(s.id);
    let lastDay = '', lastWho = '';
    const thread = s ? `<div class="card"><h2>${esc(t('chatWith'))} · ${esc(unitName(s.unit_id))}</h2><div class="msgs" id="msgs">${msgs.concat(pendingMsgs.filter(m => m.stay_id === s.id)).map(m => {
      let h = ''; const day = new Date(m.created_at).toDateString(); if (day !== lastDay) { h += `<div class="day">${esc(dayLabel(m.created_at))}</div>`; lastDay = day; lastWho = ''; }
      if (m.sender === 'system') { lastWho = ''; return h + `<div class="sys">${esc((m.tr && m.tr[LG]) || m.body)}</div>`; }
      const mine = m.sender === (ADMIN ? 'admin' : 'staff'); const shown = m.lang === LG ? m.body : ((m.tr && m.tr[LG]) || m.body);
      const who = m.sender === 'guest' ? ((guestById(m.guest_id) || {}).name || '') : m.sender === 'staff' ? t('staffName') : t('adminName');
      const wk = m.sender + '|' + (m.guest_id || ''); const showWho = !mine && wk !== lastWho; lastWho = wk;
      const tick = m.sender !== 'guest' ? (m.pending ? CLOCK : (m.read_at ? TICK2 : TICK1)) : '';
      return h + `<div class="m ${mine ? 'me' : 'them'} ${m.pending ? 'pending' : ''} ${showWho ? 'gap' : ''}">${showWho ? `<div class="who">${esc(who)}</div>` : ''}${m.att && window.OCF ? OCF.att(m.att, { expired: LG === 'he' ? 'הקובץ כבר לא זמין' : 'A fájl már nem érhető el' }) : ''}${m.att && window.OCF && OCF.isDefaultBody(m.body, m.att) ? '' : esc(shown) + (shown !== m.body ? `<div class="o">${esc(t('origNote'))} (${esc(m.lang)}): ${esc(m.body)}</div>` : '')}${ADMIN && m.sender === 'guest' && m.tr && m.tr.hu ? `<div class="o">🇭🇺 ${esc(m.tr.hu)}</div>` : ''}<div class="meta">${tick}<span>${fTime(m.created_at)}</span></div></div>`;
    }).join('')}</div>
      <div class="qreq">${t('quick').map((q, i) => `<button class="chip" data-q="${i}">${esc(q)}</button>`).join('')}</div>
      <form class="compose" id="cf">${window.OCF ? OCF.button(LG === 'he' ? 'תמונה או מסמך' : 'Fotó vagy dokumentum') : ''}<input class="in" name="msg" placeholder="${esc(t('chatPh'))}" autocomplete="off" maxlength="2000" enterkeyhint="send"><button class="send" aria-label="${esc(t('send'))}">${SEND_IC}</button></form></div>` : `<div class="card empty">${esc(t('noOrders'))}</div>`;
    el.innerHTML = `<div class="chatgrid"><div class="card chatlist">${list || `<div class="empty">—</div>`}</div>${thread}</div>`;
    el.querySelectorAll('[data-cs]').forEach(b => b.onclick = () => { chatStay = b.dataset.cs; document.querySelector('.msgs')?.remove(); render(); });
    const sendMsg = async txt => {
      txt = (txt || '').trim(); if (!txt || !s) return;
      const tmp = { id: 'tmp' + Date.now(), stay_id: s.id, sender: ADMIN ? 'admin' : 'staff', lang: LG, body: txt, tr: {}, created_at: new Date().toISOString(), pending: true };
      pendingMsgs.push(tmp); render(); const box = $('msgs'); if (box) box.scrollTop = box.scrollHeight;
      const langs = D.guests.filter(g => g.stay_id === s.id && !g.removed).map(g => g.lang); langs.push(ADMIN ? 'hu' : 'he', 'en');
      const tr = await translateAll(txt, LG, langs);
      const { error } = await sb.from('room_messages').insert({ stay_id: s.id, unit_id: s.unit_id, sender: ADMIN ? 'admin' : 'staff', lang: LG, body: txt, tr });
      pendingMsgs = pendingMsgs.filter(x => x !== tmp);
      if (error) { render(); toast(t('err'), true); return false; }
      await load(); return true;
    };
    el.querySelectorAll('[data-q]').forEach(b => b.onclick = () => sendMsg(t('quick')[+b.dataset.q]));
    if (window.OCF && s) {
      OCF.init({ role: 'room_staff', creds: {}, sb }); OCF.hydrate($('msgs'));
      const fb = document.querySelector('#cf [data-ocf-pick]');
      if (fb) fb.onclick = () => { const inp = $('cf').msg, cap = inp.value.trim(); const langs = D.guests.filter(g => g.stay_id === s.id && !g.removed).map(g => g.lang); langs.push(ADMIN ? 'hu' : 'he', 'en');
        OCF.pick({ target: { stay: s.id }, caption: cap, lang: LG, translate: x => translateAll(x, LG, langs),
          onStart: () => { fb.disabled = true; toast(LG === 'he' ? '📤 שולח…' : '📤 Küldés…'); }, onDone: async () => { fb.disabled = false; inp.value = ''; await load(); },
          onBlocked: () => { fb.disabled = false; toast(t('err'), true); }, onError: x => { fb.disabled = false; toast(x === 'size' ? 'PDF ≤ 5 MB' : t('err'), true); } }); };
    }
    const cf = $('cf'); if (cf) cf.addEventListener('submit', async e => { e.preventDefault(); const txt = cf.msg.value; cf.msg.value = ''; cf.msg.focus(); const ok = await sendMsg(txt); if (ok === false && $('cf') && !$('cf').msg.value) $('cf').msg.value = txt; });
  }
  function billDetail(lines) {
    if (!lines.length) return `<div class="small muted">—</div>`;
    const ls = lines.slice().sort((a, b) => new Date(a.created_at) - new Date(b.created_at)); let day = '', h = ''; const per = {};
    const dl = iso => new Date(iso).toLocaleDateString(LG === 'he' ? 'he-IL' : 'hu-HU', { weekday: 'long', day: 'numeric', month: 'numeric' });
    for (const o of ls) {
      const d = new Date(o.created_at).toDateString(); if (d !== day) { day = d; h += `<div class="small muted" style="font-weight:500;margin:10px 0 2px">${esc(dl(o.created_at))}</div>`; }
      const who = (guestById(o.guest_id) || {}).name || '—'; per[who] = per[who] || { e: 0, h: 0 }; per[who].e += +o.total_eur || 0; per[who].h += +o.total_huf || 0;
      h += `<div class="ln small"><span><b style="font-weight:500">${esc(who)}</b> · ${esc(orderTitle(o))} <span class="muted">${fTime(o.created_at)}</span>${o.edited_by_staff ? ` <span class="muted">(${esc(t('edited'))})</span>` : ''}</span><span class="num">${eur(o.total_eur)} · ${huf(o.total_huf)}</span></div>`;
    }
    const names = Object.keys(per);
    if (names.length > 1) h += `<div class="small muted" style="font-weight:500;margin:10px 0 2px">${LG === 'he' ? 'לפי אורח' : 'Vendégenként'}</div>` + names.map(n => `<div class="ln small"><span>${esc(n)}</span><span class="num">${eur(per[n].e)} · ${huf(per[n].h)}</span></div>`).join('');
    return h;
  }
  function vRooms(el) {
    el.innerHTML = ALL.map(u => {
      const s = D.stays.find(x => x.unit_id === u);
      if (!s) return `<div class="card room"><div class="oh"><span class="rn">${esc(rn(u))}</span><b style="flex:1;font-weight:500">${esc(unitName(u))}</b><span class="tag" style="border:1px solid var(--line)">${esc(t('empty'))}</span></div>${cleanRow(u)}</div>`;
      const gs = D.guests.filter(g => g.stay_id === s.id && !g.removed); const x = totals(s.id);
      const lines = D.orders.filter(o => o.stay_id === s.id && !['cancelled', 'out_of_stock'].includes(o.status) && (+o.total_eur || +o.total_huf));
      const pays = D.payments.filter(p => p.stay_id === s.id);
      return `<div class="card room"><div class="oh"><span class="rn">${esc(rn(u))}</span><b style="flex:1;font-weight:500">${esc(unitName(u))}</b><span class="tag pay-${s.pay_status}">${esc(t('pay_' + s.pay_status))}</span></div>
        ${cleanRow(u)}${s.checkout_requested_at ? `<div class="banner" style="margin-top:8px">🧾 ${esc(t('checkoutReq'))} · ${fTime(s.checkout_requested_at)}</div>` : ''}
        <h3>${esc(t('guests'))}</h3>${gs.map(g => `<div class="ln"><span>${esc(g.name)} · ${g.people} · <a class="num" href="tel:${esc(g.phone.replace(/[^\d+]/g, ''))}">${esc(g.phone)}</a> · ${esc(g.lang)}</span>${ADMIN ? `<button class="btn b-ghost b-xs" data-gdel="${g.id}" data-n="${esc(g.name)}">✕</button>` : ''}</div>`).join('') || `<div class="small muted">—</div>`}
        <h3>${esc(t('bill'))}</h3>${billDetail(lines)}
        ${pays.map(p => `<div class="ln small"><span>${esc(t('paidLbl'))} · ${esc(p.method || '')} · ${fTime(p.created_at)}</span><span class="num">−${p.currency === 'EUR' ? eur(p.amount) : huf(p.amount)}</span></div>`).join('')}
        <div class="ln" style="border:0;font-size:17px"><b style="font-weight:500">${esc(t('toPay'))}</b><span class="num">${eur(x.due)} · ${huf(x.dueHuf)}</span></div>
        <div class="chips">${['owing', 'partial', 'paid'].map(k => `<button class="chip" aria-pressed="${s.pay_status === k}" data-pay="${s.id}" data-k="${k}">${esc(t('pay_' + k))}</button>`).join('')}<button class="chip" data-addpay="${s.id}">＋ ${esc(t('addPay'))}</button></div>
        ${ADMIN ? `<button class="btn b-ghost" style="margin-top:10px" data-reset="${u}">${esc(t('reset'))}</button>` : ''}</div>`;
    }).join('');
    el.querySelectorAll('[data-clean]').forEach(b => b.onclick = async () => { b.disabled = true; const u = b.dataset.clean; const { error } = await sb.rpc('staff_mark_clean', { p_unit: u }); if (error) { b.disabled = false; return toast(t('err'), true); } const c = cleanOf(u); if (c.unit_id) { c.needs_clean = false; c.cleaned_at = new Date().toISOString(); } else D.clean.push({ unit_id: u, needs_clean: false, cleaned_at: new Date().toISOString() }); toast(HU ? 'Kitakarítva ✓' : 'סומן ✓'); render(); });
    el.querySelectorAll('[data-pay]').forEach(b => b.onclick = async () => { const st = stayById(b.dataset.pay); if (st) { st.pay_status = b.dataset.k; render(); } try { await upd('room_stays', b.dataset.pay, { pay_status: b.dataset.k }); } catch (e) { } load(); });
    el.querySelectorAll('[data-addpay]').forEach(b => b.onclick = () => payModal(b.dataset.addpay));
    el.querySelectorAll('[data-gdel]').forEach(b => b.onclick = async () => { if (!await ask(t('removeQ', { n: b.dataset.n }), t('removeGuest'))) return; await upd('room_guests', b.dataset.gdel, { removed: true, seen_by_admin: true }); load(); });
    el.querySelectorAll('[data-reset]').forEach(b => b.onclick = async () => { if (!await ask(t('resetQ', { r: unitName(b.dataset.reset) }), t('reset'))) return; const { error } = await sb.rpc('room_reset', { p_unit: b.dataset.reset }); if (error) return toast(t('err'), true); toast(t('saved')); load(); });
  }
  function payModal(stayId) {
    modal(t('addPay'), `<div class="card"><div class="two"><label class="field">${esc(t('amount'))}<input class="in" name="a" type="number" step="0.5" min="0" inputmode="decimal"></label><label class="field">${esc(t('currency'))}<select class="in" name="c"><option>EUR</option><option>HUF</option></select></label></div>
      <label class="field">${esc(t('method'))}<select class="in" name="m"><option value="${esc(t('cash'))}">${esc(t('cash'))}</option><option value="${esc(t('card'))}">${esc(t('card'))}</option><option value="${esc(t('transfer'))}">${esc(t('transfer'))}</option></select></label></div><button class="btn b-sage" id="pp" style="margin-top:12px">${esc(t('save'))}</button>`, ov => {
      ov.querySelector('#pp').onclick = async () => {
        const a = +ov.querySelector('[name=a]').value; if (!a) return;
        const { error } = await sb.from('room_payments').insert({ stay_id: stayId, amount: a, currency: ov.querySelector('[name=c]').value, method: ov.querySelector('[name=m]').value });
        if (error) return toast(t('err'), true);
        const x = totals(stayId); const rate = +D.info.huf_per_eur || 400; const cur = ov.querySelector('[name=c]').value; const left = x.due - (cur === 'EUR' ? a : a / rate);
        await upd('room_stays', stayId, { pay_status: left <= 0.5 ? 'paid' : 'partial' }); closeModal(); toast(t('saved')); load();
      };
    });
  }
  function vMenu(el) {
    el.innerHTML = `<div class="card">${D.menu.map(m => `<div class="ln"><span><b style="font-weight:500">${esc(m.name_hu || m.name_en || m.name_he)}</b> <span class="small muted num">${eur(m.price_eur)} · ${huf(m.price_huf)}</span>${(m.options || []).length ? `<br><span class="small muted">${esc(t('optLbl'))}: ${esc(m.options.map(o => o.hu || o.en || o.he).join(', '))}</span>` : ''}</span><button class="chip" aria-pressed="${m.available}" data-av="${m.id}">${esc(m.available ? t('available') : t('soldOut'))}</button></div>`).join('') || '<div class="empty">—</div>'}</div>`;
    el.querySelectorAll('[data-av]').forEach(b => b.onclick = async () => { const m = D.menu.find(x => x.id === b.dataset.av); const v = !m.available; m.available = v; render(); try { await upd('menu_items', m.id, { available: v }); } catch (e) { } load(); });
  }

  /* ---------- admin: menu editor ---------- */
  function vMenuAdmin(el) {
    const cats = ['food', 'drink', 'snack', 'extra'];
    el.innerHTML = `<div class="card"><div style="display:flex;justify-content:space-between;align-items:center"><h2 style="margin:0">${esc(t('menuT'))}</h2><button class="btn b-sage b-sm" id="addIt">＋ ${esc(t('addItem'))}</button></div></div>
      ${cats.map(c => { const it = D.menu.filter(m => m.category === c); if (!it.length) return ''; return `<div class="card"><h3 style="margin-top:0">${esc(t('cat_' + c))}</h3>${it.map(m => `<div class="ln ${m.active ? '' : 'strike'}"><span><b style="font-weight:500">${esc(m.name_he)}</b> <span class="small muted">${esc(m.name_hu)}</span><br><span class="small muted num">${eur(m.price_eur)} · ${huf(m.price_huf)}</span>${(m.options || []).length ? `<br><span class="small muted">＋ ${esc(m.options.map(o => o.he).join(', '))}</span>` : ''}</span><span style="display:flex;gap:6px"><button class="chip" aria-pressed="${m.available}" data-av="${m.id}">${esc(m.available ? t('available') : t('soldOut'))}</button><button class="btn b-ghost b-xs" data-ed="${m.id}">✎</button></span></div>`).join('')}</div>`; }).join('')}`;
    $('addIt').onclick = () => itemModal(null);
    el.querySelectorAll('[data-ed]').forEach(b => b.onclick = () => itemModal(D.menu.find(x => x.id === b.dataset.ed)));
    el.querySelectorAll('[data-av]').forEach(b => b.onclick = async () => { const m = D.menu.find(x => x.id === b.dataset.av); const v = !m.available; m.available = v; render(); try { await upd('menu_items', m.id, { available: v }); } catch (e) { } load(); });
  }
  /* ---------- camp chat (guests to guests): read + remove ---------- */
  function vCamp(el) {
    const H = LG === 'he';
    const rows = D.camp.slice().reverse().map(c => {
      const tx = (c.tr && c.tr[LG]) || c.body, hl = c.helpers || [];
      return `<div class="card" style="margin-bottom:8px;${c.sos ? 'border:2px solid var(--bad);' : ''}"><div class="small muted">${c.sos ? '🆘 ' : ''}${esc(c.name)} · ${esc(unitName(c.unit_id))} · ${fWhen(c.created_at)}</div>
        ${c.att && window.OCF ? OCF.att(c.att, { expired: H ? 'הקובץ כבר לא זמין' : 'A fájl már nem érhető el' }) : ''}${c.att && window.OCF && OCF.isDefaultBody(c.body, c.att) ? '' : `<div style="margin:4px 0">${esc(tx)}</div>${tx !== c.body ? `<div class="small muted">${esc(c.body)}</div>` : ''}`}
        ${hl.length ? `<div class="small">🤝 ${esc(hl.map(x => x.name).join(', '))}</div>` : ''}
        <button class="btn b-ghost b-sm" data-crm="${c.id}" style="margin-top:6px">🗑 ${H ? 'הסר' : 'Törlés'}</button></div>`;
    }).join('');
    el.innerHTML = `<p class="small muted">${H ? 'צ׳אט פתוח בין האורחים. ההודעות נמחקות אחרי שבוע. רק „נתקעתי” שולח התראה.' : 'A vendégek közös chatje. Az üzenetek egy hét után törlődnek. Csak a „Elakadtam” küld értesítést.'}</p>${rows || `<div class="empty">${H ? 'אין הודעות' : 'Nincs üzenet'}</div>`}`;
    if (window.OCF) { OCF.init({ role: 'room_staff', creds: {}, sb }); OCF.hydrate(el); }
    el.querySelectorAll('[data-crm]').forEach(b => b.onclick = async () => { b.disabled = true; try { await upd('community_messages', b.dataset.crm, { removed: true }); D.camp = D.camp.filter(x => x.id !== b.dataset.crm); render(); } catch (e) { b.disabled = false; } });
  }
  function itemModal(m) {
    m = m || { category: 'food', name_he: '', name_en: '', name_es: '', name_hu: '', price_eur: '', price_huf: '', available: true, active: true, sort: 0 };
    const rate = +D.info.huf_per_eur || 400;
    modal(m.id ? m.name_he : t('addItem'), `<form class="card" id="imf">
      <label class="field">${esc(t('cat'))}<select class="in" name="category">${['food', 'drink', 'snack', 'extra'].map(c => `<option value="${c}" ${m.category === c ? 'selected' : ''}>${esc(t('cat_' + c))}</option>`).join('')}</select></label>
      <label class="field">${esc(t('nameHe'))}<input class="in" name="name_he" value="${esc(m.name_he)}" required></label>
      <button type="button" class="btn b-ghost b-sm" id="atr" style="margin-top:8px">🌐 ${esc(t('autoTr'))}</button>
      <div class="two"><label class="field">${esc(t('nameEn'))}<input class="in" name="name_en" dir="ltr" value="${esc(m.name_en)}"></label><label class="field">${esc(t('nameEs'))}<input class="in" name="name_es" dir="ltr" value="${esc(m.name_es)}"></label></div>
      <label class="field">${esc(t('nameHu'))}<input class="in" name="name_hu" dir="ltr" value="${esc(m.name_hu)}"></label>
      <div class="two"><label class="field">${esc(t('priceEur'))}<input class="in" name="price_eur" type="number" step="0.5" min="0" value="${esc(m.price_eur)}"></label><label class="field">${esc(t('priceHuf'))}<input class="in" name="price_huf" type="number" step="50" min="0" value="${esc(m.price_huf)}"></label></div>
      <div class="field">📷 ${LG === 'he' ? 'תמונה' : 'Fotó'}<div style="display:flex;gap:10px;align-items:center;margin-top:6px"><img id="mph" src="${esc(m.photo_url || '')}" alt="" style="width:96px;height:72px;object-fit:cover;border-radius:12px;background:#eef1ec" ${m.photo_url ? '' : 'hidden'}><label class="btn b-ghost b-sm">${LG === 'he' ? 'בחירת תמונה' : 'Fotó választása'}<input type="file" accept="image/*" id="mphIn" hidden></label>${m.photo_url ? `<button type="button" class="btn b-ghost b-sm" id="mphDel">✕</button>` : ''}<span class="small muted" id="mphSt"></span></div></div>
      <h3>${esc(t('optT'))}</h3><p class="small muted" style="margin:0 0 6px">${esc(t('optHint'))}</p>
      <div id="optList">${(m.options || []).map(optRow).join('')}</div>
      <button type="button" class="btn b-ghost b-sm" id="addOpt" style="margin-top:6px">＋ ${esc(t('optAdd'))}</button>
      <label class="chk"><input type="checkbox" name="active" ${m.active ? 'checked' : ''}> ${esc(t('activeLbl'))}</label>
      <button class="btn b-sage" style="margin-top:12px">${esc(t('save'))}</button></form>`, ov => {
      const f = ov.querySelector('#imf');
      let photo = m.photo_url || null;
      const shrink = file => new Promise((res, rej) => { const img = new Image(); img.onload = () => { const k = Math.min(1, 800 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); c.toBlob(b => b ? res(b) : rej(new Error('img')), 'image/jpeg', .82); URL.revokeObjectURL(img.src); }; img.onerror = rej; img.src = URL.createObjectURL(file); });
      const pd = ov.querySelector('#mphDel'); if (pd) pd.onclick = () => { photo = null; ov.querySelector('#mph').hidden = true; pd.remove(); };
      ov.querySelector('#mphIn').addEventListener('change', async e => { const file = e.target.files[0]; if (!file) return; const st = ov.querySelector('#mphSt'); st.textContent = '…';
        try { const blob = await shrink(file); const path = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}.jpg`; const { error } = await sb.storage.from('menu').upload(path, blob, { contentType: 'image/jpeg' }); if (error) throw error;
          photo = sb.storage.from('menu').getPublicUrl(path).data.publicUrl; const im = ov.querySelector('#mph'); im.src = photo; im.hidden = false; st.textContent = ''; } catch (x) { st.textContent = ''; toast(t('err'), true); } e.target.value = ''; });
      ov.querySelector('#addOpt').onclick = () => ov.querySelector('#optList').insertAdjacentHTML('beforeend', optRow({}));
      ov.querySelector('#optList').addEventListener('click', e => { const b = e.target.closest('[data-odel]'); if (b) b.closest('.optrow').remove(); });
      f.price_eur.oninput = () => { if (f.price_eur.value !== '' && !m.id) f.price_huf.value = Math.round(+f.price_eur.value * rate / 50) * 50; };
      ov.querySelector('#atr').onclick = async () => { const he = f.name_he.value.trim(); if (!he) return; const tr = await translateAll(he, 'he', ['en', 'es', 'hu']); if (tr.en) f.name_en.value = tr.en; if (tr.es) f.name_es.value = tr.es; if (tr.hu) f.name_hu.value = tr.hu; };
      f.addEventListener('submit', async e => {
        e.preventDefault();
        const row = { category: f.category.value, name_he: f.name_he.value.trim(), name_en: f.name_en.value.trim(), name_es: f.name_es.value.trim(), name_hu: f.name_hu.value.trim(), price_eur: +f.price_eur.value || 0, price_huf: Math.round(+f.price_huf.value || 0), active: f.active.checked };
        if (!row.name_he) return;
        if (ADMIN) row.photo_url = photo;
        const prev = m.options || [];
        row.options = [];
        for (const r of f.querySelectorAll('.optrow')) {
          const he = r.querySelector('[data-oh]').value.trim(); if (!he) continue;
          const eurV = Math.round((+r.querySelector('[data-oe]').value || 0) * 100) / 100;
          const old = prev.find(p => p.key === r.dataset.okey);
          const tr = old && old.he === he && old.hu ? { en: old.en, es: old.es, hu: old.hu } : await translateAll(he, 'he', ['en', 'es', 'hu']);
          row.options.push({ key: r.dataset.okey || newKey(), he, en: tr.en || he, es: tr.es || he, hu: tr.hu || tr.en || he, eur: eurV, huf: Math.round(eurV * rate / 50) * 50 });
        }
        const { error } = m.id ? await sb.from('menu_items').update(row).eq('id', m.id) : await sb.from('menu_items').insert(row);
        if (error) return toast(t('err'), true); closeModal(); toast(t('saved')); load();
      });
    });
  }

  const newKey = () => 'o' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const optRow = o => `<div class="optrow" data-okey="${esc(o.key || '')}"><input class="in" data-oh placeholder="${esc(t('optName'))}" value="${esc(o.he || '')}"><input class="in" data-oe type="number" step="0.5" min="0" inputmode="decimal" placeholder="€" value="${o.eur ?? ''}"><button type="button" class="x" data-odel aria-label="${esc(t('optDel'))}">×</button></div>`;

  /* ---------- admin: settings ---------- */
  function vSettings(el) {
    const i = D.info || {}; const keys = ['festival', 'hot_water', 'fan', 'checkout', 'visitors', 'taxi'];
    el.innerHTML = `<form class="card" id="sf"><h2>${esc(t('infoT'))}</h2>
      <div class="two"><label class="field">${esc(t('kPhone'))}<input class="in" name="katalin_phone" dir="ltr" value="${esc(i.katalin_phone || '')}"></label><label class="field">${esc(t('aPhone'))}<input class="in" name="aviel_phone" dir="ltr" value="${esc(i.aviel_phone || '')}"></label></div>
      <div class="two"><label class="field">${esc(t('wifiName'))}<input class="in" name="wifi_name" dir="ltr" value="${esc(i.wifi_name || '')}"></label><label class="field">${esc(t('wifiPass'))}<input class="in" name="wifi_pass" dir="ltr" value="${esc(i.wifi_pass || '')}"></label></div>
      <label class="field">${esc(t('rate'))}<input class="in" name="huf_per_eur" type="number" min="1" value="${esc(i.huf_per_eur || 400)}"></label>
      ${['he', 'en', 'es'].map(l => `<h3>${esc(t('lang' + l[0].toUpperCase() + l[1]))}</h3>${keys.map(k => `<label class="field">${esc(t(k))}<textarea class="in" name="${l}_${k}" dir="${l === 'he' ? 'rtl' : 'ltr'}">${esc((i[l] || {})[k] || '')}</textarea></label>`).join('')}${l === 'he' ? `<button type="button" class="btn b-ghost b-sm" id="trAll" style="margin-top:8px">🌐 ${esc(t('autoTr'))}</button>` : ''}`).join('')}
      <button class="btn b-sage" style="margin-top:14px">${esc(t('save'))}</button></form>`;
    const f = $('sf');
    $('trAll').onclick = async () => { for (const k of keys) { const he = f['he_' + k].value.trim(); if (!he) continue; const tr = await translateAll(he, 'he', ['en', 'es']); if (tr.en) f['en_' + k].value = tr.en; if (tr.es) f['es_' + k].value = tr.es; } };
    f.addEventListener('submit', async e => {
      e.preventDefault(); const v = { katalin_phone: f.katalin_phone.value.trim(), aviel_phone: f.aviel_phone.value.trim(), wifi_name: f.wifi_name.value.trim(), wifi_pass: f.wifi_pass.value.trim(), huf_per_eur: +f.huf_per_eur.value || 400 };
      for (const l of ['he', 'en', 'es']) { v[l] = {}; for (const k of keys) v[l][k] = f[l + '_' + k].value.trim(); }
      const { error } = await sb.from('app_settings').upsert({ key: 'room_info', value: v, updated_at: new Date().toISOString() }); if (error) return toast(t('err'), true); toast(t('saved')); load();
    });
  }

  /* ---------- admin: QR codes ---------- */
  function vQR(el) {
    const base = location.origin + location.pathname.replace(/admin\/[^/]*$/, '');
    el.innerHTML = `<div class="card noprint"><h2>${esc(t('qrT'))}</h2><p class="muted small">${esc(t('qrP'))}</p><button class="btn b-sage" onclick="print()">🖨 ${esc(t('print'))}</button></div>
      <div class="qrgrid">${UNITS.map(u => { const url = base + 'room.html?r=' + u; let svg = ''; try { const q = qrcode(0, 'M'); q.addData(url); q.make(); const n = q.getModuleCount(), m = 4; let d = ''; for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + m} ${r + m}h1v1h-1z`; svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n + 2 * m} ${n + 2 * m}" shape-rendering="crispEdges" preserveAspectRatio="xMidYMid meet" style="direction:ltr"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#000"/></svg>`; } catch (e) { svg = ''; } return `<div class="qr card"><div class="qrn">${esc(unitName(u))}</div>${svg}<div class="small">סרקו עם המצלמה · Scan with your camera · Escanea con la cámara</div><div class="small muted num" style="word-break:break-all">${esc(url)}</div></div>`; }).join('')}</div>`;
  }

  /* ---------- sound / wake lock ---------- */
  async function enableSound() {
    unlockAudio(); soundOk = true; chime();
    try { if ('Notification' in window && Notification.permission === 'default') await Notification.requestPermission(); } catch (e) { }
    try { if (OC.pushOK() && Notification.permission === 'granted') await OC.enablePush(pushSaveStaff); } catch (e) { }
    keepAwake(); render();
  }
  /* Katalin's devices get her alerts; Aviel's (admin page) get only his Hebrew alerts */
  async function pushSaveStaff(endpoint, p256dh, auth) { const { error } = await sb.rpc(ADMIN ? 'push_save_admin' : 'push_save_staff', { p_endpoint: endpoint, p_p256dh: p256dh, p_auth: auth }); if (error) throw error; }
  async function keepAwake() { try { if ('wakeLock' in navigator && !wake) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => wake = null); } } catch (e) { } }

  /* ---------- start ---------- */
  async function start() {
    $('logout').hidden = false; $('logout').onclick = async () => { await sb.auth.signOut(); location.reload(); };
    await load();
    try {
      const ch = sb.channel('ops');
      ['room_orders', 'room_messages', 'room_guests', 'room_stays', 'room_payments', 'menu_items', 'community_messages', 'unit_clean'].forEach(tb => ch.on('postgres_changes', { event: '*', schema: 'public', table: tb }, reload));
      ch.subscribe();
    } catch (e) { }
    if (OC.pushOK() && Notification.permission === 'granted') OC.enablePush(pushSaveStaff).catch(() => { });
    setInterval(() => { if (document.visibilityState === 'visible') load(); }, 20000);
    setInterval(() => { if (document.visibilityState !== 'visible') load(); }, 30000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { keepAwake(); load(); } });
    document.addEventListener('pointerdown', () => { if (!soundOk) { unlockAudio(); soundOk = true; keepAwake(); } }, { once: true });
  }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register((ADMIN ? '../' : '') + 'room-sw.js').catch(() => { });
  window.addEventListener('DOMContentLoaded', boot);
})();
