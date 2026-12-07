/* Qasa · Escudo contra Heladas · pantallas e interacción.
   Los datos vienen de app/servidor.py (/api/malla, /api/datos, /api/punto, /api/reporte, /api/accion, /api/campo, /api/rancha).
   Los dibujos están en arte.js, el mapa en mapa.js y los colores en tema.css. Sin librerías. */
'use strict';

const A = window.QASA_ARTE, MAPA = window.QASA_MAPA, INFORME = window.QASA_INFORME, ico = A.ico;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (x, d = 1) => { const t = Math.abs(x).toFixed(d); return (x < 0 && +t !== 0 ? '−' : '') + t; };
const miles = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const limita = (x, a, b) => Math.max(a, Math.min(b, x));
const nivelRiesgo = e => (e && e.nivel) || nivelPorPct(e ? e.p : 0);
const nivelPorPct = p => (p >= 75 ? 'Muy alto' : p >= 50 ? 'Alto' : p >= 15 ? 'Medio' : 'Bajo');
const sinParentesis = t => t.replace(/\s*\(.*\)/, '');
/* "9 p. m." no debe partirse entre dos líneas: al leer los datos se une con espacios duros. plano() los quita antes de copiar, enviar o exportar. */
const leerJSON = async r => JSON.parse((await r.text()).replace(/(\d) ([ap])\. m\./g, '$1\u00a0$2.\u00a0m.'));
const plano = t => String(t).replace(/\u00a0/g, ' ');

const ICO_COLOR = { rojo: 'copo', ambar: 'alerta', verde: 'ok' };
const NOMBRE_COLOR = { rojo: 'Rojo', ambar: 'Ámbar', verde: 'Verde' };
const ICO_PERFIL = { papa: 'brote', maiz: 'maiz', crias: 'cria' };
const ICO_RANCHA = { rojo: 'gota', ambar: 'alerta', verde: 'ok' };
const NIVEL_RANCHA = { rojo: 'Alto', ambar: 'Medio', verde: 'Sin riesgo' };
/* Pueblos de referencia: su nombre va siempre en el mapa, como en cualquier mapa, aunque estén en verde. */
const PUEBLOS = new Set(['Huaraz', 'Carhuaz', 'Yungay', 'Caraz', 'Recuay', 'Huari', 'Chiquián', 'Aija', 'Chacas', 'San Luis', 'Piscobamba', 'Pomabamba', 'Chavín de Huántar', 'Cátac']);
const PESTANAS = [['alerta', 'copo', 'Alerta'], ['plan', 'plan', 'Plan'], ['mapa', 'mapa', 'Mapa'], ['avisar', 'megafono', 'Avisar']];
/* Cómo se cuenta en el municipio cada práctica que el agricultor marcó como hecha. */
const HECHO = { riego: 'Regó la chacra', cobertura: 'Cubrió los surcos con paja o manta', alistar: 'Tiene lista la paja o la manta',
                revisar: 'Volverá a mirar la alerta a las 6 p. m.', cobertizo: 'Guardó las crías en el cobertizo', cama: 'Les puso cama seca',
                corrientes: 'Tapó las corrientes de aire', acercar: 'Acercó las crías al cobertizo', alistar_cama: 'Tiene lista la cama seca' };

const Q = new URLSearchParams(location.search);
const guardado = (() => { try { return JSON.parse(localStorage.getItem('qasa') || '{}'); } catch (e) { return {}; } })();
const S = {
  malla: null, datos: null, noche: 0, campo: { reportes: [], acciones: [], ahora: '' }, firmaCampo: null, vistos: null,
  modo: Q.get('modo') === 'caso' ? 'caso' : 'vivo', vista: Q.get('vista') === 'muni' ? 'muni' : 'chacra',
  pestana: PESTANAS.some(p => p[0] === Q.get('pestana')) ? Q.get('pestana') : ({ costo: 'plan', reporte: 'plan' }[Q.get('abrir')] || 'alerta'),
  sector: 0, perfil: Q.get('perfil') || guardado.perfil || 'papa', fase: Q.get('fase') || guardado.fase || 'floracion', faseNoSe: !!guardado.faseNoSe,
  hora: 0, fuente: Q.get('fuente') === 'gfs' ? 'gfs' : 'qasa', idioma: Q.get('idioma') === 'qu' ? 'qu' : 'es',
  canal: ['sms', 'whatsapp', 'voz'].includes(Q.get('canal')) ? Q.get('canal') : 'sms', jugando: false,
  provincia: Q.get('provincia') || '', criterio: Q.get('criterio') || 'peor', orden: 'riesgo', verVerdes: Q.has('verdes'), zoom: Q.get('zoom') || '',
  punto: null, bienvenida: false, eligiendoEnMapa: false, costo: guardado.costo ?? 150, perdida: guardado.perdida ?? 1000,
  detalle: Q.get('abrir') === 'detalle',            // Alerta: lo que hay detrás de "Ver detalle"
  /* Rancha de la papa: otro riesgo sobre el mismo modelo. Variedad, última fumigación y lo que responde /api/rancha. */
  riesgo: (Q.has('perfil') ? Q.get('perfil') : guardado.riesgo) === 'rancha' ? 'rancha' : 'helada',
  rRes: ['S', 'MS', 'MR'].includes(Q.get('variedad')) ? Q.get('variedad') : (guardado.rRes || 'S'), rNoSe: Q.has('variedad') ? false : guardado.rNoSe !== false,
  rFum: Q.has('fumigo') ? limita(+Q.get('fumigo') || 0, 0, 7) : (guardado.rFum ?? 7), rFumFecha: Q.has('fumigo') ? null : (guardado.rFumFecha || null),
  rancha: {}, ranchaPunto: null, ranchaError: {},
};

/* ------------------------------------------------------------------ datos */
const nocheActual = () => S.datos && S.datos.noches[S.noche];
const lugar = () => S.punto || S.malla.sectores[S.sector];
const claveEv = () => S.perfil + '|' + S.fase;
const evaluacion = () => { const n = nocheActual(); if (!n) return null; return S.punto ? S.punto.ev[n.clave][claveEv()] : n.ev[claveEv()][S.sector]; };
const perfilActual = () => S.malla.perfiles[S.perfil];
const faseActual = () => perfilActual().fases.find(f => f.clave === S.fase) || perfilActual().fases[0];
const faseMasSensible = p => p.fases.reduce((a, b) => (b.critico > a.critico ? b : a), p.fases[0]).clave;
const esGanado = () => perfilActual().tipo === 'ganado';
const horaK = () => { const n = nocheActual(); return n ? limita(Math.round(S.hora), 0, n.horas.length - 1) : 0; };
const fechaCaso = () => { const [a, m, d] = S.malla.caso_real.split('-'); return +d + ' ' + ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'][m - 1] + ' ' + a; };
const ancho = () => window.matchMedia('(min-width: 1000px)').matches;
/* En pantalla ancha el mapa siempre está a la vista, así que la pestaña "Mapa" equivale a "Alerta". */
const pestanaVisible = () => (S.pestana === 'mapa' && ancho() ? 'alerta' : S.pestana);
/* Acercamiento del mapa: lo que eligió la persona o, si no eligió, lo que mejor se lee en cada pantalla. */
const zoomActual = () => S.zoom || (S.vista === 'muni' ? (S.provincia ? 'zona' : 'todo') : ancho() ? 'todo' : 'zona');

/* Rancha de la papa: los mismos mapas del modelo (humedad y temperatura), otra tabla de umbrales (app/rancha.py). */
const esRancha = () => S.riesgo === 'rancha';
const fechaLima = () => new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10);
const ranchaDatos = () => S.rancha[S.modo] || null;
/* Días desde la última fumigación: lo que dijo el agricultor más los días que pasaron desde que lo dijo (7 = "7 o más"). */
function diasFumigo() {
  if (S.modo !== 'vivo' || !S.rFumFecha) return S.rFum;
  const hoy = (ranchaDatos() || {}).hoy || fechaLima(), pasaron = Math.round((Date.parse(hoy) - Date.parse(S.rFumFecha)) / 864e5);
  return limita(S.rFum + Math.max(0, pasaron || 0), 0, 7);
}
const textoFumigo = f => (f <= 0 ? 'hoy' : f === 1 ? 'ayer' : f >= 7 ? 'hace 7 días o más' : `hace ${f} días`);
const claveRancha = () => S.rRes + '|' + diasFumigo();
function ranchaCelda() {
  const d = ranchaDatos(); if (!d) return null;
  if (!S.punto) return d.sectores[S.sector];
  const p = S.ranchaPunto;
  return p && p.modo === S.modo && p.fila === S.punto.fila && p.columna === S.punto.columna ? p : null;
}
const ranchaEv = () => { const c = ranchaCelda(); return c ? c.ev[claveRancha()] : null; };
/* Para el municipio: el peor caso, variedad susceptible y 7 días o más sin fumigar. */
const ranchaMuni = i => { const d = ranchaDatos(); return d ? d.sectores[i].ev['S|7'] : null; };

function recordar() {
  try {
    localStorage.setItem('qasa', JSON.stringify({ sector: S.malla.sectores[S.sector].nombre, perfil: S.perfil, fase: S.fase, faseNoSe: S.faseNoSe,
                                                   costo: S.costo, perdida: S.perdida, punto: S.punto ? [S.punto.fila, S.punto.columna] : null,
                                                   riesgo: S.riesgo, rRes: S.rRes, rNoSe: S.rNoSe, rFum: S.rFum, rFumFecha: S.rFumFecha }));
  } catch (e) { /* sin almacenamiento */ }
}
function aviso(txt, ms = 3600) { const a = $('#aviso'); a.textContent = txt; a.classList.remove('oculto'); clearTimeout(aviso.t); aviso.t = setTimeout(() => a.classList.add('oculto'), ms); }
function horaDeRegistro(t) {                       // "2026-12-06 18:42:10" -> "6:42 p. m."
  const m = /(\d\d):(\d\d)/.exec((t || '').slice(11)); if (!m) return '';
  return `${+m[1] % 12 || 12}:${m[2]}\u00a0${+m[1] < 12 ? 'a.\u00a0m.' : 'p.\u00a0m.'}`;
}

async function cargarDatos() {
  const c = $('#cargando'); c.classList.remove('oculto'); c.querySelector('.aro').style.display = ''; detenerVoz(); S.jugando = false;
  $('#cargandoTxt').textContent = S.modo === 'caso' ? 'Trayendo la noche real de helada…' : 'Leyendo el pronóstico de esta noche… (la primera vez tarda cerca de un minuto)';
  pintarCabecera();
  try {
    const r = await fetch('/api/datos?modo=' + S.modo), d = await leerJSON(r);
    if (!r.ok || d.error) throw new Error(d.error || 'sin respuesta');
    if (!d.noches.length) throw new Error('el pronóstico no trae una noche completa');
    /* El punto elegido se vuelve a pedir antes de cambiar de datos: sus noches deben ser las del modo nuevo. */
    const punto = S.punto ? await pedirPunto(S.punto.fila, S.punto.columna).catch(() => null) : null;
    S.datos = d; S.punto = punto; S.noche = Math.max(0, d.noches.findIndex(n => n.relativa === 0));
    S.vistos = null; S.firmaCampo = null; S.campo = { reportes: [], acciones: [], ahora: '' };
    c.classList.add('oculto'); alCambiarNoche();
  } catch (e) {
    $('#cargandoTxt').textContent = 'No se pudo leer el pronóstico (' + e.message + '). Revisa la conexión a internet y recarga la página.';
    c.querySelector('.aro').style.display = 'none';
  }
}

/* La rancha se pide aparte: el servidor pasa el modelo por 7 días hacia atrás y 3 hacia adelante, y eso tarda más. */
const pidiendoRancha = {};
async function cargarRancha(refrescar = false) {
  const modo = S.modo;
  if (pidiendoRancha[modo] || S.ranchaError[modo] || (S.rancha[modo] && !refrescar)) return;
  pidiendoRancha[modo] = true;
  try {
    const r = await fetch('/api/rancha?modo=' + modo), d = await leerJSON(r);
    if (!r.ok || d.error) throw new Error(d.error || 'sin respuesta');
    S.rancha[modo] = d;
  } catch (e) { if (!S.rancha[modo]) S.ranchaError[modo] = e.message; }
  pidiendoRancha[modo] = false;
  if (!refrescar || !hojaAbierta()) pintar();
}
async function cargarRanchaPunto() {
  const p = S.punto, modo = S.modo; if (!p || !S.rancha[modo] || S.ranchaError[modo]) return;
  const clave = [modo, p.fila, p.columna].join('|'); if (pidiendoRancha[clave]) return;
  pidiendoRancha[clave] = true;
  try {
    const r = await fetch(`/api/rancha?modo=${modo}&fila=${p.fila}&columna=${p.columna}`), d = await leerJSON(r);
    if (!r.ok || d.error) throw new Error(d.error || 'sin respuesta');
    S.ranchaPunto = { modo, ...d.punto };
  } catch (e) { S.ranchaError[modo] = e.message; }
  pidiendoRancha[clave] = false; pintar();
}

/* La hora con la que abre cada vista: la más fría de la chacra o, en Municipio, la más fría del sector con más riesgo. */
function horaInicial() {
  const n = nocheActual();
  if (Q.has('hora')) return limita(+Q.get('hora') || 0, 0, n.horas.length - 1);
  if (S.vista === 'muni') { const m = filasMuni(n); if (m.prioridad.length) return m.evs[m.prioridad[0]].kmin; }
  return evaluacion().kmin;
}
function alCambiarNoche() {
  S.hora = horaInicial(); S.vistos = null; S.firmaCampo = null;
  pintar(); cargarCampo();
}

/* Lo que llega del campo: reportes "¿heló?" y prácticas hechas. Se vuelve a pedir cada 10 s para que el municipio lo vea llegar. */
const idAviso = x => [x.accion ? 'a' : 'r', x.registrado, x.sector, x.perfil, x.accion || x.hubo_helada + x.dano].join('|');
async function cargarCampo() {
  const n = nocheActual(); if (!n) return;
  try { recibirCampo(await (await fetch('/api/campo?noche=' + encodeURIComponent(n.clave))).json()); } catch (e) { /* se reintenta en el próximo ciclo */ }
}
function recibirCampo(c) {
  if (!c || !Array.isArray(c.acciones)) return;
  const todos = [...c.acciones, ...c.reportes], ids = todos.map(idAviso), firma = ids.join('§');
  const recien = S.vistos ? todos.filter(x => !S.vistos.has(idAviso(x))) : [];
  const misHechos = () => (S.datos ? JSON.stringify(hechosAqui()) : ''), antes = misHechos();
  S.vistos = new Set(ids); S.campo = c;
  if (firma === S.firmaCampo) return;
  S.firmaCampo = firma;
  const escribiendo = document.activeElement && ['INPUT', 'SELECT'].includes(document.activeElement.tagName);
  /* En "Mi chacra" solo se vuelve a dibujar si cambió lo de esta chacra (la manta de la viñeta, lo pendiente del plan). */
  if (!escribiendo && (S.vista === 'muni' || S.pestana === 'plan' || misHechos() !== antes)) pintar();
  if (recien.length && S.vista === 'muni') { const x = recien[recien.length - 1]; aviso(`Nuevo aviso del campo · ${x.sector}: ${textoAviso(x)}`, 6000); }
}
const esNuevo = x => { const a = Date.parse((S.campo.ahora || '').replace(' ', 'T')), t = Date.parse((x.registrado || '').replace(' ', 'T')); return a && t && a - t < 150000; };
const textoAviso = x => x.accion ? (HECHO[x.accion] || 'Hecho: ' + x.texto)
  : x.hubo_helada === 'sí' ? (x.dano !== 'ninguno' ? 'Heló y hubo daño' : 'Heló, sin daño') : 'No heló';

/* Las prácticas que esta chacra ya marcó: {clave: hora en que se avisó}. */
function hechosAqui() {
  const loc = lugar().nombre, out = {};
  S.campo.acciones.filter(a => a.sector === loc && a.perfil === S.perfil).forEach(a => { out[a.accion] = horaDeRegistro(a.registrado); });
  return out;
}

/* ------------------------------------------------------------------ hora de la noche */
function lecturaHora(e, n, k) {
  const serie = S.fuente === 'gfs' ? e.serie_gfs : e.serie, ganado = esGanado() && S.fuente !== 'gfs';
  return { corta: `${n.horas[k]} · ${ganado ? 'se siente ' : ''}${num(serie[k])} °C`,
           larga: `${n.horas[k]} · ${ganado ? 'se siente ' : ''}${num(serie[k])} °C · viento ${e.vientos[k]} km/h · humedad ${e.rhs[k]} %`, valor: serie[k] };
}

let kPintada = -1;
function ponerHora(h) {
  const n = nocheActual(); if (!n) return;
  S.hora = limita(h, 0, n.horas.length - 1);
  const k = horaK(), e = evaluacion(), l = lecturaHora(e, n, k);
  $('#relojHora').textContent = n.horas[k];
  $('#relojDato').textContent = S.vista === 'muni' ? (S.fuente === 'gfs' ? 'pronóstico global' : 'modelo de Qasa') : `${num(l.valor)} °C en ${lugar().nombre}`;
  if (k === kPintada) return;
  kPintada = k;
  $$('[data-a="hora-"]').forEach(b => { b.disabled = k === 0; });                       // en los extremos no hay hora anterior ni siguiente
  $$('[data-a="hora+"]').forEach(b => { b.disabled = k === n.horas.length - 1; });
  const g = $('#grafico'), lec = $('#lectura');
  if (g) { g.innerHTML = A.grafico({ e, horas: n.horas, k, fuente: S.fuente, conGlobal: !esGanado() }); g.setAttribute('aria-valuenow', k); g.setAttribute('aria-valuetext', l.corta); }
  if (lec) lec.textContent = l.larga;
  pintarMapa();
}
let ultimo = 0;
function avanzar(ms) {
  if (S.jugando) {
    const n = nocheActual(), dt = Math.min(80, ms - (ultimo || ms)); ultimo = ms;
    let h = S.hora + dt / 1000 * 1.6;
    if (h >= n.horas.length - 1) { h = n.horas.length - 1; pararReproduccion(); setTimeout(() => { if (!S.jugando) ponerHora(evaluacion().kmin); }, 1500); }
    ponerHora(h);
  }
  requestAnimationFrame(avanzar);
}
function pararReproduccion() { S.jugando = false; ultimo = 0; pintarBotonPlay(); }
function pintarBotonPlay() {
  $$('[data-a="play"]').forEach(b => { b.innerHTML = ico(S.jugando ? 'pausa' : 'play') + (b.dataset.txt ? `<span>${S.jugando ? 'Pausar' : 'Ver la noche'}</span>` : ''); b.setAttribute('aria-label', S.jugando ? 'Pausar' : 'Ver cómo avanza la noche'); });
}

/* ------------------------------------------------------------------ elegir lugar */
function elegirSector(k) { S.sector = k; S.punto = null; recordar(); detenerVoz(); if (nocheActual()) S.hora = S.jugando ? S.hora : evaluacion().kmin; pintar(); }
async function pedirPunto(fila, columna) {
  const r = await fetch(`/api/punto?modo=${S.modo}&fila=${fila}&columna=${columna}`), p = await leerJSON(r);
  if (!r.ok || p.error) throw new Error(p.error || 'sin respuesta');
  return p;
}
async function elegirPunto(fila, columna) {
  try { S.punto = await pedirPunto(fila, columna); } catch (e) { return aviso('No se pudo leer ese punto. Inténtalo otra vez.'); }
  recordar(); detenerVoz(); S.hora = S.jugando ? S.hora : evaluacion().kmin; pintar();
}
function ubicarEnMalla(lat, lon) {
  const lats = S.malla.lats, lons = S.malla.lons, tol = 0.015;
  if (lat < lats[0] - tol || lat > lats[lats.length - 1] + tol || lon < lons[0] - tol || lon > lons[lons.length - 1] + tol) return { fuera: true };
  let fila = 0, df = 1e9, columna = 0, dc = 1e9;
  lats.forEach((v, i) => { const d = Math.abs(v - lat); if (d < df) { df = d; fila = i; } });
  lons.forEach((v, j) => { const d = Math.abs(v - lon); if (d < dc) { dc = d; columna = j; } });
  return { fuera: false, fila, columna };
}
function usarMiUbicacion() {
  const decir = txt => { const m = $('#ubiMsg'); if (m) { m.textContent = txt; m.classList.remove('oculto'); } aviso(txt, 4500); };
  if (!navigator.geolocation) return decir('Tu navegador no permite obtener la ubicación.');
  decir('Buscando tu ubicación…');
  navigator.geolocation.getCurrentPosition(async pos => {
    const res = ubicarEnMalla(pos.coords.latitude, pos.coords.longitude);
    if (res.fuera) return decir('Qasa todavía no cubre tu zona: solo la Cordillera Blanca.');
    await elegirPunto(res.fila, res.columna);
    if (hojaAbierta()) { if (S.bienvenida) { S.bienvenida = false; hojaPerfil(); } else cerrarHoja(); }
    aviso(`Ubicación lista: ${lugar().nombre} (${miles(lugar().altura)} m).`);
  }, err => decir(err && err.code === 1 ? 'Activa el permiso de ubicación en tu navegador para usar este botón.' : 'No se pudo obtener tu ubicación. Elige tu sector de la lista.'),
  { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 });
}

/* ------------------------------------------------------------------ cabecera, barra del lugar y pestañas */
function pintarCabecera() {
  const app = $('#app'), visible = pestanaVisible(); app.dataset.vista = S.vista; app.dataset.pestana = visible; app.dataset.modo = S.modo;
  document.documentElement.dataset.tema = S.vista === 'muni' ? 'claro' : 'oscuro';
  $$('#vista button').forEach(b => { const on = b.dataset.v === S.vista; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
  if (S.malla) $('#btnDatos').innerHTML = S.modo === 'caso'
    ? `${ico('calendario')}<span class="larga">Noche real · ${fechaCaso()}</span><span class="corta">${fechaCaso().replace(/ \d{4}$/, '')}</span>`
    : `${ico('senal')}<span class="larga">Hoy · en vivo</span><span class="corta">Hoy</span>`;
  /* Si falló la red, el servidor usa la última descarga guardada del GFS: se dice siempre, en las dos vistas. */
  const copia = !!(S.datos && S.datos.gfs_copia);
  $('#copia').classList.toggle('oculto', !copia);
  if (copia) $('#copia').innerHTML = `${ico('alerta')}<span><b>Sin conexión con Open-Meteo.</b> Pronóstico descargado el ${esc(S.datos.gfs_descargado)}</span>`;   // la hora ya termina en punto
  if (!S.malla || !S.datos) return;
  const rr = esRancha(), s = lugar(), p = perfilActual(), f = faseActual(), e = evaluacion(), pendientes = rr ? 0 : e.plan.filter(x => !(x.clave in hechosAqui())).length;
  $('#lugar').innerHTML = `
    <button type="button" data-a="sector" title="Cambiar de lugar">${ico('pin')}<span><b>${esc(s.nombre)}</b><small>${esc(s.provincia)} · ${miles(s.altura)} m</small></span>${ico('abajo', 'chico')}</button>
    <button type="button" data-a="perfil" title="Cambiar lo que proteges">${rr ? `${ico('gota')}<span><b>Rancha</b><small>de la papa</small></span>`
      : `${ico(ICO_PERFIL[S.perfil] || 'brote')}<span><b>${esc(p.nombre)}</b><small>${esc(S.faseNoSe ? 'Etapa más sensible' : sinParentesis(f.nombre))}</small></span>`}${ico('abajo', 'chico')}</button>`;
  $('#nav').innerHTML = PESTANAS.map(([clave, icono, nombre]) =>
    `<button type="button" data-p="${clave}" class="${clave === visible ? 'on' : ''}" ${clave === visible ? 'aria-current="page"' : ''}>${ico(rr && clave === 'alerta' ? 'gota' : icono)}<span>${nombre}</span>${clave === 'plan' && pendientes ? `<em aria-label="${pendientes} por hacer">${pendientes}</em>` : ''}</button>`).join('');
}

/* ------------------------------------------------------------------ vista Mi chacra */
function cuentaRegresiva(e) {
  const n = nocheActual(); if (S.modo !== 'vivo' || n.relativa !== 0 || e.c === 'verde') return '';
  const min = Math.round((Date.parse(e.lim_iso + 'Z') - (Date.now() - 5 * 3600e3)) / 60000);
  if (min <= 0) return `<span class="cuenta">${ico('reloj')} Hazlo ahora</span>`;
  return `<span class="cuenta">${ico('reloj')} Te quedan ${min >= 60 ? Math.floor(min / 60) + ' h ' : ''}${min % 60} min</span>`;
}

function explicarChacra(e, s) {
  const huaraz = S.malla.sectores.find(x => x.nombre === 'Huaraz'), difAlt = huaraz ? s.altura - huaraz.altura : 0;
  let rel = '';
  if (huaraz && s.nombre !== 'Huaraz') rel = Math.abs(difAlt) < 50 ? ', casi a la misma altura que Huaraz' : difAlt > 0 ? `, ${miles(difAlt)} m más alta que Huaraz` : `, ${miles(-difAlt)} m más baja que Huaraz`;
  const difT = e.tmin - e.gfs, dirT = difT < -0.05 ? `${num(Math.abs(difT))} °C más frío` : difT > 0.05 ? `${num(Math.abs(difT))} °C más cálido` : 'casi igual';
  const viento = esGanado() && (e.viento >= 5 || e.st < e.tmin - 0.05) ? ` Con viento de ${e.viento} km/h (U y V del modelo), la sensación térmica baja a ${num(e.st)} °C.` : '';
  return `Tu chacra está a ${miles(s.altura)} m${rel}. El pronóstico global de 27 km dice ${num(e.gfs)} °C; Qasa a 3 km dice ${num(e.tmin)} °C (${dirT}).${viento}`;
}

function cifras(e) {
  const riesgo = e.c !== 'verde', dura = riesgo && e.hr > 1 ? `hasta las ${e.fin}` : riesgo ? 'cerca de esa hora' : 'sin riesgo esta noche';
  const c = esGanado()
    ? [['Se siente', `${num(e.st)} °C`, `a las ${e.hmin} · aire ${num(e.tmin)} °C`], ['Viento', `${e.viento} km/h`, 'a la hora más fría'], ['Empieza', riesgo ? e.ini : '–', dura]]
    : [['Mínima', `${num(e.tmin)} °C`, `a las ${e.hmin}`], ['Empieza', riesgo ? e.ini : '–', dura],
       ['Horas de riesgo', String(e.hr), e.h0 ? `${e.h0} con el aire bajo 0 °C` : 'el aire no baja de 0 °C']];
  return `<div class="cifras">${c.map(([t, v, d]) => `<div><span>${t}</span><b>${esc(v)}</b><small>${esc(d)}</small></div>`).join('')}</div>`;
}

function tipoHelada(e) {
  if (esGanado() || e.c === 'verde' || !e.tipo) return '';
  /* "Seco" solo si de verdad lo está: con 75 % de humedad también puede faltar vapor para la escarcha, pero no es aire seco. */
  const aire = e.rhf < 60 ? `El aire está seco (humedad ${e.rhf} %)` : `La humedad del aire (${e.rhf} %) no alcanza para formar escarcha`;
  return e.tipo === 'negra'
    ? `<p class="tipo negra">${ico('viento')}<span><b>Helada negra probable.</b> ${aire}: no ${e.rhf < 60 ? 'verás escarcha' : 'la verás'}, pero suele dañar más.</span></p>`
    : `<p class="tipo blanca">${ico('copo')}<span><b>Helada blanca probable.</b> El aire está húmedo (humedad ${e.rhf} %): verás escarcha sobre las hojas.</span></p>`;
}

function tendencia(e, n) {
  if (!e.tend || e.tend.length < 2) return '';
  return `<div class="otras-noches"><div class="bloque-cab"><h2>Otras noches</h2></div><div class="tendencia" role="group" aria-label="Otras noches">${e.tend.map(t => {
    const k = S.datos.noches.findIndex(x => x.clave === t.k), actual = t.k === n.clave;
    const cuerpo = `<span>${esc(t.n)}</span><b class="${t.c}">${ico(ICO_COLOR[t.c])}${num(t.v)} °C</b>`;
    return k >= 0 && !actual ? `<button type="button" data-noche="${k}">${cuerpo}</button>` : `<div class="${actual ? 'actual' : ''}">${cuerpo}</div>`;
  }).join('')}</div></div>`;
}

/* La respuesta de la primera pantalla: qué pasa y cuándo ("HELADA esta noche"), qué hacer y antes de qué hora. */
const quePasa = e => e.titulo.replace(/ (en tu chacra|para tus crías)$/, '');
const cuandoCorto = n => (n.relativa === null || n.relativa === undefined ? 'el ' + n.corta : n.nombre.toLowerCase());

/* Lo que hay detrás de "Ver detalle": cifras, tipo de helada, hora por hora, 3 km frente a 27 km y otras noches. */
function detalleAlerta(e, n) {
  const p = perfilActual(), f = faseActual(), ganado = esGanado(), k = horaK(), l = lecturaHora(e, n, k);
  const nota = ganado
    ? `Para las crías se usa la sensación térmica (temperatura y viento del modelo). Avisamos desde ${num(e.umbral, 0)} °C.`
    : `Tu ${p.nombre.toLowerCase()} (${sinParentesis(f.nombre).toLowerCase()}) se daña desde ${num(e.critico, 0)} °C. Avisamos desde ${num(e.umbral, 0)} °C porque la hoja se enfría más que el aire.`;
  return `<div id="detalle" class="detalle">
    <p class="detalle-riesgo"><span class="chip ${e.c}">${ico(ICO_COLOR[e.c])}Riesgo ${nivelRiesgo(e).toLowerCase()} · ${e.p} %</span><span>${esc(e.titulo)}</span></p>
    ${cifras(e)}${tipoHelada(e)}
    <div class="bloque">
      <div class="bloque-cab"><h2>${esc(n.nombre)}, hora por hora</h2><span id="lectura">${esc(l.larga)}</span></div>
      <div id="grafico" tabindex="0" role="slider" aria-label="Hora de la noche. Usa las flechas izquierda y derecha." aria-valuemin="0" aria-valuemax="${n.horas.length - 1}" aria-valuenow="${k}">${A.grafico({ e, horas: n.horas, k, fuente: S.fuente, conGlobal: !ganado })}</div>
      <div class="controles-hora">
        <button type="button" class="boton" data-a="hora-" aria-label="Hora anterior">${ico('izq')}<span>Antes</span></button>
        <button type="button" class="boton" data-a="play" data-txt="1"></button>
        <button type="button" class="boton" data-a="hora+" aria-label="Hora siguiente"><span>Después</span>${ico('der')}</button>
      </div>
      ${ganado ? '' : `<p class="leyenda-g"><i class="l-principal"></i>${S.fuente === 'gfs' ? 'Global · 27 km' : 'Qasa · 3 km'} <i class="l-secundaria"></i>${S.fuente === 'gfs' ? 'Qasa · 3 km' : 'Global · 27 km'}</p>`}
      <p class="nota">${esc(nota)}</p>
    </div>
    <div class="bloque">
      <div class="bloque-cab"><h2>3 km frente a 27 km</h2><span>mínima del aire</span></div>
      <div class="comparar">
        <div><b>${num(e.gfs)} °C</b><span>Pronóstico global · celdas de 27 km</span></div>
        <div class="nuestro"><b>${num(e.tmin)} °C</b><span>Qasa · celdas de 3 km</span></div>
      </div>
      <button type="button" class="boton" data-a="porque">${ico('ayuda')}<span>¿Por qué en mi chacra?</span></button>
    </div>
    ${tendencia(e, n)}
  </div>`;
}

function pantallaAlerta(e, n) {
  const p = perfilActual(), ganado = esGanado(), hechos = hechosAqui(), riesgo = e.c !== 'verde';
  const faltan = e.plan.filter(x => !(x.clave in hechos)).length, total = e.plan.length, listo = total > 0 && !faltan;
  const todoVerde = S.modo === 'vivo' && n.ev[claveEv()].every(x => x.c === 'verde');
  /* Las horas ya terminan en punto ("6 a. m."), así que la frase no lleva otro al final. */
  const dato = ganado ? `Se siente ${num(e.st)} °C a las ${e.hmin}, con viento de ${e.viento} km/h.`
    : `Mínima ${num(e.tmin)} °C a las ${e.hmin}${riesgo ? ` Riesgo desde las ${e.ini}` : ''}`;
  const hecho = !total ? `${ico('ok')}<span>Nada por hacer</span>`
    : listo ? `${ico('check')}<span>Hecho</span><small>${esc(Object.values(hechos).sort().pop() || '')}</small>`
    : `${ico('check')}<span>Ya lo hice</span>${faltan < total ? `<small>${faltan === 1 ? 'falta 1' : 'faltan ' + faltan} de ${total}</small>` : ''}`;
  return `<section class="pantalla alerta">
    <div class="respuesta ${e.c}">
      <div class="resp-txt">
        <p class="resp-que">${ico(ICO_COLOR[e.c])}<span><b>${esc(quePasa(e))}</b> ${esc(cuandoCorto(n))}</span></p>
        <h1>${esc(e.orden)}</h1>
        <p class="resp-dato">${esc(dato)}</p>
        ${cuentaRegresiva(e)}
      </div>
      ${A.vineta({ perfil: S.perfil, tipo: p.tipo, color: e.c, assets: S.malla.assets || [], cubierto: 'cobertura' in hechos || 'cobertizo' in hechos, listo })}
    </div>
    <div class="tres" role="group" aria-label="Qué quieres hacer">
      <button type="button" class="grande ${listo ? 'listo' : 'primario'}" data-a="hecho-todo" ${total ? `aria-pressed="${listo}"` : 'disabled'}>${hecho}</button>
      <button type="button" class="grande" data-a="voz">${ico('altavoz')}<span>Escuchar</span></button>
      <button type="button" class="grande" data-p="avisar">${ico('megafono')}<span>Avisar</span></button>
    </div>
    <button type="button" class="boton ver-detalle" data-a="detalle" aria-expanded="${S.detalle}" aria-controls="detalle">${ico('abajo')}<span>${S.detalle ? 'Ocultar detalle' : 'Ver detalle'}</span></button>
    ${S.detalle ? detalleAlerta(e, n) : ''}
    ${S.modo === 'vivo' ? `<p class="nota-limite">${ico('info')}<span>Modelo entrenado con datos de febrero a junio de 2024: en esta época del año tómalo con margen.</span></p>` : ''}
    ${S.modo === 'vivo' && !riesgo && !ganado ? `<button type="button" class="sugerencia" data-perfil="rancha">${ico('gota')}<span>En época de lluvias casi no hiela, pero la humedad trae la rancha. Mira el riesgo de tu papa.</span>${ico('der')}</button>` : ''}
    ${todoVerde ? `<button type="button" class="sugerencia" data-a="caso">${ico('calendario')}<span>Hoy no hiela en la zona. Mira una noche real de helada (${fechaCaso()}).</span>${ico('der')}</button>` : ''}
  </section>`;
}

function pantallaPlan(e, n) {
  const hechos = hechosAqui(), loc = lugar().nombre, propios = S.campo.reportes.filter(r => r.sector === loc), ult = propios[propios.length - 1];
  const pasos = e.plan.map(x => {
    const hecho = x.clave in hechos;
    return `<li class="${hecho ? 'hecho' : ''}">
      <span class="paso-ico">${ico(hecho ? 'check' : x.icono)}</span>
      <div class="paso-txt"><b>${esc(x.texto)}</b><span>${ico('reloj', 'chico')} ${esc(x.hora)}</span>${hecho ? `<small>Avisado al municipio a las ${esc(hechos[x.clave])}</small>` : ''}</div>
      <button type="button" class="boton ${hecho ? 'listo' : 'primario'}" data-hecho="${x.clave}" aria-pressed="${hecho}">${hecho ? ico('check') + '<span>Hecho</span>' : '<span>Ya lo hice</span>'}</button>
    </li>`;
  }).join('');
  const total = e.plan.length, listos = e.plan.filter(x => x.clave in hechos).length;
  const estadoRep = ult
    ? `<p class="rep-ok">${ico('ok')}<span>Guardado para <b>${esc(loc)}</b>: ${textoAviso(ult).toLowerCase()}. Ya aparece en Municipio.</span></p>`
    : '<p class="nota">Tu respuesta le llega al municipio y servirá para ajustar el margen de la alerta. El modelo no se reentrena con ella.</p>';
  return `<section class="pantalla plan">
    <div class="plan-cab ${e.c}">${ico(ICO_COLOR[e.c])}<div><b>${esc(e.titulo)}</b><span>${esc(e.orden)}</span></div></div>
    ${total ? `<div class="bloque-cab"><h2>Tu plan para ${esc((/^noche/i.test(n.nombre) ? 'la ' : '') + n.nombre.toLowerCase())}</h2><span>${listos} de ${total} hechos</span></div>
      <ol class="pasos">${pasos}</ol>
      <p class="nota">Cada “Ya lo hice” le llega al municipio con su hora, para que sepa qué chacras ya están protegidas.</p>`
      : `<div class="vacio">${ico('ok')}<p><b>Hoy no hace falta proteger.</b> Vuelve a mirar mañana a las 6 p. m.</p></div>`}
    <details class="bloque" ${Q.get('abrir') === 'costo' ? 'open' : ''}>
      <summary>${ico('moneda')}<span>¿Me conviene proteger?</span>${ico('abajo', 'chico')}</summary>
      <div class="cuentas">
        <label>Proteger me cuesta<span>S/ <input type="number" id="costo" inputmode="numeric" min="0" step="10" value="${S.costo}"></span></label>
        <label>Si se daña, pierdo<span>S/ <input type="number" id="perdida" inputmode="numeric" min="0" step="50" value="${S.perdida}"></span></label>
      </div>
      <p id="conviene" class="conviene"></p>
    </details>
    <div class="bloque">
      <div class="bloque-cab"><h2>A la mañana siguiente: ¿heló?</h2></div>
      <div class="reporte">
        <button type="button" class="boton" data-rep="sí|fuerte">${ico('copo')}<span>Sí heló y hubo daño</span></button>
        <button type="button" class="boton" data-rep="sí|ninguno">${ico('viento')}<span>Sí heló, sin daño</span></button>
        <button type="button" class="boton" data-rep="no|ninguno">${ico('ok')}<span>No heló</span></button>
      </div>
      ${estadoRep}
    </div>
    ${registrosAqui().length ? `<div class="bloque constancia">
      <div class="bloque-cab"><h2>Tu constancia de helada</h2></div>
      <p class="nota">Una hoja en PDF con la fecha, tu sector, lo que predijo el modelo (mínima, hora y horas bajo 0&nbsp;°C) y lo que avisaste, con su hora. Te sirve de respaldo para pedir ayuda al municipio o para un reclamo al Seguro Agrícola Catastrófico. No es un certificado oficial.</p>
      <button type="button" class="boton primario" data-a="constancia">${ico('descargar')}<span>Descargar constancia</span></button>
    </div>` : ''}
  </section>`;
}

/* ------------------------------------------------------------------ rancha de la papa (Mi chacra) */
function avisoRancha() {
  const v = S.malla.rancha.validacion, h = v && v.horas_humedas && v.horas_humedas.modelo;
  return 'La alerta depende de qué tan bien predice el modelo la humedad alta.' + (h ? ` En la validación (junio de 2024, época seca) marcó ${h.detecta_pct} % de las horas húmedas reales.` : '') + ' Tómala como un aviso para ir a revisar tus hojas.';
}
function botonFumigue(clase, largo) {
  const hoy = diasFumigo() === 0;
  return `<button type="button" class="${clase} ${hoy ? 'listo' : 'primario'}" data-a="fumigue" aria-pressed="${hoy}">${ico('check')}<span>${hoy ? (largo ? 'Fumigaste hoy' : 'Hecho') : (largo ? 'Ya fumigué hoy' : 'Ya fumigué')}</span>${hoy && !largo ? '<small>fumigaste hoy</small>' : ''}</button>`;
}

/* Lo que hay detrás de "Ver detalle": lo acumulado, la humedad de 72 horas, el día por día y de dónde sale la regla. */
function ranchaDetalle(e, d, c) {
  const R = S.malla.rancha, f = diasFumigo(), iu = { S: 2, MS: 3, MR: 4 }[S.rRes], tope = Math.max(e.umbral * 1.35, e.final * 1.08, 1), pct = v => (100 * Math.min(v, tope) / tope).toFixed(1);
  const altas = c.rh.filter(v => v >= R.hr).length;
  let corre = 0, hubo = false, sep = false;
  const filas = d.dias.map((x, i) => ({ x, v: c.dias[i] })).filter(({ x }) => x.completo && (x.pron || (x.pasado && x.atras < f))).map(({ x, v }) => {
    const cuenta = x.atras < f, u = cuenta ? v[iu] : 0, antes = corre; corre += u;
    const cruce = !hubo && antes <= e.umbral && corre > e.umbral; if (cruce) hubo = true;
    const cab = x.pron && !sep ? ((sep = true), '<tr class="sep"><td colspan="5">Pronóstico</td></tr>') : '';
    return `${cab}<tr class="${x.pron ? 'pron' : 'pasado'}${cruce ? ' cruce' : ''}"><td>${esc(x.n)}</td><td>${v[0]} h</td><td>${v[1] === null ? '–' : num(v[1]) + ' °C'}</td><td>${cuenta ? u : '–'}</td><td>${corre}</td></tr>`;
  }).join('');
  const v = R.validacion, vm = v && v.horas_humedas && v.horas_humedas.modelo, vg = v && v.horas_humedas && v.horas_humedas.gfs;
  return `<div id="detalle" class="detalle">
    <div class="bloque">
      <div class="bloque-cab"><h2>Riesgo acumulado</h2><span>desde tu última fumigación (${esc(textoFumigo(f))})</span></div>
      <div class="acum" role="img" aria-label="Riesgo acumulado: ${e.acum} hasta hoy y ${e.final} con el pronóstico. El límite es ${e.umbral}.">
        <i class="pron" style="width:${pct(e.final)}%"></i><i class="hoy" style="width:${pct(e.acum)}%"></i><em style="left:${pct(e.umbral)}%"></em>
      </div>
      <p class="acum-txt"><b>${e.acum}</b> hasta hoy · <b>${e.final}</b> con el pronóstico · se fumiga al pasar de <b>${e.umbral}</b></p>
    </div>
    <div class="bloque">
      <div class="bloque-cab"><h2>Humedad de las próximas ${c.rh.length} horas</h2><span>de hora en hora</span></div>
      ${d.h0 ? A.graficoHumedad({ rh: c.rh, h0: d.h0, umbral: R.hr }) : ''}
      <p class="leyenda-g"><i class="l-alta"></i>${R.hr}&nbsp;% o más: ${altas} de ${c.rh.length} horas <i class="l-baja"></i>menos de ${R.hr}&nbsp;%</p>
      <p class="nota">La rancha avanza cuando la humedad pasa de ${R.hr}&nbsp;% muchas horas seguidas y no hace mucho frío.</p>
    </div>
    <div class="bloque">
      <div class="bloque-cab"><h2>Día por día</h2><span>de mediodía a mediodía</span></div>
      <table class="tabla-r">
        <thead><tr><th>Termina el</th><th>Horas húmedas seguidas</th><th>Temp. en esas horas</th><th>Unidades de tizón</th><th>Suma</th></tr></thead>
        <tbody>${filas || '<tr><td colspan="5">Sin días completos para mostrar.</td></tr>'}</tbody>
      </table>
    </div>
    <div class="bloque">
      <div class="bloque-cab"><h2>Cómo se calcula</h2></div>
      <p class="nota">Cada día se cuentan las horas seguidas con humedad de ${R.hr}&nbsp;% o más y su temperatura, y una tabla da de 0 a 7 “unidades de tizón”. La regla: fumigar cuando lo acumulado desde la última fumigación pasa de ${e.umbral} y hace ${R.dias_min} días o más que no fumigas.</p>
      <p class="nota"><b>Fuente:</b> ${esc(R.fuente)} <a href="${esc(R.enlace)}" target="_blank" rel="noopener">Ver el artículo</a>. Es el método SimCast, que el CIP y el SENAMHI usan en el Perú (Giraldo et al., 2010).</p>
      <p class="nota"><b>Lo que no ve:</b> la lluvia, que lava el fungicida; la humedad dentro del cultivo, que suele ser mayor que la del aire; y la primera fumigación de la campaña, que este método no decide.</p>
      ${vm ? `<p class="nota"><b>Cuánto acierta:</b> con la data oficial (${esc(v.validacion)}, ${v.sectores} sectores) el modelo marcó ${vm.detecta_pct}&nbsp;% de las horas que tuvieron humedad de ${R.hr}&nbsp;% o más (el pronóstico global solo: ${vg.detecta_pct}&nbsp;%), y ${vm.falsas_pct}&nbsp;% de sus avisos de hora húmeda fueron falsos (global: ${vg.falsas_pct}&nbsp;%). En época de lluvias no se ha medido.</p>` : ''}
    </div>
  </div>`;
}

function ranchaAlerta(e, d, c) {
  return `<section class="pantalla alerta rancha">
    <div class="respuesta ${e.c}">
      <div class="resp-txt">
        <p class="resp-que">${ico(ICO_RANCHA[e.c])}<span><b>${esc(e.titulo)}</b>${d.hasta ? ` hasta el ${esc(d.hasta)}` : ''}</span></p>
        <h1>${esc(e.orden)}</h1>
        <p class="resp-dato">${esc(e.dato)}</p>
      </div>
      ${A.vineta({ perfil: 'papa', tipo: 'cultivo', color: e.c, assets: S.malla.assets || [], listo: diasFumigo() === 0, rancha: true })}
    </div>
    <div class="tres" role="group" aria-label="Qué quieres hacer">
      ${botonFumigue('grande', false)}
      <button type="button" class="grande" data-a="voz">${ico('altavoz')}<span>Escuchar</span></button>
      <button type="button" class="grande" data-p="avisar">${ico('megafono')}<span>Avisar</span></button>
    </div>
    <button type="button" class="boton ver-detalle" data-a="detalle" aria-expanded="${S.detalle}" aria-controls="detalle">${ico('abajo')}<span>${S.detalle ? 'Ocultar detalle' : 'Ver detalle'}</span></button>
    ${S.detalle ? ranchaDetalle(e, d, c) : ''}
    ${d.gfs_copia ? `<p class="nota-limite">${ico('alerta')}<span>Sin conexión con Open-Meteo: la rancha se calculó con el pronóstico descargado el ${esc(d.gfs_descargado)}</span></p>` : ''}
    <p class="nota-limite">${ico('info')}<span>${esc(avisoRancha())}</span></p>
  </section>`;
}

function ranchaPlan(e) {
  const R = S.malla.rancha, res = R.resistencias.find(x => x.clave === S.rRes) || R.resistencias[0];
  const pasos = e.plan.map(x => `<li><span class="paso-ico">${ico(x.icono)}</span><div class="paso-txt"><b>${esc(x.texto)}</b><span>${ico('reloj', 'chico')} ${esc(x.hora)}</span></div></li>`).join('');
  return `<section class="pantalla plan rancha">
    <div class="plan-cab ${e.c}">${ico(ICO_RANCHA[e.c])}<div><b>${esc(e.titulo)}</b><span>${esc(e.orden)}</span></div></div>
    ${e.plan.length ? `<div class="bloque-cab"><h2>Tu plan contra la rancha</h2></div><ol class="pasos">${pasos}</ol>`
      : `<div class="vacio">${ico('ok')}<p><b>Por ahora no hace falta fumigar.</b> Vuelve a mirar en 3 días.</p></div>`}
    ${botonFumigue('boton', true)}
    <div class="bloque">
      <div class="bloque-cab"><h2>Tus datos</h2></div>
      <p>Variedad: <b>${esc(S.rNoSe ? 'no sé (se usa la susceptible)' : res.tecnico)}</b><br>Última fumigación: <b>${esc(textoFumigo(diasFumigo()))}</b></p>
      <button type="button" class="boton" data-a="perfil">${ico('plan')}<span>Cambiar mis datos</span></button>
      <p class="nota">Con estos dos datos Qasa cuenta el riesgo desde tu última fumigación. Se guardan solo en este equipo.</p>
    </div>
    <p class="nota-limite">${ico('info')}<span>${esc(avisoRancha())}</span></p>
  </section>`;
}

function pantallaRancha(pestana) {
  const d = ranchaDatos(), c = ranchaCelda(), error = S.ranchaError[S.modo];
  if (error) return `<section class="pantalla alerta rancha"><div class="vacio">${ico('alerta')}<p><b>No se pudo calcular la rancha.</b> ${esc(error)}</p></div>
    <button type="button" class="boton primario" data-a="rancha-reintentar">${ico('senal')}<span>Intentar otra vez</span></button></section>`;
  if (!d || !c) return `<section class="pantalla alerta rancha"><div class="espera" role="status"><div class="aro"></div><p><b>Calculando la rancha de tu chacra…</b></p>
    <p class="nota">Qasa pasa el modelo por los últimos 7 días y los próximos 3, de hora en hora. La primera vez tarda cerca de dos minutos; después queda guardado.</p></div></section>`;
  const e = c.ev[claveRancha()];
  return pestana === 'plan' ? ranchaPlan(e) : pestana === 'avisar' ? pantallaAvisar({ sms: { es: e.sms }, msg: { es: e.msg }, voz: e.voz }, true) : ranchaAlerta(e, d, c);
}

/* soloEs: el aviso solo existe en español (la rancha todavía no tiene plantillas en quechua). */
function pantallaAvisar(e, soloEs = false) {
  const idioma = soloEs ? 'es' : S.idioma;
  const borrador = idioma === 'qu' && !S.malla.quechua_revisado, sms = e.sms[idioma], msg = e.msg[idioma], max = S.malla.sms_max || 160;
  const canales = [['sms', 'sms', 'SMS'], ['whatsapp', 'chat', 'WhatsApp'], ['voz', 'altavoz', 'Voz']];
  let cuerpo;
  if (S.canal === 'sms') cuerpo = `
    <div class="celular" aria-label="Vista previa del SMS en un celular básico">
      <div class="celular-pantalla"><span class="celular-de">${ico('sms', 'chico')} Mensaje de QASA</span><p id="textoCanal">${esc(sms)}</p></div>
      <div class="celular-teclas" aria-hidden="true">${'<i></i>'.repeat(12)}</div>
    </div>
    <p class="contador"><b>${sms.length}</b> de ${max} caracteres · 1 SMS · sin tildes ni símbolos, para que no se parta</p>
    <div class="fila-botones">
      <button type="button" class="boton primario" data-a="copiar">${ico('copiar')}<span>Copiar</span></button>
      <a class="boton" href="sms:?&body=${encodeURIComponent(sms)}">${ico('enviar')}<span>Abrir en mis mensajes</span></a>
    </div>
    <p class="nota">Vista previa. Qasa no envía SMS por sí sola: quien tiene la app lo manda desde su celular a quienes usan celular básico.</p>`;
  else if (S.canal === 'whatsapp') cuerpo = `
    <div class="burbuja"><p id="textoCanal">${esc(msg)}</p></div>
    <div class="fila-botones">
      <a class="boton primario" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(plano(msg))}">${ico('chat')}<span>Enviar por WhatsApp</span></a>
      <button type="button" class="boton" data-a="copiar">${ico('copiar')}<span>Copiar</span></button>
    </div>`;
  else cuerpo = `
    <div class="burbuja voz"><p id="textoCanal">${esc(idioma === 'qu' ? msg.replace(/[\u{1F300}-\u{1FAFF}]/gu, '').trim() : e.voz)}</p></div>
    <div class="fila-botones">
      <button type="button" class="boton primario" data-a="voz">${ico('altavoz')}<span>Escuchar</span></button>
      <button type="button" class="boton" data-a="copiar">${ico('copiar')}<span>Copiar</span></button>
    </div>
    <p class="nota">Para leerlo por altavoz, por la radio comunal o en una asamblea.</p>`;
  return `<section class="pantalla avisar">
    <div class="bloque-cab"><h2>Avisa a quien no tiene esta app</h2></div>
    <div class="fila-opciones">
      <div class="segmento" role="tablist" aria-label="Canal">${canales.map(([c, i, t]) => `<button type="button" data-canal="${c}" class="${c === S.canal ? 'on' : ''}" role="tab" aria-selected="${c === S.canal}">${ico(i)}<span>${t}</span></button>`).join('')}</div>
      ${soloEs ? '' : `<div class="segmento" role="group" aria-label="Idioma">
        <button type="button" data-idioma="es" class="${S.idioma === 'es' ? 'on' : ''}">Español</button><button type="button" data-idioma="qu" class="${S.idioma === 'qu' ? 'on' : ''}">Quechua</button>
      </div>`}
    </div>
    ${cuerpo}
    ${soloEs ? `<p class="nota-limite">${ico('info')}<span>El aviso de rancha solo está en español: su traducción al quechua espera la revisión de un hablante.</span></p>` : ''}
    ${borrador ? `<p class="nota-limite">${ico('info')}<span>Borrador de quechua ancashino, pendiente de la revisión de un hablante.</span></p>` : ''}
  </section>`;
}

function pintarChacra() {
  const n = nocheActual(), e = evaluacion();
  const pestana = pestanaVisible();
  $('#panel').innerHTML = pestana === 'mapa' ? '' : esRancha() ? pantallaRancha(pestana) : pestana === 'plan' ? pantallaPlan(e, n) : pestana === 'avisar' ? pantallaAvisar(e) : pantallaAlerta(e, n);
  $('#lateral').innerHTML = '';
  enlazarGrafico(); pintarBotonPlay(); conviene();
}

/* Regla de costo y pérdida: conviene proteger cuando el riesgo supera costo / pérdida. */
function conviene() {
  const c = $('#conviene'), e = evaluacion(); if (!c || !e) return;
  const C = Math.max(0, S.costo), L = Math.max(0, S.perdida), p = limita(e.p, 0, 99) / 100, espera = Math.round(p * L);
  if (!L) { c.textContent = 'Escribe cuánto perderías si la helada daña lo que cuidas.'; return; }
  const desde = Math.min(99, Math.ceil(100 * C / L)), calma = e.c === 'verde';
  const cuenta = `Con riesgo ${nivelRiesgo(e).toLowerCase()}, no proteger te cuesta en promedio S/ ${miles(espera)} y proteger, S/ ${miles(C)}.`;
  c.innerHTML = (espera > C
    ? (calma ? `<b>Con tus números, igual conviene.</b> El riesgo es bajo, pero perderías mucho. ${cuenta}` : `<b>Sí te conviene.</b> ${cuenta}`)
    : (calma ? `<b>Hoy no hace falta.</b> ${cuenta}` : `<b>Proteger todo te sale caro.</b> ${cuenta} Protege primero lo más valioso.`))
    + ` <span>Con tus números, conviene proteger desde riesgo ${nivelPorPct(desde).toLowerCase()}.</span>`;
}

/* Arrastrar sobre el gráfico cambia la hora. Los botones "Antes" y "Después" hacen lo mismo. */
function enlazarGrafico() {
  const g = $('#grafico'); if (!g) return;
  let baja = false;
  const mover = ev => { const svg = $('svg', g), n = nocheActual(); if (svg && n) { pararReproduccion(); ponerHora(A.horaEnGrafico(svg, ev.clientX, n.horas.length)); } };
  g.addEventListener('pointerdown', ev => { baja = true; try { g.setPointerCapture(ev.pointerId); } catch (e) { /* sin captura, igual sirve */ } mover(ev); });
  g.addEventListener('pointermove', ev => { if (baja) mover(ev); });
  const fin = () => { baja = false; };
  g.addEventListener('pointerup', fin); g.addEventListener('pointercancel', fin);
  g.addEventListener('keydown', ev => { if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') { ev.preventDefault(); pararReproduccion(); ponerHora(horaK() + (ev.key === 'ArrowRight' ? 1 : -1)); } });
}

/* ------------------------------------------------------------------ vista Municipio */
/* ------------------------------------------------------------------ vista Municipio */
/* El peor caso de cada sector: papa en flor (mínima del aire) o crías recién nacidas (sensación con viento). */
/* esCrias: de qué perfil sale la prioridad · ambos: el otro perfil está en el mismo color, así que la ayuda va para los dos. */
function conMotivo(e, crias, ambos = false) {
  return { ...e, esCrias: crias, ambos, motivo: ambos ? 'crías y cultivo' : crias ? 'crías' : 'cultivo', kit: ambos ? 'ambos' : crias ? 'crías' : 'cultivo',
           envio: ambos ? 'frazadas, heno, kit veterinario y plástico' : crias ? 'frazadas, heno y kit veterinario' : 'plástico y frazadas', valor: crias ? e.st : e.tmin };
}
function muniEvaluaciones(n) {
  if (S.criterio !== 'peor' && n.ev[S.criterio]) return n.ev[S.criterio].map(e => conMotivo(e, S.criterio.startsWith('crias')));
  const papas = n.ev['papa|floracion'] || Object.values(n.ev)[0], crias = n.ev['crias|recien_nacidas'] || papas;
  return papas.map((ep, k) => {
    const ec = crias[k], gana = ec.p > ep.p || (ec.p === ep.p && (ec.pf > ep.pf || (ec.pf === ep.pf && ec.v < ep.v)));
    return conMotivo(gana ? ec : ep, gana, ep.c === ec.c && ep.c !== 'verde' && crias !== papas);
  });
}
/* El municipio no recibe 49 filas con "99 %": recibe grupos. La amenaza sale del modelo.
   1 = helada fuerte probable (riesgo de daño fuerte de 50 % o más) · 2 = el resto de los rojos · 3 = ámbar · 0 = sin riesgo. */
const GRUPOS = { 1: ['Prioridad 1', 'Enviar ayuda hoy'], 2: ['Prioridad 2', 'Avisar y dejar lista la ayuda'], 3: ['Prioridad 3', 'Vigilar'], 0: ['Sin riesgo', 'Sin acción esta noche'] };
const ORDEN_GRUPO = [1, 2, 3, 0];
const grupoDe = e => (e.c === 'verde' ? 0 : e.c === 'ambar' ? 3 : e.pf >= 50 ? 1 : 2);
/* Exposición (INEI): habitantes (Censo 2017) y alpacas (CENAGRO 2012) del distrito de cada sector; la fuente está en app/datos/.
   Si el servidor no la trae completa no se inventa nada: la columna no sale y el orden queda solo por la amenaza.
   peso = promedio de la parte de la población y la parte de las alpacas de la zona que están en ese distrito (0 a 1). */
function exposicion() {
  if (S.expo !== undefined) return S.expo;
  const ss = S.malla.sectores;
  if (!ss.length || ss.some(s => !s.distrito || !Number.isFinite(s.pob) || !Number.isFinite(s.alp))) return (S.expo = null);
  const dist = [...new Map(ss.map(s => [s.ubigeo, s])).values()], pob = dist.reduce((x, s) => x + s.pob, 0), alp = dist.reduce((x, s) => x + s.alp, 0);
  return (S.expo = { pob, alp, distritos: dist.length, peso: ss.map(s => ((pob ? s.pob / pob : 0) + (alp ? s.alp / alp : 0)) / 2) });
}
/* Riesgo = amenaza × exposición. Amenaza: promedio de la probabilidad de daño y la de daño fuerte que da el modelo (0 a 1). */
const riesgoExp = (e, k) => { const X = exposicion(); return X ? (e.p + e.pf) / 200 * X.peso[k] : 0; };
const alpacasTxt = k => `${miles(k)} ${k === 1 ? 'alpaca' : 'alpacas'}`;
/* Los distritos de una lista de sectores, sin repetir (varios sectores comparten distrito y su cifra no se suma dos veces). */
const distritosDe = (ss, l) => [...new Map(l.map(i => [ss[i].ubigeo, ss[i]])).values()];
function expuestosTxt(ss, l) {
  if (!exposicion() || !l.length) return '';
  const d = distritosDe(ss, l);
  if (d.length <= 2) return (d.length === 1 ? 'Distrito expuesto: ' : 'Distritos expuestos: ') + d.map(s => `${s.distrito} (${miles(s.pob)} hab., ${alpacasTxt(s.alp)})`).join(' y ');
  return `En sus ${d.length} distritos: ${miles(d.reduce((x, s) => x + s.pob, 0))} hab. y ${alpacasTxt(d.reduce((x, s) => x + s.alp, 0))}`;
}
const ordenRiesgo = evs => evs.map((_, k) => k).sort((a, b) => (ORDEN_GRUPO.indexOf(grupoDe(evs[a])) - ORDEN_GRUPO.indexOf(grupoDe(evs[b])))
  || (riesgoExp(evs[b], b) - riesgoExp(evs[a], a)) || (evs[b].pf - evs[a].pf) || (evs[b].p - evs[a].p) || (evs[a].v - evs[b].v));
const sectoresTxt = k => `${k} ${k === 1 ? 'sector' : 'sectores'}`;

/* Avisos del campo agregados por sector: todo lo que llegó, prácticas hechas, reportes de helada y de daño, y la hora del último. */
function cuentasCampo() {
  const c = {}, de = s => (c[s] = c[s] || { avisos: 0, hechos: 0, helo: 0, dano: 0, total: 0, ultimo: '', nuevo: false });
  const suma = (x, f) => { const d = de(x.sector); d.avisos++; f(d); if ((x.registrado || '') > d.ultimo) d.ultimo = x.registrado || ''; if (esNuevo(x)) d.nuevo = true; };
  S.campo.acciones.forEach(a => suma(a, d => { d.hechos++; }));
  S.campo.reportes.forEach(r => suma(r, d => { d.total++; if (r.hubo_helada === 'sí') d.helo++; if (r.dano !== 'ninguno') d.dano++; }));
  return c;
}
const textoCampo = c => [`${c.avisos} ${c.avisos === 1 ? 'aviso' : 'avisos'}`, c.total ? (c.helo ? `${c.helo} heló` : 'no heló') : '', c.dano ? `${c.dano} con daño` : ''].filter(Boolean).join(' · ');
const pieCampo = c => [c.hechos ? `${c.hechos} ${c.hechos === 1 ? 'práctica hecha' : 'prácticas hechas'}` : '', c.ultimo ? `último ${horaDeRegistro(c.ultimo)}` : ''].filter(Boolean).join(' · ');
function totalCampo(m, campo) {
  return m.prioridad.reduce((t, i) => { const c = campo[m.ss[i].nombre]; return c ? { avisos: t.avisos + c.avisos, sectores: t.sectores + 1, helo: t.helo + c.helo, dano: t.dano + c.dano, hechos: t.hechos + c.hechos } : t; },
    { avisos: 0, sectores: 0, helo: 0, dano: 0, hechos: 0 });
}
function nocheSiguiente(e, n) {
  const i = (e.tend || []).findIndex(t => t.k === n.clave), sig = i >= 0 ? e.tend[i + 1] : null; if (!sig) return null;
  const d = sig.v - e.tend[i].v;
  return { ...sig, flecha: d < -0.5 ? 'baja' : d > 0.5 ? 'sube' : 'igual', texto: d < -0.5 ? 'más frío' : d > 0.5 ? 'menos frío' : 'parecido' };
}
function filasMuni(n) {
  const ss = S.malla.sectores, evs = muniEvaluaciones(n), grupo = evs.map(grupoDe), prioridad = ordenRiesgo(evs).filter(k => !S.provincia || ss[k].provincia === S.provincia);
  const puesto = new Map(prioridad.map((k, i) => [k, i + 1])), ini = k => evs[k].c === 'verde' ? 99 : n.horas.indexOf(evs[k].ini);
  const orden = { nombre: (a, b) => ss[a].nombre.localeCompare(ss[b].nombre, 'es'), empieza: (a, b) => ini(a) - ini(b), horas: (a, b) => evs[b].hr - evs[a].hr,
                  minima: (a, b) => evs[a].tmin - evs[b].tmin, sensacion: (a, b) => evs[a].st - evs[b].st,
                  rancha: (a, b) => { const x = ranchaMuni(a), y = ranchaMuni(b), r = { rojo: 2, ambar: 1, verde: 0 }; return x && y ? (r[y.c] - r[x.c]) || (y.final - x.final) : 0; } }[S.orden];
  return { ss, evs, grupo, prioridad, puesto, agrupada: !orden, lista: orden ? prioridad.slice().sort(orden) : prioridad, de: g => prioridad.filter(k => grupo[k] === g) };
}

/* "Qué hacer ahora": una acción por nivel, con los sectores a los que se aplica. Lo usan el panel, el WhatsApp y el informe PDF. */
function accionesMuni(n, m) {
  const nombres = (l, max = 8) => l.slice(0, max).map(i => m.ss[i].nombre).join(', ') + (l.length > max ? ` y ${l.length - max} más` : '');
  const limite = l => l.map(i => m.evs[i]).sort((a, b) => a.lim_iso.localeCompare(b.lim_iso))[0].lim;
  const carga = l => { const cr = l.some(i => m.evs[i].esCrias || m.evs[i].ambos), cu = l.some(i => !m.evs[i].esCrias || m.evs[i].ambos); return cr && cu ? 'frazadas, heno y kit veterinario para las crías, y plástico para los cultivos' : cr ? 'frazadas, heno y kit veterinario' : 'plástico y frazadas'; };
  const p1 = m.de(1), p2 = m.de(2), p3 = m.de(3), out = [];
  if (p1.length) out.push({ grupo: 1, n: p1.length, titulo: `Enviar ayuda hoy, antes de las ${limite(p1)}`, texto: `Despacha ${carga(p1)}. Llama a la autoridad de cada sector para confirmar que llegó.`, sectores: nombres(p1), expuestos: expuestosTxt(m.ss, p1) });
  if (p2.length) out.push({ grupo: 2, n: p2.length, titulo: 'Avisar y dejar lista la ayuda', texto: 'Manda el SMS de alerta (está en el detalle de cada sector) y deja la carga lista por si llegan avisos de daño.', sectores: nombres(p2), expuestos: expuestosTxt(m.ss, p2) });
  if (p3.length) out.push({ grupo: 3, n: p3.length, titulo: 'Vigilar', texto: 'Puede helar sobre la hoja. Vuelve a mirar a las 6 p. m. y avisa por radio o SMS si sube el riesgo.', sectores: nombres(p3), expuestos: expuestosTxt(m.ss, p3) });
  if (!out.length) out.push({ grupo: 0, n: m.de(0).length, titulo: 'Esta noche no hace falta despachar ayuda', texto: 'Ningún sector tiene riesgo de helada. Vuelve a revisar mañana a las 6 p. m.', sectores: '' });
  return out;
}
function textoBrigadas(n, m) {
  const marca = { 1: '🔴', 2: '🟠', 3: '🟡', 0: '🟢' };
  let txt = `QASA · Defensa Civil${S.provincia ? ' · ' + S.provincia : ''} · ${n.nombre}\n`;
  accionesMuni(n, m).forEach(a => { txt += `${marca[a.grupo]} ${a.grupo ? GRUPOS[a.grupo][0] + ' · ' : ''}${a.titulo}${a.sectores ? ': ' + a.sectores : ''}\n`; });
  m.prioridad.filter(k => m.grupo[k] !== 0).slice(0, 3).forEach((k, i) => { const e = m.evs[k], s = m.ss[k]; txt += `${i + 1}. ${s.nombre} (${s.provincia}, ${miles(s.altura)} m): mínima del aire ${num(e.tmin)} °C, sensación para las crías ${num(e.st)} °C, desde las ${e.ini} · enviar ${e.envio}${exposicion() ? ` · distrito ${s.distrito}: ${miles(s.pob)} hab., ${alpacasTxt(s.alp)} (INEI)` : ''}\n`; });
  return txt.trim();
}
/* Cómo se explica cada prioridad con los umbrales del peor caso (salen de los perfiles, no se escriben a mano). */
function reglaPrioridad() {
  const f = (p, clave) => { const d = S.malla.perfiles[p], x = d && d.fases.find(y => y.clave === clave); return x ? x.fuerte + (d.tipo === 'cultivo' ? S.malla.margen_hoja : 0) : null; };
  const papa = f('papa', 'floracion'), crias = f('crias', 'recien_nacidas');
  return `Prioridad 1: riesgo de daño fuerte de 50 % o más (${papa !== null ? `papa en flor: aire a ${num(papa, 0)} °C o menos` : ''}${papa !== null && crias !== null ? '; ' : ''}${crias !== null ? `crías recién nacidas: sensación de ${num(crias, 0)} °C o menos` : ''}). Prioridad 2: riesgo muy alto de daño, sin llegar a fuerte. Prioridad 3: riesgo medio o alto.`;
}

/* La columna "Rancha" del municipio: el peor caso de cada sector (variedad susceptible y 7 días o más sin fumigar). */
function celdaRancha(i) {
  const r = ranchaMuni(i);
  if (!r) return S.ranchaError[S.modo] ? '–' : '<small>calculando…</small>';
  return `<span class="r-pre">Rancha de la papa: </span><span class="chip ${r.c}">${ico(ICO_RANCHA[r.c])}${NIVEL_RANCHA[r.c]}</span><small>${r.c === 'rojo' ? 'fumigar ' + esc(r.limite) : r.c === 'ambar' ? `${r.final} de ${r.umbral} unidades` : 'sin humedad alta'}</small>`;
}
function resumenRancha(m) {
  const d = ranchaDatos(); if (!d) return S.ranchaError[S.modo] ? '' : `<p class="hacer-pie">${ico('gota')}<span><b>Rancha de la papa:</b> calculando los últimos 7 días y los próximos 3…</span></p>`;
  const de = c => m.prioridad.filter(i => ranchaMuni(i).c === c), rojos = de('rojo'), ambar = de('ambar');
  const nombres = l => l.slice(0, 6).map(i => m.ss[i].nombre).join(', ') + (l.length > 6 ? ` y ${l.length - 6} más` : '');
  return `<p class="hacer-pie">${ico('gota')}<span><b>Rancha de la papa${d.hasta ? `, hasta el ${esc(d.hasta)}` : ''}:</b> ${rojos.length ? `riesgo alto en ${sectoresTxt(rojos.length)} (${esc(nombres(rojos))}). Avisa a la agencia agraria y a los productores de papa. ` : ''}${ambar.length ? `${rojos.length ? 'Riesgo medio' : 'riesgo medio'} en ${sectoresTxt(ambar.length)} (${esc(nombres(ambar))}): que revisen sus hojas. ` : ''}${!rojos.length && !ambar.length ? 'sin riesgo en estos sectores. ' : ''}Es el peor caso: variedad susceptible y 7 días o más sin fumigar.</span></p>`;
}

function pintarMuni() {
  const n = nocheActual(), m = filasMuni(n), { ss, evs } = m, campo = cuentasCampo(), k = horaK(), X = exposicion();
  const provs = [...new Set(ss.map(s => s.provincia))].sort((a, b) => a.localeCompare(b, 'es'));
  if (S.provincia && !provs.includes(S.provincia)) S.provincia = '';
  const enRiesgo = m.prioridad.filter(i => evs[i].c !== 'verde'), primero = enRiesgo.slice().sort((a, b) => n.horas.indexOf(evs[a].ini) - n.horas.indexOf(evs[b].ini))[0];
  const delCampo = totalCampo(m, campo), acciones = accionesMuni(n, m);
  const combos = Object.entries(S.malla.perfiles).flatMap(([p, d]) => d.fases.map(f => [`${p}|${f.clave}`, `${d.nombre} · ${sinParentesis(f.nombre)}`]));
  const th = (clave, texto, clase) => `<th class="${clase}" aria-sort="${S.orden === clave ? 'ascending' : 'none'}"><button type="button" data-orden="${clave}" class="${S.orden === clave ? 'on' : ''}" title="Ordenar por esta columna"><span>${texto}</span>${ico('ordenar', 'chico')}</button></th>`;
  /* La mínima del aire y la sensación de las crías son dos cifras distintas del mismo sector: cada una va en su columna. */
  const aire = n.ev['papa|floracion'] || Object.values(n.ev)[0], crias = n.ev['crias|recien_nacidas'] || aire;
  const fila = i => {
    const e = evs[i], s = ss[i], c = campo[s.nombre], sig = nocheSiguiente(e, n), puesto = m.puesto.get(i), g = m.grupo[i], riesgo = g !== 0;
    return `<tr class="${e.c}" data-anexo="${i}" tabindex="0">
      <td class="c-n"><span class="puesto ${g === 1 ? 'top' : ''}">${puesto}</span></td>
      <td class="c-anexo"><b>${esc(s.nombre)}</b><small>${esc(s.provincia)} · ${miles(s.altura)} m</small></td>
      <td class="c-riesgo"><span class="chip ${e.c} g${g}">${ico(ICO_COLOR[e.c])}${GRUPOS[g][0]}</span><small>${riesgo ? `daño fuerte: ${e.pf} % · ${e.motivo}` : `riesgo de daño: ${e.p} %`}</small></td>
      ${X ? `<td class="c-expo"><b>${miles(s.pob)} hab.</b><small><span class="pre">distrito </span>${esc(s.distrito)} · ${alpacasTxt(s.alp)}</small></td>` : ''}
      <td class="c-noche">${A.tira(e.cs, k)}<small>${riesgo ? `desde las ${esc(e.ini)}` : 'sin horas de riesgo'}</small></td>
      <td class="c-horas"><b>${e.hr} h</b><small>${e.h0} h bajo 0 °C</small></td>
      <td class="c-min"><b>${num(aire[i].tmin)} °C</b><small>aire · ${esc(aire[i].hmin)}</small></td>
      <td class="c-sens"><b>${num(crias[i].st)} °C</b><small>crías · viento ${crias[i].viento} km/h</small></td>
      <td class="c-tipo">${riesgo && e.tipo ? `<b>${e.tipo === 'negra' ? 'Negra' : 'Blanca'}</b><small>humedad ${e.rhf} %</small>` : '–'}</td>
      <td class="c-rancha">${celdaRancha(i)}</td>
      <td class="c-manana">${sig ? `<span class="sig ${sig.c}">${ico(sig.flecha, 'chico')}${num(sig.v)} °C</span><small>${sig.texto}</small>` : '–'}</td>
      <td class="c-campo">${c ? `<span class="marca ${c.dano ? 'dano' : c.helo ? 'helo' : c.hechos ? 'hecho' : ''}">${c.avisos}</span><small>${c.dano ? `${c.dano} con daño` : c.helo ? `${c.helo} heló` : c.total ? 'no heló' : 'ya protegen'}</small>` : '–'}</td>
      <td class="c-enviar">${g === 1 ? `<b>Enviar hoy:</b> ${esc(e.envio)}` : g === 2 ? `Dejar listo: ${esc(e.envio)}` : g === 3 ? 'Avisar por SMS o radio' : '–'}</td>
    </tr>`;
  };
  const cuerpo = !m.agrupada ? m.lista.map(fila).join('') : ORDEN_GRUPO.map(g => {
    const l = m.de(g); if (!l.length) return '';
    const cerrado = g === 0 && !S.verVerdes && l.length < m.prioridad.length;
    return `<tr class="grupo-fila g${g}"><td colspan="${X ? 13 : 12}"><div><b>${GRUPOS[g][0]}</b><span>${GRUPOS[g][1]} · ${sectoresTxt(l.length)}</span>${g === 0 && l.length < m.prioridad.length ? `<button type="button" class="boton chico" data-a="verdes" aria-expanded="${!cerrado}">${cerrado ? 'Ver la lista' : 'Ocultar'}</button>` : ''}</div></td></tr>${cerrado ? '' : l.map(fila).join('')}`;
  }).join('');
  const tarjetas = acciones.map(a => `<article class="hacer-t g${a.grupo}">
      <header><b>${a.n}</b><span>${GRUPOS[a.grupo][0]}<small>${sectoresTxt(a.n)}</small></span></header>
      <h3>${esc(a.titulo)}</h3><p>${esc(a.texto)}</p>${a.sectores ? `<p class="quienes">${esc(a.sectores)}</p>` : ''}${a.expuestos ? `<p class="expuestos">${esc(a.expuestos)} · INEI</p>` : ''}
    </article>`).join('');
  const sinRiesgo = m.de(0).length;
  $('#panel').innerHTML = `<section class="pantalla muni">
    <div class="muni-titulo"><h1>¿A dónde mandar ayuda primero?</h1><p>${esc(n.nombre)} · ${sectoresTxt(m.prioridad.length)}${S.provincia ? ' de ' + esc(S.provincia) : ' de la Cordillera Blanca'}</p></div>
    <div class="exportar">
      <button type="button" class="boton primario" data-a="pdf" title="Informe en PDF para imprimir">${ico('descargar')}<span>Informe PDF</span></button>
      ${INFORME.puedeCompartir() ? `<button type="button" class="boton" data-a="compartir-pdf" title="Compartir el informe PDF con el menú del sistema">${ico('enviar')}<span>Compartir</span></button>` : ''}
      <a class="boton" target="_blank" rel="noopener" title="Enviar el resumen por WhatsApp a las brigadas" href="https://wa.me/?text=${encodeURIComponent(plano(textoBrigadas(n, m)))}">${ico('chat')}<span>WhatsApp</span></a>
      <button type="button" class="boton" data-a="csv" title="Descargar la tabla en CSV">${ico('descargar')}<span>CSV</span></button>
    </div>
    ${S.modo === 'vivo' ? `<p class="nota-limite">${ico('info')}<span>Modelo entrenado con datos de febrero a junio de 2024: en esta época del año tómalo con margen.</span></p>` : ''}
    <div class="hacer">
      <div class="bloque-cab"><h2>Qué hacer ahora</h2><span>${primero !== undefined ? `El frío empieza primero en ${esc(ss[primero].nombre)}, a las ${esc(evs[primero].ini)}` : 'Sin riesgo esta noche'}</span></div>
      <div class="hacer-tarjetas n${acciones.length}">${tarjetas}</div>
      <p class="hacer-pie">${ico('campana')}<span>${enRiesgo.length ? '<b>A las 7 a. m.</b> revisa los avisos del campo y reordena la ayuda según los daños. ' : ''}Van <b>${delCampo.avisos} ${delCampo.avisos === 1 ? 'aviso' : 'avisos'}</b>${delCampo.avisos ? ` de ${sectoresTxt(delCampo.sectores)}, ${delCampo.dano} con daño` : ''}.${enRiesgo.length && sinRiesgo ? ` ${sectoresTxt(sinRiesgo)} sin riesgo.` : ''}</span></p>
      ${resumenRancha(m)}
    </div>
    <div class="muni-barra">
      <h2>Todos los sectores</h2>
      <label>Provincia<select id="filtroProv"><option value="">Todas (${ss.length})</option>${provs.map(pr => `<option value="${esc(pr)}" ${S.provincia === pr ? 'selected' : ''}>${esc(pr)} (${ss.filter(s => s.provincia === pr).length})</option>`).join('')}</select></label>
      ${S.datos.noches.length > 1 ? `<label>Noche<select id="selNoche">${S.datos.noches.map((x, i) => `<option value="${i}" ${i === S.noche ? 'selected' : ''}>${esc(x.nombre)}</option>`).join('')}</select></label>` : ''}
      <label>Vigilar<select id="criterio"><option value="peor">Peor caso (papa en flor o crías)</option>${combos.map(([v, t]) => `<option value="${v}" ${S.criterio === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>
    </div>
    <div class="tabla-caja"><table class="tabla${X ? ' con-expo' : ''}">
      <thead><tr>
        <th class="c-n" aria-sort="${S.orden === 'riesgo' ? 'ascending' : 'none'}"><button type="button" data-orden="riesgo" class="${S.orden === 'riesgo' ? 'on' : ''}" title="Ordenar por prioridad">N.º</button></th>
        ${th('nombre', 'Sector', 'c-anexo')}<th class="c-riesgo">Prioridad</th>${X ? '<th class="c-expo">Expuestos en el distrito</th>' : ''}${th('empieza', 'La noche, de 6 p. m. a 7 a. m.', 'c-noche')}
        ${th('horas', 'Horas de riesgo', 'c-horas')}${th('minima', 'Mínima del aire', 'c-min')}${th('sensacion', 'Sensación (crías)', 'c-sens')}
        <th class="c-tipo">Tipo de helada</th>${th('rancha', 'Rancha de la papa', 'c-rancha')}<th class="c-manana">Noche siguiente</th><th class="c-campo">Avisos del campo</th><th class="c-enviar">Qué hacer</th>
      </tr></thead>
      <tbody>${cuerpo}</tbody>
    </table></div>
    <p class="nota pie-tabla">${esc(reglaPrioridad())} La prioridad es del peor caso de cada sector: papa en flor (mínima del aire) o crías recién nacidas (sensación con el viento).${X ? ' Dentro de cada prioridad el orden es riesgo = amenaza × exposición: van primero los distritos con más gente y más alpacas (INEI: población censada 2017 y alpacas del censo agropecuario 2012, cifras del distrito completo).' : ''} Rancha de la papa: unidades de tizón de SimCast (Fry et al., 1983) con la humedad y la temperatura del mismo modelo, para una variedad susceptible sin fumigar hace 7 días o más; depende de qué tan bien predice el modelo la humedad alta. Toca una fila para ver el detalle y su SMS.</p>
  </section>`;
}

/* Avisos del campo: una tarjeta por sector con sus conteos y la hora del último aviso (no una por agricultor). */
function pintarCampo() {
  const n = nocheActual(), m = filasMuni(n), campo = cuentasCampo(), t = totalCampo(m, campo);
  const lista = m.prioridad.filter(i => campo[m.ss[i].nombre]).sort((a, b) => { const x = campo[m.ss[a].nombre], y = campo[m.ss[b].nombre]; return (y.dano - x.dano) || (y.helo - x.helo) || y.ultimo.localeCompare(x.ultimo); });
  const items = lista.map(i => {
    const s = m.ss[i], c = campo[s.nombre], tipo = c.dano ? 'dano' : c.helo ? 'helo' : c.hechos ? 'hecho' : 'calma';
    return `<li class="${c.nuevo ? 'nuevo' : ''}" data-anexo="${i}" tabindex="0" role="button" aria-label="${esc(s.nombre)}: ${esc(textoCampo(c))}">
      <span class="av-ico ${tipo}">${ico(tipo === 'dano' ? 'alerta' : tipo === 'helo' ? 'copo' : tipo === 'hecho' ? 'check' : 'ok')}</span>
      <div><b>${esc(s.nombre)}</b><span>${esc(textoCampo(c))}</span><small>${esc(pieCampo(c))}</small></div>${c.nuevo ? '<em>Nuevo</em>' : ''}</li>`;
  }).join('');
  $('#lateral').innerHTML = `<div class="bloque-cab"><h2>${ico('campana')} Avisos del campo</h2><span>${t.avisos}</span>${t.avisos ? `<small>de ${sectoresTxt(t.sectores)}</small>` : ''}</div>
    ${lista.length ? `<ul class="avisos">${items}</ul>` : `<p class="vacio-campo">Todavía no llega nada de esta noche. Aquí se suman, por sector, cada “Ya lo hice” y cada respuesta a “¿Heló?” que mandan los agricultores.</p>`}`;
}

function descargarCSV() {
  const n = nocheActual(), m = filasMuni(n), campo = cuentasCampo();
  const cab = ['puesto', 'sector', 'provincia', 'altura_m', 'prioridad', 'semaforo', 'riesgo_dano_pct', 'riesgo_dano_fuerte_pct', 'motivo', 'empieza', 'horas_riesgo', 'horas_bajo_0', 'minima_aire_c', 'sensacion_c', 'viento_kmh', 'humedad_pct', 'tipo_helada', 'noche_siguiente_c',
               'avisos_campo', 'practicas_hechas', 'reportes_helo', 'reportes_dano', 'enviar'].concat(ranchaDatos() ? ['rancha_semaforo', 'rancha_unidades_con_pronostico', 'rancha_limite_unidades', 'rancha_que_hacer'] : []).concat(exposicion() ? ['distrito', 'poblacion_distrito_censo2017', 'alpacas_distrito_cenagro2012', 'exposicion_pct', 'riesgo_amenaza_x_exposicion'] : []);
  const filas = m.prioridad.map(i => {
    const e = m.evs[i], s = m.ss[i], c = campo[s.nombre] || { avisos: 0, hechos: 0, helo: 0, dano: 0 }, sig = nocheSiguiente(e, n), riesgo = e.c !== 'verde';
    return [m.puesto.get(i), s.nombre, s.provincia, s.altura, GRUPOS[m.grupo[i]][0], e.c, e.p, e.pf, e.motivo, riesgo ? e.ini : '', e.hr, e.h0, e.tmin, e.st, e.viento, e.rhf, riesgo ? e.tipo : '', sig ? sig.v : '',
            c.avisos, c.hechos, c.helo, c.dano, riesgo ? e.envio : ''].concat(ranchaDatos() ? [ranchaMuni(i).c, ranchaMuni(i).final, ranchaMuni(i).umbral, ranchaMuni(i).orden] : []).concat(exposicion() ? [s.distrito, s.pob, s.alp, (100 * exposicion().peso[i]).toFixed(2), (100 * riesgoExp(e, i)).toFixed(2)] : []);
  });
  const texto = [cab, ...filas].map(f => f.map(v => `"${plano(v).replace(/"/g, '""')}"`).join(',')).join('\r\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + texto], { type: 'text/csv;charset=utf-8' }));
  a.download = `qasa_${n.clave}${S.provincia ? '_' + S.provincia.toLowerCase().replace(/\s+/g, '_') : ''}.csv`; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/* ------------------------------------------------------------------ informe PDF del municipio */
function datosInforme(n, m) {
  const campo = cuentasCampo(), t = totalCampo(m, campo), k = horaK(), X = exposicion();
  const aire = n.ev['papa|floracion'] || Object.values(n.ev)[0], crias = n.ev['crias|recien_nacidas'] || aire;
  const beige = [236, 232, 214];
  const leyenda = MAPA.leyenda('claro').map(([txt, css]) => { const v = css.match(/[\d.]+/g).map(Number); return [txt, [0, 1, 2].map(j => (v[j] * v[3] + beige[j] * (1 - v[3])) / 255)]; });
  const conAvisos = m.prioridad.filter(i => campo[m.ss[i].nombre]).sort((a, b) => campo[m.ss[b].nombre].dano - campo[m.ss[a].nombre].dano || campo[m.ss[b].nombre].avisos - campo[m.ss[a].nombre].avisos);
  return {
    noche: plano(n.nombre), ambito: S.provincia ? `provincia de ${S.provincia} · ${sectoresTxt(m.prioridad.length)}` : `Cordillera Blanca (Áncash) · ${sectoresTxt(m.prioridad.length)}`,
    generado: 'generado el ' + new Date().toLocaleString('es-PE', { timeZone: 'America/Lima', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }),
    origen: S.modo === 'caso' ? 'Noche real de demostración: el GFS de esa fecha (Open-Meteo) pasado por el modelo de Qasa.' : 'Pronóstico en vivo: el GFS de hoy (Open-Meteo) pasado por el modelo de Qasa.',
    cuentas: { 1: m.de(1).length, 2: m.de(2).length, 3: m.de(3).length, 0: m.de(0).length },
    prioritarios: m.prioridad.filter(i => m.grupo[i] !== 0).slice(0, 3).map(i => { const e = m.evs[i], s = m.ss[i]; return {
      nombre: s.nombre, provincia: s.provincia, altura: miles(s.altura), grupo: m.grupo[i],
      frio: `Mínima del aire ${num(aire[i].tmin)} °C (${plano(aire[i].hmin)}) · sensación para las crías ${num(crias[i].st)} °C`,
      cuando: `Desde las ${plano(e.ini)}, ${e.hr} ${e.hr === 1 ? 'hora' : 'horas'} de riesgo · daño fuerte: ${e.pf} %`, envio: e.envio,
      expo: X ? `Distrito de ${s.distrito}: ${miles(s.pob)} hab. y ${alpacasTxt(s.alp)} (INEI).` : '' }; }),
    acciones: accionesMuni(n, m).map(a => ({ grupo: a.grupo, titulo: (a.grupo ? GRUPOS[a.grupo][0] + ' · ' : '') + plano(a.titulo), texto: plano(a.texto), sectores: a.sectores ? `${sectoresTxt(a.n)}: ${a.sectores}${a.expuestos ? '. ' + a.expuestos + ' (INEI).' : ''}` : '' }))
      .concat(m.de(1).length + m.de(2).length + m.de(3).length ? [{ grupo: 0, titulo: 'A las 7 a. m.', texto: 'Revisa los avisos del campo y reordena la ayuda según los daños reportados.', sectores: '' }] : []),
    avisos: { resumen: t.avisos ? `${t.avisos} ${t.avisos === 1 ? 'aviso' : 'avisos'} de ${sectoresTxt(t.sectores)}: ${t.helo} con helada, ${t.dano} con daño y ${t.hechos} ${t.hechos === 1 ? 'práctica hecha' : 'prácticas hechas'}. Son reportes voluntarios, sin verificar.` : 'Todavía no llegan avisos del campo de esta noche.',
              lineas: conAvisos.slice(0, 4).map(i => { const c = campo[m.ss[i].nombre]; return plano(`${m.ss[i].nombre}: ${textoCampo(c)}${pieCampo(c) ? ' · ' + pieCampo(c) : ''}`); }) },
    mapa: MAPA.captura(3), horaMapa: plano(n.horas[k]), leyenda,
    titulos: Object.fromEntries(ORDEN_GRUPO.map(g => [g, `${GRUPOS[g][0]} · ${GRUPOS[g][1]} (${sectoresTxt(m.de(g).length)})`])),
    filas: m.prioridad.map(i => { const e = m.evs[i], s = m.ss[i], g = m.grupo[i], c = campo[s.nombre]; return {
      n: String(m.puesto.get(i)), nombre: s.nombre, provincia: s.provincia.replace('Carlos Fermín', 'C. F.').replace('Mariscal', 'Mcal.'), altura: miles(s.altura), grupo: g, p: e.p + ' %', pf: e.pf + ' %',
      tmin: num(aire[i].tmin) + ' °C', st: num(crias[i].st) + ' °C', ini: g ? plano(e.ini) : '–', hr: g ? e.hr + ' h' : '–',
      avisos: c ? String(c.avisos) : '–', dano: c && c.dano ? String(c.dano) : '–', kit: g === 1 || g === 2 ? e.kit : g === 3 ? 'avisar' : '–',
      distrito: X ? s.distrito : '', pob: X ? miles(s.pob) : '', alp: X ? miles(s.alp) : '' }; }),
    conExpo: !!X,
    /* Una fila por distrito: su prioridad más alta de esta noche, sus sectores en riesgo y lo que hay expuesto. */
    distritos: X ? distritosDe(m.ss, m.prioridad).map(d => { const l = m.prioridad.filter(i => m.ss[i].ubigeo === d.ubigeo), g = l.reduce((x, i) => Math.min(x, ORDEN_GRUPO.indexOf(m.grupo[i])), 9), enR = l.filter(i => m.grupo[i] !== 0);
      return { grupo: ORDEN_GRUPO[g], orden: g, riesgo: Math.max(...l.map(i => riesgoExp(m.evs[i], i))), nombre: d.distrito, provincia: d.provincia.replace('Carlos Fermín', 'C. F.').replace('Mariscal', 'Mcal.'), prioridad: GRUPOS[ORDEN_GRUPO[g]][0],
               sectores: enR.length ? enR.map(i => m.ss[i].nombre).join(', ') : '–', pob: miles(d.pob), alp: miles(d.alp) }; }).sort((a, b) => a.orden - b.orden || b.riesgo - a.riesgo) : [],
    pieTabla: ['Riesgo: probabilidad de que el frío llegue al umbral de daño del peor caso del sector (papa en flor o crías recién nacidas). Fuerte: probabilidad de daño fuerte. Mín. aire: temperatura mínima del aire. Sens. crías: sensación térmica con el viento. Avisos y Daños: cuántos reportes mandó el campo esa noche y cuántos de ellos con daño.' + (X ? ' Hab. y Alpacas: población censada (2017) y alpacas (2012) de todo el distrito del sector, según el INEI.' : ''),
               'Qué enviar. Kit crías: frazadas, heno y kit veterinario. Kit cultivo: plástico y frazadas. Ambos: los dos. En la Prioridad 1 se envía hoy; en la Prioridad 2 se deja listo; en la Prioridad 3 solo se avisa.'],
    notas: ['Fuente: modelo de inteligencia artificial del equipo ESTADIPROS, que afina el pronóstico global GFS (celdas de 27 km, vía Open-Meteo) a un mapa de 3 km con temperatura, humedad y viento. El modelo está congelado: no se reentrena con los avisos del campo.',
            reglaPrioridad() + (X ? ' La prioridad sale solo de la amenaza que da el modelo. Dentro de cada prioridad los sectores se ordenan por riesgo = amenaza × exposición (amenaza: promedio de la probabilidad de daño y de daño fuerte; exposición: parte de la población y de las alpacas de la zona que está en el distrito).' : ' La prioridad mide la amenaza que da el modelo; no incluye cuánta población o ganado hay en cada sector.'),
            ...(X ? ['Exposición: población censada por distrito, INEI, Censos Nacionales 2017 (Áncash, Resultados Definitivos, Tomo I, cuadro 1); alpacas por distrito, INEI, IV Censo Nacional Agropecuario 2012 (cuadro 110). Son cifras de todo el distrito, no del sector; varios sectores comparten distrito. No incluyen ovinos. No entran al modelo.'] : []),
            `Limitaciones: el modelo predice la temperatura del aire a 2 m y la hoja puede estar más fría (por eso los umbrales de cultivo llevan ${num(S.malla.margen_hoja, 0)} °C de margen). Se entrenó con datos de febrero a junio de 2024 y solo cubre la Cordillera Blanca (Áncash). Umbrales de la papa: FAO, tabla 4.5. Umbrales de las crías: provisionales, definidos por el equipo.`],
  };
}
function informePDF() {
  const n = nocheActual(), m = filasMuni(n);
  return { blob: INFORME.crear(datosInforme(n, m)), nombre: `qasa_informe_${n.clave}${S.provincia ? '_' + S.provincia.toLowerCase().replace(/\s+/g, '_') : ''}.pdf`,
           texto: `Informe de heladas de Qasa · ${plano(n.nombre)}` };
}

/* ------------------------------------------------------------------ constancia de helada (PDF para el agricultor) */
const MES3 = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const MES12 = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIA7 = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
function fechaDeRegistro(t) {                      // "2026-12-06 18:42:10" -> "6 dic 2026 · 6:42 p. m."
  const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(t || ''); return m ? `${+m[3]} ${MES3[m[2] - 1]} ${m[1]} · ${horaDeRegistro(t)}` : horaDeRegistro(t);
}
/* Lo que esta chacra avisó de la noche elegida: sus prácticas hechas (de lo que protege ahora) y sus respuestas a "¿heló?". */
function registrosAqui() {
  const loc = lugar().nombre, orden = x => (String(x.registrado).length < 19 ? x.registrado + ':99' : String(x.registrado));
  return [...S.campo.acciones.filter(a => a.sector === loc && a.perfil === S.perfil), ...S.campo.reportes.filter(r => r.sector === loc)]
    .sort((a, b) => orden(a).localeCompare(orden(b)));                 // los "¿heló?" se guardan sin segundos: en el mismo minuto van después
}
function datosConstancia() {
  const n = nocheActual(), e = evaluacion(), s = lugar(), p = perfilActual(), f = faseActual(), ganado = esGanado(), caso = S.modo === 'caso';
  const [an, me, di] = n.clave.split('-').map(Number);          // la noche lleva la fecha del día en que empieza
  const lat = s.lat ?? S.malla.lats[s.fila], lon = s.lon ?? S.malla.lons[s.columna], todos = registrosAqui(), MAX = 8;
  const alerta = { rojo: 'roja', ambar: 'ámbar', verde: 'verde' }, que = `${p.nombre.toLowerCase()} (${sinParentesis(f.nombre).toLowerCase()})`;
  const lineas = [];
  if (e.c !== 'verde') lineas.push(`Riesgo para ${que}: desde las ${plano(e.ini)}, ${e.hr} ${e.hr === 1 ? 'hora' : 'horas'} de riesgo.`);
  else lineas.push(`Sin riesgo para ${que} según el modelo.`);
  if (ganado) lineas.push(`Sensación térmica mínima para las crías (temperatura con viento): ${num(e.st)} °C, con viento de ${e.viento} km/h. Umbral usado: ${num(e.critico)} °C de sensación (${p.fuente}).`);
  else lineas.push(`Umbral de daño para ${que}: ${num(e.critico)} °C en la hoja (${p.fuente}). Qasa avisa desde ${num(e.umbral)} °C en el aire, porque la hoja se enfría más que el aire.`);
  lineas.push(`El pronóstico global solo (GFS, celdas de 27 km) daba ${num(e.gfs)} °C de mínima. En las pruebas, la mínima del modelo de Qasa falla en promedio ±${num(e.sigma)} °C.`);
  return {
    noche: `Noche del ${DIA7[new Date(Date.UTC(an, me - 1, di)).getUTCDay()]} ${di} de ${MES12[me - 1]} de ${an}, de ${plano(n.horas[0])} a ${plano(n.horas[n.horas.length - 1])} del día siguiente`,
    generado: 'generada el ' + new Date().toLocaleString('es-PE', { timeZone: 'America/Lima', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }),
    ficha: [['Lugar', `${s.nombre} · provincia de ${s.provincia}${s.distrito ? ' · distrito de ' + s.distrito : ''}`],
            ['Celda del modelo', `3 km de lado · ${miles(s.altura)} m de altura · latitud ${num(lat, 3)}, longitud ${num(lon, 3)}`],
            ['Lo que protege', `${p.nombre} · ${sinParentesis(f.nombre)}`],
            ['Pronóstico', caso ? 'Noche real de demostración: el GFS de esa fecha (Open-Meteo), afinado a 3 km por el modelo de Qasa'
                                : `GFS descargado el ${plano(S.datos.gfs_descargado)} (Open-Meteo), afinado a 3 km por el modelo de Qasa`]],
    color: e.c, titulo: `Alerta ${alerta[e.c]} · ${plano(e.titulo)} · ${plano(e.orden)}`,
    cifras: [['Mínima del aire', `${num(e.tmin)} °C`, `a las ${plano(e.hmin)}`],
             ['Horas bajo 0 °C', `${e.h0} h`, e.h0 ? 'con el aire a 0 °C o menos' : 'el aire no baja de 0 °C'],
             ['Riesgo de daño', `${e.p} %`, `daño fuerte: ${e.pf} %`]],
    lineas, horas: n.horas.map(plano), serie: e.serie, serieTxt: e.serie.map(v => num(v)), kmin: e.kmin,
    serieTitulo: ganado ? 'Sensación térmica para las crías, hora por hora (°C)' : 'Temperatura del aire según el modelo, hora por hora (°C)',
    reportes: todos.slice(-MAX).map(x => x.accion
      ? { hora: plano(fechaDeRegistro(x.registrado)), texto: HECHO[x.accion] || 'Hecho: ' + x.texto, nota: `Práctica de protección marcada como hecha${alerta[x.color] ? ' · la alerta estaba en ' + alerta[x.color] : ''}` }
      : { hora: plano(fechaDeRegistro(x.registrado)), texto: textoAviso(x) + (x.hubo_helada === 'sí' && x.dano !== 'ninguno' ? ` (${x.dano})` : ''),
          nota: `Respuesta a “¿heló?”${x.tmin_modelo !== undefined && x.tmin_modelo !== '' ? ` · al responder, el modelo daba ${num(+x.tmin_modelo)} °C de mínima` : ''}${alerta[x.color] ? ' (alerta ' + alerta[x.color] + ')' : ''}` }),
    omitidos: todos.length > MAX ? `Se muestran los ${MAX} registros más recientes de ${todos.length}.` : '',
    notas: ['Sirve de respaldo para pedir ayuda al municipio o para un reclamo al Seguro Agrícola Catastrófico: junta en una hoja lo que predijo el modelo y lo que el agricultor hizo y reportó, con fecha y hora. No reemplaza la evaluación de daños en campo.',
            'Lo de arriba es un pronóstico, no una medición: no hay un termómetro en la chacra. El modelo de inteligencia artificial del equipo ESTADIPROS afina el pronóstico global GFS (27 km) a celdas de 3 km y predice la temperatura del aire a 2 m; sobre la hoja puede hacer más frío. Se entrenó con datos de febrero a junio de 2024 y solo cubre la Cordillera Blanca (Áncash). No se reentrena con los reportes.'],
  };
}
function constanciaPDF() {
  const n = nocheActual(), lugarTxt = lugar().nombre.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  return { blob: INFORME.constancia(datosConstancia()), nombre: `qasa_constancia_${n.clave}_${lugarTxt}.pdf` };
}

/* ------------------------------------------------------------------ mapa */
function pintarMapa() {
  const n = nocheActual(); if (!n || !S.malla) return;
  const k = horaK(), muni = S.vista === 'muni', ss = S.malla.sectores, e = evaluacion();
  const evs = muni ? muniEvaluaciones(n) : n.ev[claveEv()], campo = muni ? cuentasCampo() : {}, conAvisos = Object.keys(campo).length > 0;
  const zoom = zoomActual(), enProv = s => !S.provincia || s.provincia === S.provincia;
  /* Con el perfil de rancha los puntos de los sectores muestran ese riesgo (gris mientras se calcula); el mapa sigue siendo la temperatura. */
  const rr = esRancha() && !muni, rd = rr ? ranchaDatos() : null, colorDe = i => (rr ? (rd ? rd.sectores[i].ev[claveRancha()].c : '') : evs[i].c);
  const sectores = ss.map((s, i) => ({ fila: s.fila, columna: s.columna, nombre: s.nombre, color: colorDe(i), peso: evs[i].p,
    sel: !muni && !S.punto && i === S.sector, pueblo: PUEBLOS.has(s.nombre) && (S.punto || muni || i !== S.sector),
    fijo: muni && grupoDe(evs[i]) === 1, rotulo: muni ? enProv(s) && (S.provincia ? evs[i].c !== 'verde' : grupoDe(evs[i]) === 1) : (zoom === 'zona' || colorDe(i) === 'rojo') && (!!S.punto || i !== S.sector) }));
  let centro = lugar();
  if (muni) { const v = ss.filter(enProv); centro = { fila: v.reduce((t, s) => t + s.fila, 0) / v.length, columna: v.reduce((t, s) => t + s.columna, 0) / v.length }; }
  MAPA.pintar({ tema: 'claro', campo: (S.fuente === 'gfs' ? n.G : n.T)[k], gfs: S.fuente === 'gfs', zoom, centro, sectores,
    pin: muni ? null : { fila: lugar().fila, columna: lugar().columna, nombre: lugar().nombre, color: rr ? (ranchaEv() || { c: '' }).c : e.c },
    marcas: muni ? ss.filter(s => campo[s.nombre]).map(s => ({ fila: s.fila, columna: s.columna, n: campo[s.nombre].avisos, dano: campo[s.nombre].dano > 0 })) : [] });
  $$('#fuente button').forEach(b => { const on = b.dataset.f === S.fuente; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  const bz = $('#btnZoom'); bz.innerHTML = zoom === 'zona' ? `${ico('menos')}<span>Ver todo</span>` : `${ico('mas')}<span>${muni ? 'Acercar' : 'Mi zona'}</span>`;
  bz.setAttribute('aria-label', zoom === 'zona' ? 'Alejar: ver toda la cordillera' : 'Acercar el mapa'); bz.title = bz.getAttribute('aria-label');
  bz.classList.toggle('oculto', muni && !S.provincia);
  $('#pieMapa').innerHTML = `<span class="clases" title="Temperatura del aire en cada celda">${MAPA.leyenda('claro').map(([txt, color]) => `<span><i class="celda" style="--c:${color}"></i>${txt}</span>`).join('')}</span>
    <span><i class="iso"></i>línea de 0 °C</span>
    <span><i class="f-rojo"></i>rojo</span><span><i class="f-ambar"></i>ámbar</span><span><i class="f-verde"></i>verde</span>
    ${muni && conAvisos ? '<span><i class="conteo">3</i>avisos del campo</span>' : ''}
    <span class="pista">${rr ? 'Los puntos muestran el riesgo de rancha; los colores del mapa, la temperatura de esta noche. ' : ''}${S.fuente === 'gfs' ? 'Pronóstico global: un solo dato cada 27 km (cuadros punteados).' : (muni ? 'Toca un sector para ver su detalle.' : 'Toca el mapa para poner ahí tu chacra.') + ' Cada cuadro es una celda del modelo: 3 km.'}</span>
    <span class="credito">Mapa base de referencia (no entra al modelo): relieve SRTM (NASA y USGS) · ríos, lagos y vías © colaboradores de OpenStreetMap.</span>`;
}
function alTocarMapa(d) {
  if (S.vista === 'muni') { if (d.sector !== undefined) hojaAnexo(d.sector); return; }
  const despues = () => { if (S.eligiendoEnMapa) { S.eligiendoEnMapa = false; if (S.bienvenida) { S.bienvenida = false; hojaPerfil(); } } };
  const listo = () => { aviso(`Tu chacra: ${lugar().nombre} · ${miles(lugar().altura)} m`); despues(); };
  if (d.sector !== undefined) { elegirSector(d.sector); listo(); } else elegirPunto(d.fila, d.columna).then(listo);
}

function pintar() {
  if (!S.datos) return;
  const y = $('#panel').scrollTop;
  kPintada = -1; pintarCabecera();
  if (S.vista === 'muni') { pintarMuni(); pintarCampo(); } else pintarChacra();
  $('#panel').scrollTop = y;
  ponerHora(S.hora);
  if (esRancha() || S.vista === 'muni') {             // la rancha se pide solo cuando hace falta
    cargarRancha();
    if (esRancha() && S.vista === 'chacra' && S.punto && ranchaDatos() && !ranchaCelda()) cargarRanchaPunto();
  }
}

/* ------------------------------------------------------------------ voz */
function detenerVoz() {
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  $$('[data-a="voz"]').forEach(b => { b.classList.remove('sonando'); b.innerHTML = `${ico('altavoz')}<span>Escuchar</span>`; });
}
function hablar(boton) {
  if (!('speechSynthesis' in window)) return aviso('Este navegador no puede leer en voz alta.');
  if (speechSynthesis.speaking) return detenerVoz();
  const e = evaluacion(), r = esRancha() && S.vista === 'chacra' ? ranchaEv() : null;
  const texto = r ? r.voz : S.idioma === 'qu' ? e.msg.qu.replace(/[\u{1F300}-\u{1FAFF}·]/gu, ' ') : e.voz;
  const u = new SpeechSynthesisUtterance(plano(texto)), voces = speechSynthesis.getVoices();
  u.voice = voces.find(v => /es[-_](PE|MX|US|419)/i.test(v.lang)) || voces.find(v => /^es/i.test(v.lang)) || null; u.lang = u.voice ? u.voice.lang : 'es-ES'; u.rate = 0.94;
  u.onend = u.onerror = detenerVoz; boton.classList.add('sonando'); boton.innerHTML = `${ico('detener')}<span>Detener</span>`; speechSynthesis.speak(u);
}

/* ------------------------------------------------------------------ hojas (ventanas) */
const hojaAbierta = () => !$('#modal').classList.contains('oculto');
function abrirHoja(html, clase = '') { const m = $('#modal'); m.className = 'modal ' + clase; $('#hoja').innerHTML = html; const c = $('#hoja [data-cerrar]'); if (c) c.focus({ preventScroll: true }); }
function cerrarHoja() { $('#modal').classList.add('oculto'); }
const cabHoja = (titulo, extra = '') => `<div class="hoja-cab"><h3>${titulo}</h3>${extra}<button type="button" class="redondo" data-cerrar aria-label="Cerrar">${ico('cerrar')}</button></div>`;

function listaSectores(filtro = '') {
  const evs = S.datos ? nocheActual().ev[claveEv()] : null, f = filtro.trim().toLowerCase();
  const provs = [...new Set(S.malla.sectores.map(s => s.provincia))].sort((a, b) => a.localeCompare(b, 'es'));
  return provs.map(pr => {
    const ops = S.malla.sectores.map((s, k) => [s, k]).filter(([s]) => s.provincia === pr && (!f || (s.nombre + ' ' + pr).toLowerCase().includes(f)));
    if (!ops.length) return '';
    return `<div class="grupo">${esc(pr)}</div><div class="opciones">` + ops.map(([s, k]) =>
      `<button type="button" data-sector="${k}" class="${!S.punto && k === S.sector ? 'on' : ''}">${evs ? `<i class="punto ${evs[k].c}" title="${NOMBRE_COLOR[evs[k].c]}"></i>` : ''}<span>${esc(s.nombre)}</span><small>${miles(s.altura)} m</small></button>`).join('') + '</div>';
  }).join('') || '<p class="nota">No hay sectores con ese nombre.</p>';
}
function hojaSector() {
  const alpaca = (S.malla.assets || []).includes('alpaca_alerta.png');
  abrirHoja(`${cabHoja(S.bienvenida ? 'Hola. ¿Dónde está tu chacra?' : '¿Dónde está tu chacra?')}
    ${S.bienvenida ? `<div class="saludo">${alpaca ? '<img src="assets/alpaca_alerta.png" alt="">' : ''}<p>Qasa te dice si esta noche hiela ahí y hasta qué hora puedes proteger.</p></div>` : ''}
    <div class="fila-botones">
      <button type="button" class="boton primario" data-a="ubicacion">${ico('ubicacion')}<span>Usar mi ubicación</span></button>
      <button type="button" class="boton" data-a="elegir-mapa">${ico('mapa')}<span>Tocar en el mapa</span></button>
    </div>
    <p id="ubiMsg" class="nota oculto" role="status"></p>
    <label class="buscador">${ico('buscar')}<input type="search" id="buscaSector" placeholder="Escribe tu pueblo o sector" autocomplete="off" aria-label="Buscar sector"></label>
    <div id="listaSectores">${listaSectores()}</div>`);
}
function hojaPerfil() {
  const ps = S.malla.perfiles, p = perfilActual(), cultivo = p.tipo === 'cultivo', sensible = p.fases.find(f => f.clave === faseMasSensible(p)) || p.fases[0];
  const rr = esRancha(), R = S.malla.rancha, f = diasFumigo();
  const azulejos = `<div class="grupo">De la helada</div>
    <div class="azulejos">${Object.entries(ps).map(([k, v]) => `<button type="button" data-perfil="${k}" class="${!rr && k === S.perfil ? 'on' : ''}">${ico(ICO_PERFIL[k] || 'brote', 'grande')}<span>${esc(v.nombre)}</span></button>`).join('')}</div>
    <div class="grupo">De la rancha (época de lluvias)</div>
    <div class="azulejos uno"><button type="button" data-perfil="rancha" class="${rr ? 'on' : ''}">${ico('gota', 'grande')}<span>Papa · rancha</span></button></div>`;
  if (rr) return abrirHoja(`${cabHoja('¿Qué quieres proteger?')}${azulejos}
    <div class="grupo">¿Tu variedad se enferma fácil de rancha?</div>
    <div class="opciones lista">${R.resistencias.map(x => `<button type="button" data-rres="${x.clave}" class="${!S.rNoSe && x.clave === S.rRes ? 'on' : ''}"><span>${esc(x.nombre)}</span><small>se fumiga al pasar de ${x.umbral}</small></button>`).join('')}
      <button type="button" data-rres="no_se" class="${S.rNoSe ? 'on' : ''}"><span>No sé</span><small>usa la susceptible, que avisa antes</small></button></div>
    <div class="grupo">¿Cuándo fumigaste por última vez?</div>
    <div class="opciones">${R.fumigo.map(x => `<button type="button" data-rfum="${x.dias}" class="${x.dias === f ? 'on' : ''}"><span>${esc(x.nombre)}</span></button>`).join('')}</div>
    ${R.fumigo.some(x => x.dias === f) ? '' : `<p class="nota">Anotado: fumigaste ${esc(textoFumigo(f))}.</p>`}
    <p class="nota">Método: unidades de tizón de SimCast (Fry, Apple y Bruhn, 1983), el que usan el CIP y el SENAMHI en el Perú. Sirve para saber cuándo repetir la fumigación; la primera de la campaña no la decide.</p>
    <div class="fila-botones"><button type="button" class="boton primario" data-cerrar>Listo</button></div>`);
  abrirHoja(`${cabHoja('¿Qué quieres proteger?')}${azulejos}
    <div class="grupo">${cultivo ? '¿En qué etapa está?' : '¿Qué edad tienen?'}</div>
    <div class="opciones lista">${p.fases.map(f => `<button type="button" data-fase="${f.clave}" class="${!S.faseNoSe && f.clave === S.fase ? 'on' : ''}"><span>${esc(f.nombre)}</span><small>daño desde ${num(f.critico, 0)} °C</small></button>`).join('')}
      ${cultivo ? `<button type="button" data-fase="no_se" class="${S.faseNoSe ? 'on' : ''}"><span>No sé</span><small>usa ${esc(sinParentesis(sensible.nombre).toLowerCase())}, la más sensible</small></button>` : ''}</div>
    <p class="nota">Umbrales: ${esc(p.fuente)}.</p>
    <div class="fila-botones"><button type="button" class="boton primario" data-cerrar>Listo</button></div>`);
}
function hojaPorque() {
  const n = nocheActual(), e = evaluacion(), s = lugar();
  abrirHoja(`${cabHoja('¿Por qué en mi chacra?')}
    <p><b>${esc(s.nombre)}</b> (${esc(s.provincia)}) · ${esc(n.nombre)}</p>
    <div class="comparar">
      <div><b>${num(e.gfs)} °C</b><span>Pronóstico global · celdas de 27 km</span></div>
      <div class="nuestro"><b>${num(e.tmin)} °C</b><span>Qasa · celdas de 3 km</span></div>
    </div>
    <p>${esc(explicarChacra(e, s))}</p>
    <p class="nota">${esc(e.porque)}</p>
    <div class="fila-botones">
      <button type="button" class="boton" data-a="comparar-mapa">${ico('mapa')}<span>Verlo en el mapa</span></button>
      <button type="button" class="boton primario" data-cerrar>Entendido</button>
    </div>`);
}
function hojaMenu() {
  abrirHoja(`${cabHoja('Más opciones')}
    <div class="opciones menu">
      <button type="button" data-a="datos">${ico(S.modo === 'caso' ? 'senal' : 'calendario')}<span>${S.modo === 'caso' ? 'Volver a hoy, en vivo' : 'Ver una noche real de helada · ' + fechaCaso()}</span></button>
      <button type="button" data-a="escalar">${ico('rejilla')}<span>Más usos del mismo modelo</span></button>
      <button type="button" data-a="info">${ico('ayuda')}<span>Cómo funciona y cuánto acierta</span></button>
    </div>`);
}

function hojaEscalar() {
  const n = nocheActual(), e = evaluacion(), s = lugar();
  const vmax = Math.max(...e.vientos), vmin = Math.min(...e.vientos), rhMin = Math.min(...e.rhs), rhMax = Math.max(...e.rhs);
  const chuno = e.tmin <= -2 && rhMin <= 75, chunoSuave = !chuno && e.tmin <= 0, ruta = e.st <= -3 || (e.tmin <= 0 && vmax >= 20), hielo = e.tmin <= 0;
  const quema = rhMin <= 50 && vmax >= 15, fumiga = vmin > 12;
  const usos = [
    { c: chuno ? 'verde' : chunoSuave ? 'ambar' : '', i: 'copo', t: 'Productor de chuño (la helada como oportunidad)', tag: chuno ? 'Noche ideal para chuño' : chunoSuave ? 'Helada suave' : 'No alcanza para helar',
      d: chuno ? `Mínima de ${num(e.tmin)} °C cerca de las ${e.hmin} y aire seco (hasta ${rhMin} % de humedad): la misma helada que daña la papa fresca sirve para hacer chuño.`
               : `Mínima de ${num(e.tmin)} °C y humedad de ${rhMin} a ${rhMax} %. Para buen chuño convienen heladas bajo −2 °C y noches secas.`, v: 'Usa la temperatura mínima y la humedad' },
    { c: ruta ? 'rojo' : e.st <= 2 ? 'ambar' : 'verde', i: 'viento', t: 'Guía de montaña en ruta alta', tag: ruta ? 'Postergar el ascenso' : e.st <= 2 ? 'Ir con abrigo técnico' : 'Ruta estable',
      d: ruta ? `Sensación mínima de ${num(e.st)} °C con viento de hasta ${vmax} km/h: conviene postergar la salida de madrugada.` : `Sensación de ${num(e.st)} °C y viento de hasta ${vmax} km/h en esta celda.`, v: 'Usa la temperatura y el viento' },
    { c: hielo ? 'rojo' : e.tmin <= 2 ? 'ambar' : 'verde', i: 'alerta', t: 'Transporte en abras y pasos altos', tag: hielo ? `Riesgo de hielo (${e.hmin})` : e.tmin <= 2 ? 'Precaución al alba' : 'Vía sin hielo',
      d: hielo ? `Temperatura bajo 0 °C (mínima de ${num(e.tmin)} °C hacia las ${e.hmin}). Conviene salir después del amanecer.` : `Mínima de ${num(e.tmin)} °C: poca probabilidad de escarcha sobre la pista en esta celda.`, v: 'Usa la temperatura de cada hora' },
    { c: quema ? 'rojo' : rhMin <= 55 ? 'ambar' : 'verde', i: 'sol', t: 'Prevención de incendios y quemas', tag: quema ? 'No quemar hoy' : rhMin <= 55 ? 'Vigilar el viento' : 'Humedad segura',
      d: quema ? `Aire seco (${rhMin} % de humedad) y ráfagas de ${vmax} km/h: alto riesgo de que el fuego se propague.` : `Humedad mínima de ${rhMin} % y viento máximo de ${vmax} km/h esta noche.`, v: 'Usa la humedad y el viento' },
    { c: fumiga ? 'ambar' : 'verde', i: 'gota', t: 'Fumigación agrícola sin deriva', tag: fumiga ? 'Ventana estrecha' : 'Buena ventana',
      d: fumiga ? `El viento no baja de ${vmin} km/h (máximo ${vmax} km/h): puede arrastrar el producto.` : `Hay horas con viento calmo (desde ${vmin} km/h) para aplicar sin que el viento arrastre el producto.`, v: 'Usa la velocidad del viento' },
  ];
  abrirHoja(`${cabHoja('Mismo modelo, más usos')}
    <p>El modelo de Kaggle queda congelado y entrega <b>4 variables cada hora en celdas de 3 km</b>. Para abrir un servicio nuevo solo cambia la tabla de umbrales. Así se ve <b>${esc(s.nombre)}</b> (${miles(s.altura)} m) en ${esc(n.nombre.toLowerCase())}:</p>
    <div class="cifras cuatro">
      <div><span>Mínima</span><b>${num(e.tmin)} °C</b></div><div><span>Sensación</span><b>${num(e.st)} °C</b></div>
      <div><span>Viento máx.</span><b>${vmax} km/h</b></div><div><span>Humedad</span><b>${rhMin}–${rhMax} %</b></div>
    </div>
    <div class="usos">${usos.map(u => `<div class="uso"><div class="uso-cab">${ico(u.i)}<b>${u.t}</b><span class="chip ${u.c}">${esc(u.tag)}</span></div><p>${esc(u.d)}</p><small>${u.v}</small></div>`).join('')}</div>
    <p class="nota">En esta hackathon están construidos Agricultor (papa y maíz), Ganadero (crías) y Municipio. Estos cinco perfiles son ilustrativos: muestran cómo escala el mismo motor sin reentrenar.</p>`, 'ancha');
}

function hojaInfo() {
  const c = S.malla.calibracion, a = c.aciertos_modelo_sin_sesgo, g = c.aciertos_gfs;
  abrirHoja(`${cabHoja('Cómo funciona Qasa')}
    <ol class="pasos-info">
      <li><b>Lee el pronóstico global de hoy</b> (GFS, de Open-Meteo). Sus celdas miden 27 km: da una sola cifra para el valle, la puna y el nevado.</li>
      <li><b>Nuestro modelo de la competencia</b> lo convierte en un mapa de 3 km de temperatura, humedad y viento. Es la capa azul del mapa.</li>
      <li><b>Compara la mínima de tu sector</b> con el umbral de tu cultivo y su etapa, o con la sensación de frío para las crías.</li>
      <li><b>Regla del semáforo:</b> con el error del modelo (±${num(c.sigma)} °C) se calcula el riesgo de bajar del umbral. <b>Rojo</b>: riesgo muy alto (75 % o más). <b>Ámbar</b>: alto o medio (de 15 a 74 %). <b>Verde</b>: bajo (menos de 15 %). La palabra “helada” sola aparece si la mínima del aire llega a 0 °C; entre 0 °C y el umbral se avisa “riesgo de helada en la hoja”.</li>
      <li><b>Da una orden con hora</b>, un plan para marcar lo hecho y, al municipio, el orden para repartir la ayuda.</li>
    </ol>
    ${a ? `<div class="cifras">
      <div><span>Error de la mínima</span><b>${num(c.rmse_modelo)} °C</b><small>global solo: ${num(c.rmse_gfs)} °C</small></div>
      <div><span>Heladas detectadas</span><b>${a.detecta} %</b><small>global solo: ${g.detecta} %</small></div>
      <div><span>Falsas alarmas</span><b>${a.falsas_alarmas} %</b><small>global solo: ${g.falsas_alarmas} %</small></div>
    </div><p class="nota">Medido con la data oficial en ${c.noches} noches que el modelo no vio (${esc(c.validacion)}), en celdas sobre ${miles(Math.round(c.altura_minima_m))} m.</p>` : ''}
    <div class="grupo">Lo que conviene saber</div>
    <ul class="pasos-info">
      <li>Los umbrales de papa y maíz son de la FAO (Frost Protection, tabla 4.5). El de las crías es provisional.</li>
      <li>El modelo predice el aire a 2 m. La hoja se enfría más, por eso se avisa ${S.malla.margen_hoja} °C antes.</li>
      <li><b>Helada blanca o negra:</b> si la hoja no llega al punto de escarcha del aire (calculado con la humedad del modelo), no se forma hielo y la helada es negra. Según la FAO (Frost Protection, cap. 1), la negra suele dañar más. Es una estimación.</li>
      <li>Se entrenó con datos de febrero a junio de 2024 y solo cubre la Cordillera Blanca. En otros meses puede fallar más.</li>
      <li>Los reportes de los agricultores arman el mapa del municipio y servirán para ajustar el margen de la alerta. El modelo no se reentrena con ellos.</li>
      <li>El SMS es una vista previa: Qasa no envía mensajes por sí sola.</li>
      <li>Cada descarga del pronóstico global se guarda en el equipo. Si falla internet, Qasa usa la última y avisa de qué fecha y hora es.</li>
      <li><b>Rancha de la papa:</b> con la humedad y la temperatura del mismo modelo se calculan las unidades de tizón de SimCast (Fry et al., 1983), el método que usan el CIP y el SENAMHI. ${esc(avisoRancha())}</li>
    </ul>
    <p class="nota">GFS usado: del ${esc(S.datos.gfs_desde)} al ${esc(S.datos.gfs_hasta)} (hora de Perú)${S.datos.gfs_descargado ? `, descargado de Open-Meteo el ${esc(S.datos.gfs_descargado)}${S.datos.gfs_copia ? ' (copia guardada: ahora no hay conexión)' : ''}` : ''}. Modelo: ${esc(S.malla.modelo)}. Equipo ESTADIPROS · Hackathon IA PUCP 2026.</p>`, 'ancha');
}

/* El detalle de un sector para el municipio: por qué está en ese puesto, qué enviar y cómo avisar. */
function hojaAnexo(i) {
  const n = nocheActual(), s = S.malla.sectores[i], e = muniEvaluaciones(n)[i], ep = n.ev['papa|floracion'][i], ec = n.ev['crias|recien_nacidas'][i], rm = ranchaMuni(i);
  const avisos = [...S.campo.acciones, ...S.campo.reportes].filter(x => x.sector === s.nombre).sort((a, b) => (b.registrado || '').localeCompare(a.registrado || ''));
  const linea = (t, x, v) => `<div class="perfil-fila"><span class="chip ${x.c}">${ico(ICO_COLOR[x.c])}${nivelRiesgo(x)} · ${x.p} %</span><b>${t}</b><span>${v}</span></div>`;
  abrirHoja(`${cabHoja(esc(s.nombre), `<span class="hoja-sub">${esc(s.provincia)} · ${miles(s.altura)} m · ${esc(n.nombre)}</span>`)}
    <div class="perfiles-anexo">
      ${linea('Papa en flor', ep, `mínima ${num(ep.tmin)} °C a las ${esc(ep.hmin)}`)}
      ${linea('Crías recién nacidas', ec, `se siente ${num(ec.st)} °C con viento de ${ec.viento} km/h`)}
      ${rm ? `<div class="perfil-fila"><span class="chip ${rm.c}">${ico(ICO_RANCHA[rm.c])}${NIVEL_RANCHA[rm.c]}</span><b>Rancha de la papa</b><span>${esc(rm.orden.toLowerCase())} · ${rm.final} de ${rm.umbral} unidades</span></div>` : ''}
    </div>
    <div class="grafico-anexo">${A.grafico({ e, horas: n.horas, k: e.kmin, fuente: 'qasa', conGlobal: !e.esCrias })}</div>
    <p class="leyenda-g">${e.esCrias ? '<i class="l-principal"></i>Sensación térmica de las crías' : '<i class="l-principal"></i>Qasa · 3 km <i class="l-secundaria"></i>Global · 27 km'}</p>
    <div class="cifras cuatro">
      <div><span>Empieza</span><b>${e.c !== 'verde' ? esc(e.ini) : '–'}</b><small>${e.c !== 'verde' ? 'hasta las ' + esc(e.fin) : 'sin riesgo'}</small></div>
      <div><span>Horas de riesgo</span><b>${e.hr}</b><small>${e.h0} bajo 0 °C</small></div>
      <div><span>Global · 27 km</span><b>${num(e.gfs)} °C</b><small>Qasa: ${num(e.tmin)} °C</small></div>
      <div><span>Helada</span><b>${e.c !== 'verde' && e.tipo ? (e.tipo === 'negra' ? 'Negra' : 'Blanca') : '–'}</b><small>humedad ${e.rhf} %</small></div>
    </div>
    ${e.c !== 'verde' ? `<p class="envio">${ico('caja')}<span><b>Enviar:</b> ${esc(e.envio)} (riesgo por ${e.ambos ? 'las crías y el cultivo' : e.esCrias ? 'las crías' : 'el cultivo'}).</span></p>` : ''}
    ${exposicion() ? `<p class="nota expo-nota"><b>Distrito de ${esc(s.distrito)}:</b> ${miles(s.pob)} habitantes (Censo 2017) y ${alpacasTxt(s.alp)} (Censo Agropecuario 2012). Fuente: INEI; son cifras de todo el distrito.</p>` : ''}
    <div class="grupo">Del campo</div>
    ${avisos.length ? `<ul class="avisos">${avisos.map(x => `<li><span class="av-ico ${x.accion ? 'hecho' : x.hubo_helada === 'sí' ? 'helo' : 'calma'}">${ico(x.accion ? 'check' : x.hubo_helada === 'sí' ? 'copo' : 'ok')}</span><div><span>${esc(textoAviso(x))}</span><small>${esc(horaDeRegistro(x.registrado))}</small></div></li>`).join('')}</ul>` : '<p class="nota">Sin avisos de este sector todavía.</p>'}
    <div class="grupo">SMS para este sector</div>
    <div class="burbuja sms"><p id="textoCanal">${esc(e.sms.es)}</p></div>
    <p class="contador"><b>${e.sms.es.length}</b> de ${S.malla.sms_max || 160} caracteres</p>
    <div class="fila-botones">
      <button type="button" class="boton" data-a="copiar">${ico('copiar')}<span>Copiar SMS</span></button>
      <button type="button" class="boton primario" data-a="ver-chacra" data-k="${i}">${ico('ojo')}<span>Ver como agricultor</span></button>
    </div>
    ${rm && rm.c !== 'verde' ? `<div class="grupo">SMS de rancha para este sector</div>
    <div class="burbuja sms"><p id="textoRancha">${esc(rm.sms)}</p></div>
    <p class="contador"><b>${rm.sms.length}</b> de ${S.malla.sms_max || 160} caracteres</p>
    <div class="fila-botones"><button type="button" class="boton" data-a="copiar-rancha">${ico('copiar')}<span>Copiar SMS de rancha</span></button></div>` : ''}`, 'lado');
}

/* ------------------------------------------------------------------ eventos */
async function enviar(ruta, cuerpo) {
  const n = nocheActual();
  const r = await fetch(ruta, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ modo: S.modo, fecha: S.datos.fecha, noche: n.clave, sector: S.sector, fila: S.punto ? S.punto.fila : null, columna: S.punto ? S.punto.columna : null,
                           perfil: S.perfil, fase: S.fase, ...cuerpo }) });
  const res = await r.json();
  if (!r.ok || !res.ok) throw new Error(res.error || 'error');
  return res;
}
async function copiar(donde = '#textoCanal') {
  const t = $(donde); if (!t) return;
  try { await navigator.clipboard.writeText(plano(t.textContent)); aviso('Copiado. Pégalo en tu mensaje.'); }
  catch (e) { const r = document.createRange(); r.selectNodeContents(t); const s = getSelection(); s.removeAllRanges(); s.addRange(r); aviso('Mantén presionado el texto para copiarlo.'); }
}
function cambiarVista(v) { S.vista = v; detenerVoz(); pararReproduccion(); cerrarHoja(); S.zoom = Q.get('zoom') || ''; S.hora = horaInicial(); pintar(); cargarCampo(); }
function cambiarPestana(p) { S.pestana = p; detenerVoz(); pintar(); $('#panel').scrollTop = 0; }

document.addEventListener('click', async ev => {
  if (ev.target.id === 'modal' || ev.target.closest('[data-cerrar]')) { cerrarHoja(); if (!ev.target.closest('[data-a]')) return; }
  const b = ev.target.closest('button, a.boton, [data-anexo]'); if (!b || b.disabled) return;
  const d = b.dataset;
  if (d.v) cambiarVista(d.v);
  else if (d.p) cambiarPestana(d.p);
  else if (d.f) { S.fuente = d.f === 'gfs' ? 'gfs' : 'qasa'; pintar(); }
  else if (d.canal) { S.canal = d.canal; detenerVoz(); pintar(); }
  else if (d.idioma) { S.idioma = d.idioma; detenerVoz(); pintar(); }
  else if (d.orden) { S.orden = d.orden; pintar(); }
  else if (d.noche !== undefined) { S.noche = +d.noche; detenerVoz(); alCambiarNoche(); }
  else if (d.anexo !== undefined) hojaAnexo(+d.anexo);
  else if (d.sector !== undefined) {
    const enHoja = !!b.closest('#modal'); elegirSector(+d.sector);
    if (enHoja && S.bienvenida) { S.bienvenida = false; hojaPerfil(); } else if (enHoja) cerrarHoja();
  }
  else if (d.perfil) {
    const enHoja = !!b.closest('#modal');
    if (d.perfil === 'rancha') { S.riesgo = 'rancha'; if (S.perfil !== 'papa') { S.perfil = 'papa'; S.fase = 'floracion'; S.faseNoSe = false; } }
    else { S.riesgo = 'helada'; S.perfil = d.perfil; S.faseNoSe = false; S.fase = (perfilActual().fases.find(f => f.clave === 'floracion') || perfilActual().fases[0]).clave; }
    recordar(); detenerVoz(); S.hora = evaluacion().kmin; pintar(); if (enHoja) hojaPerfil(); else $('#panel').scrollTop = 0;
  }
  else if (d.rres) { S.rNoSe = d.rres === 'no_se'; S.rRes = S.rNoSe ? 'S' : d.rres; recordar(); detenerVoz(); pintar(); hojaPerfil(); }
  else if (d.rfum !== undefined) { S.rFum = +d.rfum; S.rFumFecha = S.modo === 'vivo' ? fechaLima() : null; S.rFumAntes = null; recordar(); detenerVoz(); pintar(); hojaPerfil(); }
  else if (d.a === 'fumigue') {             // "Ya fumigué": la cuenta vuelve a empezar hoy; otro toque lo deshace
    if (diasFumigo() === 0) { const a = S.rFumAntes || { rFum: 7, rFumFecha: null }; S.rFum = a.rFum; S.rFumFecha = a.rFumFecha; S.rFumAntes = null; aviso('Desmarcado.'); }
    else { S.rFumAntes = { rFum: S.rFum, rFumFecha: S.rFumFecha }; S.rFum = 0; S.rFumFecha = S.modo === 'vivo' ? fechaLima() : null; aviso('Anotado: fumigaste hoy. La cuenta empieza de nuevo.'); }
    recordar(); detenerVoz(); pintar();
  }
  else if (d.a === 'rancha-reintentar') { delete S.ranchaError[S.modo]; pintar(); }
  else if (d.a === 'copiar-rancha') copiar('#textoRancha');
  else if (d.fase) {
    if (d.fase === 'no_se') { S.faseNoSe = true; S.fase = faseMasSensible(perfilActual()); } else { S.faseNoSe = false; S.fase = d.fase; }
    recordar(); S.hora = evaluacion().kmin; pintar(); hojaPerfil();
  }
  else if (d.hecho) {
    const hecho = !(d.hecho in hechosAqui()); b.disabled = true;
    try { recibirCampo(await enviar('/api/accion', { accion: d.hecho, hecho })); pintar(); aviso(hecho ? 'Listo. El municipio ya lo ve.' : 'Desmarcado.'); }
    catch (e) { aviso('No se pudo guardar. Inténtalo otra vez.'); b.disabled = false; }
  }
  else if (d.a === 'hecho-todo') {          // el botón grande de la Alerta: marca de una vez lo que falta del plan (o lo desmarca todo)
    const plan = evaluacion().plan, hechos = hechosAqui(), faltan = plan.filter(x => !(x.clave in hechos)), marcar = faltan.length > 0;
    b.disabled = true;
    try {
      let r; for (const x of (marcar ? faltan : plan)) r = await enviar('/api/accion', { accion: x.clave, hecho: marcar });
      recibirCampo(r); pintar(); aviso(marcar ? 'Listo. El municipio ya lo ve.' : 'Desmarcado.');
    } catch (e) { aviso('No se pudo guardar. Inténtalo otra vez.'); b.disabled = false; }
  }
  else if (d.a === 'detalle') {
    S.detalle = !S.detalle; pintar();
    if (S.detalle) $('[data-a="detalle"]').scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
  else if (d.rep) {
    const [hubo, dano] = d.rep.split('|'); $$('[data-rep]').forEach(x => { x.disabled = true; });
    try { await enviar('/api/reporte', { hubo, dano }); await cargarCampo(); pintar(); aviso('Gracias. Tu reporte ya aparece en Municipio.'); }
    catch (e) { aviso('No se pudo enviar el reporte. Inténtalo otra vez.'); $$('[data-rep]').forEach(x => { x.disabled = false; }); }
  }
  else if (d.a === 'sector') hojaSector();
  else if (d.a === 'perfil') hojaPerfil();
  else if (d.a === 'ubicacion') usarMiUbicacion();
  else if (d.a === 'elegir-mapa') { cerrarHoja(); S.eligiendoEnMapa = true; S.zoom = 'todo'; S.pestana = 'mapa'; pintar(); aviso('Toca tu chacra en el mapa.', 5000); }
  else if (d.a === 'comparar-mapa') { cerrarHoja(); S.fuente = 'gfs'; S.pestana = 'mapa'; pintar(); }
  else if (d.a === 'porque') hojaPorque();
  else if (d.a === 'escalar') hojaEscalar();
  else if (d.a === 'info') hojaInfo();
  else if (d.a === 'menu') hojaMenu();
  else if (d.a === 'voz') hablar(b);
  else if (d.a === 'copiar') copiar();
  else if (d.a === 'caso') { S.modo = 'caso'; cargarDatos(); }
  else if (d.a === 'datos') { cerrarHoja(); S.modo = S.modo === 'caso' ? 'vivo' : 'caso'; cargarDatos(); }
  else if (d.a === 'hora-' || d.a === 'hora+') { pararReproduccion(); ponerHora(horaK() + (d.a === 'hora+' ? 1 : -1)); }
  else if (d.a === 'play') { S.jugando = !S.jugando; ultimo = 0; pintarBotonPlay(); if (S.jugando) ponerHora(0); }
  else if (d.a === 'zoom') { S.zoom = zoomActual() === 'zona' ? 'todo' : 'zona'; pintarMapa(); }
  else if (d.a === 'verdes') { S.verVerdes = !S.verVerdes; pintar(); }
  else if (d.a === 'pdf') {                 // en computadora se abre para verlo e imprimirlo; en celular se descarga
    const { blob, nombre } = informePDF(), tactil = window.matchMedia('(pointer: coarse)').matches;
    const v = tactil ? null : window.open(URL.createObjectURL(blob), '_blank');
    if (!v) { INFORME.descargar(blob, nombre); aviso('Informe descargado: ' + nombre, 5000); }
  }
  else if (d.a === 'compartir-pdf') {
    const { blob, nombre, texto } = informePDF(), r = await INFORME.compartir(blob, nombre, texto);
    if (r === 'sin-menu') { INFORME.descargar(blob, nombre); aviso('Este equipo no tiene menú para compartir archivos: el informe se descargó.', 6000); }
  }
  else if (d.a === 'csv') descargarCSV();
  else if (d.a === 'constancia') {          // antes de armarla se vuelve a pedir lo que avisó el campo, para que lleve lo último
    b.disabled = true; await cargarCampo();
    const { blob, nombre } = constanciaPDF(); INFORME.descargar(blob, nombre); b.disabled = false;
    aviso('Constancia descargada: ' + nombre, 5000);
  }
  else if (d.a === 'ver-chacra') { S.sector = +d.k; S.punto = null; S.perfil = muniEvaluaciones(nocheActual())[+d.k].esCrias ? 'crias' : 'papa'; S.fase = S.perfil === 'crias' ? 'recien_nacidas' : 'floracion'; S.faseNoSe = false; S.riesgo = 'helada'; S.pestana = 'alerta'; S.hora = evaluacion().kmin; recordar(); cambiarVista('chacra'); }
});
document.addEventListener('change', ev => {
  if (ev.target.id === 'filtroProv') { S.provincia = ev.target.value; S.hora = horaInicial(); pintar(); }
  else if (ev.target.id === 'criterio') { S.criterio = ev.target.value; pintar(); }
  else if (ev.target.id === 'selNoche') { S.noche = +ev.target.value; alCambiarNoche(); }
});
document.addEventListener('input', ev => {
  if (ev.target.id === 'buscaSector') { $('#listaSectores').innerHTML = listaSectores(ev.target.value); return; }
  if (ev.target.id !== 'costo' && ev.target.id !== 'perdida') return;
  S[ev.target.id] = Math.max(0, +ev.target.value || 0); recordar(); conviene();
});
document.addEventListener('keydown', ev => {
  if (ev.key === 'Escape') cerrarHoja();
  if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.matches && ev.target.matches('[data-anexo]')) { ev.preventDefault(); hojaAnexo(+ev.target.dataset.anexo); }
});
window.matchMedia('(min-width: 1000px)').addEventListener('change', () => pintar());
setInterval(() => { const c = $('.cuenta'), e = evaluacion(); if (c && e) c.outerHTML = cuentaRegresiva(e); }, 30000);
setInterval(() => { if (!document.hidden && S.datos) cargarCampo(); }, 10000);
/* "Hoy" y "mañana" cambian con la hora: la rancha en vivo se vuelve a pedir cada 10 minutos, sin borrar lo que se ve. */
setInterval(() => { if (!document.hidden && S.modo === 'vivo' && S.rancha.vivo && (esRancha() || S.vista === 'muni')) cargarRancha(true); }, 600000);
/* Al volver a esta pestaña (por ejemplo, de la del agricultor a la del municipio) los avisos se piden de inmediato, sin esperar el ciclo. */
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.datos) cargarCampo(); });

/* ------------------------------------------------------------------ arranque */
(async function iniciar() {
  const falla = txt => { $('#cargandoTxt').textContent = txt; $('#cargando .aro').style.display = 'none'; };
  try { await A.cargarIconos(); } catch (e) { /* sin íconos la app sigue siendo usable */ }
  $$('[data-ico]').forEach(el => el.insertAdjacentHTML('afterbegin', ico(el.dataset.ico)));
  pintarCabecera(); pintarBotonPlay();
  try { S.malla = await (await fetch('/api/malla')).json(); } catch (e) { return falla('No se pudo conectar con el servidor de Qasa.'); }
  if (!S.malla.api || S.malla.api < 5) return falla('El servidor de Qasa que está abierto es de una versión anterior. Ciérralo con Ctrl+C y vuelve a abrirlo con: python app/servidor.py');
  const quiere = Q.get('sector') || guardado.sector || 'Carpa';
  S.bienvenida = !guardado.sector && !Q.has('sector') && !Q.has('quieto') && S.vista === 'chacra';
  S.sector = Math.max(0, S.malla.sectores.findIndex(s => s.nombre.toLowerCase() === quiere.toLowerCase()));
  if (!S.malla.perfiles[S.perfil]) S.perfil = 'papa';
  if (!perfilActual().fases.some(f => f.clave === S.fase)) S.fase = perfilActual().fases[0].clave;
  MAPA.iniciar($('#mapa'), S.malla, alTocarMapa);
  requestAnimationFrame(avanzar);
  await cargarDatos();
  if (!S.datos) return;
  if (Q.has('fila')) await elegirPunto(+Q.get('fila'), +Q.get('columna'));
  else if (guardado.punto && !Q.has('sector')) await elegirPunto(guardado.punto[0], guardado.punto[1]);
  const m = Q.get('modal'), anexo = Q.get('anexo');
  if (S.bienvenida) hojaSector();
  else if (m === 'info') hojaInfo(); else if (m === 'sector') hojaSector(); else if (m === 'perfil') hojaPerfil(); else if (m === 'escalar') hojaEscalar();
  else if (Q.get('abrir') === 'porque') hojaPorque();
  else if (anexo && S.vista === 'muni') { const i = S.malla.sectores.findIndex(s => s.nombre.toLowerCase() === anexo.toLowerCase()); if (i >= 0) hojaAnexo(i); }
})();
