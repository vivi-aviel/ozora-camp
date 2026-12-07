/* Ozora Camp rooms app – service worker: lets the app open without signal (shows last saved info) */
const C='oc-rooms-v3';
const SHELL=['room.html','staff.html','assets/js/rooms-common.js','assets/img/room-hero.jpg','assets/icons/icon-192.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(SHELL)).catch(()=>{}));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==C).map(k=>caches.delete(k)))));self.clients.claim()});
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin)return;
  e.respondWith(fetch(e.request).then(r=>{const cp=r.clone();caches.open(C).then(c=>c.put(e.request,cp));return r}).catch(()=>caches.match(e.request,{ignoreSearch:true})));
});
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(self.clients.matchAll({type:'window'}).then(cs=>{for(const c of cs){if('focus' in c)return c.focus()}return self.clients.openWindow(e.notification.data&&e.notification.data.url||'staff.html')}))});
/* push from the server: shows a system notification (also when the app is closed) */
self.addEventListener('push',e=>{let d={};try{d=e.data.json()}catch(x){d={title:'Ozora Camp',body:''}}
  e.waitUntil(self.registration.showNotification(d.title||'Ozora Camp',{body:d.body||'',tag:d.tag||('oc'+Date.now()),renotify:true,requireInteraction:!!d.urgent,vibrate:d.urgent?[400,150,400,150,400]:[200,100,200],icon:'assets/icons/icon-192.png',badge:'assets/icons/icon-192.png',data:{url:d.url||'./'}}))});
