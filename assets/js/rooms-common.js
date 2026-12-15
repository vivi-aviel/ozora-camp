/* Shared helpers for the rooms app: guest (room.html), Katalin (staff.html), Aviel (admin/rooms.html) */
window.OC = (function () {
  const SUPABASE_URL = 'https://agihjbqthsdcnandfxmm.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_ACfHU3z5UXEioXVqwsK4DQ_XGJyfDTx';
  const CAMP = { lat: 46.758056, lng: 18.546444 };
  const VAPID_PUBLIC = 'BNi74_myAiSRbm-9d0R2BR4Pj2uabQe3S3APdkIW9_SYH_wy0fPELTEbQmpiDlbix_keOx1pJi2PDgyrgKbR-yI';

  /* push: subscribe this device and store it (save = function(endpoint, p256dh, auth)) */
  const pushOK = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && !!VAPID_PUBLIC;
  const b64ToU8 = s => { const pad = '='.repeat((4 - s.length % 4) % 4); const b = atob((s + pad).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(b, c => c.charCodeAt(0)); };
  async function enablePush(save) {
    if (!pushOK()) return 'unsupported';
    const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    if (perm !== 'granted') return perm;
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToU8(VAPID_PUBLIC) });
    const j = sub.toJSON();
    await save(j.endpoint, j.keys.p256dh, j.keys.auth);
    return 'granted';
  }

  const sb = window.supabase ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY) : null;

  /* ---------- translation (MyMemory, free) ---------- */
  const tCache = new Map();
  async function translate(text, from, to) {
    text = (text || '').trim();
    if (!text || from === to) return text;
    const key = from + '|' + to + '|' + text;
    if (tCache.has(key)) return tCache.get(key);
    try {
      const u = 'https://api.mymemory.translated.net/get?q=' + encodeURIComponent(text.slice(0, 480)) + '&langpair=' + from + '|' + to + '&de=ozoracamp.app@gmail.com';
      const r = await fetch(u);
      const j = await r.json();
      let out = (j && j.responseData && j.responseData.translatedText) || '';
      if (!out || /MYMEMORY WARNING|INVALID/i.test(out)) out = '';
      const tmp = document.createElement('textarea'); tmp.innerHTML = out; out = tmp.value;
      if (out) tCache.set(key, out);
      return out;
    } catch (e) { return ''; }
  }
  /* translate one text into several languages → {hu:'..', he:'..'} */
  async function translateAll(text, from, targets) {
    const out = {};
    await Promise.all([...new Set(targets)].filter(l => l && l !== from).map(async l => {
      const t = await translate(text, from, l); if (t) out[l] = t;
    }));
    return out;
  }

  /* ---------- labels ---------- */
  const ROOM_ITEMS = {
    toilet_paper: { he: 'נייר טואלט', en: 'Toilet paper', es: 'Papel higiénico', hu: 'WC-papír' },
    towels: { he: 'מגבות', en: 'Towels', es: 'Toallas', hu: 'Törölköző' },
    blanket: { he: 'שמיכה נוספת', en: 'Extra blanket', es: 'Manta extra', hu: 'Plusz takaró' },
    sheets: { he: 'החלפת מצעים', en: 'Change of sheets', es: 'Cambio de sábanas', hu: 'Ágyneműcsere' },
    cleaning: { he: 'ניקוי חדר', en: 'Room cleaning', es: 'Limpieza de la habitación', hu: 'Szobatakarítás' },
    other: { he: 'אחר', en: 'Other', es: 'Otro', hu: 'Egyéb' },
    kitchen: { he: 'ניקוי המטבח המשותף', en: 'Clean the shared kitchen', es: 'Limpiar la cocina común', hu: 'Közös konyha takarítása' },
    hallway: { he: 'ניקוי המסדרון', en: 'Clean the hallway', es: 'Limpiar el pasillo', hu: 'Folyosó takarítása' },
    worker: { he: 'לשלוח אליי עובד', en: 'Send a worker to me', es: 'Envíame a un trabajador', hu: 'Küldj ide egy munkást' },
    call: { he: 'תתקשרי אליי', en: 'Call me', es: 'Llámame', hu: 'Hívj fel most' }
  };
  const INTEREST = {
    camping: { he: 'ציוד קמפינג', en: 'Camping gear', es: 'Equipo de camping', hu: 'Kempingfelszerelés' },
    motorhome: { he: 'קרוואן ממונע', en: 'Motorhome', es: 'Autocaravana', hu: 'Lakóautó' },
    shuttle: { he: 'הסעה לפסטיבל', en: 'Festival shuttle', es: 'Traslado al festival', hu: 'Transzfer a fesztiválra' },
    taxi: { he: 'מונית', en: 'Taxi', es: 'Taxi', hu: 'Taxi' }
  };
  const STATUS = {
    sent: { he: 'נשלח', en: 'Sent', es: 'Enviado', hu: 'Új' },
    in_progress: { he: 'בטיפול', en: 'In progress', es: 'En curso', hu: 'Folyamatban' },
    ready: { he: 'מוכן', en: 'Ready', es: 'Listo', hu: 'Kész' },
    cancelled: { he: 'בוטל', en: 'Cancelled', es: 'Cancelado', hu: 'Lemondva' },
    out_of_stock: { he: 'אזל במלאי', en: 'Out of stock', es: 'Agotado', hu: 'Elfogyott' }
  };
  const KIND = {
    menu: { he: 'אוכל ושתייה', en: 'Food & drinks', es: 'Comida y bebida', hu: 'Étel és ital' },
    laundry: { he: 'כביסה', en: 'Laundry', es: 'Lavandería', hu: 'Mosás' },
    room: { he: 'לחדר', en: 'For the room', es: 'Para la habitación', hu: 'Szobába' },
    checkout: { he: 'בקשת צ׳ק־אאוט', en: 'Checkout request', es: 'Solicitud de salida', hu: 'Kijelentkezés' },
    interest: { he: 'מתעניין ב־', en: 'Interested in ', es: 'Interesado en ', hu: 'Érdeklődik: ' },
    emergency: { he: 'חירום', en: 'Emergency', es: 'Emergencia', hu: 'VÉSZHELYZET' },
    task: { he: 'משימה מאביאל', en: 'Task from Aviel', es: 'Tarea de Aviel', hu: 'Feladat Avieltől' }
  };
  const EMERG = {
    key: { he: 'איבדתי מפתח / לא יכול להיכנס', en: 'Lost key / locked out', es: 'Perdí la llave / no puedo entrar', hu: 'Elveszett kulcs / nem tud bejutni' },
    urgent: { he: 'מקרה חירום', en: 'Emergency', es: 'Emergencia', hu: 'Vészhelyzet' }
  };
  /* automatic messages sent to guests (already translated) */
  const SYS = {
    out: { he: 'מצטערים, {item} אזל במלאי. החיוב הוסר מהחשבון.', en: 'Sorry, {item} is out of stock. It was removed from your bill.', es: 'Lo sentimos, {item} está agotado. Se quitó de tu cuenta.', hu: 'Sajnáljuk, a(z) {item} elfogyott. Levettük a számláról.' },
    laundry: { he: 'הכביסה מוכנה. המחיר: {price}', en: 'Your laundry is ready. Price: {price}', es: 'Tu ropa está lista. Precio: {price}', hu: 'A mosás kész. Ár: {price}' },
    total: { he: 'הסכום של ההזמנה עודכן ל־{price}', en: 'The order total was updated to {price}', es: 'El total del pedido se actualizó a {price}', hu: 'A rendelés összege módosult: {price}' }
  };
  const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
  const sysTr = (key, vars) => { const o = {}; for (const l of ['he', 'en', 'es', 'hu']) o[l] = fill(SYS[key][l], vars); return o; };

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const eur = n => '€' + (Math.round(Number(n || 0) * 100) / 100).toLocaleString('en-US');
  const huf = n => Math.round(Number(n || 0)).toLocaleString('hu-HU').replace(/ /g, ' ') + ' Ft';
  const itemName = (it, lang) => it.key ? (ROOM_ITEMS[it.key] || {})[lang] || it.key : (it[lang] || it.en || it.he || '');
  /* add-ons chosen for a menu line, e.g. " (cheese, butter)" */
  const optText = (it, lang) => { const n = (it.opts || []).map(o => o[lang] || o.en || o.he).filter(Boolean); return n.length ? ' (' + n.join(', ') + ')' : ''; };

  /* Redraw a screen without losing what the person is doing: typed text, focus, and the chat scroll position.
     draw() must rebuild the content of root. */
  function keepUI(root, draw) {
    const key = el => el.id ? 'id:' + el.id : (el.form ? el.form.id : '') + ':' + el.name;
    const fields = [...root.querySelectorAll('input,textarea,select')].map(el => ({ k: key(el), v: el.value, f: el === document.activeElement, s: el.selectionStart, e: el.selectionEnd }));
    const oldBox = root.querySelector('.msgs');
    const atBottom = !oldBox || oldBox.scrollHeight - oldBox.scrollTop - oldBox.clientHeight < 48;
    const scrollTop = oldBox ? oldBox.scrollTop : 0;
    draw();
    for (const f of fields) {
      const el = [...root.querySelectorAll('input,textarea,select')].find(x => key(x) === f.k);
      if (!el) continue;
      if (el.value !== f.v) el.value = f.v;
      if (f.f) { el.focus({ preventScroll: true }); try { el.setSelectionRange(f.s, f.e); } catch (e) { } }
    }
    const box = root.querySelector('.msgs');
    if (box) box.scrollTop = atBottom ? box.scrollHeight : scrollTop;
  }

  /* ---------- sounds ---------- */
  let actx = null;
  function beep(freq, dur, when, vol) {
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = 'sine'; o.frequency.value = freq; g.gain.value = vol || 0.25;
      o.connect(g); g.connect(actx.destination);
      const t = actx.currentTime + (when || 0); o.start(t); o.stop(t + dur);
    } catch (e) { }
  }
  const chime = () => { beep(880, .15, 0); beep(1320, .2, .18); };
  const siren = () => { for (let i = 0; i < 6; i++) beep(i % 2 ? 700 : 1100, .25, i * .27, .45); };
  const unlockAudio = () => { try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); actx.resume(); } catch (e) { } };

  return { sb, CAMP, pushOK, enablePush, translate, translateAll, ROOM_ITEMS, INTEREST, STATUS, KIND, EMERG, SYS, sysTr, fill, esc, eur, huf, itemName, optText, keepUI, chime, siren, unlockAudio };
})();
