/* Motorhome renter documents – photo tiles for driving licence (front + back) and passport photo page.
   Used by rv-contract.html (required before signing) and rv-docs.html (upload later).
   RVDocs.mount(el, { ref, lang, d2 })  → { missing(d2) : string[], setD2(bool), setLang(l), refresh() }
   Each photo is made smaller on the phone (max 2000 px, JPEG) and sent at once to the rv-docs function. */
(function () {
  const FN = 'https://agihjbqthsdcnandfxmm.supabase.co/functions/v1/rv-docs';
  const KEY = 'sb_publishable_ACfHU3z5UXEioXVqwsK4DQ_XGJyfDTx';
  const T = {
    he: { h: '📷 צילום מסמכים', p: 'לפי דרישת בעל הקרוואן והביטוח. הצילומים נשמרים במקום פרטי, רק Ozora Camp רואה אותם, והם נמחקים 30 יום אחרי החזרת הקרוואן.',
      d1: 'נהג ראשי', d2: 'נהג נוסף', lf: 'רישיון נהיגה – צד קדמי', lb: 'רישיון נהיגה – צד אחורי', ps: 'דרכון – עמוד התמונה',
      add: 'צילום / בחירת תמונה', redo: 'להחליף', up: 'מעלה…', ok: 'התקבל ✓', fail: 'ההעלאה נכשלה – נסו שוב', big: 'הקובץ גדול מדי (עד 10MB)', type: 'רק תמונה או PDF' },
    en: { h: '📷 Document photos', p: 'Required by the motorhome owner and the insurance. The photos are stored privately, only Ozora Camp sees them, and they are deleted 30 days after the motorhome is returned.',
      d1: 'Main driver', d2: 'Second driver', lf: 'Driving licence – front', lb: 'Driving licence – back', ps: 'Passport – photo page',
      add: 'Take / choose photo', redo: 'Replace', up: 'Uploading…', ok: 'Received ✓', fail: 'Upload failed – please try again', big: 'File too large (max 10MB)', type: 'Image or PDF only' },
  };
  const KINDS = [['lic_f', 'lf'], ['lic_b', 'lb'], ['pass', 'ps']];
  const css = `.rvd{margin-top:16px}.rvd h3{font-size:17px;margin:0 0 4px;color:var(--brand,#4E6B5C)}.rvd .p{font-size:14px;color:var(--muted,#6E7B74);margin:0 0 6px}
.rvd .grp{font-weight:700;margin:12px 0 6px}.rvd .tiles{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.rvd .tile{position:relative;border:1.5px dashed #AEBBB2;border-radius:12px;background:#fff;min-height:118px;display:grid;align-content:center;justify-items:center;text-align:center;padding:8px;cursor:pointer;font-size:13px;line-height:1.3}
.rvd .tile.ok{border-style:solid;border-color:var(--brand,#4E6B5C);background:var(--brand-bg,#E8EFEA)}.rvd .tile.bad{border-color:var(--bad,#B42318)}
.rvd .tile img{width:100%;height:64px;object-fit:cover;border-radius:8px;margin-bottom:4px}.rvd .tile b{font-size:13px}.rvd .tile small{color:var(--muted,#6E7B74)}
.rvd .tile input{position:absolute;inset:0;opacity:0;cursor:pointer}@media(max-width:420px){.rvd .tiles{grid-template-columns:1fr 1fr}}`;
  function shrink(file) {
    return new Promise((res) => {
      if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return res(file);
      const url = URL.createObjectURL(file), img = new Image();
      img.onload = () => {
        const s = Math.min(1, 2000 / Math.max(img.width, img.height));
        const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
        c.toBlob((b) => res(b && b.size < file.size ? new File([b], 'photo.jpg', { type: 'image/jpeg' }) : file), 'image/jpeg', 0.85);
      };
      img.onerror = () => { URL.revokeObjectURL(url); res(file); };
      img.src = url;
    });
  }
  function mount(el, o) {
    let L = o.lang === 'en' ? 'en' : 'he', d2 = !!o.d2, have = new Set(), busy = {}, err = {}, thumb = {};
    if (!document.getElementById('rvd-css')) { const s = document.createElement('style'); s.id = 'rvd-css'; s.textContent = css; document.head.appendChild(s); }
    const t = (k) => T[L][k];
    function tile(slot, label) {
      const st = busy[slot] ? t('up') : err[slot] ? err[slot] : have.has(slot) ? t('ok') : t('add');
      return `<label class="tile${have.has(slot) && !busy[slot] ? ' ok' : ''}${err[slot] ? ' bad' : ''}">${thumb[slot] ? `<img src="${thumb[slot]}" alt="">` : '<span style="font-size:26px">🪪</span>'}<b>${label}</b><small>${st}</small>
        <input type="file" accept="image/*,application/pdf" data-slot="${slot}" aria-label="${label}"></label>`;
    }
    function draw() {
      const grp = (d, name) => `<div class="grp">${name}</div><div class="tiles">${KINDS.map(([k, lk]) => tile(`${d}_${k}`, t(lk))).join('')}</div>`;
      el.innerHTML = `<div class="rvd"><h3>${t('h')}</h3><p class="p">${t('p')}</p>${grp('d1', t('d1'))}${d2 ? grp('d2', t('d2')) : ''}</div>`;
      el.querySelectorAll('input[type=file]').forEach((i) => i.onchange = () => i.files[0] && send(i.dataset.slot, i.files[0]));
    }
    async function send(slot, file) {
      err[slot] = '';
      if (!/^image\/|^application\/pdf$/.test(file.type)) { err[slot] = t('type'); return draw(); }
      busy[slot] = true; draw();
      const f = await shrink(file);
      if (f.size > 10 * 1024 * 1024) { busy[slot] = false; err[slot] = t('big'); return draw(); }
      if (/^image\//.test(f.type)) { try { thumb[slot] = URL.createObjectURL(f); } catch (e) {} } else thumb[slot] = '';
      const fd = new FormData(); fd.append('ref', o.ref); fd.append('slot', slot); fd.append('file', f, f.name || 'doc');
      try {
        const r = await fetch(FN, { method: 'POST', headers: { apikey: KEY, Authorization: 'Bearer ' + KEY }, body: fd });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !j.ok) throw new Error(j.error || r.status);
        have = new Set(j.slots || [...have, slot]);
      } catch (e) { err[slot] = t('fail'); }
      busy[slot] = false; draw(); o.onChange && o.onChange();
    }
    async function refresh() {
      try {
        const r = await fetch(FN, { method: 'POST', headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ ref: o.ref, action: 'status' }) });
        const j = await r.json();
        if (j.ok) { have = new Set(j.slots || []); if (j.d2) d2 = true; }
        draw(); o.onChange && o.onChange();
        return j;
      } catch (e) { draw(); return {}; }
    }
    draw();
    return {
      missing: (withD2) => ['d1', ...((withD2 ?? d2) ? ['d2'] : [])].flatMap((d) => KINDS.map(([k]) => `${d}_${k}`)).filter((s) => !have.has(s)),
      busy: () => Object.values(busy).some(Boolean),
      setD2: (v) => { if (d2 !== !!v) { d2 = !!v; draw(); } },
      setLang: (l) => { L = l === 'en' ? 'en' : 'he'; draw(); },
      refresh,
    };
  }
  window.RVDocs = { mount };
})();
