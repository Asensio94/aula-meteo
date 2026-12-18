/* One explicitly saved issue. Never touch another app's storage. */
(() => {
  const base = new URL('../', document.currentScript.src);
  const el = id => document.getElementById(id);
  const search = el('search');
  if (search) {
    el('search-box').hidden = false;
    const clean = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const rows = [...document.querySelectorAll('.archive-list li')];
    search.oninput = () => {
      const term = clean(search.value.trim());
      for (const row of rows) row.hidden = !clean(row.textContent).includes(term);
      el('matches').textContent = 'Clases encontradas · ' + rows.filter(row => !row.hidden).length;
    };
  }
  const bar = document.querySelector('.study');
  if (bar) {
    const links = [...bar.querySelectorAll('a')];
    let lastY = 0;
    const read = links[0];
    const mobile = matchMedia('(max-width:900px)');
    document.addEventListener('click', event => {
      const link = event.target.closest('a');
      if (!link || !mobile.matches) return;
      if (link.hash === '#mapa' || link.classList.contains('view')) {
        const top = el('mapa').getBoundingClientRect().top;
        if (link.classList.contains('view') || top > innerHeight / 2 || top < 0) {
          lastY = window.scrollY;
          read.textContent = 'Volver';
        }
      } else if (link === read && read.textContent === 'Volver') {
        event.preventDefault();
        window.scrollTo(0, lastY);
        read.textContent = 'Lectura';
      } else if (links.includes(link)) read.textContent = 'Lectura';
    }, true);
    function update() {
      const active = links.filter(a => a.hash !== '#mapa' || mobile.matches)
        .filter(a => el(a.hash.slice(1)).getBoundingClientRect().top < 115)
        .sort((a,b) => el(a.hash.slice(1)).getBoundingClientRect().top - el(b.hash.slice(1)).getBoundingClientRect().top).pop() || read;
      links.forEach(a => a === active ? a.setAttribute('aria-current','location') : a.removeAttribute('aria-current'));
    }
    window.addEventListener('scroll', update, {passive:true});
    update();
  }
  if (!('serviceWorker' in navigator) || !isSecureContext || base.protocol === 'file:') return;
  let promptEvent;
  const install = el('install');
  install.hidden = Boolean(navigator.standalone);
  window.addEventListener('beforeinstallprompt', e => {e.preventDefault(); promptEvent = e;});
  install.onclick = async () => {
    if (!promptEvent) return el('install-help').showModal();
    await promptEvent.prompt();
    promptEvent = null;
  };
  window.addEventListener('appinstalled', () => {install.hidden = true;});
  const connection = el('connection');
  const save = el('save-day');
  function report() {
    connection.hidden = navigator.onLine;
    connection.textContent = 'Sin conexión · El satélite y algunas etiquetas requieren red. Consulta la fecha de la clase.';
    if (save) save.disabled = !navigator.onLine || save.dataset.busy === 'yes';
  }
  for (const event of ['offline','online','pageshow']) window.addEventListener(event,report);
  report();
  const status = el('saved-status');
  const show = message => {status.hidden = false;status.textContent = message;};
  async function setup() {
    await navigator.serviceWorker.register(new URL('sw.js',base));
    if (!save || !window.DAY) return;
    const worker = (await navigator.serviceWorker.ready).active;
    const ask = action => new Promise((resolve,reject) => {
      const channel = new MessageChannel();
      channel.port1.onmessage = e => e.data.error ? reject() : resolve(e.data.date);
      worker.postMessage({action,date:DAY.date,generated:DAY.generated},[channel.port2]);
    });
    let current = await ask('status');
    function refresh() {
      save.hidden = false;
      save.textContent = current === DAY.date ? 'Guardada' : 'Guardar';
      save.title = 'Guardar una clase sin conexión';
      if (current) {
        show('Copia sin conexión · ');
        const link = document.createElement('a');
        link.href = new URL('days/' + current + '/index.html',base);
        link.textContent = current.split('-').reverse().join('/');
        status.append(link, ' · Incluye el modelo y las fichas. El satélite requiere red.');
      }
    }
    refresh();
    save.onclick = async () => {
      if (current && !confirm(current === DAY.date ? '¿Volver a descargar la clase guardada?' :
          '¿Sustituir la clase guardada del ' + current + ' por la del ' + DAY.date + '?')) return;
      save.dataset.busy = 'yes';
      report();
      show('Descargando clase, mapas y fichas…');
      try { current = await ask('save');refresh(); }
      catch { show('No se pudo completar la descarga. Comprueba la conexión y el espacio disponible.'); }
      finally {save.dataset.busy = 'no';report();status.scrollIntoView({block:'center'});}
    };
  }
  setup().catch(() => {if (save) show('No se ha podido habilitar la lectura sin conexión.');});
})();
