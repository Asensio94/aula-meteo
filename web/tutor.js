/* One learner per browser profile. Only public lesson content and local answers. */
(() => {
  const panel = document.querySelector('#tutor');
  if (!panel || !window.DAY || !window.CONCEPTS) return;
  const key = 'aulameteo.tutor.v1';
  // Calendar days rather than elapsed hours, including daylight-saving changes.
  const date = () => {
    const now = new Date();
    return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000;
  };
  const display = n => new Date(n * 86400000).toLocaleDateString('es-ES', {timeZone:'UTC',day:'numeric',month:'short'});
  const stages = [1,3,7,14,30];
  const questions = [...document.querySelectorAll('#quiz li.q')];
  let deck = {};
  let unavailable = false;
  function read() {
    try {
      const data = JSON.parse(localStorage.getItem(key) || '{}');
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error();
      deck = data;
    } catch { unavailable = true; }
  }
  function save() {
    try { localStorage.setItem(key,JSON.stringify(deck)); }
    catch { unavailable = true; }
  }
  function grade(card, correct) {
    card.stage = correct ? Math.min(card.stage + 1, stages.length - 1) : 0;
    card.due = date() + stages[card.stage];
    card.attempts++;
    card.lastCorrect = correct;
    if (!correct) card.misses++;
  }
  function capture() {
    let changed = false;
    questions.forEach((q,i) => {
      const id = DAY.date + '/' + i;
      const topic = q.dataset.topic;
      if (deck[id] || !Object.hasOwn(CONCEPTS,topic) || !q.matches('.ok,.ko')) return;
      const card = {topic, source:DAY.date, question:q.querySelector('p').textContent,
        options:[...q.querySelectorAll('.opts button')].map(b=>b.textContent),
        answer:Number(q.dataset.correct), why:q.querySelector('.why').textContent,
        view:q.querySelector('.why a.view')?.hash, attempts:0, misses:0, stage:0};
      grade(card,q.classList.contains('ok'));
      deck[id] = card;
      changed = true;
    });
    if (changed) save();
  }
  function node(parent,tag,text) {
    const el = document.createElement(tag);
    el.textContent = text;
    parent.append(el);
    return el;
  }
  function button(parent,label,action) {
    const btn = node(parent,'button',label);
    btn.type = 'button';
    btn.onclick = action;
    return btn;
  }
  const area = panel.querySelector('.training');
  function review(card) {
    area.replaceChildren();
    node(area,'small','Repaso · ' + CONCEPTS[card.topic].title + ' · Clase del ' + card.source);
    const original = node(area,'a','Consultar el mapa original ↗');
    const lesson = new URL('../' + card.source + '/index.html', location.href);
    lesson.hash = card.view || 'mapa';
    original.href = lesson.href;
    original.target = '_blank';
    original.rel = 'noopener';
    if (card.source !== DAY.date) original.append(' (requiere conexión y que siga en el archivo)');
    const prompt = node(area,'p',card.question);
    prompt.tabIndex = -1;
    prompt.focus({preventScroll:true});
    const options = node(area,'div','');
    options.className = 'opts';
    // Rotate choices without changing the original index of the correct option.
    const offset = card.attempts % card.options.length;
    card.options.forEach((_,i) => {
      const n = (i + offset) % card.options.length;
      const choice = button(options,card.options[n],() => {
        for (const b of options.children) {
          b.disabled = true;
          if (Number(b.dataset.index) === card.answer) b.classList.add('right');
        }
        const ok = n === card.answer;
        if (!ok) choice.classList.add('wrong');
        grade(card,ok);
        save();
        node(area,'p',(ok ? 'Correcto. ' : 'La respuesta es «' + card.options[card.answer] + '». ') + card.why);
        node(area,'p',unavailable ? 'No se ha podido guardar el progreso.' : 'Próximo repaso · ' + display(card.due));
        button(area,'Continuar',render);
        summary();
      });
      choice.dataset.index = n;
    });
  }
  const cards = () => Object.values(deck).filter(c=>c && Object.hasOwn(CONCEPTS,c.topic))
    .sort((a,b)=>a.due-b.due || b.misses-a.misses);
  function summary() {
    const all = cards();
    const due = all.filter(c=>c.due<=date()).length;
    panel.querySelector('.progress').textContent = due ? 'Pendientes · ' + due :
      all.length ? 'Próximo repaso · ' + display(all[0].due) : 'Empieza con el mapa';
  }
  function render() {
    summary();
    area.replaceChildren();
    const all = cards();
    const due = all.filter(c=>c.due<=date());
    if (unavailable) node(area,'p','El almacenamiento local no está disponible. Este progreso puede perderse.');
    if (due.length) button(area,'Repasar ahora · ' + CONCEPTS[due[0].topic].title,()=>review(due[0]));
    const challenge = questions.find(q => !q.matches('.ok,.ko') && q.dataset.topic);
    if (challenge) {
      node(area,'h3','Antes de leer · Reto del día');
      node(area,'p',challenge.querySelector('p').textContent);
      button(area,'Responder sin leer la clase',()=>{
        challenge.scrollIntoView({block:'center'});
        challenge.querySelector('button').focus({preventScroll:true});
      });
    } else if (!due.length) {
      node(area,'p',all.length ? 'Estás al día. Consulta las fichas para reforzar lo que has practicado.' :
        'Observa el mapa. ¿Dónde esperarías más viento y qué indicio te permite defenderlo?');
    }
    const map = node(area,'a','Explorar el mapa');
    map.href = '#mapa';
    if (questions.length) node(area,'a','Resolver el test de esta clase').href = '#quiz';
    const topics = new Map();
    for (const c of all) {
      if (!topics.has(c.topic)) topics.set(c.topic,{pending:0,questions:0});
      const t = topics.get(c.topic);
      t.questions++;
      if (!c.lastCorrect) t.pending++;
    }
    if (topics.size) {
      node(area,'h3','Tu recorrido');
      for (const [slug,t] of [...topics].sort((a,b)=>b[1].pending-a[1].pending)) {
        const row = node(area,'div','');
        const link = node(row,'a',CONCEPTS[slug].title);
        link.href = '../../conceptos.html#' + slug;
        link.dataset.concept = slug;
        row.append(' · Preguntas practicadas: ' + t.questions + (t.pending ? ' · Por reforzar: ' + t.pending : ''));
      }
    }
    node(area,'p','Los fallos vuelven mañana. Los aciertos se repasan a los 3, 7, 14 y 30 días. Tu historial se guarda en este navegador.').className='note';
    if (all.length) button(area,'Borrar mi progreso',()=>{
      if (!confirm('¿Borrar los repasos y las respuestas de las clases guardadas en el profesor?')) return;
      try {
        for (const c of all) localStorage.removeItem('aulameteo.quiz.'+c.source);
        localStorage.removeItem(key);
        location.reload();
      } catch { unavailable=true;render(); }
    });
  }
  read();
  capture();
  render();
  panel.hidden = false;
  panel.open = cards().some(c=>c.due<=date()) || (cards().length===0 && questions.some(q=>q.dataset.topic));
  document.querySelector('#quiz')?.addEventListener('click', e=>{
    if (e.target.closest('.opts button')) {read();capture();render();}
  });
  window.addEventListener('storage',e=>{if(e.key===key){read();render();}});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden && !area.querySelector('.opts')) render();});
})();
