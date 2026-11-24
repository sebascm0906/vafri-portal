// Network-only by design. No API cache, background sync, or movement queue.
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{ if(event.request.mode==='navigate') event.respondWith(fetch(event.request).catch(()=>new Response('<!doctype html><html lang="es"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Vafri · Sin conexión</title><h1>Se requiere conexión</h1><p>Tus formularios guardados se recuperarán al volver a abrir Almacén con internet. No se enviaron movimientos.</p>',{headers:{'Content-Type':'text/html; charset=utf-8'}}))); });
