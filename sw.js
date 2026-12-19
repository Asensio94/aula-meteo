const root = self.registration.scope;
const indexName = 'aula-meteo-index-v1';
const prefix = 'aula-meteo-issue-v1-';
const pointer = root + 'saved-issue';
const dayPath = date => root + 'days/' + date + '/';
async function current() {
  const entry = await (await caches.open(indexName)).match(pointer);
  return entry ? entry.json() : {};
}
self.addEventListener('install', e => e.waitUntil(self.skipWaiting()));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

async function save(date, generated) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw Error('Invalid date');
  const path = dayPath(date);
  const previous = await current();
  const name = prefix + crypto.randomUUID();
  const cache = await caches.open(name);
  try {
    const page = await fetch(path+'index.html',{cache:'no-store'});
    if (!page.ok || page.redirected) throw Error('Lesson missing');
    const html = await page.clone().text();
    const files = ['app.css','app.js','classroom.js','basemap.js','concepts.js','maplibre-gl.js',
      'maplibre-gl.css','icon-192.png','icon-512.png'].map(f => root+'assets/'+f);
    files.push(root+'conceptos.html',root+'app.webmanifest');
    if (html.includes('assets/tutor.js')) files.push(root+'assets/tutor.js');
    if (html.includes('assets/lab.js')) files.push(root+'assets/lab.js');
    if (html.includes('dwd_analysis.jpg')) files.push(path+'dwd_analysis.jpg');
    const data = await fetch(path+'data.js',{cache:'no-store'});
    if (!data.ok || data.redirected || !html.includes('data-generated="' + generated + '"')) throw Error('Invalid lesson');
    const payload = JSON.parse((await data.clone().text()).replace(/^window.DAY\s*=\s*/, '').replace(/;\s*$/,''));
    if (payload.date !== date || payload.generated !== generated) throw Error('Changed issue');
    await cache.addAll(files.map(url => new Request(url,{cache:'no-store'})));
    await cache.put(path+'index.html',page);
    await cache.put(path+'data.js',data);
    await (await caches.open(indexName)).put(pointer,new Response(JSON.stringify({date,name})));
  } catch (e) {
    await caches.delete(name);
    throw e;
  }
  if (previous.name?.startsWith(prefix)) await caches.delete(previous.name).catch(() => false);
  return date;
}
let queue = Promise.resolve();
self.addEventListener('message', e => {
  if (!e.source?.url.startsWith(root) || !e.ports[0]) return;
  const {action,date,generated} = e.data;
  queue = queue.then(async () => {
    try {
      const saved = action === 'save' ? await save(date,generated) : (await current()).date;
      e.ports[0].postMessage({date:saved});
    } catch { e.ports[0].postMessage({error:true}); }
  });
  e.waitUntil(queue);
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(root)) return;
  e.respondWith((async () => {
    let response;
    try {
      response = await fetch(e.request);
      if (response.ok) return response;
    } catch {}
    const {name,date} = await current();
    if (name?.startsWith(prefix)) {
      const url = new URL(e.request.url);
      url.search = '';
      if (url.href === root || url.href === root+'index.html') return Response.redirect(dayPath(date)+'index.html');
      const hit = await (await caches.open(name)).match(url.href);
      if (hit) return hit;
    }
    if (e.request.mode !== 'navigate') return response || Response.error();
    const link = date ? '<a href="'+dayPath(date)+'index.html">Abrir la clase guardada</a>' : 'Guarda una clase cuando recuperes la conexión.';
    return new Response('<!doctype html><html lang="es"><meta charset=utf-8><meta name="viewport" content="width=device-width,initial-scale=1"><title>Aula Meteo</title><h1>Aula Meteo</h1><p>Esta página no está disponible.</p>'+link+'</html>',{headers:{'Content-Type':'text/html;charset=utf-8'},status:503});
  })());
});
