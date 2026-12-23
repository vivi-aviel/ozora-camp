/* Ozora Camp – photos and documents in chats (all apps).
   OCF.init({role, creds, sb})       once per page (role: apt_guest | apt_host | apt_admin | room_guest | room_staff)
   OCF.button(label)                 html of the 📎 button for a compose form
   OCF.pick({target, caption, lang, tr, onDone, onBlocked, onError})  opens the picker and sends
   OCF.att(att, labels)              html for a message's file (placeholder, filled by OCF.hydrate)
   OCF.hydrate(root)                 signs the files shown in root and fills them in
   Images are shrunk on the phone (max 1600 px, JPEG). PDF up to 5 MB. */
(function () {
  let cfg = null; const urls = {}; const waiting = new Set(); let busy = false;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const CLIP = '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21.4 11.1l-8.5 8.5a5.5 5.5 0 0 1-7.8-7.8l8.5-8.5a3.7 3.7 0 0 1 5.2 5.2l-8.5 8.5a1.8 1.8 0 0 1-2.6-2.6l7.8-7.8"/></svg>';
  function css() {
    if (document.getElementById('ocf-css')) return;
    const s = document.createElement('style'); s.id = 'ocf-css';
    s.textContent = '.ocf-btn{flex:0 0 auto;width:44px;height:44px;border-radius:50%;border:1.5px solid var(--line,#DDE3DC);background:#fff;color:var(--sage,#4E6B5C);display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0}.ocf-btn:disabled{opacity:.5}' +
      '.ocf-att{display:block;margin:2px 0 4px}.ocf-att img{display:block;max-width:min(240px,100%);max-height:260px;border-radius:12px;background:#eee;cursor:zoom-in}' +
      '.ocf-ph{width:180px;height:120px;border-radius:12px;background:linear-gradient(90deg,#eee,#f6f6f6,#eee);background-size:200% 100%;animation:ocfp 1.2s infinite}@keyframes ocfp{to{background-position:-200% 0}}' +
      '.ocf-doc{display:inline-flex;align-items:center;gap:8px;padding:8px 12px;border-radius:12px;background:rgba(0,0,0,.06);color:inherit;text-decoration:none;font-weight:500;max-width:100%;word-break:break-all}' +
      '.ocf-exp{font-size:13px;opacity:.7}.ocf-big{position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.9);display:flex;align-items:center;justify-content:center;padding:12px}.ocf-big img{max-width:100%;max-height:100%;border-radius:8px}' +
      '.ocf-big button{position:absolute;top:calc(12px + env(safe-area-inset-top));inset-inline-end:12px;width:44px;height:44px;border-radius:50%;border:0;background:rgba(255,255,255,.2);color:#fff;font-size:24px}';
    document.head.appendChild(s);
  }
  function init(o) { cfg = o; css(); }
  function button(label) { return `<button type="button" class="ocf-btn" data-ocf-pick aria-label="${esc(label || '📎')}" title="${esc(label || '📎')}">${CLIP}</button>`; }
  function att(a, L) {
    if (!a) return '';
    L = L || {};
    if (a.expired) return `<span class="ocf-att ocf-exp">${a.mime === 'application/pdf' ? '📎' : '📷'} ${esc(L.expired || '—')}</span>`;
    if (!a.path) return '';
    const isImg = String(a.mime || '').startsWith('image/');
    return `<span class="ocf-att" data-ocf="${esc(a.path)}" data-ocf-img="${isImg ? 1 : 0}" data-ocf-name="${esc(a.name || '')}">${isImg ? '<span class="ocf-ph"></span>' : `<span class="ocf-doc">📎 ${esc(a.name || 'PDF')}</span>`}</span>`;
  }
  const isDefaultBody = (body, a) => !!a && (body === '📷' || body === '📎 ' + (a.name || ''));
  function fill(root) {
    (root || document).querySelectorAll('[data-ocf]').forEach(el => {
      const u = urls[el.dataset.ocf]; if (!u || el.dataset.ocfDone) return; el.dataset.ocfDone = '1';
      if (el.dataset.ocfImg === '1') { el.innerHTML = `<img src="${esc(u)}" alt="" loading="lazy">`; const im = el.querySelector('img'); im.onclick = e => { e.stopPropagation(); big(u); }; im.onload = () => { const box = el.closest('.msgs'); if (box && box.scrollHeight - box.scrollTop - box.clientHeight < 500) box.scrollTop = box.scrollHeight; }; }
      else el.innerHTML = `<a class="ocf-doc" href="${esc(u)}" target="_blank" rel="noopener">📎 ${esc(el.dataset.ocfName || 'PDF')}</a>`;
    });
  }
  function big(u) { const d = document.createElement('div'); d.className = 'ocf-big'; d.innerHTML = `<img src="${esc(u)}" alt=""><button aria-label="×">×</button>`; d.onclick = () => d.remove(); document.body.appendChild(d); }
  async function hydrate(root) {
    if (!cfg) return; root = root || document;
    root.querySelectorAll('[data-ocf]').forEach(el => { if (!urls[el.dataset.ocf]) waiting.add(el.dataset.ocf); });
    fill(root);
    if (!waiting.size || busy) return;
    busy = true; const paths = [...waiting].slice(0, 60); paths.forEach(p => waiting.delete(p));
    try {
      const { data, error } = await cfg.sb.functions.invoke('chat-files', { body: { action: 'sign', role: cfg.role, creds: cfg.creds, paths } });
      if (!error && data && data.urls) Object.assign(urls, data.urls);
    } catch (e) { }
    busy = false; fill(document);
    if (waiting.size) hydrate(document);
  }
  function shrink(file) {
    return new Promise((res, rej) => {
      const fr = new FileReader();
      fr.onload = () => { const im = new Image(); im.onload = () => { const M = 1600, r = Math.min(1, M / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * r); c.height = Math.round(im.height * r); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', 0.78)); }; im.onerror = rej; im.src = fr.result; };
      fr.onerror = rej; fr.readAsDataURL(file);
    });
  }
  const readAll = file => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(file); });
  function pick(o) {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*,application/pdf'; inp.style.display = 'none';
    document.body.appendChild(inp);
    inp.onchange = async () => {
      const f = inp.files && inp.files[0]; inp.remove(); if (!f) return;
      try {
        let data, mime, name = f.name || '';
        if (f.type === 'application/pdf' || /\.pdf$/i.test(name)) { if (f.size > 5e6) { o.onError && o.onError('size'); return; } data = await readAll(f); mime = 'application/pdf'; }
        else { data = await shrink(f); mime = 'image/jpeg'; name = name.replace(/\.[^.]+$/, '') + '.jpg'; }
        o.onStart && o.onStart();
        const tr = o.caption && o.translate ? await o.translate(o.caption) : (o.tr || {});
        const { data: r, error } = await cfg.sb.functions.invoke('chat-files', { body: { action: 'send', role: cfg.role, creds: cfg.creds, target: o.target || {}, mime, name, data, caption: o.caption || '', lang: o.lang || null, tr } });
        if (error) throw error;
        if (r && r.result === 'blocked') { o.onBlocked && o.onBlocked(); return; }
        if (r && r.att) { const p = r.att.path; delete urls[p]; }
        o.onDone && o.onDone(r);
      } catch (e) { o.onError && o.onError(e); }
    };
    inp.click();
  }
  window.OCF = { init, button, att, pick, hydrate, isDefaultBody };
})();
