// Menyimpan tampilan supaya cepat dibuka. Data pesanan tidak pernah disimpan di sini.
const V='umma-27',F=['./','index.html','gaya.css','app.js','peta.js','konfig.js','aset/supabase.js','aset/peta.json','aset/pjs-400.woff2','aset/pjs-600.woff2','aset/pjs-800.woff2','aset/ikon-192.png','aset/ikon-pengemudi-192.png','manifest.webmanifest','manifest-pengemudi.webmanifest'];
self.addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(F.map(u=>new Request(u,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(async k=>{await Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)));await self.clients.claim();
  // halaman dari versi 17 ke bawah belum bisa memuat ulang sendiri, jadi dibantu dari sini
  if(k.some(x=>/^umma-(\d|1[0-7])$/.test(x)))for(const c of await self.clients.matchAll({type:'window'}))c.navigate(c.url).catch(()=>{})})));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
  if(u.pathname.includes('/aset/'))e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request).then(s=>{if(s.ok&&u.pathname.includes('/peta-')){const c=s.clone();caches.open(V).then(k=>k.put(e.request,c))}return s})));
  else e.respondWith(fetch(e.request.url,{cache:'no-cache',credentials:'same-origin'}).then(r=>{if(r.ok){const c=r.clone();caches.open(V).then(k=>k.put(e.request,c))}return r}).catch(()=>caches.match(e.request).then(r=>r||caches.match('index.html'))))});
// notifikasi dari server Umma, masuk walau aplikasi ditutup
const apel=/iPhone|iPad/.test(navigator.userAgent);
self.addEventListener('push',e=>{let d={};try{d=e.data.json()}catch{}e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(l=>{l.forEach(c=>c.postMessage('segarkan'));
  if(!apel&&l.some(c=>c.visibilityState==='visible'))return; // aplikasi sedang dilihat, panggilannya sudah satu layar penuh
  return self.registration.showNotification(d.t||'Umma',{body:d.b||'Buka Umma.',icon:'aset/ikon-192.png',tag:'umma',renotify:true,requireInteraction:true,vibrate:[600,150,600,150,600,150,600],actions:[{action:'buka',title:d.j==='baru'?'Lihat pesanan':'Buka Umma'}]})}))});
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(self.clients.matchAll({type:'window'}).then(l=>l[0]?l[0].focus():self.clients.openWindow('./')))});
