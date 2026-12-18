/* Private practice. Each forecast belongs to one airport and verification date. */
(() => {
  const data = window.DAY?.practice;
  const lab = document.querySelector("#lab");
  if (!lab || !data) return;
  lab.hidden = false;
  const deadline = Date.parse(DAY.run) + 86400000;
  const target = new Date(deadline).toISOString().slice(0, 10);
  const prefix = "aulameteo.lab.v1.";
  const journal = prefix + "forecast.";
  const warning = document.createElement("p");
  warning.setAttribute("role", "alert");
  lab.prepend(warning);
  function warn() {
    warning.textContent = "No se puede acceder al diario local. Comprueba el almacenamiento del navegador.";
  }
  function save(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch { warn(); return false; }
  }
  function read(key) {
    try { return JSON.parse(localStorage.getItem(key)); }
    catch { warn(); return null; }
  }
  function add(parent, tag, text) {
    const el = document.createElement(tag);
    el.textContent = text;
    parent.append(el);
    return el;
  }
  function view(parent, label, layers, point = {lat:48, lon:-7}, step = 24) {
    const a = add(parent, "a", label);
    a.className = "view";
    a.href = "#ver:" + [point.lat, point.lon, 4, layers, step].join(",");
  }
  function field(form, label, name, max, min = 0) {
    const box = add(form, "label", label);
    const input = add(box, max ? "input" : "textarea", "");
    input.name = name;
    input.required = true;
    if (max) {
      Object.assign(input, {type:"number", min, max, step:"0.1"});
    } else {
      input.maxLength = 800;
      input.oninput = () => input.setCustomValidity(input.value.trim() ? "" : "Escribe tu hipótesis.");
    }
    return input;
  }
  const panel = lab.querySelector("#forecast .lab-body");
  function entry(code, station) {
    const key = journal + target + "/" + code;
    const form = add(panel, "form", "");
    add(form, "h3", station.name + " · " + code);
    view(form, "Presión y viento", "msl+wind10", station);
    view(form, "Temperatura en altura", "t850", station);
    view(form, "Precipitación de 00 a 12 h", "precip", station, 36);
    field(form, "Temperatura a las 00 h (°C)", "temp", 60, -80);
    field(form, "Viento sostenido a las 00 h (km/h)", "wind", 400);
    field(form, "Probabilidad de lluvia o llovizna en algún parte de 00 a 05:30 (%)", "prob", 100);
    field(form, "¿Qué mecanismo lo explica?", "reason");
    field(form, "¿Qué observación te haría cambiar de idea?", "test");
    add(form, "button", "Cerrar mi predicción");
    form.onsubmit = e => {
      e.preventDefault();
      if (Date.now() >= deadline || read(key)) return render();
      const f = Object.fromEntries(new FormData(form));
      for (const k of ["temp","wind","prob"]) f[k] = Number(f[k]);
      if (save(key, {...f, station, run:DAY.run, issued:new Date(Date.now()).toISOString()})) render();
    };
  }
  function update(key, item) {
    const id = key.slice(journal.length);
    const fresh = data.observations[id];
    const obs = {...item.obs};
    if (fresh) {
      for (const k of ["temp", "wind"]) if (fresh[k] != null) obs[k] = fresh[k];
      if (fresh.wet != null || obs.wet == null && fresh.reports >= (obs.reports || 0)) {
        Object.assign(obs, {wet:fresh.wet, reports:fresh.reports, wet_times:fresh.wet_times});
      }
      if (JSON.stringify(item.obs) !== JSON.stringify(obs)) {
        item.obs = obs;
        save(key, item);
      }
    }
  }
  function result(key, item) {
    const id = key.slice(journal.length);
    const obs = item.obs || {};
    const box = add(panel, "details", "");
    box.open = id.startsWith(DAY.date) || id.startsWith(target);
    add(box, "summary", item.station.name + " · " + id.slice(0,10) + (obs.reports == null ? " · pendiente" : ""));
    add(box, "small", "Cerrada el " + item.issued.slice(0,16).replace("T"," ") + " UTC");
    add(box, "p", item.reason);
    add(box, "p", "Cambiaría de idea si… " + item.test);
    const table = add(box, "table", "");
    const row = add(table, "tr", "");
    for (const label of ["00 h","Tú","Modelo","Real","Tu error"]) add(row,"th",label);
    for (const k of ["temp","wind"]) {
      const line = add(table, "tr", "");
      add(line, "th", k === "temp" ? "°C" : "km/h");
      for (const v of [item[k], item.station[k], obs[k], obs[k] == null ? null : Math.abs(item[k]-obs[k])])
        add(line, "td", v == null ? "—" : v.toLocaleString("es-ES",{maximumFractionDigits:1}));
    }
    add(box, "small", "Error absoluto frente al aeropuerto. El modelo representa la celda más cercana.");
    add(box, "p", "Lluvia · " + item.prob + " % · " + (obs.wet == null ? "sin verificar" :
      (obs.wet ? "sí, a las " + obs.wet_times.join(", ") : "sin lluvia en los partes") +
      " · Brier " + ((item.prob/100 - Number(obs.wet))**2).toFixed(4).replace(".",",") + " (0 es perfecto)"));
    add(box, "small", (obs.reports ?? 0) + "/12 partes interpretables. Abre una clase posterior para actualizar los datos que falten.");
    if (item.review) add(box, "p", "Mi revisión · " + item.review);
    else if (obs.temp != null || obs.wind != null || obs.wet != null) {
      const form = add(box, "form", "");
      const note = field(form, "¿Acertaste por el motivo previsto? ¿Qué mirarás mañana?", "review");
      add(form, "button", "Guardar revisión");
      form.onsubmit = e => {
        e.preventDefault();
        if (save(key, {...read(key), obs, review:note.value.trim()})) render();
      };
    }
  }
  function render() {
    const drafts = new Map(Array.from(panel.querySelectorAll("form"), form =>
      [form.querySelector("h3")?.textContent || form.parentNode.querySelector("summary").textContent, new FormData(form)]));
    panel.replaceChildren();
    const open = Date.now() < deadline;
    lab.querySelector("#forecast span").textContent = open
      ? new Date(deadline).toLocaleDateString("es-ES", {day:"numeric", month:"short", timeZone:"UTC"})
      : "Plazo cerrado";
    add(panel, "p", "Aeropuertos · " + target + " · Hora universal (UTC). Cierre a las 00 h. Cada predicción queda fija en este navegador.");
    add(panel, "small", "Contraste con partes aeronáuticos METAR cada media hora. El mapa de precipitación cubre un periodo más largo.");
    let keys = [];
    try { keys = Object.keys(localStorage).filter(k => k.startsWith(journal)).sort().reverse(); }
    catch { warn(); }
    const records = keys.map(k => [k,read(k)]).filter(([,v]) => v);
    for (const [k,v] of records) update(k,v);
    for (const [k,v] of records.slice(0,6)) result(k,v);
    if (open) for (const [code,s] of Object.entries(data.stations))
      if (!keys.includes(journal + target + "/" + code)) entry(code,s);
    for (const form of panel.querySelectorAll("form")) {
      const draft = drafts.get(form.querySelector("h3")?.textContent || form.parentNode.querySelector("summary").textContent);
      if (draft) for (const [name,value] of draft) form.elements.namedItem(name).value = value;
    }
    if (records.length > 6) {
      const archive = add(panel, "button", "Ver anteriores");
      archive.onclick = () => {
        archive.remove();
        for (const [k,v] of records.slice(6)) result(k,v);
      };
    }
  }
  render();

  const units = [
    ["Del gradiente al viento","msl+wind10","viento-y-presion",
      "El gradiente de presión acelera el aire hacia las bajas presiones. Al moverse, el aire se desvía a la derecha en el hemisferio norte por el efecto de Coriolis. En superficie el rozamiento reduce la velocidad y con ella esa desviación.",
      "Busca isobaras casi rectas en el Atlántico. ¿Hacia qué lado las cruza el viento de superficie en el caso ideal?",
      ["Hacia la presión alta","Hacia la presión baja"],1,"Al debilitarse la desviación queda una componente hacia la baja. Compruébala lejos del relieve."],
    ["El equilibrio geostrófico","z500","geopotencial-500",
      "A 500 hectopascales las líneas unen puntos de igual altura de esa superficie de presión. Con flujo rectilíneo y estacionario, sin rozamiento, la velocidad geostrófica es proporcional al gradiente de altura a igual latitud.",
      "Compara dos zonas a la misma latitud. ¿Dónde esperas mayor velocidad si el intervalo entre curvas es el mismo?",
      ["Donde se juntan","Donde se separan"],0,"La misma diferencia de altura en menos kilómetros implica un gradiente mayor. En curvas cerradas también importa la aceleración centrípeta."],
    ["Transportar calor","msl+t850","masas-de-aire",
      "La advección térmica es −v · ∇T. Imagina una parcela que llega a tu punto sin intercambiar calor. La temperatura cambia si el viento trae aire de otra temperatura.",
      "Localiza un contraste térmico a 850 hectopascales. Si el viento a ese nivel sopla paralelo a las isotermas, ¿qué advección hay?",
      ["Intensa por el contraste","Nula"],1,"Solo cuenta la componente transversal. Las isobaras de superficie dan contexto. Falta el viento a 850 para cuantificarla."],
    ["Del espesor al chorro","jet250+t850","corriente-en-chorro",
      "Una columna cálida ocupa más espesor entre dos presiones. El contraste horizontal de temperatura media modifica el gradiente de altura con la altitud. El viento térmico es la diferencia entre dos vientos geostróficos.",
      "Alterna temperatura y chorro sobre el Atlántico. ¿Qué sugiere un fuerte contraste térmico medio en una capa a latitud fija?",
      ["Mayor cizalladura geostrófica","Viento en calma en superficie"],0,"El contraste determina el cambio del vector viento con la altura. La temperatura de un solo nivel es una pista incompleta."],
    ["Vaguadas y ascensos","z500+msl","vaguada-y-dorsal",
      "La vorticidad mide el giro local. En latitudes medias, la advección de vorticidad ciclónica que aumenta con la altura favorece el ascenso en la aproximación cuasigeostrófica.",
      "Sigue una vaguada doce horas. ¿Basta la forma de una curva de altura para demostrar ascenso?",
      ["Sí, en el eje siempre asciende","Falta conocer el transporte a varios niveles"],1,"Curvatura y transporte son distintos. Busca indicios independientes en el satélite a una hora comparable."],
    ["Formación de un frente","t850+msl","frentes",
      "La frontogénesis intensifica el gradiente horizontal de temperatura. La deformación del flujo puede acercar masas de aire y estrechar la zona de transición.",
      "Avanza de 12 a 24 horas siguiendo la misma franja térmica. Para el mismo salto de temperatura, ¿qué indica intensificación?",
      ["Menos distancia entre extremos","Traslación sin cambio de anchura"],0,"Si la distancia se reduce a la mitad, el gradiente medio se duplica. Comprueba que sigues la misma franja."],
    ["Del ascenso a la predicción","cape+msl","inestabilidad-y-cape",
      "La energía potencial convectiva disponible estima la energía de flotabilidad positiva de una parcela. Una capa estable puede impedir que alcance el nivel de convección libre.",
      "Busca energía disponible y un posible mecanismo de disparo. ¿Una cifra alta obliga a pronosticar lluvia segura?",
      ["Sí","Puede faltar el disparo"],1,"Formula ahora una probabilidad para un aeropuerto. Mañana distingue fallo del mecanismo, error de horario y falta de observaciones."]
  ];
  const course = lab.querySelector("#course .lab-body");
  const progress = prefix + "completed";
  function lesson(done, index = Math.min(done, units.length-1)) {
    course.replaceChildren();
    lab.querySelector("#course span").textContent = done + "/" + units.length;
    const list = add(course,"select","");
    list.setAttribute("aria-label","Lección");
    units.forEach(([title], i) => {
      const opt = add(list,"option",(i+1) + " · " + title);
      opt.disabled = i > done;
      opt.selected = i === index;
    });
    list.onchange = () => lesson(done,list.selectedIndex);
    const [,layers,slug,body,question,answers,right,why] = units[index];
    add(course,"p",body);
    view(course,"Explorar el mapa",layers);
    const link = add(course,"a","Ficha de apoyo");
    link.dataset.concept = slug;
    link.href = "../../conceptos.html#" + slug;
    add(course,"p",question);
    const feedback = document.createElement("p");
    feedback.setAttribute("role","status");
    answers.forEach((answer,i) => {
      add(course,"button",answer).onclick = () => {
        feedback.textContent = (i === right ? "Correcto. " : "Inténtalo de nuevo. ") + why;
        if (i !== right) return;
        const next = Math.max(done, index+1, read(progress) || 0);
        if (!save(progress,next)) return;
        done = next;
        if (list.options[next]) list.options[next].disabled = false;
        lab.querySelector("#course span").textContent = next + "/" + units.length;
        if (index+1 < units.length)
          add(feedback,"button","Siguiente lección").onclick = () => lesson(next,index+1);
        else add(feedback,"strong"," Itinerario completado.");
      };
    });
    course.append(feedback);
  }
  lesson(read(progress) || 0);
})();
