/* Ozora Camp rooms app – service worker: lets the app open without signal (shows last saved info) */
const C='oc-rooms-v4';
const SHELL=['room.html','staff.html','assets/js/rooms-common.js','assets/img/room-hero.jpg','assets/icons/icon-192.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(SHELL)).catch(()=>{}));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==C).map(k=>caches.delete(k)))));self.clients.claim()});
/* Fast start: pages try the network for at most 3.5 s, then open from the phone's copy.
   Scripts, styles, pictures and fonts open from the phone's copy right away and refresh in the background.
   Supabase (data, login) is never touched here. */
const LIBS=['cdn.jsdelivr.net','fonts.googleapis.com','fonts.gstatic.com'];
const save=(req,r)=>{if(r&&(r.ok||r.type==='opaque')){const cp=r.clone();caches.open(C).then(c=>c.put(req,cp)).catch(()=>{})}return r};
self.addEventListener('fetch',e=>{
  const req=e.request;if(req.method!=='GET')return;
  const u=new URL(req.url);const mine=u.origin===location.origin;
  if(!mine&&!LIBS.includes(u.hostname))return;
  const page=req.mode==='navigate'||(req.headers.get('accept')||'').includes('text/html');
  if(mine&&page){
    e.respondWith(new Promise(res=>{let done=false;
      const net=fetch(req).then(r=>save(req,r));
      const fromCache=()=>caches.match(req,{ignoreSearch:true}).then(c=>{if(c&&!done){done=true;res(c)}return c});
      const t=setTimeout(fromCache,3500);
      net.then(r=>{clearTimeout(t);if(!done){done=true;res(r)}}).catch(()=>{clearTimeout(t);fromCache().then(c=>{if(!done){done=true;res(c||Response.error())}})});
    }));
    return;
  }
  e.respondWith(caches.match(req).then(c=>{const net=fetch(req).then(r=>save(req,r));if(c){net.catch(()=>{});return c}return net.catch(()=>caches.match(req,{ignoreSearch:true}).then(x=>x||Response.error()))}));
});
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(self.clients.matchAll({type:'window'}).then(cs=>{for(const c of cs){if('focus' in c)return c.focus()}return self.clients.openWindow(e.notification.data&&e.notification.data.url||'staff.html')}))});
/* push from the server: shows a system notification (also when the app is closed) */
self.addEventListener('push',e=>{let d={};try{d=e.data.json()}catch(x){d={title:'Ozora Camp',body:''}}
  e.waitUntil(self.registration.showNotification(d.title||'Ozora Camp',{body:d.body||'',tag:d.tag||('oc'+Date.now()),renotify:true,requireInteraction:!!d.urgent,vibrate:d.urgent?[400,150,400,150,400]:[200,100,200],icon:'assets/icons/icon-192.png',badge:'assets/icons/icon-192.png',data:{url:d.url||'./'}}))});
