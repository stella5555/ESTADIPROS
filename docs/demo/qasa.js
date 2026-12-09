/* Qasa · Escudo contra Heladas · pantallas e interacción.
   Los datos vienen de app/servidor.py (/api/malla, /api/datos, /api/estado, /api/punto, /api/reporte, /api/accion, /api/campo, /api/rancha).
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
const sinTildes = t => String(t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const escribiendo = () => !!document.activeElement && ['INPUT', 'SELECT'].includes(document.activeElement.tagName);
/* "9 p. m." no debe partirse entre dos líneas: al leer los datos se une con espacios duros. plano() los quita antes de copiar, enviar o exportar. */
const leerJSON = async r => JSON.parse((await r.text()).replace(/(\d) ([ap])\. m\./g, '$1\u00a0$2.\u00a0m.'));
const plano = t => String(t).replace(/\u00a0/g, ' ');

const ICO_COLOR = { rojo: 'copo', ambar: 'alerta', verde: 'ok' };
const NOMBRE_COLOR = { rojo: 'Rojo', ambar: 'Ámbar', verde: 'Verde' };
const ICO_PERFIL = { papa: 'brote', maiz: 'maiz', crias: 'cria' };
/* Cómo se le dice a cada perfil en la bienvenida y en la cabecera "Mi chacra": corto y con sus palabras. */
const CORTO_PERFIL = { papa: 'Papa', maiz: 'Maíz', crias: 'Alpaca u oveja' };
const SUB_PERFIL = { papa: 'helada y rancha', maiz: 'helada', crias: 'crías: frío y viento' };
const ICO_RANCHA = { rojo: 'gota', ambar: 'alerta', verde: 'ok' };
const NIVEL_RANCHA = { rojo: 'Alto', ambar: 'Medio', verde: 'Sin riesgo' };
/* Pueblos de referencia: su nombre va siempre en el mapa, como en cualquier mapa, aunque estén en verde. */
const PUEBLOS = new Set(['Huaraz', 'Carhuaz', 'Yungay', 'Caraz', 'Recuay', 'Huari', 'Chiquián', 'Aija', 'Chacas', 'San Luis', 'Piscobamba', 'Pomabamba', 'Chavín de Huántar', 'Cátac']);
/* "mapa" sigue siendo una pantalla, pero en el celular ya no tiene pestaña: se abre desde "Ver más". */
const PESTANAS = [['alerta', 'copo', 'Alerta'], ['plan', 'plan', 'Plan'], ['clima', 'sol', 'Semana'], ['mapa', 'mapa', 'Mapa'], ['avisar', 'megafono', 'Avisar']];
/* Desde esta altura la lista de sectores dice "puna" (región Puna de Pulgar Vidal: de 4,000 m hacia arriba): ahí lo común es criar alpacas u ovejas. */
const PUNA_M = 4000;
/* Sector con el que abre la app si nadie eligió todavía: uno de valle donde se siembra papa; para las crías, uno de puna. */
const SECTOR_VALLE = 'Chavín de Huántar', SECTOR_PUNA = 'Carpa';
const PERDIDA = { poco: 'poco', mitad: 'la mitad', casi_todo: 'casi todo' };
/* Cómo se cuenta en el municipio cada práctica que el agricultor marcó como hecha. */
const HECHO = { riego: 'Regó la chacra', cobertura: 'Cubrió los surcos con paja o manta', alistar: 'Tiene lista la paja o la manta',
                revisar: 'Volverá a mirar la alerta a las 6 p. m.', cobertizo: 'Guardó las crías en el cobertizo', cama: 'Les puso cama seca',
                corrientes: 'Tapó las corrientes de aire', acercar: 'Acercó las crías al cobertizo', alistar_cama: 'Tiene lista la cama seca' };

const Q = new URLSearchParams(location.search);
const guardado = (() => { try { return JSON.parse(localStorage.getItem('qasa') || '{}'); } catch (e) { return {}; } })();
/* La vista Municipio pide un código (lo comprueba el servidor). Sin él, la app es solo "Mi chacra": nadie se despacha su propia ayuda. */
const leerLocal = k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
const leerSesion = k => { try { return sessionStorage.getItem(k) || ''; } catch (e) { return ''; } };
try { localStorage.removeItem('qasa_muni'); } catch (e) { /* versiones anteriores lo guardaban para siempre en el equipo */ }
const MUNI = { clave: Q.get('clave') || leerSesion('qasa_muni'), ok: false };
const cabeceras = () => (MUNI.ok ? { 'X-Qasa-Clave': MUNI.clave } : {});
const CAMPO_VACIO = () => ({ reportes: [], acciones: [], ayudas: [], ahora: '' });
const S = {
  malla: null, datos: null, noche: 0, campo: CAMPO_VACIO(), firmaCampo: null, vistos: null,
  modo: Q.get('modo') === 'caso' ? 'caso' : 'vivo', vista: 'chacra',
  clima: {}, dia: 0, ficha: null, ejemplos: false, regla: null,
  pestana: PESTANAS.some(p => p[0] === Q.get('pestana')) ? Q.get('pestana') : ({ reporte: 'plan' }[Q.get('abrir')] || 'alerta'), muniTab: 'despacho', animarPantalla: false, horasEstado: {},
  sector: 0, perfil: Q.get('perfil') || guardado.perfil || 'papa', fase: Q.get('fase') || guardado.fase || 'floracion', faseNoSe: !!guardado.faseNoSe,
  hora: 0, fuente: Q.get('fuente') === 'gfs' ? 'gfs' : 'qasa', idioma: Q.get('idioma') === 'qu' ? 'qu' : 'es',
  canal: ['sms', 'whatsapp', 'voz'].includes(Q.get('canal')) ? Q.get('canal') : 'sms', jugando: false,
  provincia: Q.get('provincia') || '', criterio: Q.get('criterio') || 'peor', orden: 'riesgo', verVerdes: Q.has('verdes'), zoom: Q.get('zoom') || '',
  punto: null, bienvenida: false, costo: guardado.costo ?? 150, perdida: guardado.perdida ?? 1000,
  detalle: ['detalle', 'porque'].includes(Q.get('abrir')),            // Alerta: lo que hay detrás de "Ver más"
  actualizando: false,                              // el servidor está calculando un pronóstico más nuevo que el que se ve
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
const evaluacion = () => evItem(S.perfil, S.fase);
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

/* ------------------------------------------------------------------ lo que siembras o crías (selección múltiple) */
/* Cada cosa que marca el agricultor (app/datos/umbrales_chacra.json) tiene su umbral y su fuente. Papa, maíz y crías traen la
   alerta completa del servidor; las demás se evalúan aquí con la MISMA serie del modelo (temperatura, o sensación térmica para
   los animales) y la misma regla de app/heladas.py: probabilidad de bajar del umbral con el error medido del modelo. */
const ITEMS = () => (S.malla && S.malla.items) || {};
const BASE_TIPO = { cultivo: ['papa', 'floracion'], ganado: ['crias', 'recien_nacidas'] };
const CULTIVOS = ['papa', 'maiz', 'habas', 'cebada', 'quinua', 'oca'], ANIMALES = ['alpaca', 'oveja', 'vaca', 'cuy'];
function erf(x) {                                   // Abramowitz y Stegun 7.1.26: error menor a 1.5e-7
  const s = Math.sign(x), a = Math.abs(x), t = 1 / (1 + 0.3275911 * a);
  return s * (1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-a * a));
}
const phi = x => 0.5 * (1 + erf(x / Math.SQRT2));
const colorProb = p => (p >= 0.75 ? 'rojo' : p >= 0.15 ? 'ambar' : 'verde');
const horaNum = t => { const m = /^(\d+)\s*([ap])/.exec(plano(t || '')); if (!m) return 0; const h = +m[1] % 12; return m[2] === 'p' ? h + 12 : h; };
const hora12 = h => { h = ((h % 24) + 24) % 24; return `${h % 12 || 12}\u00a0${h < 12 ? 'a' : 'p'}.\u00a0m.`; };
const enNoche = h => (h < 12 ? h + 24 : h);      // 6 p. m. = 18 … 7 a. m. = 31: para ordenar horas de una misma noche
/* Las mismas prácticas de PLAN en app/heladas.py (las claves deben coincidir: el servidor valida "Ya lo hice" con ellas). */
const PLAN_TIPO = {
  cultivo: { rojo: [['riego', 'gota', 'Riega la chacra', 'por la tarde'], ['cobertura', 'manta', 'Cubre los surcos con paja o manta', 'limite']],
             ambar: [['alistar', 'manta', 'Ten lista la paja o la manta', 'limite'], ['revisar', 'reloj', 'Vuelve a mirar la alerta', 'a las 6\u00a0p.\u00a0m.']] },
  ganado: { rojo: [['cobertizo', 'cobertizo', 'Guarda las crías en el cobertizo', 'limite'], ['cama', 'paja', 'Ponles cama seca', 'limite'], ['corrientes', 'viento', 'Tapa las corrientes de aire', 'limite']],
            ambar: [['acercar', 'cobertizo', 'Acerca las crías al cobertizo', 'limite'], ['alistar_cama', 'paja', 'Ten lista la cama seca', 'limite']] },
};
const mayus = t => t.charAt(0).toUpperCase() + t.slice(1);
function titularItem(it, c, tmin, lim) {
  const hoja = it.tipo === 'cultivo' && c !== 'verde' && Math.round(tmin * 10) / 10 > 0;
  if (it.tipo === 'cultivo') return c === 'rojo' ? [hoja ? 'Riesgo de helada en la hoja' : 'Helada en tu chacra', `Protege ${it.tu} antes de las ${lim}`]
    : c === 'ambar' ? [hoja ? 'Riesgo de helada en la hoja' : 'Puede haber helada en tu chacra', `Ten lista la paja o la manta antes de las ${lim}`]
    : ['Sin helada en tu chacra', `${mayus(it.tu)}: sin riesgo esta noche`];
  return c === 'rojo' ? ['Frío peligroso para tus crías', `Guarda ${it.tu} antes de las ${lim}`]
    : c === 'ambar' ? ['El frío puede afectar a tus crías', `Acerca ${it.tu} al refugio antes de las ${lim}`]
    : ['Sin frío peligroso para tus crías', 'Pueden pasar la noche donde están'];
}
/* La evaluación de un cultivo o animal a partir de la evaluación base (misma serie, otro umbral). */
function derivar(b, id, fase, horas) {
  const it = ITEMS()[id], f = it.fases[fase] || Object.values(it.fases)[0], cultivo = it.tipo === 'cultivo';
  const margen = cultivo ? (S.malla.margen_hoja ?? 2) : 0, sg = b.sg || b.sigma || 0.9, umbral = f.critico + margen;
  const pr = v => phi((umbral - v) / sg), p = pr(b.v), c = colorProb(p), pf = phi((f.fuerte + margen - b.v) / sg);
  const corte = umbral + (c === 'ambar' ? sg : 0), bajo = b.serie.map((x, k) => (x <= corte ? k : -1)).filter(k => k >= 0);
  const ki = bajo.length ? bajo[0] : b.kmin, kf = bajo.length ? bajo[bajo.length - 1] : b.kmin;
  const hLim = Math.min(Math.max(enNoche(horaNum(horas[ki])) - 2, 17), 21), lim = hora12(hLim);
  const [titulo, orden] = titularItem(it, c, b.tmin, lim);
  const plan = (PLAN_TIPO[it.tipo][c] || []).map(([clave, icono, texto, h]) => ({ clave, icono, texto, hora: h === 'limite' ? `antes de las ${lim}` : h }));
  return Object.assign({}, b, {
    id, c, p: Math.min(99, Math.round(100 * p)), pf: Math.min(99, Math.round(100 * pf)), nivel: nivelPorPct(Math.round(100 * p)), umbral, critico: f.critico, margen,
    lim, lim_iso: (b.lim_iso || '').slice(0, 11) + String(hLim).padStart(2, '0') + ':00:00', ini: horas[ki], fin: horas[kf], hr: c === 'verde' ? 0 : Math.max(bajo.length, 1),
    cs: b.serie.map(x => colorProb(pr(x))[0]).join(''), titulo, orden, plan, pasos: [], msg: null, sms: null, voz: '',
    tend: (b.tend || []).map(t => Object.assign({}, t, { c: colorProb(pr(t.v)), p: Math.min(99, Math.round(100 * pr(t.v))) })), derivada: true,
  });
}
function evServidor(n, k, sector, conPunto) {
  const t = conPunto && S.punto ? S.punto.ev[n.clave] : null;
  return t ? t[k] : (n.ev[k] ? n.ev[k][sector] : undefined);
}
/* La evaluación de un cultivo o animal en una noche y un sector. Sin la tabla de cosas (servidor viejo) usa el perfil tal cual. */
function evItem(id, fase, n = nocheActual(), sector = S.sector, conPunto = true) {
  if (!n) return null;
  const it = ITEMS()[id];
  if (!it) return evServidor(n, `${id}|${fase}`, sector, conPunto) || null;
  const directa = it.base && evServidor(n, `${it.base}|${fase}`, sector, conPunto);
  if (directa) return Object.assign({ id }, directa);       // papa, maíz, alpacas y ovejas: los mismos umbrales del servidor
  const [bp, bf] = BASE_TIPO[it.tipo], b = evServidor(n, `${bp}|${bf}`, sector, conPunto);
  return b ? derivar(b, id, fase, n.horas) : null;
}
/* Todos los sectores, para el mapa: en cada uno, lo más urgente de lo que marcó el agricultor (papa, maíz, crías...).
   Así los puntos no cambian de sentido cuando la alerta grande pasa de un cultivo a un animal al mover la chacra. */
const masUrgente = (a, b) => (!a ? b : !b ? a : (RANGO[b.c] - RANGO[a.c] || a.p - b.p) < 0 ? b : a);
const evsTodos = n => {
  const its = S.items && S.items.length > 1 && !esRancha() ? S.items : null;
  if (!its) return n.ev[claveEv()] || S.malla.sectores.map((_, k) => evItem(S.perfil, S.fase, n, k, false));
  return S.malla.sectores.map((_, k) => its.map(x => evItem(x.id, x.fase, n, k, false)).reduce(masUrgente, null) || { c: 'verde', p: 0 });
};
const RANGO = { rojo: 0, ambar: 1, verde: 2 };
/* Lo que marcó el agricultor, de lo más urgente a lo menos: color, riesgo y, a igual riesgo, la hora límite más temprana. */
function listaCosas(n = nocheActual()) {
  return (S.items || []).map(x => ({ id: x.id, fase: x.fase, it: ITEMS()[x.id], e: evItem(x.id, x.fase, n) })).filter(x => x.it && x.e)
    .sort((a, b) => RANGO[a.e.c] - RANGO[b.e.c] || b.e.p - a.e.p || enNoche(horaNum(a.e.lim)) - enNoche(horaNum(b.e.lim)));
}
/* La alerta grande y el detalle ("Ver más", Plan) siguen a lo más urgente de la lista. */
function fijarPrincipal() {
  if (!S.datos || !S.malla || !S.items || !S.items.length || esRancha()) return;
  const l = listaCosas(); if (l.length) { S.perfil = l[0].id; S.fase = l[0].fase; S.faseNoSe = false; }
}
const nombreLinea = x => x.it.linea || x.it.nombre;
const accionLinea = x => (x.e.c === 'verde' ? 'sin riesgo esta noche' : `${x.it['accion_' + x.e.c]} antes de las ${x.e.lim}`);
const juntar = l => (l.length <= 1 ? (l[0] || '') : `${l.slice(0, -1).join(', ')} y ${l[l.length - 1]}`);
const conPunto = t => (/\.$/.test(plano(t)) ? t : t + '.');      // "antes de las 9 p. m." ya termina en punto
/* "Protege tu papa y tus crías de alpaca antes de las 8 p. m.": lo más urgente de todo, con la hora más temprana. */
function ordenGeneral(l) {
  if (l.length === 1) return l[0].e.orden;
  const rojos = l.filter(x => x.e.c === 'rojo'), urg = rojos.length ? rojos : l.filter(x => x.e.c === 'ambar');
  if (!urg.length) return 'Esta noche no hace falta proteger nada';
  const h = urg.reduce((m, x) => (enNoche(horaNum(x.e.lim)) < enNoche(horaNum(m.e.lim)) ? x : m)).e.lim;
  const nombres = urg.map(x => x.it.tu), txt = nombres.length > 3 ? `${nombres.slice(0, 2).join(', ')} y ${nombres.length - 2} cosas más` : juntar(nombres);
  return rojos.length ? `Protege ${txt} antes de las ${h}` : `Prepárate: ${txt}, antes de las ${h}`;
}
const ACCION_QU = () => (S.malla.mensajes_qu || {});
/* La misma lista en quechua: plantillas fijas del borrador (app/datos/mensajes.json), pendientes de revisión. */
function lineaQu(x) {
  const q = ACCION_QU(), t = x.it.tipo;
  if (x.e.c === 'verde') return `${nombreLinea(x)}: ${t === 'cultivo' ? 'manam qasamunqatsu' : 'manam mantsakuypaqtsu'}.`;
  return conPunto(`${nombreLinea(x)}: ${x.e.lim} hórakama, ${q[`accion_${t}_${x.e.c}`] || x.it['accion_' + x.e.c]}`);
}
function listaCosasHtml(l, qu = false) {
  if (l.length < 2) return '';
  const hora = x => (x.e.c === 'verde' ? `<i class="luz ${x.e.c}" aria-label="${NOMBRE_COLOR[x.e.c]}"></i>` : `<time>${esc(x.e.lim)}</time>`);
  const corta = x => (x.e.c === 'verde' ? 'sin riesgo esta noche' : x.it['accion_' + x.e.c]);
  return `<ul class="cosas" aria-label="Lo que proteges, de lo más urgente a lo menos">${l.map(x => `<li class="${x.e.c}${qu ? ' qu' : ''}">${ico(x.it.icono || 'brote')}<span>${qu ? esc(lineaQu(x)) : `<b>${esc(nombreLinea(x))}:</b> ${esc(corta(x))}<span class="solo-lector">${x.e.c === 'verde' ? '.' : esc(' antes de las ' + conPunto(x.e.lim))}</span>`}</span>${qu ? '' : hora(x)}</li>`).join('')}</ul>`;
}
/* Textos para Escuchar y Avisar con TODO lo que tiene, no solo lo más urgente. */
/* "9 p. m." -> "9 de la noche", y si la hora cerraba la frase, la frase sigue cerrada con su punto. */
const vozHoras = t => plano(t).replace(/(\d+) ([ap])\. m\./g, (m, h, ap, i, todo) =>
  `${h} de la ${ap === 'a' ? 'mañana' : +h >= 7 && +h !== 12 ? 'noche' : 'tarde'}${/^(\s+[A-ZÁÉÍÓÚÑ]|\s*$)/.test(todo.slice(i + m.length)) ? '.' : ''}`);
function textoCosas(e, n, canal, idioma) {
  const l = listaCosas(n), s = lugar(), cuando = cuandoCorto(n);
  if (l.length < 2 && !(e && e.derivada)) return null;
  const orden = ordenGeneral(l);
  if (idioma === 'qu') {
    const lineas = l.map(lineaQu);
    return canal === 'voz' ? `${s.nombre}. ${lineas.join(' ')}` : `QASA · ${s.nombre}:\n${lineas.map(t => '• ' + t).join('\n')}`;
  }
  const lineas = l.map(x => conPunto(`${nombreLinea(x)}: ${accionLinea(x)}`));
  if (canal === 'voz') return vozHoras(`${s.nombre}. ${mayus(cuando)}: ${conPunto(orden)} ${lineas.join(' ')}`);
  if (canal === 'sms') {
    const gsm = t => plano(t).replace(/ñ/g, '\u0001').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\u0001/g, 'ñ').replace(/[−–]/g, '-').replace(/°/g, '').replace(/·/g, '-');
    const max = S.malla.sms_max || 160, cab = `QASA ${s.nombre}: ${conPunto(orden)}`;
    let txt = cab; for (const t of lineas) { const nx = `${txt} ${t}`; if (gsm(nx).length > max) break; txt = nx; }
    return gsm(txt).slice(0, max);
  }
  return `QASA · ${s.nombre}: ${quePasa(e)} ${cuando}.\n${conPunto(orden)}\n${lineas.map(t => '• ' + t).join('\n')}`;
}
/* "¿Qué siembras o crías?": selección múltiple con íconos grandes; debajo de cada cosa marcada, su etapa o la edad de las crías. */
function selectorCosas(items, prefijo = '') {
  const marcado = id => items.find(x => x.id === id), I = ITEMS();
  const azulejo = id => { const it = I[id], on = !!marcado(id); return `<button type="button" data-cosa="${id}" class="${on ? 'on' : ''}" aria-pressed="${on}">${ico(it.icono || 'brote', 'grande')}<span>${esc(it.nombre)}</span>${on ? `<i class="marca">${ico('check')}</i>` : ''}</button>`; };
  const fases = items.map(x => { const it = I[x.id]; if (!it) return ''; return `<div class="cosa-fase"><span>${ico(it.icono || 'brote')}<b>${esc(it.nombre)}</b></span>
      <div class="opciones">${Object.entries(it.fases).map(([k, f]) => `<button type="button" data-cfase="${x.id}|${k}" class="${k === x.fase ? 'on' : ''}" aria-pressed="${k === x.fase}"><span>${esc(mayus(f.nombre.replace(/^Crías /, '')))}</span></button>`).join('')}</div>
      <small>${it.guia_orientativa ? 'Guía orientativa' : /^FAO/.test(it.fuente) ? 'Umbral: FAO, tabla 4.5' : 'Umbral: ' + esc(it.fuente.split(',')[0])}</small></div>`; }).join('');
  return `<div class="grupo">Cultivos</div><div class="azulejos cosas-az">${CULTIVOS.filter(k => I[k]).map(azulejo).join('')}</div>
    <div class="grupo">Animales</div><div class="azulejos cosas-az">${ANIMALES.filter(k => I[k]).map(azulejo).join('')}</div>
    ${items.length ? `<div class="grupo">${items.some(x => I[x.id] && I[x.id].tipo === 'cultivo') ? '¿En qué etapa está? ' : ''}${items.some(x => I[x.id] && I[x.id].tipo === 'ganado') ? '¿Hay crías? ¿De qué edad?' : ''}</div>${fases}` : '<p class="nota">Toca todo lo que tienes: puede ser más de uno.</p>'}`;
}
const faseInicial = id => { const it = ITEMS()[id]; return it.tipo === 'cultivo' ? 'floracion' : 'recien_nacidas'; };
function alternarCosa(lista, id) {
  const i = lista.findIndex(x => x.id === id);
  if (i >= 0) lista.splice(i, 1); else lista.push({ id, fase: faseInicial(id) });
  lista.sort((a, b) => [...CULTIVOS, ...ANIMALES].indexOf(a.id) - [...CULTIVOS, ...ANIMALES].indexOf(b.id));
}
function itemsIniciales() {
  const txt = Q.get('items'); let l = null;
  if (txt) l = txt.split(',').map(t => t.split(':')).map(([id, fase]) => ({ id, fase: fase || '' }));
  else if (Array.isArray(guardado.items) && guardado.items.length) l = guardado.items;
  else if (S.modo === 'caso' && !guardado.sector && !Q.has('perfil')) l = [{ id: 'papa', fase: 'floracion' }, { id: 'maiz', fase: 'floracion' }, { id: 'alpaca', fase: 'recien_nacidas' }];
  else l = [{ id: S.perfil === 'crias' ? 'alpaca' : S.perfil, fase: S.fase }];
  const I = ITEMS();
  return l.filter(x => I[x.id]).map(x => ({ id: x.id, fase: I[x.id].fases[x.fase] ? x.fase : faseInicial(x.id) }));
}

function recordar() {
  try {
    localStorage.setItem('qasa', JSON.stringify({ sector: S.malla.sectores[S.sector].nombre, perfil: S.perfil, fase: S.fase, faseNoSe: S.faseNoSe, items: S.items,
                                                   costo: S.costo, perdida: S.perdida, punto: S.punto ? [S.punto.fila, S.punto.columna] : null,
                                                   riesgo: S.riesgo, rRes: S.rRes, rNoSe: S.rNoSe, rFum: S.rFum, rFumFecha: S.rFumFecha }));
  } catch (e) { /* sin almacenamiento */ }
}
function aviso(txt, ms = 3600) { const a = $('#aviso'); a.textContent = txt; a.classList.remove('oculto'); clearTimeout(aviso.t); aviso.t = setTimeout(() => a.classList.add('oculto'), ms); }
function horaDeRegistro(t) {                       // "2026-12-06 18:42:10" -> "6:42 p. m."
  const m = /(\d\d):(\d\d)/.exec((t || '').slice(11)); if (!m) return '';
  return `${+m[1] % 12 || 12}:${m[2]}\u00a0${+m[1] < 12 ? 'a.\u00a0m.' : 'p.\u00a0m.'}`;
}

/* ------------------------------------------------------------------ pantalla de espera */
/* Mientras el servidor prepara el pronóstico (la primera vez tarda entre 1 y 3 minutos) no hay pantalla en blanco:
   se ve el relieve pasar de las celdas de 27 km del pronóstico global a las de 3 km del modelo, y en qué paso va el servidor
   (/api/estado). Después casi no se ve: el servidor guarda el último pronóstico y lo entrega al instante. */
const ETAPAS = [['modelo', 'Cargar el modelo de la competencia'], ['gfs', 'Bajar el pronóstico global (GFS)'], ['calculo', 'Afinarlo a cuadros de 3 km'], ['alerta', 'Armar la alerta de cada sector']];
const espera = { reloj: null, desde: 0, etapa: '' };
function dibujarEspera() {
  const a = $('#esperaGrueso'), b = $('#esperaFino'); if (!a || !b || !S.malla || a.dataset.listo) return;
  MAPA.mini(a, S.malla, { px: 8, bloque: 9 }); MAPA.mini(b, S.malla, { px: 8 }); a.dataset.listo = '1';
  $('#cargando .espera-mapa').classList.remove('oculto');
}
function pintarEspera() {
  const c = $('#cargando'); if (c.classList.contains('oculto') || c.classList.contains('error')) return;
  dibujarEspera();
  const i = ETAPAS.findIndex(x => x[0] === espera.etapa), lleva = Math.round((Date.now() - espera.desde) / 1000);
  $('#cargandoTxt').innerHTML = S.modo === 'caso' ? 'Trayendo la noche real de helada…'
    : S.vista === 'chacra' && S.malla && !S.bienvenida ? `Preparando el pronóstico de <b>${esc(lugar().nombre)}</b>…` : 'Preparando el pronóstico de esta noche…';
  $('#cargandoPasos').innerHTML = ETAPAS.map(([, t], j) =>
    `<li class="${i < 0 ? '' : j < i ? 'hecho' : j === i ? 'ahora' : ''}">${i >= 0 && j < i ? ico('check') : i >= 0 && j === i ? '<i class="aro chico"></i>' : '<i class="pend"></i>'}<span>${t}</span></li>`).join('');
  $('#cargandoNota').textContent = lleva >= 6 ? `Lleva ${lleva} s. La primera vez tarda entre 1 y 3 minutos; después abre al instante, porque el último pronóstico queda guardado.` : '';
}
function iniciarEspera() {
  const c = $('#cargando'); c.classList.remove('oculto', 'error'); $('#cargandoOtraVez').classList.add('oculto');
  espera.desde = Date.now(); espera.etapa = ''; pintarEspera();
  clearInterval(espera.reloj);
  espera.reloj = setInterval(async () => {
    try { const e = await (await fetch('/api/estado')).json(); if (e.etapa && e.etapa !== 'listo') espera.etapa = e.etapa; } catch (x) { /* un servidor anterior no tiene esta ruta: se sigue sin pasos */ }
    pintarEspera();
  }, 1500);
}
function terminarEspera() { clearInterval(espera.reloj); const c = $('#cargando'); c.classList.add('oculto'); c.classList.remove('error'); }
function fallaEspera(txt) {
  clearInterval(espera.reloj); const c = $('#cargando'); c.classList.remove('oculto'); c.classList.add('error');
  $('#cargandoTxt').textContent = txt; $('#cargandoPasos').innerHTML = ''; $('#cargandoNota').textContent = '';
  $('#cargandoOtraVez').classList.toggle('oculto', !S.malla);
}

async function cargarDatos() {
  detenerVoz(); S.jugando = false;
  /* Con el servidor ya listo la respuesta llega enseguida y la pantalla de espera ni se ve; al abrir la app sí se muestra desde el inicio. */
  const t = setTimeout(iniciarEspera, S.datos ? 350 : 0);
  pintarCabecera();
  try {
    const r = await fetch('/api/datos?modo=' + S.modo), d = await leerJSON(r);
    if (!r.ok || d.error) throw new Error(d.error || 'sin respuesta');
    if (!d.noches.length) throw new Error('el pronóstico no trae una noche completa');
    /* El punto elegido se vuelve a pedir antes de cambiar de datos: sus noches deben ser las del modo nuevo. */
    const punto = S.punto ? await pedirPunto(S.punto.fila, S.punto.columna).catch(() => null) : null;
    S.datos = d; S.punto = punto; S.noche = Math.max(0, d.noches.findIndex(n => n.relativa === 0));
    S.vistos = null; S.firmaCampo = null; S.campo = CAMPO_VACIO(); S.actualizando = false; S.clima = {}; S.dia = 0;
    clearTimeout(t); terminarEspera(); alCambiarNoche(); vigilar();
  } catch (e) {
    clearTimeout(t); fallaEspera('No se pudo leer el pronóstico (' + e.message + '). Revisa la conexión a internet.');
  }
}

/* El servidor entrega al instante el último pronóstico que tiene y calcula el siguiente en segundo plano. Aquí se le pregunta
   cada 30 s (cada 4 s mientras calcula) si ya hay uno más nuevo que el que se ve, y se cambia sin tapar la pantalla. */
let relojEstado = null, refrescando = false;
async function vigilar() {
  clearTimeout(relojEstado); let pronto = false;
  if (!document.hidden && S.datos) {
    try {
      const e = await (await fetch('/api/estado')).json(), act = (e.actualizando || []).includes(S.modo), sello = e.sellos && e.sellos[S.modo];
      pronto = act || !!pidiendoRancha[S.modo];
      if (act !== S.actualizando) { S.actualizando = act; pintarCabecera(); }
      const av = $('#ranchaAvance'); if (av) av.textContent = e.rancha ? `Va en ${e.rancha}.` : '';
      if (sello && S.datos.sello && sello !== S.datos.sello) await refrescarDatos();
    } catch (x) { /* sin servidor o sin esta ruta: se vuelve a preguntar después */ }
  }
  relojEstado = setTimeout(vigilar, pronto ? 4000 : 30000);
}
async function refrescarDatos() {
  if (refrescando || hojaAbierta() || bAbierta() || escribiendo()) return;      // no se cambia nada debajo de quien está eligiendo o escribiendo
  refrescando = true;
  try {
    const modo = S.modo, r = await fetch('/api/datos?modo=' + modo), d = await leerJSON(r);
    if (!r.ok || d.error || !d.noches.length || modo !== S.modo) return;
    const antes = nocheActual(), clave = antes && antes.clave, eraHoy = antes && antes.relativa === 0;
    const punto = S.punto ? await pedirPunto(S.punto.fila, S.punto.columna).catch(() => null) : null;
    S.datos = d; if (S.punto) S.punto = punto; S.actualizando = false; S.clima = {};
    const k = eraHoy ? -1 : d.noches.findIndex(n => n.clave === clave);       // quien miraba "esta noche" sigue en "esta noche", aunque cambie el día
    S.noche = k >= 0 ? k : Math.max(0, d.noches.findIndex(n => n.relativa === 0));
    S.hora = limita(S.hora, 0, nocheActual().horas.length - 1);
    pintar(); cargarCampo();
  } catch (e) { /* se queda con lo que ya se veía */ }
  refrescando = false;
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
  if (escribiendo() && !esRancha()) return;           // quien está escribiendo sus cuentas en el Plan no pierde el cursor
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
  try { recibirCampo(await (await fetch('/api/campo?noche=' + encodeURIComponent(n.clave), { headers: cabeceras() })).json()); } catch (e) { /* se reintenta en el próximo ciclo */ }
}
function recibirCampo(c) {
  if (!c || !Array.isArray(c.acciones)) return;
  c.ayudas = c.ayudas || [];
  const todos = [...c.acciones, ...c.reportes], ids = todos.map(idAviso), firma = ids.join('§') + '¶' + c.ayudas.map(a => a.registrado + a.sector).join('§') + '¶' + JSON.stringify(c.estados || {}) + (c.alertas || []).length;
  const recien = S.vistos ? todos.filter(x => !S.vistos.has(idAviso(x))) : [];
  const mio = () => (S.datos ? JSON.stringify([hechosAqui(), ayudaAqui() || 0]) : ''), antes = mio(), teniaAyuda = !!(S.datos && ayudaAqui()), primera = S.firmaCampo === null;
  S.vistos = new Set(ids); S.campo = c;
  if (firma === S.firmaCampo) return;
  S.firmaCampo = firma;
  /* En "Mi chacra" solo se vuelve a dibujar si cambió lo de esta chacra (la manta de la viñeta, lo pendiente del plan, la ayuda que viene). */
  if (!escribiendo() && !hojaAbierta() && (S.vista === 'muni' || S.pestana === 'plan' || mio() !== antes)) pintar();
  if (recien.length && S.vista === 'muni') { const x = recien[recien.length - 1]; aviso(`Nuevo aviso del campo · ${x.anexo || x.sector}: ${textoAviso(x)}`, 6000); }
  if (S.vista === 'chacra' && !primera && !teniaAyuda && ayudaAqui()) aviso(`El municipio envió ayuda a ${lugar().nombre}.`, 7000);
}
/* La ayuda que el municipio marcó como enviada al anexo de esta chacra (la respuesta que cierra el círculo). */
const ayudaAqui = () => { const loc = lugar().nombre; return (S.campo.ayudas || []).find(a => a.sector === loc) || null; };
const esNuevo = x => { const a = Date.parse((S.campo.ahora || '').replace(' ', 'T')), t = Date.parse((x.registrado || '').replace(' ', 'T')); return a && t && a - t < 150000; };
const familiasTxt = k => `${k} ${k === 1 ? 'familia' : 'familias'}`, criasTxt = k => `${k} ${k === 1 ? 'cría' : 'crías'}`;
/* Lo que dice un reporte de daño, en corto: "3 familias · se perdió la mitad" o "2 familias · 4 crías perdidas". */
/* "papa:mitad;alpaca:3" -> [{id, it, cuanto}]: lo que se dañó, del reporte nuevo (varias cosas a la vez). */
const danosDe = r => String(r.danos || '').split(';').filter(Boolean).map(t => t.split(':')).map(([id, cuanto]) => ({ id, it: ITEMS()[id], cuanto })).filter(x => x.it);
const femenino = it => /^crías/i.test(it.linea || '');
const danoTxt = x => (x.it.tipo === 'cultivo' ? `${x.it.nombre.toLowerCase()}: ${PERDIDA[x.cuanto] || x.cuanto}` : `${x.cuanto} ${(x.it.linea || x.it.nombre).toLowerCase()} ${femenino(x.it) ? 'perdida' : 'perdido'}${+x.cuanto === 1 ? '' : 's'}`);
function detalleDano(r) {
  const f = +r.familias || 0, c = +r.crias_perdidas || 0, l = danosDe(r);
  if (l.length) return [f ? familiasTxt(f) : '', ...l.map(danoTxt)].filter(Boolean).join(' · ');
  return [f ? familiasTxt(f) : '', PERDIDA[r.perdida] ? `se perdió ${PERDIDA[r.perdida]}` : '', c ? `${criasTxt(c)} ${c === 1 ? 'perdida' : 'perdidas'}` : ''].filter(Boolean).join(' · ');
}
const textoAviso = x => x.accion ? (HECHO[x.accion] || 'Hecho: ' + x.texto)
  : x.hubo_helada === 'sí' ? (x.dano !== 'ninguno' ? 'Heló y hubo daño' + (detalleDano(x) ? ': ' + detalleDano(x) : '') : 'Heló, sin daño') : 'No heló';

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
           larga: `${n.horas[k]} · viento ${e.vientos[k]} km/h`, valor: serie[k] };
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
function elegirSector(k, vista = null) { S.sector = k; S.punto = null; fijarVista(vista); recordar(); detenerVoz(); if (nocheActual()) S.hora = S.jugando ? S.hora : evaluacion().kmin; pintar(); }
/* Si se eligió tocando el mapa, el mapa se queda quieto (no se recentra) para que el pin quede donde cayó el dedo. */
function fijarVista(vista) { S.vistaMapa = vista ? { fila: vista.fila, columna: vista.columna, lugar: lugar().nombre } : null; }
async function pedirPunto(fila, columna) {
  const r = await fetch(`/api/punto?modo=${S.modo}&fila=${fila}&columna=${columna}`), p = await leerJSON(r);
  if (!r.ok || p.error) throw new Error(p.error || 'sin respuesta');
  return p;
}
async function elegirPunto(fila, columna, vista = null) {
  { const c = sectorCercano(fila, columna); if (c.k >= 0) { elegirSector(c.k, vista); return true; } }   // demo publicada
  try { S.punto = await pedirPunto(fila, columna); } catch (e) { aviso('No se pudo leer ese punto. Inténtalo otra vez.'); return false; }
  fijarVista(vista); recordar(); detenerVoz(); S.hora = S.jugando ? S.hora : evaluacion().kmin; pintar();
  return true;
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
    if (hojaAbierta()) cerrarHoja();
    aviso(`Ubicación lista: ${lugar().nombre} (${miles(lugar().altura)} m).`);
  }, err => decir(err && err.code === 1 ? 'Activa el permiso de ubicación en tu navegador para usar este botón.' : 'No se pudo obtener tu ubicación. Elige tu sector de la lista.'),
  { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 });
}

/* ------------------------------------------------------------------ cabecera, barra del lugar y pestañas */
function pintarCabecera() {
  const app = $('#app'), visible = pestanaVisible(); app.dataset.vista = S.vista; app.dataset.pestana = visible; app.dataset.modo = S.modo; app.dataset.muniTab = S.muniTab || 'despacho';
  document.documentElement.dataset.tema = S.vista === 'muni' ? 'claro' : 'oscuro';
  $$('#vista button').forEach(b => { const on = b.dataset.v === S.vista; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
  $('#vista').classList.toggle('oculto', !MUNI.ok); const bm = $('#btnMuni'); if (bm) bm.classList.toggle('oculto', MUNI.ok);
  if (S.malla) $('#btnDatos').innerHTML = S.modo === 'caso'
    ? `${ico('calendario')}<span class="larga">Noche real · ${fechaCaso()}</span><span class="corta">${fechaCaso().replace(/ \d{4}$/, '')}</span>`
    : `${ico('senal')}<span class="larga">Pronóstico del 8 dic</span><span class="corta">8 dic</span>`;
  /* Si falló la red, el servidor usa la última descarga guardada del GFS: se dice siempre, en las dos vistas. */
  /* Y si el servidor mostró el último pronóstico guardado mientras calcula el de ahora, también se dice. */
  const copia = !!(S.datos && S.datos.gfs_copia), act = !copia && !!(S.datos && S.actualizando && S.datos.gfs_descargado);
  $('#copia').classList.toggle('oculto', !copia && !act); $('#copia').classList.toggle('suave', act);
  if (copia) $('#copia').innerHTML = `${ico('alerta')}<span><b>Sin conexión con Open-Meteo.</b> Pronóstico descargado el ${esc(S.datos.gfs_descargado)}</span>`;   // la hora ya termina en punto
  else if (act) $('#copia').innerHTML = `<i class="aro chico"></i><span>Pronóstico guardado, descargado el ${esc(S.datos.gfs_descargado)} Qasa está calculando el de ahora y lo cambiará sola.</span>`;
  if (!S.malla || !S.datos) return;
  const rr = esRancha(), s = lugar(), p = perfilActual(), f = faseActual(), e = evaluacion(), pendientes = rr ? 0 : e.plan.filter(x => !(x.clave in hechosAqui())).length;
  /* La cabecera de la tarjeta "Mi chacra": dónde es, qué se protege y, en un rincón, el botón para cambiarlo. */
  const varias = !rr && S.items && S.items.length > 1;
  const que = rr ? 'Papa · rancha' : varias ? juntar(S.items.map(x => (ITEMS()[x.id] || {}).nombre || x.id)) : (CORTO_PERFIL[S.perfil] || p.nombre), etapa = rr || varias ? '' : S.faseNoSe ? 'etapa más sensible' : sinParentesis(f.nombre).toLowerCase();
  $('#lugar').innerHTML = `
    <div class="mc-donde">${ico('pin')}<span><small>Mi chacra</small><b>${esc(s.nombre)}</b><small>${miles(s.altura)} m · ${esc(que)}${etapa ? `<span class="larga"> · ${esc(etapa)}</span>` : ''}</small></span></div>
    <button type="button" class="pildora" data-a="cambiar-chacra" aria-label="Cambiar mi chacra"><span class="larga">Cambiar mi chacra</span><span class="corta">Cambiar</span></button>`;
  $('#nav').innerHTML = PESTANAS.filter(x => x[0] !== 'mapa').map(([clave, icono, nombre]) =>
    `<button type="button" data-p="${clave}" class="${clave === visible ? 'on' : ''}" ${clave === visible ? 'aria-current="page"' : ''}>${ico(rr && clave === 'alerta' ? 'gota' : icono)}<span>${nombre}</span>${clave === 'plan' && pendientes ? `<em aria-label="${pendientes} por hacer">${pendientes}</em>` : ''}</button>`).join('');
}

/* ------------------------------------------------------------------ vista Mi chacra */
function cuentaRegresiva(e) {
  const n = nocheActual(); if (S.modo !== 'vivo' || n.relativa !== 0 || e.c === 'verde') return '';
  const min = Math.round((Date.parse(e.lim_iso + 'Z') - (Date.now() - 5 * 3600e3)) / 60000);
  if (min <= 0) return `<span class="cuenta">${ico('reloj')} Hazlo ahora</span>`;
  return `<span class="cuenta">${ico('reloj')} Te quedan ${min >= 60 ? Math.floor(min / 60) + ' h ' : ''}${min % 60} min</span>`;
}

/* "¿Por qué en mi chacra?" en una frase. El pronóstico global da una cifra para un cuadro de 27 km; Qasa, para la zona de 3 km.
   La causa ("por la altura") solo se dice si el relieve la respalda: se compara la altura de la chacra con la altura media de
   los 27 km de alrededor (9 × 9 cuadros del relieve oficial). Si no coincide, se dice solo lo que el modelo ve. */
function alturaAlrededor(s) {
  const M = S.malla; let suma = 0, k = 0;
  for (let i = Math.max(0, s.fila - 4); i <= Math.min(M.filas - 1, s.fila + 4); i++)
    for (let j = Math.max(0, s.columna - 4); j <= Math.min(M.columnas - 1, s.columna + 4); j++) { suma += M.dem[i * M.columnas + j]; k++; }
  return suma / k;
}
function explicarChacra(e, s) {
  const dif = e.tmin - e.gfs, alto = s.altura - alturaAlrededor(s);
  const fin = Math.abs(dif) < 0.5 ? 'esta noche los dos dicen casi lo mismo.'
    : dif < 0 ? (alto > 100 ? 'aquí hace más frío por la altura.' : 'aquí hace más frío que en el promedio del cuadro.')
      : (alto < -100 ? 'aquí hace menos frío, porque tu chacra está más abajo que el promedio del cuadro.' : 'aquí hace menos frío que en el promedio del cuadro.');
  return `El pronóstico global ve todo tu valle como un solo cuadro de 27 km. Qasa mira tu zona de 3 km: ${fin}`;
}
/* Dónde el pronóstico es menos seguro: el tercio de relieve más quebrado de la zona (lo marca el servidor con el relieve oficial). */
function avisoRelieve(s) {
  return s.quebrado ? `<p class="tipo negra">${ico('alerta')}<span><b>Aquí el pronóstico es menos seguro.</b> Tu zona tiene subidas y bajadas fuertes: en 3 km caben varias alturas. Si tu chacra está en una hondonada, puede helar más.</span></p>` : '';
}

/* Con escarcha o sin ella, dicho simple (la palabra técnica queda para el municipio). */
function tipoHelada(e) {
  if (esGanado() || e.c === 'verde' || !e.tipo) return '';
  return e.tipo === 'negra'
    ? `<p class="tipo negra">${ico('viento')}<span>${e.rhf < 60 ? 'El aire está seco: no verás escarcha' : 'No verás escarcha'}, pero la helada igual quema tus plantas.</span></p>`
    : `<p class="tipo blanca">${ico('copo')}<span>Verás escarcha blanca sobre las hojas.</span></p>`;
}

/* Las fichas de la tarjeta: las PRÓXIMAS 3 noches (día, color y mínima), nunca la anterior. Tocar una la abre;
   desde otra noche, la primera ficha vuelve a esta noche. */
function tiraNoches(e, n) {
  const sig = (e.tend || []).filter(t => t.k > n.clave).slice(0, 3), hoy = S.datos.noches.findIndex(x => x.relativa === 0);
  const volver = n.relativa > 0 && hoy >= 0 ? `<button type="button" class="volver" data-noche="${hoy}">${ico('izq')}<span>Esta noche</span></button>` : '';
  if (!sig.length && !volver) return '';
  return `<div class="proximas" role="group" aria-label="Próximas noches"><span class="proximas-t">Próximas noches</span>${volver}${sig.map(t => {
    const k = S.datos.noches.findIndex(x => x.clave === t.k), cuerpo = `<span>${esc(t.n)}</span><b class="${t.c}">${ico(ICO_COLOR[t.c])}${num(t.v)} °C</b>`;
    return k >= 0 ? `<button type="button" data-noche="${k}" aria-label="${esc(t.n)}: ${NOMBRE_COLOR[t.c].toLowerCase()}, ${num(t.v)} °C">${cuerpo}</button>` : `<div aria-label="${esc(t.n)}: ${NOMBRE_COLOR[t.c].toLowerCase()}, ${num(t.v)} °C">${cuerpo}</div>`;
  }).join('')}</div>`;
}

/* La papa tiene dos riesgos sobre el mismo modelo: la helada (época seca) y la rancha (época de lluvias). Se cambia aquí,
   y cada uno lleva el color de su semáforo en cuanto se conoce. */
function selectorRiesgo() {
  if (S.perfil !== 'papa') return '';
  const e = evaluacion(), r = ranchaEv(), rr = esRancha(), luz = c => (c ? `<em class="luz" title="${NOMBRE_COLOR[c]}"><i class="punto ${c}"></i></em>` : '');
  return `<div class="segmento riesgos" role="group" aria-label="Qué riesgo quieres ver">
    <button type="button" data-riesgo="helada" class="${rr ? '' : 'on'}" aria-pressed="${!rr}">${ico('copo')}<span>Helada</span>${luz(e && e.c)}</button>
    <button type="button" data-riesgo="rancha" class="${rr ? 'on' : ''}" aria-pressed="${rr}">${ico('gota')}<span>Rancha</span>${luz(r && r.c)}</button>
  </div>`;
}

/* La respuesta de la primera pantalla: qué pasa y cuándo ("HELADA esta noche"), qué hacer y antes de qué hora. */
const quePasa = e => e.titulo.replace(/ (en tu chacra|para tus crías)$/, '');
const cuandoCorto = n => (n.relativa === null || n.relativa === undefined ? 'el ' + n.corta : n.nombre.toLowerCase());

/* Lo que hay detrás de "Ver más", sin repetir la mínima ni la hora de la tarjeta: el nivel de riesgo en palabras, con o sin
   escarcha, la noche hora por hora, UNA tarjeta "¿Por qué en mi chacra?" (3 km frente a 27 km) y lo que se protege. */
function detalleAlerta(e, n) {
  const p = perfilActual(), f = faseActual(), ganado = esGanado(), k = horaK(), l = lecturaHora(e, n, k), s = lugar();
  const nota = ganado
    ? `Para las crías cuenta el frío con el viento. Avisamos desde ${num(e.umbral, 0)} °C.`
    : `Tu ${p.nombre.toLowerCase()} (${sinParentesis(f.nombre).toLowerCase()}) se daña desde ${num(e.critico, 0)} °C. Avisamos desde ${num(e.umbral, 0)} °C porque la hoja se enfría más que el aire.`;
  return `<div id="detalle" class="detalle">
    <p class="detalle-riesgo"><span class="chip ${e.c}">${ico(ICO_COLOR[e.c])}Riesgo ${nivelRiesgo(e).toLowerCase()}</span></p>
    ${tipoHelada(e)}
    <div class="bloque">
      <div class="bloque-cab"><h2>Hora por hora</h2><span id="lectura">${esc(l.larga)}</span></div>
      <div id="grafico" tabindex="0" role="slider" aria-label="Hora de la noche. Usa las flechas izquierda y derecha." aria-valuemin="0" aria-valuemax="${n.horas.length - 1}" aria-valuenow="${k}">${A.grafico({ e, horas: n.horas, k, fuente: S.fuente, conGlobal: !ganado })}</div>
      <div class="controles-hora">
        <button type="button" class="boton" data-a="hora-" aria-label="Hora anterior">${ico('izq')}<span>Antes</span></button>
        <button type="button" class="boton" data-a="play" data-txt="1"></button>
        <button type="button" class="boton" data-a="hora+" aria-label="Hora siguiente"><span>Después</span>${ico('der')}</button>
      </div>
      ${ganado ? '' : `<p class="leyenda-g"><i class="l-principal"></i>${S.fuente === 'gfs' ? 'Global · 27 km' : 'Qasa · 3 km'} <i class="l-secundaria"></i>${S.fuente === 'gfs' ? 'Qasa · 3 km' : 'Global · 27 km'}</p>`}
      <p class="nota">${esc(nota)}</p>
    </div>
    <div class="bloque porque" id="porque">
      <div class="bloque-cab"><h2>¿Por qué en mi chacra?</h2></div>
      <div class="comparar">
        <div><b>${num(e.gfs)} °C</b><span>Pronóstico global · un cuadro de 27 km</span></div>
        <div class="nuestro"><b>${num(e.tmin)} °C</b><span>Qasa · tu zona de 3 km</span></div>
      </div>
      <p>${esc(explicarChacra(e, s))}</p>
      ${avisoRelieve(s)}
      <button type="button" class="boton" data-a="comparar-mapa">${ico('mapa')}<span>Verlo en el mapa</span></button>
    </div>
    <div class="bloque">
      <div class="bloque-cab"><h2>Lo que proteges</h2><span>${esc(p.nombre)} · ${esc(S.faseNoSe ? 'etapa más sensible' : sinParentesis(f.nombre).toLowerCase())}</span></div>
      <button type="button" class="boton" data-a="perfil">${ico('plan')}<span>${ganado ? 'Cambiar la edad' : 'Cambiar la etapa'}</span></button>
    </div>
  </div>`;
}

/* Español o quechua, a la vista y con nieve: cambia el texto de la tarjeta, lo que se escucha y lo que se avisa. */
const selectorIdioma = () => `<div class="nieve" role="group" aria-label="Idioma del aviso"><i class="nieve-copos" aria-hidden="true"></i>
    <span class="nieve-t">${ico('idioma')}</span>
    <button type="button" data-idioma="es" class="${S.idioma === 'es' ? 'on' : ''}" aria-pressed="${S.idioma === 'es'}">Español</button>
    <button type="button" data-idioma="qu" class="${S.idioma === 'qu' ? 'on' : ''}" aria-pressed="${S.idioma === 'qu'}">Quechua</button>
  </div>`;
/* La plantilla fija en quechua, sin el símbolo ni el encabezado "QASA · sector:" (la tarjeta ya dice dónde es). */
const enQuechua = e => ((e.msg && e.msg.qu) || '').replace(/[\u{1F300}-\u{1FAFF}]/gu, '').replace(/^\s*QASA · [^:]+:\s*/, '').trim().replace(/^./, c => c.toUpperCase());

function pantallaAlerta(e, n) {
  const p = perfilActual(), ganado = esGanado(), hechos = hechosAqui(), riesgo = e.c !== 'verde';
  const faltan = e.plan.filter(x => !(x.clave in hechos)).length, total = e.plan.length, listo = total > 0 && !faltan;
  const todoVerde = S.modo === 'vivo' && evsTodos(n).every(x => x.c === 'verde'), cosas = listaCosas(n), qu = S.idioma === 'qu';
  /* Las horas ya terminan en punto ("6 a. m."), así que la frase no lleva otro al final. */
  /* La mínima, su hora y "Riesgo desde las…" se dicen aquí y en ningún otro lugar de la pantalla. */
  const dato = (ganado ? `Se siente ${num(e.st)} °C a las ${e.hmin}, con viento de ${e.viento} km/h.` : `Mínima ${num(e.tmin)} °C a las ${e.hmin}`)
    + (riesgo ? ` Riesgo desde las ${e.ini}` : '');
  const ayuda = ayudaAqui();
  const hecho = !total ? `${ico('ok')}<span>Nada por hacer</span>`
    : listo ? `${ico('check')}<span>Hecho</span><small>${esc(Object.values(hechos).sort().pop() || '')}</small>`
    : `${ico('check')}<span>Ya lo hice</span>${faltan < total ? `<small>${faltan === 1 ? 'falta 1' : 'faltan ' + faltan} de ${total}</small>` : ''}`;
  return `<section class="pantalla alerta">
    ${ayuda ? `<button type="button" class="sugerencia llego" data-p="plan">${ico('caja')}<span><b>El municipio envió ayuda a ${esc(lugar().nombre)}</b>${ayuda.ayuda ? ': ' + esc(ayuda.ayuda) : ''} · ${esc(horaDeRegistro(ayuda.registrado))}</span>${ico('der')}</button>` : ''}
    ${selectorRiesgo()}
    <div class="respuesta ${e.c}">
      <div class="resp-txt">
        <p class="resp-que">${ico(ICO_COLOR[e.c])}<span><b>${esc(quePasa(e))}</b> ${esc(cuandoCorto(n))}</span></p>
        ${(o => `<h1 class="${o.length > 48 ? 'largo' : ''}">${esc(o)}</h1>`)(cosas.length > 1 ? ordenGeneral(cosas) : e.orden)}
        ${S.idioma === 'qu' && cosas.length < 2 && enQuechua(e) ? `<p class="resp-qu" lang="qu">${esc(enQuechua(e))}</p>${S.malla.quechua_revisado ? '' : '<small class="resp-borrador">Quechua ancashino · borrador por revisar</small>'}` : `<p class="resp-dato">${esc(dato)}</p>`}
        ${cuentaRegresiva(e)}
      </div>
      ${A.vineta({ perfil: S.perfil, tipo: p.tipo, color: e.c, assets: S.malla.assets || [], cubierto: 'cobertura' in hechos || 'cobertizo' in hechos, listo })}
    </div>
    ${listaCosasHtml(cosas, qu)}
    ${qu && cosas.length > 1 && !S.malla.quechua_revisado ? '<small class="resp-borrador fuera">Quechua ancashino · borrador por revisar</small>' : ''}
    ${selectorIdioma()}
    ${tiraNoches(e, n)}
    <div class="tres" role="group" aria-label="Qué quieres hacer">
      <button type="button" class="grande ${listo ? 'listo' : 'primario'}" data-a="hecho-todo" ${total ? `aria-pressed="${listo}"` : 'disabled'}>${hecho}</button>
      <button type="button" class="grande" data-a="voz">${ico('altavoz')}<span>Escuchar</span></button>
      <button type="button" class="grande" data-p="avisar">${ico('megafono')}<span>Avisar</span></button>
    </div>
    <button type="button" class="boton ver-detalle" data-a="detalle" aria-expanded="${S.detalle}" aria-controls="detalle">${ico('abajo')}<span>${S.detalle ? 'Ver menos' : 'Ver más'}</span></button>
    ${S.detalle ? detalleAlerta(e, n) : ''}
    ${S.modo === 'vivo' ? `<p class="nota-limite">${ico('info')}<span>Modelo entrenado con datos de febrero a junio de 2024: en esta época del año tómalo con margen.</span></p>` : ''}
    ${S.modo === 'vivo' && !riesgo && S.perfil === 'papa' ? `<button type="button" class="sugerencia" data-riesgo="rancha">${ico('gota')}<span>En época de lluvias casi no hiela, pero la humedad trae la rancha. Mira el riesgo de tu papa.</span>${ico('der')}</button>` : ''}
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
  const ayuda = ayudaAqui();
  const estadoRep = (ult
    ? `<p class="rep-ok">${ico('ok')}<span>Enviado al municipio desde <b>${esc(loc)}</b>: ${esc(textoAviso(ult).toLowerCase())}.</span></p>`
    : '<p class="nota">Tu respuesta le llega al municipio. El modelo no se reentrena con ella.</p>')
    + (ayuda ? `<p class="rep-ok llego">${ico('caja')}<span><b>El municipio envió ayuda a ${esc(loc)}</b>${ayuda.ayuda ? ': ' + esc(ayuda.ayuda) : ''} · ${esc(horaDeRegistro(ayuda.registrado))}</span></p>`
      : ult && ult.dano !== 'ninguno' ? `<p class="nota">${ico('reloj', 'chico')} Cuando el municipio despache la ayuda, lo verás aquí.</p>` : '');
  return `<section class="pantalla plan">
    <div class="plan-cab ${e.c}">${ico(ICO_COLOR[e.c])}<div><b>${esc(e.titulo)}</b><span>${esc(e.orden)}</span></div></div>
    ${total ? `<div class="bloque-cab"><h2>Tu plan para ${esc((/^noche/i.test(n.nombre) ? 'la ' : '') + n.nombre.toLowerCase())}</h2><span>${listos} de ${total} hechos</span></div>
      <ol class="pasos">${pasos}</ol>
`
      : `<div class="vacio">${ico('ok')}<p><b>Hoy no hace falta proteger.</b> Vuelve a mirar mañana a las 6 p. m.</p></div>`}
    <div class="bloque">
      <div class="bloque-cab"><h2>A la mañana siguiente: ¿hubo helada?</h2></div>
      <div class="reporte">
        <button type="button" class="boton" data-a="rep-dano">${ico('copo')}<span>Sí, y hubo daño</span>${ico('der', 'chico')}</button>
        <button type="button" class="boton" data-rep="sí|ninguno">${ico('viento')}<span>Sí, sin daño</span></button>
        <button type="button" class="boton" data-rep="no|ninguno">${ico('ok')}<span>No heló</span></button>
      </div>
      ${estadoRep}
    </div>
    ${registrosAqui().length ? `<div class="bloque constancia">
      <div class="bloque-cab"><h2>Tu constancia de helada</h2><span>PDF · no es un certificado oficial</span></div>
      <p class="nota">Lo que predijo el modelo y lo que avisaste, con su hora. Sirve de respaldo para pedir ayuda o reclamar al Seguro Agrícola Catastrófico.</p>
      <button type="button" class="boton primario" data-a="constancia">${ico('descargar')}<span>Descargar constancia</span></button>
    </div>` : ''}
  </section>`;
}

/* ------------------------------------------------------------------ reporte de daño (sin cuenta y sin DNI) */
/* "Sí, y hubo daño" abre esta hoja: anexo o caserío (de la lista), familias afectadas y qué se perdió. El teléfono es opcional
   y solo se guarda si se marca "acepto que el municipio me contacte". Casi todo son botones. */
const REP = { anexo: '', familias: 1, danos: {}, tel: '', acepta: false };
function anexosCerca() {
  const s = lugar(), ss = S.malla.sectores;
  return ss.map(x => ({ nombre: x.nombre, d: Math.hypot(x.fila - s.fila, x.columna - s.columna) + (x.provincia === s.provincia ? 0 : 1000) })).sort((a, b) => a.d - b.d).slice(0, 6).map(x => x.nombre);
}
/* Lo que se puede reportar como dañado: lo que el agricultor marcó en "¿Qué siembras o crías?". */
const cosasReporte = () => ((S.items && S.items.length ? S.items.map(x => x.id) : [S.perfil === 'crias' ? 'alpaca' : S.perfil]).filter(id => ITEMS()[id]));
function abrirReporte() {
  const cerca = anexosCerca();
  Object.assign(REP, { anexo: cerca.includes(lugar().nombre) ? lugar().nombre : cerca[0], familias: 1, danos: {}, tel: '', acepta: false });
  const l = cosasReporte(); if (l.length === 1) REP.danos[l[0]] = ITEMS()[l[0]].tipo === 'cultivo' ? '' : 1;
  hojaReporte();
}
function hojaReporte() {
  const paso = (campo, v, min) => `<div class="pasito" role="group">
      <button type="button" class="redondo" data-rmas="${campo}|-1" aria-label="Menos" ${v <= min ? 'disabled' : ''}>${ico('menos')}</button><b aria-live="polite">${v}</b>
      <button type="button" class="redondo" data-rmas="${campo}|1" aria-label="Más">${ico('mas')}</button>
      ${[5, 10, 20].map(k => `<button type="button" class="boton chico" data-rmas="${campo}|=${k}">${k}</button>`).join('')}</div>`;
  const I = ITEMS(), l = cosasReporte();
  const cuanto = id => { const it = I[id], v = REP.danos[id];
    return it.tipo === 'cultivo'
      ? `<div class="cosa-fase"><span>${ico(it.icono)}<b>${esc(it.nombre)}: ¿cuánto se perdió?</b></span>
         <div class="opciones tres-op">${Object.entries(PERDIDA).map(([k, tx]) => `<button type="button" data-rcuanto="${id}|${k}" class="${k === v ? 'on' : ''}" aria-pressed="${k === v}"><span>${mayus(tx)}</span></button>`).join('')}</div></div>`
      : `<div class="cosa-fase"><span>${ico(it.icono)}<b>${esc(it.linea || it.nombre)}: ¿cuántos se perdieron?</b></span>${paso('d:' + id, v, 0)}</div>`; };
  abrirHoja(`${cabHoja('¿Qué daño hubo?')}
    <div class="grupo">¿Qué se dañó? Puede ser más de uno</div>
    <div class="azulejos cosas-az">${l.map(id => { const on = id in REP.danos; return `<button type="button" data-rdano="${id}" class="${on ? 'on' : ''}" aria-pressed="${on}">${ico(I[id].icono || 'brote', 'grande')}<span>${esc(I[id].nombre)}</span>${on ? `<i class="marca">${ico('check')}</i>` : ''}</button>`; }).join('')}</div>
    ${Object.keys(REP.danos).filter(id => l.includes(id)).map(cuanto).join('')}
    <div class="grupo">¿En qué anexo o caserío?</div>
    <div class="opciones">${anexosCerca().map(a => `<button type="button" data-ranexo="${esc(a)}" class="${a === REP.anexo ? 'on' : ''}"><span>${esc(a)}</span></button>`).join('')}</div>
    <div class="grupo">¿Cuántas familias afectadas?</div>
    ${paso('familias', REP.familias, 1)}
    <div class="grupo">Teléfono (opcional)</div>
    <label class="buscador">${ico('telefono')}<input type="tel" id="rTel" inputmode="numeric" maxlength="12" autocomplete="off" placeholder="Tu celular, si quieres" value="${esc(REP.tel)}"></label>
    <label class="casilla"><input type="checkbox" id="rAcepta" ${REP.acepta ? 'checked' : ''}><span>Acepto que el municipio me contacte</span></label>
    <p class="nota">Sin DNI ni cuenta. Tu número solo lo ve el municipio.</p>
    <p id="rError" class="nota error oculto" role="alert"></p>
    <div class="fila-botones"><button type="button" class="boton primario" data-a="rep-enviar">${ico('enviar')}<span>Enviar al municipio</span></button></div>`);
}
function leerReporte() { const t = $('#rTel'), a = $('#rAcepta'); if (t) REP.tel = t.value.replace(/\D/g, ''); if (a) REP.acepta = a.checked; }
async function enviarReporte(b) {
  leerReporte();
  const I = ITEMS(), decir = t => { const e = $('#rError'); e.textContent = t; e.classList.remove('oculto'); };
  const danos = Object.entries(REP.danos).filter(([id]) => I[id]).map(([id, cuanto]) => ({ id, cuanto }));
  if (!danos.length) return decir('Toca qué se dañó: puede ser más de uno.');
  const falta = danos.find(x => I[x.id].tipo === 'cultivo' && !x.cuanto);
  if (falta) return decir(`Toca cuánto se perdió de ${I[falta.id].nombre.toLowerCase()}: poco, la mitad o casi todo.`);
  if (REP.tel && REP.tel.length < 6) return decir('Revisa el teléfono o déjalo vacío.');
  if (REP.tel && !REP.acepta) return decir('Marca la casilla para que el municipio pueda llamarte, o borra el número.');
  const grave = danos.some(x => (I[x.id].tipo === 'cultivo' ? x.cuanto !== 'poco' : +x.cuanto > 0));
  b.disabled = true;
  try {
    await enviar('/api/reporte', { hubo: 'sí', dano: grave ? 'fuerte' : 'leve', anexo: REP.anexo, familias: REP.familias, danos,
      telefono: REP.acepta ? REP.tel : '', acepta: REP.acepta && !!REP.tel });
    cerrarHoja(); await cargarCampo(); pintar(); aviso('Enviado. El municipio ya lo ve.');
  } catch (e) { b.disabled = false; decir('No se pudo enviar. Inténtalo otra vez.'); }
}

/* ------------------------------------------------------------------ esta semana en tu chacra (no solo heladas) */
/* Las mismas 4 variables del modelo para lo de todos los días. Lo arma /api/tiempo para la zona de 3 km de la chacra:
   cinco fichas (chuño, fumigar, quemar, hielo en la carretera, pastear) con su respuesta y su hora, la más relevante
   primero y abierta, y debajo el clima del día. Los umbrales y sus fuentes están en app/datos/usos_umbrales.json;
   la ficha sin fuente citable dice "Guía orientativa". */
const claveClima = () => { const s = lugar(); return [S.modo, s.fila, s.columna, S.perfil].join('|'); };
async function cargarClima() {
  const k = claveClima(), s = lugar(); if (S.clima[k]) return;
  S.clima[k] = { cargando: true };
  try {
    const r = await fetch(`/api/tiempo?modo=${S.modo}${S.datos.fecha ? '&fecha=' + S.datos.fecha : ''}&fila=${s.fila}&columna=${s.columna}&perfil=${S.perfil}`), d = await leerJSON(r);
    if (!r.ok || d.error) throw new Error(d.error || 'sin respuesta');
    S.clima[k] = d;
  } catch (e) { S.clima[k] = { error: true }; }
  if (S.vista === 'chacra' && S.pestana === 'clima' && claveClima() === k && !hojaAbierta()) pintar();
}
const aireTxt = d => (d.rhmin < 40 ? ['Seco', `más seco a las ${d.hseco}`] : d.rhmin >= 70 ? ['Húmedo', 'todo el día'] : ['Normal', 'ni seco ni húmedo']);
function fichaSemana(f, abierta) {
  if (!abierta) return `<button type="button" class="sem-f ${f.c}" data-ficha="${f.id}" aria-expanded="false">${ico(f.icono)}<span>${esc(f.pregunta)}</span><b>${esc(f.respuesta)}</b>${ico('abajo', 'chico')}</button>`;
  return `<article class="sem-f abierta ${f.c}">
    <p class="sem-q">${ico(f.icono)}<span>${esc(f.pregunta)}</span></p>
    <b class="sem-r">${esc(f.respuesta)}</b>
    <p class="sem-h">${ico('reloj')}<span>${esc(f.hora)}</span></p>
    <p class="sem-d">${esc(f.detalle)}</p>
    <small class="sem-g">${f.guia ? 'Guía orientativa' : esc(f.fuente)}</small>
  </article>`;
}
/* Lo que marcó el agricultor, en la noche del día elegido: de lo más urgente a lo menos (misma regla que la alerta). */
function semanaCosas(d) {
  const n = nocheActual(); if (!n || !S.items || S.items.length < 2) return '';
  const l = S.items.map(x => { const it = ITEMS()[x.id], e = it && evItem(x.id, x.fase, n), tt = e && (e.tend || []).find(y => y.k === d.k); return it && tt ? { it, t: tt } : null; })
    .filter(Boolean).sort((a, b) => RANGO[a.t.c] - RANGO[b.t.c] || b.t.p - a.t.p);
  if (!l.length) return '';
  const txt = x => (x.t.c === 'rojo' ? (x.it.tipo === 'cultivo' ? 'helada: protégela esa tarde' : 'frío peligroso: al refugio esa tarde')
    : x.t.c === 'ambar' ? 'puede helar: ten lista la protección' : 'sin riesgo esa noche');
  return `<ul class="cosas" aria-label="Tus cultivos y animales esa noche">${l.map(x => `<li class="${x.t.c}">${ico(x.it.icono || 'brote')}<span><b>${esc(x.it.linea || x.it.nombre)}:</b> ${txt(x)}.</span><i class="luz ${x.t.c}" aria-label="${NOMBRE_COLOR[x.t.c]}"></i></li>`).join('')}</ul>`;
}
function pantallaClima(e) {
  const c = S.clima[claveClima()], s = lugar();
  if (!c || c.cargando) return `<section class="pantalla clima"><div class="vacio"><i class="aro chico"></i><p>Leyendo la semana de <b>${esc(s.nombre)}</b>…</p></div></section>`;
  if (c.error || !c.dias.length) return `<section class="pantalla clima"><div class="vacio">${ico('alerta')}<p>No se pudo leer el clima.</p></div><button type="button" class="boton" data-a="clima-otra">Intentar otra vez</button></section>`;
  const i = limita(S.dia, 0, c.dias.length - 1), d = c.dias[i], noche = (e.tend || []).find(t => t.k === d.k), frio = noche ? noche.v : d.tmin, aire = aireTxt(d);
  const fs = d.fichas || [], abierta = fs.find(f => f.id === S.ficha) || fs[0];
  const ficha = (icono, t, v, det, clase = '') => `<div class="clima-f ${clase}">${ico(icono)}<span>${t}</span><b>${v}</b><small>${det}</small></div>`;
  return `<section class="pantalla clima">
    <div class="bloque-cab"><h2>Esta semana en tu chacra</h2><span>${esc(s.nombre)}</span></div>
    <div class="segmento dias" role="group" aria-label="Qué día">${c.dias.map((x, k) => `<button type="button" data-dia="${k}" class="${k === i ? 'on' : ''}" aria-pressed="${k === i}">${esc(x.n)}</button>`).join('')}</div>
    ${semanaCosas(d)}
    <div class="sem">${fs.map(f => fichaSemana(f, f === abierta)).join('')}</div>
    <div class="bloque-cab"><h2>El clima del día</h2><span>tu zona de 3 km</span></div>
    <div class="clima-fichas">
      ${ficha('sol', 'De día', `${num(d.tmax, 0)} °C`, `lo más caliente, a las ${esc(d.hmax)}`)}
      ${frio === undefined ? '' : ficha(noche && noche.c !== 'verde' ? 'copo' : 'luna', 'De noche', `${num(frio, 0)} °C`, noche && noche.c !== 'verde' ? 'riesgo de helada' : `lo más frío${d.hmin ? ', a las ' + esc(d.hmin) : ''}`, noche ? noche.c : '')}
      ${ficha('viento', 'Viento', `${d.viento} km/h`, `más fuerte a las ${esc(d.hviento)}, viene del ${esc(d.de)}`)}
      ${ficha('gota', 'Aire', aire[0], esc(aire[1]))}
    </div>
    <p class="nota-limite">${ico('info')}<span>Todo sale del mismo pronóstico de Qasa. El viento es lo que más le cuesta al modelo: úsalo como guía.${s.quebrado ? ' Y tu zona tiene subidas y bajadas fuertes: ahí falla más.' : ''}</span></p>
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

/* Lo que hay detrás de "Ver más": lo acumulado, la humedad de 72 horas, el día por día y de dónde sale la regla. */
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
    ${selectorRiesgo()}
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
    <button type="button" class="boton ver-detalle" data-a="detalle" aria-expanded="${S.detalle}" aria-controls="detalle">${ico('abajo')}<span>${S.detalle ? 'Ver menos' : 'Ver más'}</span></button>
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
  const sel = pestana === 'alerta' ? selectorRiesgo() : '';
  if (error) return `<section class="pantalla alerta rancha">${sel}<div class="vacio">${ico('alerta')}<p><b>No se pudo calcular la rancha.</b> ${esc(error)}</p></div>
    <button type="button" class="boton primario" data-a="rancha-reintentar">${ico('senal')}<span>Intentar otra vez</span></button></section>`;
  if (!d || !c) return `<section class="pantalla alerta rancha">${sel}<div class="espera" role="status"><div class="aro"></div><p><b>Calculando la rancha de tu chacra…</b></p>
    <p class="nota">Qasa pasa el modelo por los últimos 7 días y los próximos 3, de hora en hora. La primera vez tarda entre dos y tres minutos; después queda guardado.</p>
    <p id="ranchaAvance" class="nota"></p></div></section>`;
  const e = c.ev[claveRancha()];
  return pestana === 'plan' ? ranchaPlan(e) : pestana === 'avisar' ? pantallaAvisar({ sms: { es: e.sms }, msg: { es: e.msg }, voz: e.voz }, true) : ranchaAlerta(e, d, c);
}

/* soloEs: el aviso solo existe en español (la rancha todavía no tiene plantillas en quechua). */
function pantallaAvisar(e, soloEs = false) {
  const idioma = soloEs ? 'es' : S.idioma;
  const n = nocheActual(), propio = canal => (soloEs ? null : textoCosas(e, n, canal, idioma));
  const borrador = idioma === 'qu' && !S.malla.quechua_revisado, sms = propio('sms') || e.sms[idioma], msg = propio('whatsapp') || e.msg[idioma], voz = propio('voz'), max = S.malla.sms_max || 160;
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
    <div class="burbuja voz"><p id="textoCanal">${esc(voz || (idioma === 'qu' ? msg.replace(/[\u{1F300}-\u{1FAFF}]/gu, '').trim() : e.voz))}</p></div>
    <div class="fila-botones">
      <button type="button" class="boton primario" data-a="voz">${ico('altavoz')}<span>Escuchar</span></button>
      <button type="button" class="boton" data-a="copiar">${ico('copiar')}<span>Copiar</span></button>
    </div>
    <p class="nota">Para leerlo por altavoz, por la radio comunal o en una asamblea.</p>`;
  return `<section class="pantalla avisar">
    <div class="bloque-cab"><h2>Avisa a quien no tiene esta app</h2></div>
    <div class="fila-opciones">
      <div class="segmento" role="tablist" aria-label="Canal">${canales.map(([c, i, t]) => `<button type="button" data-canal="${c}" class="${c === S.canal ? 'on' : ''}" role="tab" aria-selected="${c === S.canal}">${ico(i)}<span>${t}</span></button>`).join('')}</div>
      ${soloEs ? '' : selectorIdioma()}
    </div>
    ${cuerpo}
    ${soloEs ? `<p class="nota-limite">${ico('info')}<span>El aviso de rancha solo está en español: su traducción al quechua espera la revisión de un hablante.</span></p>` : ''}
    ${borrador ? `<p class="nota-limite">${ico('info')}<span>Borrador de quechua ancashino, pendiente de la revisión de un hablante.</span></p>` : ''}
  </section>`;
}

function pintarChacra() {
  const n = nocheActual(), e = evaluacion();
  const pestana = pestanaVisible();
  if (pestana === 'clima') cargarClima();
  $('#panel').innerHTML = pestana === 'mapa' ? '' : pestana === 'clima' ? pantallaClima(e) : esRancha() ? pantallaRancha(pestana) : pestana === 'plan' ? pantallaPlan(e, n) : pestana === 'avisar' ? pantallaAvisar(e) : pantallaAlerta(e, n);
  $('#lateral').innerHTML = '';
  enlazarGrafico(); pintarBotonPlay();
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
  const suma = (x, f) => { const d = de(x.anexo || x.sector); d.avisos++; f(d); if ((x.registrado || '') > d.ultimo) d.ultimo = x.registrado || ''; if (esNuevo(x)) d.nuevo = true; };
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

/* "Qué hacer ahora": chips breves y cifras por nivel, sin párrafos largos. Lo usan el panel, el WhatsApp y el informe PDF. */
const accionSectorMuni = e => (e.ambos ? 'Enviar ayuda completa' : e.esCrias ? 'Enviar heno y kit veterinario' : 'Enviar plástico y semilla');
function lineaTiempo(pasos) {
  return `<ol class="linea-tiempo">${pasos.map(p => `<li class="lt-paso ${p.estado || ''}">
    <span class="lt-ico">${ico(p.ico, 'chico')}</span>
    <div><b>${esc(p.titulo)}</b><small>${esc(p.hora || 'Pendiente')}</small></div>
  </li>`).join('')}</ol>`;
}
function accionesMuni(n, m) {
  const nombres = (l, max = 5) => l.slice(0, max).map(i => m.ss[i].nombre).join(', ') + (l.length > max ? ` +${l.length - max}` : '');
  const limite = l => l.map(i => m.evs[i]).sort((a, b) => a.lim_iso.localeCompare(b.lim_iso))[0].lim;
  const carga = l => { const cr = l.some(i => m.evs[i].esCrias || m.evs[i].ambos), cu = l.some(i => !m.evs[i].esCrias || m.evs[i].ambos); return cr && cu ? 'heno, kit vet., plástico y semilla' : cr ? 'heno y kit veterinario' : 'plástico y semilla'; };
  const p1 = m.de(1), p2 = m.de(2), p3 = m.de(3), out = [];
  if (p1.length) out.push({ grupo: 1, n: p1.length, titulo: `Enviar hoy · antes de las ${limite(p1)}`, texto: carga(p1), sectores: nombres(p1), expuestos: expuestosTxt(m.ss, p1) });
  if (p2.length) out.push({ grupo: 2, n: p2.length, titulo: 'Alistar carga y avisar', texto: carga(p2), sectores: nombres(p2), expuestos: expuestosTxt(m.ss, p2) });
  if (p3.length) out.push({ grupo: 3, n: p3.length, titulo: 'Vigilar desde 6 p. m.', texto: 'Alerta por SMS o radio', sectores: nombres(p3), expuestos: expuestosTxt(m.ss, p3) });
  if (!out.length) out.push({ grupo: 0, n: m.de(0).length, titulo: 'Sin despacho esta noche', texto: 'Revisar mañana 6 p. m.', sectores: '' });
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
  const d = ranchaDatos(); if (!d) return S.ranchaError[S.modo] ? '' : `<p class="rancha-chips">${ico('gota')}<span><b>Rancha:</b> calculando…</span></p>`;
  const de = c => m.prioridad.filter(i => ranchaMuni(i).c === c), rojos = de('rojo'), ambar = de('ambar');
  return `<div class="rancha-chips">${ico('gota')}<b>Rancha${d.hasta ? ` (${esc(d.hasta)})` : ''}</b>
    <span class="chip ${rojos.length ? 'rojo' : 'verde'}">${rojos.length} alto</span>
    <span class="chip ${ambar.length ? 'ambar' : 'verde'}">${ambar.length} medio</span>
  </div>`;
}

/* ------------------------------------------------------------------ daños reportados y ayuda estimada (Municipio) */
/* Reportes de ejemplo para la demostración: no se guardan en ningún lado, siempre llevan la etiqueta "ejemplo". Traen cifras
   y tipos variados (papa con alpacas, maíz, ovejas, uno leve y uno sin daño) para que la ayuda estimada muestre números.
   Salen de los sectores con más prioridad de la noche que se mira. */
function reportesEjemplo(m) {
  const base = [
    { familias: 12, danos: 'papa:casi_todo;alpaca:8', dano: 'fuerte', perfil: 'papa' },
    { familias: 7, danos: 'maiz:mitad', dano: 'fuerte', perfil: 'maiz' },
    { familias: 4, danos: 'oveja:5', dano: 'fuerte', perfil: 'oveja' },
    { familias: 3, danos: 'papa:poco', dano: 'leve', perfil: 'papa' },
    { familias: 2, danos: '', dano: 'ninguno', perfil: 'papa' },
  ];
  const l = m.prioridad.filter(k => m.grupo[k] !== 0); const ks = (l.length ? l : m.prioridad).slice(0, base.length);
  return ks.map((k, i) => ({ sector: m.ss[k].nombre, anexo: m.ss[k].nombre, hubo_helada: 'sí', origen: 'demostración', registrado: '', telefono: '',
    perdida: '', crias_perdidas: '', fase: '', ej: i, ...base[i] }));
}
const esEjemplo = r => r.origen === 'demostración';
/* Gravedad y tipo de un aviso "¿hubo helada?". Grave: animales perdidos o la mitad o más de un cultivo. */
function gravedad(r) {
  if (r.hubo_helada !== 'sí' || r.dano === 'ninguno') return 'sin';
  const l = danosDe(r);
  if (l.length) return l.some(x => (x.it.tipo === 'cultivo' ? x.cuanto !== 'poco' : +x.cuanto > 0)) ? 'grave' : 'leve';
  return r.dano === 'fuerte' || +r.crias_perdidas > 0 || ['mitad', 'casi_todo'].includes(r.perdida) ? 'grave' : 'leve';
}
const GRAVEDAD = { grave: 'Grave', leve: 'Leve', sin: 'Sin daño' }, RANGO_G = { grave: 0, leve: 1, sin: 2 };
function tipoAviso(r) {
  const l = danosDe(r), cu = l.some(x => x.it.tipo === 'cultivo'), an = l.some(x => x.it.tipo === 'ganado');
  if (l.length) return cu && an ? 'cultivos y animales' : an ? 'animales' : 'cultivos';
  const it = ITEMS()[r.perfil === 'crias' ? 'alpaca' : r.perfil]; return it && it.tipo === 'ganado' ? 'animales' : 'cultivos';
}
const ESTADO_TXT = { nuevo: 'Nuevo', verificado: 'Verificado', en_camino: 'Ayuda en camino', entregado: 'Entregado' };
const SIGUIENTE = { nuevo: ['verificado', 'Marcar verificado'], verificado: ['en_camino', 'Ayuda en camino'], en_camino: ['entregado', 'Marcar entregado'] };
const idRep = r => (esEjemplo(r) ? `ejemplo|${r.ej}` : `${r.registrado}|${r.sector}|${r.anexo || ''}`);
const estadoDe = r => (esEjemplo(r) ? (S.estadosEj || {})[idRep(r)] : (S.campo.estados || {})[idRep(r)]) || 'nuevo';
function avisosClasificados(m) {
  return S.campo.reportes.filter(r => r.hubo_helada === 'sí').concat(S.ejemplos ? reportesEjemplo(m) : [])
    .map(r => { const g = gravedad(r); return { r, g, tipo: g === 'sin' ? '' : tipoAviso(r), estado: estadoDe(r) }; })
    .sort((a, b) => (a.estado === 'entregado') - (b.estado === 'entregado') || RANGO_G[a.g] - RANGO_G[b.g] || (+b.r.familias || 0) - (+a.r.familias || 0) || String(b.r.registrado).localeCompare(String(a.r.registrado)));
}
const TIPO_ICO = { cultivos: ['brote'], animales: ['cria'], 'cultivos y animales': ['brote', 'cria'] };
function bloqueAvisos(m) {
  const l = avisosClasificados(m), cuenta = k => l.filter(x => x.estado === k).length, f = S.filtroEstado || '';
  const plural = { nuevo: ['nuevo', 'nuevos'], verificado: ['verificado', 'verificados'], en_camino: ['en camino', 'en camino'], entregado: ['entregado', 'entregados'] };
  const contador = ESTADOS_AVISO().filter(k => cuenta(k)).map(k => `${cuenta(k)} ${plural[k][cuenta(k) === 1 ? 0 : 1]}`).join(' · ');
  const pipe = `<div class="pipe" role="group" aria-label="Filtrar avisos por estado">${[['', 'Todos', l.length], ...ESTADOS_AVISO().map(k => [k, ESTADO_TXT[k], cuenta(k)])]
    .map(([k, tx, c]) => `<button type="button" data-festado="${k}" class="e-${k || 'todos'} ${f === k ? 'on' : ''}" aria-pressed="${f === k}"><b>${c}</b><span>${tx}</span></button>`).join('')}</div>`;
  const ver = f ? l.filter(x => x.estado === f) : l;
  const fila = x => {
    const r = x.r, sig = SIGUIENTE[x.estado], det = detalleDano(r), id = idRep(r), fam = +r.familias || 0, h = S.horasEstado[`${id}|${x.estado}`];
    return `<li class="av-g ${x.g} est-${x.estado}">
      <div class="av-txt">
        <p><b>${esc(r.anexo || r.sector)}</b><span class="g-txt g-${x.g}">${GRAVEDAD[x.g]}</span>${x.tipo ? `<span class="tipo-av">${(TIPO_ICO[x.tipo] || []).map(i => ico(i, 'chico')).join('')}${esc(x.tipo)}</span>` : ''}${esEjemplo(r) ? '<em class="ej">ejemplo</em>' : ''}</p>
        <small>${esc(det || (x.g === 'sin' ? (fam ? familiasTxt(fam) + ' · ' : '') + 'heló, sin daño' : ''))}</small>
      </div>
      <div class="av-acc">
        <span class="chip est-${x.estado}">${ESTADO_TXT[x.estado]}${h ? ' · ' + esc(h) : ''}</span>
        ${r.telefono ? `<a class="boton chico" href="tel:${esc(r.telefono)}" aria-label="Llamar al ${esc(r.telefono)}">${ico('telefono')}</a>` : ''}
        ${sig ? `<button type="button" class="boton chico primario" data-estado="${esc(id)}|${sig[0]}">${ico('der')}<span>${sig[1]}</span></button>` : ''}
      </div>
    </li>`;
  };
  return `<div class="avisos-c">
    <div class="bloque-cab"><h2>Avisos del campo</h2><span>${contador || 'sin avisos'}</span>
      <button type="button" class="boton chico" data-a="ejemplos" aria-pressed="${!!S.ejemplos}">${ico(S.ejemplos ? 'cerrar' : 'ojo')}<span>${S.ejemplos ? 'Quitar los ejemplos' : 'Ver con reportes de ejemplo'}</span></button></div>
    ${l.length ? pipe : ''}
    ${ver.length ? `<ul class="av-lista">${ver.map(fila).join('')}</ul>` : `<p class="vacio-campo">${l.length ? 'Ningún aviso en este estado.' : 'Sin avisos de esta noche todavía. Llegan cuando los agricultores responden «¿Hubo helada?».'}</p>`}
    <p class="nota">Grave: animales perdidos o la mitad o más de un cultivo. Leve: poco daño. Toca el botón azul para pasar cada aviso al estado siguiente.</p>
  </div>`;
}
const ESTADOS_AVISO = () => S.malla.estados_aviso || ['nuevo', 'verificado', 'en_camino', 'entregado'];

/* ------------------------------------------------------------------ municipio: plan de la noche y zonas por motivo */
/* Cada sector en peligro cae en UNA zona según el motivo que da el modelo: en la puna mata el frío con viento a las crías,
   en el valle la helada quema los cultivos. Cada zona tiene su foto, su mensaje para los agricultores y su carga. */
const ZONAS = {
  ambos: { titulo: 'Crías y cultivos a la vez', sub: 'las dos amenazas en el mismo sector', img: 'assets/zona_ambos.webp', ico: 'alerta', magnitud: 'mínima',
           avisar: 'Avisar a todos', despachar: 'Despachar ayuda completa', carga: 'frazadas, heno, kit veterinario y plástico',
           sms: h => `Qasa, municipio: helada fuerte esta noche. Lleva tus crías al cobertizo y tapa o riega tu chacra antes de las ${h}` },
  puna: { titulo: 'Puna · frío extremo para las crías', sub: 'alpacas y ovejas: el frío con viento', img: 'assets/zona_puna.webp', ico: 'cria', magnitud: 'sensación',
          avisar: 'Avisar: crías al cobertizo', despachar: 'Despachar heno y kit veterinario', carga: 'heno y kit veterinario',
          sms: h => `Qasa, municipio: frío extremo esta noche. Lleva tus crías al cobertizo con cama seca antes de las ${h}` },
  valle: { titulo: 'Valle · helada en los cultivos', sub: 'papa y maíz: la hoja se congela', img: 'assets/zona_valle.webp', ico: 'brote', magnitud: 'aire',
           avisar: 'Avisar: regar o tapar', despachar: 'Despachar plástico y semilla', carga: 'plástico y semilla',
           sms: h => `Qasa, municipio: helada esta noche. Riega por la tarde o tapa tu chacra con paja antes de las ${h}` },
};
const zonaDe = e => (e.ambos ? 'ambos' : e.esCrias ? 'puna' : 'valle');
const criticosDe = (m, z = '') => [...m.de(1), ...m.de(2)].filter(k => !z || zonaDe(m.evs[k]) === z);
const limiteDe = (m, l) => l.map(k => m.evs[k]).sort((a, b) => String(a.lim_iso).localeCompare(String(b.lim_iso)))[0].lim;
const conAyuda = (m, k) => (S.campo.ayudas || []).some(x => x.sector === m.ss[k].nombre);
const avisado = (m, k) => (S.campo.alertas || []).some(a => (a.sectores || []).includes(m.ss[k].nombre));
const coeHecho = clave => { try { return !!JSON.parse(localStorage.getItem('qasa_coe') || '{}')[clave]; } catch (e) { return false; } };
function marcarCoe(clave) {
  try { const c = JSON.parse(localStorage.getItem('qasa_coe') || '{}'); if (c[clave]) delete c[clave]; else c[clave] = new Date().toISOString(); localStorage.setItem('qasa_coe', JSON.stringify(c)); } catch (e) { /* sin almacenamiento */ }
}
function bloqueProtocolo(m) {
  const n = nocheActual(), crit = criticosDe(m), al = S.campo.alertas || [], ult = al[al.length - 1];
  const avs = avisosClasificados(m).filter(x => x.g !== 'sin'), verif = avs.filter(x => x.estado !== 'nuevo').length;
  const coe = coeHecho(n.clave), atendidos = crit.filter(k => conAyuda(m, k)).length;
  const pasos = [
    { t: 'Convocar al COE distrital', h: coe ? 'Hecho' : 'Márcalo cuando se reúna', ok: coe,
      b: `<button type="button" class="boton chico ${coe ? '' : 'primario'}" data-a="coe">${ico(coe ? 'cerrar' : 'check')}<span>${coe ? 'Desmarcar' : 'Marcar hecho'}</span></button>` },
    { t: 'Alertar a los agricultores', ok: !!ult,
      h: ult ? `Alerta enviada ${horaDeRegistro(ult.registrado)} · ${sectoresTxt((ult.sectores || []).length)}` : crit.length ? `${sectoresTxt(crit.length)} por avisar` : 'Nadie en peligro esta noche',
      b: crit.length ? `<button type="button" class="boton chico ${ult ? '' : 'primario'}" data-a="alerta-muni">${ico('megafono')}<span>${ult ? 'Volver a enviar' : 'Enviar alerta a los agricultores'}</span></button>` : '' },
    { t: 'Despachar ayuda humanitaria', ok: !crit.length || atendidos === crit.length, parcial: atendidos > 0,
      h: crit.length ? `${atendidos} de ${sectoresTxt(crit.length)} con ayuda · por zona, abajo` : 'No hace falta esta noche', b: '' },
    { t: 'Evaluar daños (EDAN)', ok: avs.length > 0 && verif === avs.length, parcial: verif > 0,
      h: avs.length ? `${verif} de ${avs.length} ${avs.length === 1 ? 'aviso con daño verificado' : 'avisos con daño verificados'}` : 'Al amanecer, con los avisos del campo',
      b: avs.length ? `<button type="button" class="boton chico" data-munitab="seguimiento">${ico('der')}<span>Ver avisos</span></button>` : '' },
  ];
  const hechos = pasos.filter(x => x.ok).length;
  return `<section class="protocolo alerta-muni" aria-label="Plan de esta noche">
    <header><h2>Plan de esta noche</h2><span class="prot-cuenta">${hechos} de ${pasos.length} pasos</span></header>
    <ol>${pasos.map((x, i) => `<li class="${x.ok ? 'ok' : x.parcial ? 'parcial' : ''}"><i class="prot-n">${x.ok ? ico('check') : i + 1}</i><div><b>${x.t}</b><small>${esc(x.h)}</small></div>${x.b}</li>`).join('')}</ol>
    <p class="demo-et">${ico('info')}<span>Demostración: no se envían SMS reales. Cada paso queda registrado con su hora.</span></p>
    <details class="ley"><summary>Marco legal</summary><p>La Ley 29664 crea el Sistema Nacional de Gestión del Riesgo de Desastres (SINAGERD): los gobiernos locales ejecutan la preparación y la respuesta en su jurisdicción, con su Centro de Operaciones de Emergencia (COE). La evaluación de daños sigue el formato EDAN del INDECI y la ayuda se entrega como bienes de ayuda humanitaria. Qasa ayuda a priorizar con el pronóstico; no reemplaza esos protocolos.</p></details>
  </section>`;
}
function bloqueZonas(m) {
  const zonas = ['ambos', 'puna', 'valle'].map(z => ({ z, ks: criticosDe(m, z) })).filter(x => x.ks.length);
  if (!zonas.length) return '<p class="vacio-campo">Ningún sector en Prioridad 1 o 2 esta noche.</p>';
  return `<div class="zonas">${zonas.map(({ z, ks }) => {
    const Z = ZONAS[z], pendA = ks.filter(k => !avisado(m, k)), pendD = ks.filter(k => !conAyuda(m, k));
    const vmin = Math.min(...ks.map(k => m.evs[k].valor)), p1 = ks.filter(k => m.grupo[k] === 1).length;
    return `<article class="zona z-${z}" style="--img:url('${Z.img}')">
      <header><span class="zona-ico">${ico(Z.ico)}</span><div><h3>${Z.titulo}</h3>
        <p>${sectoresTxt(ks.length)}${p1 ? ` · ${p1} ${p1 === 1 ? 'urgente' : 'urgentes'}` : ''} · ${Z.magnitud} de hasta ${num(vmin)} °C · antes de las ${esc(limiteDe(m, ks))}</p></div></header>
      <ul class="zona-sect">${ks.map(k => { const s = m.ss[k], g = m.grupo[k], ok = conAyuda(m, k);
        return `<li><button type="button" data-anexo="${k}" class="${ok ? 'hecho' : ''}" title="Ver el detalle de ${esc(s.nombre)}"><i class="pz g${g}" aria-label="Prioridad ${g}">${g}</i><span>${esc(s.nombre)}</span><small>${esc(m.evs[k].ini)}</small>${ok ? ico('check', 'chico') : ''}</button></li>`; }).join('')}</ul>
      <div class="zona-acc">
        <button type="button" class="boton ${pendA.length ? '' : 'listo'}" data-zavisar="${z}">${ico(pendA.length ? 'megafono' : 'check')}<span>${pendA.length ? Z.avisar : 'Agricultores avisados'}</span></button>
        <button type="button" class="boton ${pendD.length ? 'primario' : 'listo'}" data-zdespachar="${z}" ${pendD.length ? '' : 'disabled'}>${ico(pendD.length ? 'enviar' : 'check')}<span>${pendD.length ? Z.despachar + (pendD.length < ks.length ? ` (faltan ${pendD.length})` : '') : 'Ayuda despachada'}</span></button>
      </div>
    </article>`; }).join('')}
    <p class="nota zona-ley"><span><i class="pz g1">1</i> Prioridad 1: enviar hoy.</span> <span><i class="pz g2">2</i> Prioridad 2: alistar y avisar.</span> <span>Toca un sector para ver su detalle.</span></p>
  </div>`;
}
function hojaDespacharZona(z) {
  const m = filasMuni(nocheActual()), Z = ZONAS[z], pend = criticosDe(m, z).filter(k => !conAyuda(m, k));
  abrirHoja(`${cabHoja(`¿${Z.despachar}?`)}
    <p>Se registra como enviada la carga de <b>${esc(Z.carga)}</b> a ${pend.length === 1 ? 'este sector' : `estos <b>${sectoresTxt(pend.length)}</b>`}. Cada agricultor de esos sectores lo verá en su app:</p>
    <ul class="lista-envio">${pend.map(k => `<li><i class="pz g${m.grupo[k]}">${m.grupo[k]}</i><span><b>${esc(m.ss[k].nombre)}</b>${m.ss[k].distrito ? ` · distrito ${esc(m.ss[k].distrito)}` : ''}</span></li>`).join('')}</ul>
    <div class="fila-botones"><button type="button" class="boton primario" data-zdesp-ok="${z}">${ico('enviar')}<span>Sí, despachar (${pend.length})</span></button><button type="button" class="boton" data-cerrar>Cancelar</button></div>`);
}

/* Prioridades por distrito: cada distrito UNA vez, con su población y sus alpacas (INEI), y debajo sus sectores. */
function bloqueDistritos(m) {
  const X = exposicion(), por = new Map();
  m.prioridad.forEach(k => { const s = m.ss[k], u = s.ubigeo || s.provincia; if (!por.has(u)) por.set(u, { s, ks: [] }); por.get(u).ks.push(k); });
  const dist = [...por.values()], conRiesgo = dist.filter(d => d.ks.some(k => m.grupo[k] !== 0)), resto = dist.length - conRiesgo.length;
  const ver = S.verDistritos ? dist : conRiesgo;
  const tarjeta = d => `<article class="distrito">
      <header><b>${esc(d.s.distrito || d.s.provincia)}</b><small>${esc(d.s.provincia)}${X ? ` · ${miles(d.s.pob)} hab. · ${alpacasTxt(d.s.alp)}` : ''}</small></header>
      <ul>${d.ks.map(k => { const g = m.grupo[k]; return `<li data-anexo="${k}" tabindex="0" role="button"><span class="chip ${m.evs[k].c} g${g}">${GRUPOS[g][0]}</span><span>${esc(m.ss[k].nombre)}</span><small>${g ? `desde las ${esc(m.evs[k].ini)}` : 'sin riesgo'}</small></li>`; }).join('')}</ul>
    </article>`;
  return `<div class="distritos">
    <div class="bloque-cab"><h2>Prioridades por distrito</h2><span>${conRiesgo.length} de ${dist.length} distritos con riesgo${X ? ' · población y alpacas: INEI' : ''}</span></div>
    ${ver.length ? `<div class="dist-lista">${ver.map(tarjeta).join('')}</div>` : '<p class="vacio-campo">Ningún distrito tiene sectores con riesgo esta noche.</p>'}
    ${resto ? `<div class="fila-botones angosta"><button type="button" class="boton chico" data-a="ver-distritos" aria-expanded="${!!S.verDistritos}">${S.verDistritos ? 'Ver solo los que tienen riesgo' : `Ver también los ${resto} sin riesgo`}</button></div>` : ''}
  </div>`;
}
/* "Enviar alerta a los agricultores" de Prioridad 1 y 2. Demostración: queda el registro, no sale ningún SMS. */
function bloqueAlerta(m, campo, conLinea = false) {
  const l = [...m.de(1), ...m.de(2)], reg = (S.campo.alertas || []), ayudas = (S.campo.ayudas || []);
  const ultimo = reg[reg.length - 1], delCampo = totalCampo(m, campo), avisos = avisosClasificados(m);
  const enCamino = avisos.filter(x => x.estado === 'en_camino').length + ayudas.length;
  const entregados = avisos.filter(x => x.estado === 'entregado').length;
  const ultimoAviso = Object.values(campo).map(c => c.ultimo).filter(Boolean).sort().pop();
  const pasos = [
    { titulo: 'Alerta enviada', hora: ultimo ? horaDeRegistro(ultimo.registrado) : 'Pendiente', ico: 'megafono', estado: ultimo ? 'hecho' : (l.length ? 'actual' : '') },
    { titulo: 'Avisos recibidos', hora: delCampo.avisos ? `${delCampo.avisos}${ultimoAviso ? ' · ' + horaDeRegistro(ultimoAviso) : ''}` : '0 avisos', ico: 'campana', estado: delCampo.avisos ? 'hecho' : (ultimo ? 'actual' : '') },
    { titulo: 'Ayuda en camino', hora: ayudas.length ? `${ayudas.length} · ${horaDeRegistro(ayudas[ayudas.length - 1].registrado)}` : (enCamino ? `${enCamino} en ruta` : 'Pendiente'), ico: 'enviar', estado: enCamino ? 'hecho' : (delCampo.avisos ? 'actual' : '') },
    { titulo: 'Entregado', hora: entregados ? `${entregados} ${entregados === 1 ? 'aviso' : 'avisos'}` : 'Pendiente', ico: 'check', estado: entregados ? 'hecho' : '' },
  ];
  if (conLinea) return `<div class="alerta-muni">${lineaTiempo(pasos)}<p class="demo-et">${ico('info')}<span>Demostración: no se envían SMS reales.</span></p></div>`;
  return `<div class="alerta-muni">
    ${l.length ? `<button type="button" class="boton primario enorme" data-a="alerta-muni">${ico('megafono')}<span>Enviar alerta a los agricultores<small>Solo aviso por SMS · Prioridad 1 y 2 · ${sectoresTxt(l.length)}</small></span></button>` : ''}
    <p class="demo-et">${ico('info')}<span>Demostración: no se envían SMS reales.</span></p>
    ${ultimo ? `<ul class="alertas-reg"><li>${ico('check')}<span>Alerta enviada ${esc(horaDeRegistro(ultimo.registrado))} · ${sectoresTxt((ultimo.sectores || []).length)} · ${reg.length} ${reg.length === 1 ? 'envío' : 'envíos'}</span></li></ul>` : ''}
  </div>`;
}
function hojaAlertaMuni(z = '') {
  const n = nocheActual(), m = filasMuni(n), l = criticosDe(m, z); S.alertaZona = z;
  const sms = z ? ZONAS[z].sms(limiteDe(m, l)) + '.' : null;
  abrirHoja(`${cabHoja(z ? `¿${ZONAS[z].avisar}?` : '¿Enviar la alerta?')}
    <p>Se avisa por SMS a los agricultores de ${l.length === 1 ? 'este sector' : `estos <b>${sectoresTxt(l.length)}</b>`}${z ? '' : ' (Prioridad 1 y 2)'}. Esto no despacha camiones ni marca ayuda enviada:</p>
    ${sms ? `<div class="burbuja sms-prev"><p>${esc(sms)}</p></div>` : ''}
    <ul class="lista-envio">${l.map(k => `<li><span class="chip ${m.evs[k].c} g${m.grupo[k]}">${GRUPOS[m.grupo[k]][0]}</span>${esc(m.ss[k].nombre)}</li>`).join('')}</ul>
    <p class="demo-et">${ico('info')}<span>Demostración: no se envían SMS reales. Queda el registro con la hora.</span></p>
    <div class="fila-botones"><button type="button" class="boton primario" data-a="alerta-confirmar">${ico('enviar')}<span>Sí, enviar</span></button><button type="button" class="boton" data-cerrar>Cancelar</button></div>`);
}
function hojaDespacharGrupo(grupo) {
  const n = nocheActual(), m = filasMuni(n), { ss, evs } = m, ayudas = S.campo.ayudas || [];
  const lista = m.de(+grupo), pend = lista.filter(i => !ayudas.some(x => x.sector === ss[i].nombre));
  abrirHoja(`${cabHoja(`¿Despachar ayuda a toda la Prioridad ${grupo}?`)}
    <p>Se marcará la ayuda física enviada en ${pend.length === lista.length ? (pend.length === 1 ? 'el único sector' : `todos los <b>${sectoresTxt(pend.length)}</b>`) : (pend.length === 1 ? '<b>1 sector pendiente</b>' : `los <b>${pend.length} sectores pendientes</b>`)} de Prioridad ${grupo}:</p>
    <ul class="lista-envio">${pend.map(i => `<li><span class="chip ${evs[i].c} g${grupo}">${GRUPOS[+grupo][0]}</span><span><b>${esc(ss[i].nombre)}</b>${ss[i].distrito ? ` · distrito ${esc(ss[i].distrito)}` : ''} · ${esc(accionSectorMuni(evs[i]))}</span></li>`).join('')}</ul>
    <div class="fila-botones"><button type="button" class="boton primario" data-despachar-ok="${grupo}">${ico('enviar')}<span>Sí, despachar (${pend.length})</span></button><button type="button" class="boton" data-cerrar>Cancelar</button></div>`);
}
/* Por anexo: familias, cultivos dañados (cuántas chacras con poco, la mitad o casi todo) y animales perdidos por especie. */
function danosPorAnexo(m) {
  const filas = S.campo.reportes.concat(S.ejemplos ? reportesEjemplo(m) : []).filter(r => r.hubo_helada === 'sí' && r.dano !== 'ninguno'), por = new Map();
  filas.forEach(r => {
    const a = r.anexo || r.sector, d = por.get(a) || { anexo: a, reportes: 0, familias: 0, crias: 0, animales: 0, chacras: 0, perdidas: 0, perdida: { poco: 0, mitad: 0, casi_todo: 0 }, porTipo: {}, tels: [], ejemplo: true };
    d.reportes++; d.familias += +r.familias || 0;
    const l = danosDe(r);
    if (l.length) l.forEach(x => {
      if (x.it.tipo === 'cultivo') { d.chacras++; if (x.cuanto in d.perdida) d.perdida[x.cuanto]++; if (x.cuanto === 'casi_todo') d.perdidas++; d.porTipo[x.id] = (d.porTipo[x.id] || 0) + 1; }
      else { d.animales += +x.cuanto || 0; d.porTipo[x.id] = (d.porTipo[x.id] || 0) + (+x.cuanto || 0); }
    });
    else { d.animales += +r.crias_perdidas || 0; if (r.perdida in d.perdida) { d.perdida[r.perdida]++; d.chacras++; if (r.perdida === 'casi_todo') d.perdidas++; } }
    d.crias = d.animales;
    if (r.telefono) d.tels.push(r.telefono); if (!esEjemplo(r)) d.ejemplo = false;
    por.set(a, d);
  });
  return [...por.values()].sort((a, b) => (b.familias - a.familias) || (b.animales - a.animales) || a.anexo.localeCompare(b.anexo, 'es'));
}
/* La regla de la ayuda estimada, POR TIPO. Es provisional (del equipo, no una norma del INDECI): se ve y se cambia en pantalla. */
const REGLA_INICIAL = { frazadas: 2, heno: 1, kit: 10, plastico: 1, semilla: 1 };
const reglaAyuda = () => (S.regla || (S.regla = { ...REGLA_INICIAL, frazadas: (S.malla.regla_ayuda || {}).frazadas_por_familia || 2, kit: (S.malla.regla_ayuda || {}).crias_por_kit || 10 }));
const cant = (k, uno, varios) => (k ? `${k} ${k === 1 ? uno : varios}` : '');
function ayudaEstimada(d) {
  const r = reglaAyuda(), frazadas = d.familias * r.frazadas, heno = d.animales * r.heno, kits = d.animales ? Math.ceil(d.animales / r.kit) : 0;
  const plastico = d.chacras * r.plastico, semilla = d.perdidas * r.semilla;
  const partes = [cant(frazadas, 'frazada', 'frazadas'), cant(heno, 'fardo de heno', 'fardos de heno'), cant(kits, 'kit veterinario', 'kits veterinarios'),
                  cant(plastico, 'rollo de plástico', 'rollos de plástico'), cant(semilla, 'saco de semilla', 'sacos de semilla')].filter(Boolean);
  return { frazadas, heno, kits, plastico, semilla, texto: partes.join(', ') };
}
const perdidaTxt = d => [...Object.entries(PERDIDA).filter(([k]) => d.perdida[k]).map(([k, t]) => `${t} en ${d.perdida[k]} ${d.perdida[k] === 1 ? 'chacra' : 'chacras'}`)].join(' · ');
const porTipoTxt = d => Object.entries(d.porTipo).map(([id, k]) => { const it = ITEMS()[id]; if (!it) return ''; return it.tipo === 'cultivo' ? `${it.nombre.toLowerCase()} (${k} ${k === 1 ? 'chacra' : 'chacras'})` : `${k} ${(it.linea || it.nombre).toLowerCase()}`; }).filter(Boolean).join(' · ');
function bloqueDanos(m) {
  const l = danosPorAnexo(m), r = reglaAyuda();
  const tot = l.reduce((t, d) => { const a = ayudaEstimada(d); return { reportes: t.reportes + d.reportes, familias: t.familias + d.familias, frazadas: t.frazadas + a.frazadas, heno: t.heno + a.heno, kits: t.kits + a.kits, plastico: t.plastico + a.plastico, semilla: t.semilla + a.semilla }; },
    { reportes: 0, familias: 0, frazadas: 0, heno: 0, kits: 0, plastico: 0, semilla: 0 });
  const paso = (campo, v, min) => `<span class="pasito chico"><button type="button" class="redondo" data-regla="${campo}|-1" aria-label="Menos" ${v <= min ? 'disabled' : ''}>${ico('menos')}</button><b>${v}</b><button type="button" class="redondo" data-regla="${campo}|1" aria-label="Más">${ico('mas')}</button></span>`;
  const tarjeta = d => {
    const a = ayudaEstimada(d), enviada = (S.campo.ayudas || []).find(x => x.sector === d.anexo), i = m.ss.findIndex(s => s.nombre === d.anexo);
    return `<article class="dano ${enviada ? 'enviada' : ''}">
      <header><b>${esc(d.anexo)}</b>${d.ejemplo ? '<span class="chip ejemplo">EJEMPLO</span>' : ''}<small>${d.reportes} ${d.reportes === 1 ? 'reporte' : 'reportes'}</small></header>
      <div class="dano-cifras"><div><b>${d.familias}</b><span>${d.familias === 1 ? 'familia' : 'familias'}</span></div><div><b>${d.chacras}</b><span>${d.chacras === 1 ? 'chacra dañada' : 'chacras dañadas'}</span></div><div><b>${d.animales}</b><span>${d.animales === 1 ? 'animal perdido' : 'animales perdidos'}</span></div></div>
      ${porTipoTxt(d) ? `<p class="dano-perdida">Se dañó: ${esc(porTipoTxt(d))}</p>` : perdidaTxt(d) ? `<p class="dano-perdida">Se perdió: ${esc(perdidaTxt(d))}</p>` : ''}
      <p class="envio">${ico('caja')}<span><b>${a.texto ? esc(a.texto) : 'Sin cifras para estimar'}</b></span></p>
      ${d.tels.length ? `<p class="dano-tels">${[...new Set(d.tels)].map(t => `<a class="boton chico" href="tel:${esc(t)}">${ico('telefono')}<span>${esc(t)}</span></a>`).join('')}</p>` : ''}
      <div class="fila-botones">
        ${d.ejemplo ? '' : enviada ? `<button type="button" class="boton listo" data-ayuda="${esc(d.anexo)}" data-quitar="1" aria-pressed="true">${ico('check')}<span>Ayuda enviada · ${esc(horaDeRegistro(enviada.registrado))}</span></button>`
          : `<button type="button" class="boton primario" data-ayuda="${esc(d.anexo)}" data-texto="${esc(a.texto)}" aria-pressed="false">${ico('enviar')}<span>Marcar ayuda enviada</span></button>`}
        ${i >= 0 ? `<button type="button" class="boton" data-anexo="${i}">${ico('ojo')}<span>Ver el sector</span></button>` : ''}
      </div>
    </article>`;
  };
  const totTxt = [cant(tot.frazadas, 'frazada', 'frazadas'), cant(tot.heno, 'fardo de heno', 'fardos de heno'), cant(tot.kits, 'kit veterinario', 'kits veterinarios'), cant(tot.plastico, 'rollo de plástico', 'rollos de plástico'), cant(tot.semilla, 'saco de semilla', 'sacos de semilla')].filter(Boolean).join(' · ');
  return `<div class="danos">
    <div class="bloque-cab"><h2>Ayuda estimada por anexo</h2><span>${l.length ? `${tot.reportes} ${tot.reportes === 1 ? 'reporte' : 'reportes'} con daño · ${familiasTxt(tot.familias)}` : 'sin reportes de daño'}</span></div>
    ${totTxt ? `<p class="ayuda-total">${ico('caja')}<span><b>En total:</b> ${esc(totTxt)}</span></p>` : ''}
    <details class="nota-plegada regla-plegada" ${S.reglaAbierta ? 'open' : ''}><summary>Regla de cálculo: regla provisional del equipo, no norma oficial · tócala para cambiarla</summary>
    <div class="regla"><span><b>Regla de cálculo</b> <span class="chip ejemplo">regla provisional del equipo, no norma oficial</span></span>
      <span>${paso('frazadas', r.frazadas, 1)} frazadas por familia</span>
      <span>${paso('heno', r.heno, 1)} fardos de heno por animal afectado</span>
      <span>1 kit veterinario cada ${paso('kit', r.kit, 1)} animales afectados</span>
      <span>${paso('plastico', r.plastico, 1)} rollos de plástico por chacra dañada</span>
      <span>${paso('semilla', r.semilla, 1)} sacos de semilla por chacra perdida (casi todo)</span>
      <small>Ajústala a lo que use tu municipio.</small></div></details>
    ${l.length ? `<div class="dano-lista">${l.map(tarjeta).join('')}</div>` : `<p class="vacio-campo">Sin reportes de daño todavía. Toca "Ver con reportes de ejemplo" arriba para simular.</p>`}
  </div>`;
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
      <td class="c-riesgo"><span class="chip ${e.c} g${g}">${ico(ICO_COLOR[e.c])}${GRUPOS[g][0]}</span><small>${riesgo ? `riesgo ${nivelRiesgo(e).toLowerCase()} · ${e.motivo}` : 'riesgo bajo'}</small></td>
      ${X ? `<td class="c-expo"><b>${miles(s.pob)} hab.</b><small><span class="pre">distrito </span>${esc(s.distrito)} · ${alpacasTxt(s.alp)}</small></td>` : ''}
      <td class="c-noche">${A.tira(e.cs, k)}<small>${riesgo ? `desde las ${esc(e.ini)}` : 'sin horas de riesgo'}</small></td>
      <td class="c-horas"><b>${e.hr} h</b><small>${e.h0} h bajo 0 °C</small></td>
      <td class="c-min"><b>${num(aire[i].tmin)} °C</b><small>aire · ${esc(aire[i].hmin)}</small></td>
      <td class="c-sens"><b>${num(crias[i].st)} °C</b><small>crías · viento ${crias[i].viento} km/h</small></td>
      <td class="c-tipo">${riesgo && e.tipo ? `<b>${e.tipo === 'negra' ? 'Negra' : 'Blanca'}</b><small>humedad ${e.rhf} %</small>` : '–'}</td>
      <td class="c-rancha">${celdaRancha(i)}</td>
      <td class="c-manana">${sig ? `<span class="sig ${sig.c}">${ico(sig.flecha, 'chico')}${num(sig.v)} °C</span><small>${sig.texto}</small>` : '–'}</td>
      <td class="c-campo">${c ? `<span class="marca ${c.dano ? 'dano' : c.helo ? 'helo' : c.hechos ? 'hecho' : ''}">${c.avisos}</span><small>${c.dano ? `${c.dano} con daño` : c.helo ? `${c.helo} heló` : c.total ? 'no heló' : 'ya protegen'}</small>` : '–'}</td>
      <td class="c-enviar">${(g === 1 || g === 2) ? (() => { const env = (S.campo.ayudas || []).find(x => x.sector === s.nombre), acc = accionSectorMuni(e); return env ? `<button type="button" class="boton chico listo" data-ayuda="${esc(s.nombre)}" data-quitar="1" aria-pressed="true">${ico('check')}<span>${esc(horaDeRegistro(env.registrado))}</span></button>` : `<button type="button" class="boton chico primario" data-ayuda="${esc(s.nombre)}" data-texto="${esc(acc)}" aria-pressed="false">${ico('enviar')}<span>${acc}</span></button>`; })() : g === 3 ? 'Avisar por SMS o radio' : '–'}</td>
    </tr>`;
  };
  const cuerpo = !m.agrupada ? m.lista.map(fila).join('') : ORDEN_GRUPO.map(g => {
    const l = m.de(g); if (!l.length) return '';
    const cerrado = g === 0 && !S.verVerdes && l.length < m.prioridad.length;
    return `<tr class="grupo-fila g${g}"><td colspan="${X ? 13 : 12}"><div><b>${GRUPOS[g][0]}</b><span>${GRUPOS[g][1]} · ${sectoresTxt(l.length)}</span>${g === 0 && l.length < m.prioridad.length ? `<button type="button" class="boton chico" data-a="verdes" aria-expanded="${!cerrado}">${cerrado ? 'Ver la lista' : 'Ocultar'}</button>` : ''}</div></td></tr>${cerrado ? '' : l.map(fila).join('')}`;
  }).join('');
  const ayudasReg = S.campo.ayudas || [], criticos = criticosDe(m), tab = S.muniTab || 'despacho', avisosN = avisosClasificados(m).length;
  const p1 = m.de(1).length, p2 = m.de(2).length, p3 = m.de(3).length;
  const filtrosActivos = (S.provincia ? 1 : 0) + (S.criterio !== 'peor' ? 1 : 0) + (S.orden !== 'riesgo' ? 1 : 0);
  const ordenTxt = { riesgo: 'Prioridad', nombre: 'Nombre', empieza: 'Hora inicio', horas: 'Horas de riesgo', minima: 'Mínima aire', sensacion: 'Sensación crías', rancha: 'Rancha' }[S.orden] || 'Prioridad';
  const titulo = criticos.length ? `${sectoresTxt(criticos.length)} en peligro esta noche` : p3 ? 'Noche para vigilar' : 'Esta noche no hay sectores en peligro';
  const sub = [p1 ? `${p1} ${p1 === 1 ? 'urgente' : 'urgentes'}` : '', p2 ? `${p2} por alistar` : '', p3 ? `${p3} en vigilancia` : ''].filter(Boolean).join(' · ') || 'Sin acción esta noche';
  const kpi = (v, tx, tabK, cls) => `<button type="button" class="hero-kpi ${cls}" data-munitab="${tabK}"><b>${v}</b><span>${tx}</span></button>`;
  const hero = `<div class="muni-hero" style="--img:url('assets/muni_ayuda.webp')">
    <div class="hero-txt"><small>${esc(n.nombre)} · ${S.provincia ? 'provincia de ' + esc(S.provincia) : 'Cordillera Blanca'}</small><h1>${esc(titulo)}</h1><p>${esc(sub)}</p></div>
    <div class="hero-kpis">${kpi(p1, 'Prioridad 1', 'despacho', 'k1')}${kpi(p2, 'Prioridad 2', 'despacho', 'k2')}${kpi(avisosN, avisosN === 1 ? 'aviso' : 'avisos', 'seguimiento', 'k3')}${kpi(ayudasReg.length, ayudasReg.length === 1 ? 'ayuda enviada' : 'ayudas enviadas', 'seguimiento', 'k4')}</div>
  </div>`;
  const herramientas = `<div class="muni-herr">
    <button type="button" class="boton chico" data-a="muni-filtros">${ico('ordenar')}<span>Filtrar${filtrosActivos ? ` (${filtrosActivos})` : ''}</span></button>
    <button type="button" class="boton chico primario" data-a="pdf" title="Informe en PDF para imprimir">${ico('descargar')}<span>Informe PDF</span></button>
    <details class="mas-exp"><summary class="boton chico">${ico('mas')}<span>Más</span></summary><div class="mas-menu">
      ${INFORME.puedeCompartir() ? `<button type="button" class="boton chico" data-a="compartir-pdf">${ico('enviar')}<span>Compartir el PDF</span></button>` : ''}
      <a class="boton chico" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(plano(textoBrigadas(n, m)))}">${ico('chat')}<span>Resumen por WhatsApp</span></a>
      <button type="button" class="boton chico" data-a="csv">${ico('descargar')}<span>Tabla en CSV</span></button>
    </div></details>
    <button type="button" class="boton chico salir" data-a="muni-salir" title="Salir de la vista del municipio en este equipo">${ico('usuario')}<span>Cerrar sesión</span></button>
  </div>`;
  const vigilar = p3 ? `<p class="vigilar">${ico('ojo')}<span><b>${sectoresTxt(p3)} en vigilancia</b> (Prioridad 3): avisar por SMS o radio a las 6 p. m. <button type="button" class="enlace" data-munitab="tabla">Ver cuáles</button></span></p>` : '';
  const vistaTab = tab === 'seguimiento'
    ? `${bloqueAvisos(m)}${bloqueDanos(m)}`
    : tab === 'tabla'
      ? `${bloqueDistritos(m)}
        <details class="tabla-plegada" ${S.tablaAbierta ? 'open' : ''}><summary>Ver tabla completa · ${sectoresTxt(m.prioridad.length)}</summary>
        <div class="muni-barra">
          <div class="hacer-chips">
            <span class="chip">${esc(S.provincia || 'Todas las provincias')}</span>
            <span class="chip">${esc(S.criterio === 'peor' ? 'Peor caso' : (combos.find(c => c[0] === S.criterio) || ['', S.criterio])[1])}</span>
            <span class="chip">Orden: ${esc(ordenTxt)}</span>
          </div>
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
        <p class="nota pie-tabla">${esc(reglaPrioridad())} La prioridad es del peor caso de cada sector: papa en flor (mínima del aire) o crías recién nacidas (sensación con el viento).${X ? ' Dentro de cada prioridad el orden es riesgo = amenaza × exposición: van primero los distritos con más gente y más alpacas (INEI: población censada 2017 y alpacas del censo agropecuario 2012, cifras del distrito completo).' : ''} Rancha de la papa: unidades de tizón de SimCast (Fry et al., 1983) con la humedad y la temperatura del mismo modelo, para una variedad susceptible sin fumigar hace 7 días o más. Toca una fila para ver el detalle y su SMS.</p>
        </details>`
      : `${bloqueProtocolo(m)}${bloqueZonas(m)}${vigilar}${resumenRancha(m)}`;
  $('#panel').innerHTML = `<section class="pantalla muni">
    ${hero}
    ${herramientas}
    ${S.modo === 'vivo' ? `<p class="nota-limite">${ico('info')}<span>Modelo entrenado con datos de febrero a junio de 2024: en esta época del año tómalo con margen.</span></p>` : ''}
    <div class="muni-tabs" role="tablist" aria-label="Secciones del municipio">
      <button type="button" role="tab" data-munitab="despacho" class="${tab === 'despacho' ? 'on' : ''}" aria-selected="${tab === 'despacho'}">Qué hacer${criticos.length ? `<em>${criticos.length}</em>` : ''}</button>
      <button type="button" role="tab" data-munitab="seguimiento" class="${tab === 'seguimiento' ? 'on' : ''}" aria-selected="${tab === 'seguimiento'}">Seguimiento${avisosN ? `<em>${avisosN}</em>` : ''}</button>
      <button type="button" role="tab" data-munitab="tabla" class="${tab === 'tabla' ? 'on' : ''}" aria-selected="${tab === 'tabla'}">Distritos</button>
    </div>
    <div class="muni-panel">${vistaTab}</div>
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
    generado: 'generado el ' + new Date().toLocaleString('es-PE', { timeZone: 'America/Lima', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' · Marco: Ley N.° 29664 (SINAGERD) · Programa Presupuestal 0068',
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
            `Limitaciones: el modelo predice la temperatura del aire a 2 m y la hoja puede estar más fría (por eso los umbrales de cultivo llevan ${num(S.malla.margen_hoja, 0)} °C de margen). Se entrenó con datos de febrero a junio de 2024 y solo cubre la Cordillera Blanca (Áncash). Umbrales de la papa: FAO, tabla 4.5. Umbrales de las crías: provisionales, definidos por el equipo.`,
            'Marco: Ley N.° 29664 (SINAGERD) · Programa Presupuestal 0068.'],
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
  lineas.push(`El pronóstico global solo (GFS, cuadros de 27 km) daba ${num(e.gfs)} °C de mínima. En las pruebas, la mínima del modelo de Qasa falla en promedio ±${num(e.sigma)} °C.`);
  return {
    noche: `Noche del ${DIA7[new Date(Date.UTC(an, me - 1, di)).getUTCDay()]} ${di} de ${MES12[me - 1]} de ${an}, de ${plano(n.horas[0])} a ${plano(n.horas[n.horas.length - 1])} del día siguiente`,
    generado: 'generada el ' + new Date().toLocaleString('es-PE', { timeZone: 'America/Lima', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }),
    ficha: [['Lugar', `${s.nombre} · provincia de ${s.provincia}${s.distrito ? ' · distrito de ' + s.distrito : ''}`],
            ['Zona del modelo', `3 km de lado · ${miles(s.altura)} m de altura · latitud ${num(lat, 3)}, longitud ${num(lon, 3)}`],
            ['Lo que protege', `${p.nombre} · ${sinParentesis(f.nombre)}`],
            ['Pronóstico', caso ? 'Noche real de demostración: el GFS de esa fecha (Open-Meteo), afinado a 3 km por el modelo de Qasa'
                                : `GFS descargado el ${plano(S.datos.gfs_descargado)} (Open-Meteo), afinado a 3 km por el modelo de Qasa`]],
    color: e.c, titulo: `Alerta ${alerta[e.c]} · ${plano(e.titulo)} · ${plano(e.orden)}`,
    cifras: [['Mínima del aire', `${num(e.tmin)} °C`, `a las ${plano(e.hmin)}`],
             ['Horas bajo 0 °C', `${e.h0} h`, e.h0 ? 'con el aire a 0 °C o menos' : 'el aire no baja de 0 °C'],
             ['Riesgo de daño', nivelRiesgo(e), `daño fuerte: ${nivelPorPct(e.pf).toLowerCase()}`]],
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
  const evs = muni ? muniEvaluaciones(n) : evsTodos(n), campo = muni ? cuentasCampo() : {}, conAvisos = Object.keys(campo).length > 0;
  const zoom = zoomActual(), enProv = s => !S.provincia || s.provincia === S.provincia;
  /* Con el perfil de rancha los puntos de los sectores muestran ese riesgo (gris mientras se calcula); el mapa sigue siendo la temperatura. */
  const rr = esRancha() && !muni, rd = rr ? ranchaDatos() : null, colorDe = i => (rr ? (rd ? rd.sectores[i].ev[claveRancha()].c : '') : evs[i].c);
  const sectores = ss.map((s, i) => ({ fila: s.fila, columna: s.columna, nombre: s.nombre, color: colorDe(i), peso: evs[i].p,
    sel: !muni && !S.punto && i === S.sector, pueblo: PUEBLOS.has(s.nombre) && (S.punto || muni || i !== S.sector),
    fijo: muni && grupoDe(evs[i]) === 1, rotulo: muni ? enProv(s) && (S.provincia ? evs[i].c !== 'verde' : grupoDe(evs[i]) === 1) : (zoom === 'zona' || colorDe(i) === 'rojo') && (!!S.punto || i !== S.sector) }));
  let centro = !muni && S.vistaMapa && S.vistaMapa.lugar === lugar().nombre ? S.vistaMapa : lugar();
  if (muni) { const v = ss.filter(enProv); centro = { fila: v.reduce((t, s) => t + s.fila, 0) / v.length, columna: v.reduce((t, s) => t + s.columna, 0) / v.length }; }
  MAPA.pintar({ tema: 'claro', campo: (S.fuente === 'gfs' ? n.G : n.T)[k], gfs: S.fuente === 'gfs', zoom, centro, sectores,
    pin: muni ? null : { fila: lugar().fila, columna: lugar().columna, nombre: lugar().nombre, color: rr ? (ranchaEv() || { c: '' }).c : e.c },
    marcas: muni ? ss.filter(s => campo[s.nombre]).map(s => ({ fila: s.fila, columna: s.columna, n: campo[s.nombre].avisos, dano: campo[s.nombre].dano > 0 })) : [] });
  $$('#fuente button').forEach(b => { const on = b.dataset.f === S.fuente; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  const bz = $('#btnZoom'); bz.innerHTML = zoom === 'zona' ? `${ico('menos')}<span>Ver todo</span>` : `${ico('mas')}<span>${muni ? 'Acercar' : 'Mi zona'}</span>`;
  bz.setAttribute('aria-label', zoom === 'zona' ? 'Alejar: ver toda la cordillera' : 'Acercar el mapa'); bz.title = bz.getAttribute('aria-label');
  bz.classList.toggle('oculto', muni && !S.provincia);
  $('#pieMapa').innerHTML = `<span class="clases" title="Temperatura del aire en cada cuadro">${MAPA.leyenda('claro').map(([txt, color]) => `<span><i class="celda" style="--c:${color}"></i>${txt}</span>`).join('')}</span>
    <span><i class="iso"></i>línea de 0 °C</span>
    <span><i class="f-rojo"></i>rojo</span><span><i class="f-ambar"></i>ámbar</span><span><i class="f-verde"></i>verde</span>
    ${muni && conAvisos ? '<span><i class="conteo">3</i>avisos del campo</span>' : ''}
    <span class="pista">${rr ? 'Los puntos muestran el riesgo de rancha; los colores del mapa, la temperatura de esta noche. ' : ''}${S.fuente === 'gfs' ? 'Pronóstico global: un solo dato cada 27 km (cuadros punteados).' : (muni ? 'Toca un sector para ver su detalle.' : 'Toca el mapa para poner ahí tu chacra.') + ' Cada cuadro mide 3 km.'}</span>
    <span class="credito">Mapa base de referencia (no entra al modelo): relieve SRTM (NASA y USGS) · ríos, lagos y vías © colaboradores de OpenStreetMap.</span>`;
}
function alTocarMapa(d) {
  if (d.fuera) return S.vista === 'muni' ? undefined : aviso('Ahí no llega Qasa. Toca dentro del mapa de la Cordillera Blanca.');
  if (S.vista === 'muni') { if (d.sector !== undefined) hojaAnexo(d.sector); return; }
  const listo = ok => { if (ok !== false) aviso(`Tu chacra: ${lugar().nombre} · ${miles(lugar().altura)} m`); };
  const v = S.vistaMapa && S.vistaMapa.lugar === lugar().nombre ? S.vistaMapa : lugar(), vista = { fila: v.fila, columna: v.columna };
  if (d.sector !== undefined) { elegirSector(d.sector, vista); listo(); } else elegirPunto(d.fila, d.columna, vista).then(listo);
}

function pintar() {
  if (!S.datos) return;
  const y = $('#panel').scrollTop;
  kPintada = -1; if (S.vista === 'chacra') fijarPrincipal(); pintarCabecera();
  if (S.vista === 'muni') { pintarMuni(); pintarCampo(); } else pintarChacra();
  if (S.animarPantalla) { const p = $('#panel .pantalla'); if (p) p.classList.add('animar'); S.animarPantalla = false; }
  $('#panel').scrollTop = y;
  ponerHora(S.hora);
  /* La rancha se pide cuando hace falta: en su pantalla, en Municipio y, en vivo, para la luz de "Rancha" de quien siembra papa. */
  if (esRancha() || S.vista === 'muni' || (S.modo === 'vivo' && S.perfil === 'papa')) {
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
  const texto = r ? r.voz : textoCosas(e, nocheActual(), 'voz', S.idioma) || (S.idioma === 'qu' ? e.msg.qu.replace(/[\u{1F300}-\u{1FAFF}·]/gu, ' ') : e.voz);
  const u = new SpeechSynthesisUtterance(plano(texto)), voces = speechSynthesis.getVoices();
  u.voice = voces.find(v => /es[-_](PE|MX|US|419)/i.test(v.lang)) || voces.find(v => /^es/i.test(v.lang)) || null; u.lang = u.voice ? u.voice.lang : 'es-ES'; u.rate = 0.94;
  u.onend = u.onerror = detenerVoz; boton.classList.add('sonando'); boton.innerHTML = `${ico('detener')}<span>Detener</span>`; speechSynthesis.speak(u);
}

/* ------------------------------------------------------------------ hojas (ventanas) */
const hojaAbierta = () => !$('#modal').classList.contains('oculto');
function abrirHoja(html, clase = '') { const m = $('#modal'); m.className = 'modal ' + clase; $('#hoja').innerHTML = html; const c = $('#hoja [data-cerrar]'); if (c) c.focus({ preventScroll: true }); }
function cerrarHoja() { $('#modal').classList.add('oculto'); }
const cabHoja = (titulo, extra = '') => `<div class="hoja-cab"><h3>${titulo}</h3>${extra}<button type="button" class="redondo" data-cerrar aria-label="Cerrar">${ico('cerrar')}</button></div>`;

/* ------------------------------------------------------------------ bienvenida: mi chacra en dos pasos */
/* La primera vez, y cada vez que se toca "Cambiar mi chacra": ¿dónde está tu chacra? y ¿qué siembras o crías?
   No hay cuenta ni contraseña: la respuesta queda en este equipo (recordar()). Solo usa /api/malla, así que se puede
   contestar mientras el servidor prepara el pronóstico. */
const B = { paso: 0, primera: false, sector: -1, filtro: '', nota: '' };
const bAbierta = () => B.paso > 0;
function abrirBienvenida(primera = false) {
  B.primera = primera; B.paso = 1; B.sector = (primera && S.modo !== 'caso') || S.punto ? -1 : S.sector; B.filtro = ''; B.nota = '';
  B.items = (S.items || []).map(x => ({ ...x }));
  detenerVoz(); cerrarHoja(); $('#bienvenida').classList.remove('oculto'); pintarBienvenida();
}
function cerrarBienvenida() { B.paso = 0; $('#bienvenida').classList.add('oculto'); }

function bLista() {
  const f = sinTildes(B.filtro.trim()), provs = [...new Set(S.malla.sectores.map(s => s.provincia))].sort((a, b) => a.localeCompare(b, 'es'));
  return provs.map(pr => {
    const ops = S.malla.sectores.map((s, k) => [s, k]).filter(([s]) => s.provincia === pr && (!f || sinTildes(s.nombre + ' ' + pr).includes(f)));
    if (!ops.length) return '';
    return `<div class="grupo">${esc(pr)}</div>` + ops.map(([s, k]) =>
      `<button type="button" class="b-sector${k === B.sector ? ' on' : ''}" data-bsector="${k}" ${k === B.sector ? 'aria-current="true"' : ''}><span>${esc(s.nombre)}</span><small>${s.altura >= PUNA_M ? 'puna · ' : ''}${miles(s.altura)} m</small></button>`).join('');
  }).join('') || '<p class="nota">No hay sectores con ese nombre.</p>';
}
const bElegidoTxt = () => { const s = S.malla.sectores[B.sector]; return s ? `<b>${esc(s.nombre)}</b> · ${esc(s.provincia)} · ${miles(s.altura)} m${B.nota ? ` · ${esc(B.nota)}` : ''}` : esc(B.nota || 'Toca tu sector en la lista o en el mapa.'); };
function bMini() {
  const cv = $('#bMini'); if (cv) MAPA.mini(cv, S.malla, { px: 8, suave: true, puntos: S.malla.sectores.map((s, k) => ({ fila: s.fila, columna: s.columna, sel: k === B.sector })) });
}
function pintarBienvenida() {
  const c = $('#bienvenida'), s = B.sector >= 0 ? S.malla.sectores[B.sector] : null;
  const cab = `<header class="b-cab">
      <span class="b-marca"><span class="sello-logo">${ico('copo')}<img src="assets/icono_qasa.png" alt="" width="40" height="40" onerror="this.remove()"></span><b>Qasa</b></span>
      <span class="b-paso" role="img" aria-label="Paso ${B.paso} de 2"><i class="${B.paso === 1 ? 'on' : 'hecho'}">1</i><i class="${B.paso === 2 ? 'on' : ''}">2</i></span>
      ${B.primera ? '' : `<button type="button" class="redondo" data-a="b-cerrar" aria-label="Cerrar sin cambiar">${ico('cerrar')}</button>`}
    </header>`;
  if (B.paso === 1) {
    c.innerHTML = `<div class="b-caja">${cab}
      <div class="b-titulo"><h1 id="bTitulo" tabindex="-1">¿Dónde está tu chacra?</h1>
        <p>${B.primera ? 'Hola. Qasa te avisa si esta noche hiela en tu chacra y hasta qué hora puedes protegerla. Sin cuenta ni contraseña.' : 'Elige tu sector en la lista o tócalo en el mapa.'}</p></div>
      <div class="b-donde">
        <div class="b-mapa"><canvas id="bMini" role="img" aria-label="Mapa pequeño de la Cordillera Blanca con los sectores. La misma lista está al lado."></canvas><small>Toca cerca de tu chacra</small></div>
        <div class="b-lista">
          <label class="buscador">${ico('buscar')}<input type="search" id="bBusca" placeholder="Busca tu pueblo" autocomplete="off" aria-label="Buscar sector" value="${esc(B.filtro)}"></label>
          <button type="button" class="boton" data-a="b-ubicacion">${ico('ubicacion')}<span>Usar mi ubicación</span></button>
          <div id="bSectores">${bLista()}</div>
        </div>
      </div>
      <footer class="b-pie">
        <p id="bElegido" class="b-elegido" role="status">${bElegidoTxt()}</p>
        <button type="button" class="boton primario b-sig" data-a="b-sig" ${s ? '' : 'disabled'}><span>Siguiente</span>${ico('der')}</button>
      </footer></div>`;
    bMini();
    const el = $('#bSectores .on'); if (el) el.scrollIntoView({ block: 'center' });
  } else {
    c.innerHTML = `<div class="b-caja">${cab}
      <div class="b-titulo"><h1 id="bTitulo" tabindex="-1">¿Qué siembras o crías?</h1>
        <p>En <b>${esc(s.nombre)}</b> (${esc(s.provincia)}, ${miles(s.altura)} m). Lo puedes cambiar cuando quieras.</p></div>
      <div class="b-que b-cosas">${selectorCosas(B.items)}</div>
      <footer class="b-pie">
        <button type="button" class="boton" data-a="b-atras">${ico('izq')}<span>Atrás</span></button>
        <button type="button" class="boton primario b-sig" data-a="b-listo" ${B.items.length ? '' : 'disabled'}><span>Listo${B.items.length > 1 ? ` · ${B.items.length}` : ''}</span>${ico('check')}</button>
      </footer></div>`;
  }
  if (!B.quieto) $('#bTitulo').focus({ preventScroll: true });
}
/* Elegir en el mapa chico o con la ubicación: se marca en la lista y se confirma con "Siguiente". */
function bElegir(k, nota = '') {
  B.sector = k; B.nota = nota; if (B.filtro) { B.filtro = ''; const b = $('#bBusca'); if (b) b.value = ''; }
  $('#bSectores').innerHTML = bLista(); $('#bElegido').innerHTML = bElegidoTxt(); $('[data-a="b-sig"]').disabled = k < 0; bMini();
  const el = $('#bSectores .on'); if (el) el.scrollIntoView({ block: 'center' });
}
const sectorCercano = (fila, columna) => S.malla.sectores.reduce((m, s, i) => { const d = Math.hypot(s.fila - fila, s.columna - columna); return d < m.d ? { k: i, d } : m; }, { k: -1, d: 1e9 });
function bUbicacion() {
  const decir = t => { B.nota = t; const el = $('#bElegido'); if (el) el.innerHTML = bElegidoTxt(); };
  if (!navigator.geolocation) return decir('este navegador no da la ubicación: elige de la lista');
  decir('buscando tu ubicación…');
  navigator.geolocation.getCurrentPosition(pos => {
    if (B.paso !== 1) return;
    const res = ubicarEnMalla(pos.coords.latitude, pos.coords.longitude);
    if (res.fuera) return decir('Qasa todavía no cubre tu zona, solo la Cordillera Blanca: elige un sector de la lista');
    const c = sectorCercano(res.fila, res.columna), km = Math.round(c.d * 3);
    bElegir(c.k, km >= 2 ? `el sector más cercano a ti, a ${km} km` : 'el sector donde estás');
  }, err => decir(err && err.code === 1 ? 'activa el permiso de ubicación o elige de la lista' : 'no se pudo obtener tu ubicación: elige de la lista'),
  { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 });
}
/* "Listo" en ¿Qué siembras o crías?: se guarda todo lo marcado; la alerta grande sigue a lo más urgente. */
function bTerminarItems() {
  if (!B.items.length) return;
  S.sector = B.sector; S.punto = null; S.items = B.items.map(x => ({ ...x })); S.riesgo = 'helada';
  S.perfil = S.items[0].id; S.fase = S.items[0].fase; S.faseNoSe = false;
  S.bienvenida = false; S.pestana = 'alerta'; S.detalle = false; cerrarBienvenida();
  if (!S.datos) { recordar(); return pintarEspera(); }
  fijarPrincipal(); recordar(); S.hora = evaluacion().kmin; pintar(); $('#panel').scrollTop = 0;
}
function bTerminar(perfil) {
  const p = S.malla.perfiles[perfil], cambio = B.primera || perfil !== S.perfil;
  S.sector = B.sector; S.punto = null; S.perfil = perfil;
  if (cambio) {                             // sin preguntar la etapa: se usa la más sensible (avisa antes) y se puede afinar en "Ver más"
    S.riesgo = 'helada';
    if (p.tipo === 'cultivo') { S.faseNoSe = true; S.fase = faseMasSensible(p); } else { S.faseNoSe = false; S.fase = p.fases[0].clave; }
  }
  S.bienvenida = false; S.pestana = 'alerta'; S.detalle = false; recordar(); cerrarBienvenida();
  if (!S.datos) return pintarEspera();      // el pronóstico todavía se está preparando: la pantalla de espera ya dice para dónde
  S.hora = evaluacion().kmin; pintar(); $('#panel').scrollTop = 0;      // la cabecera de la tarjeta ya dice dónde y qué: no hace falta otro aviso encima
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
  if (S.items && S.items.length && ITEMS()[S.items[0].id]) return abrirHoja(`${cabHoja('¿Qué siembras o crías?')}
    <div class="b-cosas">${selectorCosas(S.items)}</div>
    <div class="grupo">De la rancha (época de lluvias)</div>
    <div class="azulejos uno"><button type="button" data-perfil="rancha">${ico('gota', 'grande')}<span>Papa · rancha</span></button></div>
    <div class="fila-botones"><button type="button" class="boton primario" data-cerrar>Listo</button></div>`, 'cosas');
  abrirHoja(`${cabHoja('¿Qué quieres proteger?')}${azulejos}
    <div class="grupo">${cultivo ? '¿En qué etapa está?' : '¿Qué edad tienen?'}</div>
    <div class="opciones lista">${p.fases.map(f => `<button type="button" data-fase="${f.clave}" class="${!S.faseNoSe && f.clave === S.fase ? 'on' : ''}"><span>${esc(f.nombre)}</span><small>daño desde ${num(f.critico, 0)} °C</small></button>`).join('')}
      ${cultivo ? `<button type="button" data-fase="no_se" class="${S.faseNoSe ? 'on' : ''}"><span>No sé</span><small>usa ${esc(sinParentesis(sensible.nombre).toLowerCase())}, la más sensible</small></button>` : ''}</div>
    <p class="nota">Umbrales: ${esc(p.fuente)}.</p>
    <div class="fila-botones"><button type="button" class="boton primario" data-cerrar>Listo</button></div>`);
}
function hojaMenu() {
  abrirHoja(`${cabHoja('Más opciones')}
    <div class="opciones menu">
      ${S.vista === 'muni' ? `<button type="button" data-v="chacra">${ico('brote')}<span>Ir a Mi chacra</span></button>` : `<button type="button" data-a="muni-entrar">${ico('edificio')}<span>${MUNI.ok ? 'Ir a la vista del municipio' : 'Soy del municipio'}</span></button>`}
      <button type="button" data-a="datos">${ico(S.modo === 'caso' ? 'senal' : 'calendario')}<span>${S.modo === 'caso' ? 'Volver a hoy, en vivo' : 'Ver una noche real de helada · ' + fechaCaso()}</span></button>
      <button type="button" data-a="info">${ico('ayuda')}<span>Cómo funciona y cuánto acierta</span></button>
    </div>`);
}

/* La puerta de la vista Municipio: un código que comprueba el servidor. Con el código de demostración, la hoja lo dice. */
function hojaMuni(error = '') {
  const demo = S.malla.clave_demo;
  abrirHoja(`${cabHoja('Vista del municipio')}
    <p>Es para Defensa Civil y el municipio: ahí se ve qué anexos atender primero y se marca la ayuda enviada.</p>
    <label class="buscador">${ico('edificio')}<input type="password" id="claveMuni" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="Código del municipio" aria-label="Código del municipio"></label>
    ${error ? `<p class="nota error" role="alert">${esc(error)}</p>` : ''}
    <p class="nota">Solo para el personal del municipio y de Defensa Civil. El código se pide de nuevo al cerrar la sesión o el navegador.</p>
    ${demo ? `<details class="demo-codigo"><summary>¿Eres del jurado? Ver el código de demostración</summary><p>El código es <b>${esc(demo)}</b>. En un municipio real lo define quien instala Qasa.</p></details>` : ''}
    <div class="fila-botones"><button type="button" class="boton primario" data-a="clave-enviar">${ico('der')}<span>Entrar</span></button></div>`);
  const c = $('#claveMuni'); if (c) c.focus({ preventScroll: true });
}
async function comprobarClave(clave) {
  try { const r = await (await fetch('/api/clave', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ clave }) })).json(); return !!r.ok; }
  catch (e) { return false; }
}
async function entrarMuni() {
  const clave = ($('#claveMuni') || {}).value || '';
  if (!clave.trim()) return hojaMuni('Escribe el código.');
  if (!(await comprobarClave(clave.trim()))) return hojaMuni('Ese código no es. Pídelo en tu municipio.');
  MUNI.clave = clave.trim(); MUNI.ok = true; try { sessionStorage.setItem('qasa_muni', MUNI.clave); } catch (e) { /* sin almacenamiento */ }
  cerrarHoja(); cambiarVista('muni');
}
function salirMuni() {
  MUNI.ok = false; MUNI.clave = ''; try { sessionStorage.removeItem('qasa_muni'); } catch (e) { /* sin almacenamiento */ }
  S.ejemplos = false; cambiarVista('chacra'); aviso('Sesión del municipio cerrada. Para volver se pide el código.');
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
      <li><b>Dónde falla más:</b> en las noches más raras (heladas muy fuertes, aire muy seco o muy húmedo), que son pocas en los datos con que aprendió; donde el relieve cambia de golpe, porque en 3 km caben varias alturas; y en el viento. Por eso la alerta lleva margen y la app avisa cuando tu zona es de relieve quebrado.</li>
      <li>La vista del municipio pide un código: solo desde ahí se marca la ayuda enviada y se ven los teléfonos que dejaron los agricultores.</li>
      <li>La ayuda estimada usa una regla provisional del equipo (frazadas por familia y kits por crías perdidas). No es una norma oficial.</li>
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
  const avisos = [...S.campo.acciones, ...S.campo.reportes].filter(x => (x.anexo || x.sector) === s.nombre).sort((a, b) => (b.registrado || '').localeCompare(a.registrado || ''));
  const linea = (t, x, v) => `<div class="perfil-fila"><span class="chip ${x.c}">${ico(ICO_COLOR[x.c])}${nivelRiesgo(x)}</span><b>${t}</b><span>${v}</span></div>`;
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
  const r = await fetch(ruta, { method: 'POST', headers: { 'Content-Type': 'application/json', ...cabeceras() },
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
function hojaFiltrosMuni() {
  const ss = S.malla.sectores, provs = [...new Set(ss.map(s => s.provincia))].sort((a, b) => a.localeCompare(b, 'es'));
  const combos = Object.entries(S.malla.perfiles).flatMap(([p, d]) => d.fases.map(f => [`${p}|${f.clave}`, `${d.nombre} · ${sinParentesis(f.nombre)}`]));
  const ordenes = [['riesgo', 'Prioridad'], ['nombre', 'Nombre'], ['empieza', 'Hora de inicio'], ['horas', 'Horas de riesgo'], ['minima', 'Mínima del aire'], ['sensacion', 'Sensación crías'], ['rancha', 'Rancha']];
  abrirHoja(`${cabHoja('Filtrar y ordenar', '<span class="hoja-sub">Vista del municipio</span>')}
    <div class="muni-barra">
      <label>Provincia<select id="filtroProv"><option value="">Todas (${ss.length})</option>${provs.map(pr => `<option value="${esc(pr)}" ${S.provincia === pr ? 'selected' : ''}>${esc(pr)} (${ss.filter(s => s.provincia === pr).length})</option>`).join('')}</select></label>
      ${S.datos.noches.length > 1 ? `<label>Noche<select id="selNoche">${S.datos.noches.map((x, i) => `<option value="${i}" ${i === S.noche ? 'selected' : ''}>${esc(x.nombre)}</option>`).join('')}</select></label>` : ''}
      <label>Vigilar<select id="criterio"><option value="peor" ${S.criterio === 'peor' ? 'selected' : ''}>Peor caso (papa en flor o crías)</option>${combos.map(([v, t]) => `<option value="${v}" ${S.criterio === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>
    </div>
    <div class="grupo">Ordenar por</div>
    <div class="opciones">${ordenes.map(([v, t]) => `<button type="button" class="boton chico ${S.orden === v ? 'on' : ''}" data-orden="${v}">${t}</button>`).join('')}</div>
    <div class="fila-botones">
      <button type="button" class="boton" data-a="muni-limpiar">${ico('cerrar')}<span>Limpiar</span></button>
      <button type="button" class="boton primario" data-cerrar>${ico('check')}<span>Aplicar</span></button>
    </div>`);
}
function cambiarVista(v) {
  if (v === 'muni' && !MUNI.ok) return hojaMuni();          // sin el código no hay vista del municipio
  S.vista = v; S.animarPantalla = true; detenerVoz(); pararReproduccion(); cerrarHoja(); S.zoom = Q.get('zoom') || ''; S.hora = horaInicial(); S.firmaCampo = null; pintar(); cargarCampo();
}
function cambiarPestana(p) { S.pestana = p; S.vistaMapa = null; S.animarPantalla = true; detenerVoz(); pintar(); $('#panel').scrollTop = 0; }

document.addEventListener('toggle', ev => { const c = ev.target.classList; if (!c) return; if (c.contains('tabla-plegada')) S.tablaAbierta = ev.target.open; if (c.contains('regla-plegada')) S.reglaAbierta = ev.target.open; }, true);
document.addEventListener('click', async ev => {
  if (ev.target.id === 'modal' || ev.target.closest('[data-cerrar]')) { cerrarHoja(); if (!ev.target.closest('[data-a]')) return; }
  const b = ev.target.closest('button, a.boton, [data-anexo]'); if (!b || b.disabled) return;
  const d = b.dataset;
  if (d.v) cambiarVista(d.v);
  else if (d.ayuda) {                       // el municipio marca (o desmarca) la ayuda enviada a un anexo
    b.disabled = true;
    try { recibirCampo(await enviar('/api/ayuda', { anexo: d.ayuda, ayuda: d.texto || '', enviada: !d.quitar })); pintar(); aviso(d.quitar ? 'Desmarcado.' : `Listo. En ${d.ayuda} ya ven que la ayuda va en camino.`, 5000); }
    catch (e) { b.disabled = false; aviso('No se pudo guardar. Inténtalo otra vez.'); }
  }
  else if (d.regla) { const [c, x] = d.regla.split('|'), r = reglaAyuda(); r[c] = limita(r[c] + (+x), 1, 50); pintar(); }
  else if (d.ranexo) { leerReporte(); REP.anexo = d.ranexo; hojaReporte(); }
  else if (d.rdano) { leerReporte(); if (d.rdano in REP.danos) delete REP.danos[d.rdano]; else REP.danos[d.rdano] = ITEMS()[d.rdano].tipo === 'cultivo' ? '' : 1; const h = $('#hoja'), y = h.scrollTop; hojaReporte(); $('#hoja').scrollTop = y; }
  else if (d.rcuanto) { leerReporte(); const [id, k] = d.rcuanto.split('|'); REP.danos[id] = k; const h = $('#hoja'), y = h.scrollTop; hojaReporte(); $('#hoja').scrollTop = y; }
  else if (d.rmas) {
    leerReporte(); const [c, x] = d.rmas.split('|'), h = $('#hoja'), y = h.scrollTop;
    const cambio = v => limita(x[0] === '=' ? +x.slice(1) : v + (+x), c.startsWith('d:') ? 0 : 1, c.startsWith('d:') ? 5000 : 500);
    if (c.startsWith('d:')) REP.danos[c.slice(2)] = cambio(+REP.danos[c.slice(2)] || 0); else REP[c] = cambio(REP[c]);
    hojaReporte(); $('#hoja').scrollTop = y;
  }
  else if (d.dia !== undefined) { S.dia = +d.dia; S.ficha = null; pintar(); }
  else if (d.ficha) { S.ficha = d.ficha; pintar(); }
  else if (d.p) cambiarPestana(d.p);
  else if (d.f) { S.fuente = d.f === 'gfs' ? 'gfs' : 'qasa'; pintar(); }
  else if (d.canal) { S.canal = d.canal; detenerVoz(); pintar(); }
  else if (d.idioma) { S.idioma = d.idioma; detenerVoz(); pintar(); }
  else if (d.munitab) { S.muniTab = d.munitab; S.animarPantalla = true; pintar(); $('#panel').scrollTop = 0; if (d.munitab === 'tabla') requestAnimationFrame(() => pintarMapa()); }
  else if (d.orden) { S.orden = d.orden; pintar(); if ($('#modal').classList.contains('abierto') && b.closest('#hoja')) hojaFiltrosMuni(); }
  else if (d.noche !== undefined) { S.noche = +d.noche; detenerVoz(); alCambiarNoche(); }
  else if (d.estado) {                      // el municipio pasa un aviso al estado siguiente: nuevo → verificado → en camino → entregado
    const i = d.estado.lastIndexOf('|'), id = d.estado.slice(0, i), estado = d.estado.slice(i + 1);
    const ahora = new Date().toLocaleTimeString('es-PE', { hour: 'numeric', minute: '2-digit' });
    S.horasEstado[`${id}|${estado}`] = ahora;
    if (id.startsWith('ejemplo|')) { S.estadosEj = { ...(S.estadosEj || {}), [id]: estado }; pintar(); return; }
    b.disabled = true;
    try { recibirCampo(await enviar('/api/estado_aviso', { aviso: id, estado })); pintar(); aviso(`Aviso: ${ESTADO_TXT[estado].toLowerCase()}.`); }
    catch (e) { aviso('No se pudo guardar. Inténtalo otra vez.'); b.disabled = false; }
  }
  else if (d.a === 'muni-filtros') hojaFiltrosMuni();
  else if (d.a === 'muni-limpiar') { S.provincia = ''; S.criterio = 'peor'; S.orden = 'riesgo'; S.hora = horaInicial(); pintar(); if (b.closest('#hoja')) hojaFiltrosMuni(); }
  else if (d.despachar) hojaDespacharGrupo(+d.despachar);
  else if (d.zavisar) hojaAlertaMuni(d.zavisar);
  else if (d.zdespachar) hojaDespacharZona(d.zdespachar);
  else if (d.zdespOk) {
    const m = filasMuni(nocheActual()), Z = ZONAS[d.zdespOk], pend = criticosDe(m, d.zdespOk).filter(k => !conAyuda(m, k));
    if (!pend.length) return cerrarHoja();
    b.disabled = true;
    try {
      let r; for (const k of pend) r = await enviar('/api/ayuda', { anexo: m.ss[k].nombre, ayuda: mayus(Z.carga), enviada: true });
      recibirCampo(r); cerrarHoja(); pintar(); aviso(`Despachado: ${Z.carga} a ${sectoresTxt(pend.length)}.`, 5000);
    } catch (e) { b.disabled = false; aviso('No se pudo guardar todo el despacho. Inténtalo otra vez.'); }
  }
  else if (d.a === 'coe') { marcarCoe(nocheActual().clave); pintar(); }
  else if (d.festado !== undefined) { S.filtroEstado = d.festado; pintar(); }
  else if (d.despacharOk) {
    const g = +d.despacharOk, m = filasMuni(nocheActual()), { ss, evs } = m, ayudas = S.campo.ayudas || [];
    const pend = m.de(g).filter(i => !ayudas.some(x => x.sector === ss[i].nombre));
    if (!pend.length) return cerrarHoja();
    b.disabled = true;
    try {
      let r;
      for (const i of pend) r = await enviar('/api/ayuda', { anexo: ss[i].nombre, ayuda: accionSectorMuni(evs[i]), enviada: true });
      recibirCampo(r); cerrarHoja(); pintar(); aviso(`Ayuda enviada a toda la Prioridad ${g} (${sectoresTxt(pend.length)}).`, 5000);
    } catch (e) { b.disabled = false; aviso('No se pudo guardar todo el despacho. Inténtalo otra vez.'); }
  }
  else if (d.a === 'alerta-muni') hojaAlertaMuni();
  else if (d.a === 'alerta-confirmar') {
    const m = filasMuni(nocheActual()), l = criticosDe(m, S.alertaZona || '').map(k => m.ss[k].nombre); b.disabled = true;
    try { recibirCampo(await enviar('/api/alerta', { sectores: l })); cerrarHoja(); pintar(); aviso(`Alerta registrada para ${sectoresTxt(l.length)}. Demostración: no se envió ningún SMS.`, 6000); }
    catch (e) { aviso('No se pudo registrar. Inténtalo otra vez.'); b.disabled = false; }
  }
  else if (d.a === 'ver-distritos') { S.verDistritos = !S.verDistritos; pintar(); }
  else if (d.anexo !== undefined) hojaAnexo(+d.anexo);
  else if (d.bsector !== undefined) { B.sector = +d.bsector; B.nota = ''; B.paso = 2; pintarBienvenida(); }     // tocar un sector de la lista ya pasa al paso 2
  else if (d.bperfil) bTerminar(d.bperfil);
  else if (d.cosa || d.cfase) {
    const enB = !!b.closest('#bienvenida'), lista = enB ? B.items : S.items;
    if (d.cosa) {
      if (!enB && lista.length === 1 && lista[0].id === d.cosa) return aviso('Deja marcado al menos uno.');
      alternarCosa(lista, d.cosa);
    } else { const [id, fase] = d.cfase.split('|'), x = lista.find(y => y.id === id); if (x) x.fase = fase; }
    if (enB) { const caja = $('#bienvenida .b-que'), y = caja ? caja.scrollTop : 0; B.quieto = true; pintarBienvenida(); B.quieto = false; const c2 = $('#bienvenida .b-que'); if (c2) c2.scrollTop = y; }
    else { const h = $('#hoja'), y = h ? h.scrollTop : 0; S.riesgo = 'helada'; fijarPrincipal(); recordar(); detenerVoz(); S.hora = evaluacion().kmin; pintar(); hojaPerfil(); const h2 = $('#hoja'); if (h2) h2.scrollTop = y; }
  }
  else if (d.riesgo) { S.riesgo = d.riesgo === 'rancha' ? 'rancha' : 'helada'; if (S.pestana === 'clima') S.pestana = 'alerta'; recordar(); detenerVoz(); pintar(); $('#panel').scrollTop = 0; }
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
  else if (d.a === 'rep-dano') abrirReporte();
  else if (d.a === 'rep-enviar') enviarReporte(b);
  else if (d.a === 'muni-entrar') { if (MUNI.ok) cambiarVista('muni'); else hojaMuni(); }
  else if (d.a === 'muni-salir') salirMuni();
  else if (d.a === 'clave-enviar') entrarMuni();
  else if (d.a === 'ejemplos') { S.ejemplos = !S.ejemplos; pintar(); }
  else if (d.a === 'clima-otra') { delete S.clima[claveClima()]; pintar(); }
  else if (d.a === 'cambiar-chacra') abrirBienvenida(false);
  else if (d.a === 'b-sig') { if (B.sector >= 0) { B.paso = 2; pintarBienvenida(); } }
  else if (d.a === 'b-atras') { B.paso = 1; pintarBienvenida(); }
  else if (d.a === 'b-listo') bTerminarItems();
  else if (d.a === 'b-cerrar') cerrarBienvenida();
  else if (d.a === 'b-ubicacion') bUbicacion();
  else if (d.a === 'reintentar') cargarDatos();
  else if (d.a === 'perfil') hojaPerfil();
  else if (d.a === 'ubicacion') usarMiUbicacion();
  else if (d.a === 'comparar-mapa') { if (ancho()) S.fuente = S.fuente === 'gfs' ? 'qasa' : 'gfs'; else S.pestana = 'mapa'; pintar(); }   // en pantalla ancha el mapa ya está a la vista: se cambia de 3 km a 27 km
  else if (d.a === 'info') hojaInfo();
  else if (d.a === 'menu') hojaMenu();
  else if (d.a === 'voz') hablar(b);
  else if (d.a === 'copiar') copiar();
  else if (d.a === 'caso') { S.modo = 'caso'; cargarDatos(); }
  else if (d.a === 'datos') { cerrarHoja(); S.modo = S.modo === 'caso' ? 'vivo' : 'caso'; cargarDatos(); }
  else if (d.a === 'hora-' || d.a === 'hora+') { pararReproduccion(); ponerHora(horaK() + (d.a === 'hora+' ? 1 : -1)); }
  else if (d.a === 'play') { S.jugando = !S.jugando; ultimo = 0; pintarBotonPlay(); if (S.jugando) ponerHora(0); }
  else if (d.a === 'zoom') { S.zoom = zoomActual() === 'zona' ? 'todo' : 'zona'; S.vistaMapa = null; pintarMapa(); }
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
  if (ev.target.id === 'rAcepta') { const e = $('#rError'); if (e) e.classList.add('oculto'); return; }
  if (ev.target.id === 'filtroProv') { S.provincia = ev.target.value; S.hora = horaInicial(); pintar(); }
  else if (ev.target.id === 'criterio') { S.criterio = ev.target.value; pintar(); }
  else if (ev.target.id === 'selNoche') { S.noche = +ev.target.value; alCambiarNoche(); if ($('#modal').classList.contains('abierto') && ev.target.closest('#hoja')) hojaFiltrosMuni(); }
});
document.addEventListener('input', ev => {
  if (ev.target.id === 'bBusca') { B.filtro = ev.target.value; $('#bSectores').innerHTML = bLista(); }
});
document.addEventListener('keydown', ev => {
  if (ev.key === 'Escape') { if (hojaAbierta()) cerrarHoja(); else if (bAbierta() && !B.primera) cerrarBienvenida(); }
  if (ev.key === 'Enter' && ev.target.id === 'claveMuni') { ev.preventDefault(); entrarMuni(); }
  if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.matches && ev.target.matches('[data-anexo]')) { ev.preventDefault(); hojaAnexo(+ev.target.dataset.anexo); }
});
window.matchMedia('(min-width: 1000px)').addEventListener('change', () => pintar());
setInterval(() => { const c = $('.cuenta'), e = evaluacion(); if (c && e) c.outerHTML = cuentaRegresiva(e); }, 30000);
setInterval(() => { if (!document.hidden && S.datos) cargarCampo(); }, 10000);
/* El mapa chico de la bienvenida: tocar cerca de la chacra marca el sector más cercano. */
$('#bienvenida').addEventListener('click', ev => {
  const cv = ev.target.closest('#bMini'); if (!cv) return;
  const r = cv.getBoundingClientRect(), M = S.malla;
  bElegir(sectorCercano(M.filas - (ev.clientY - r.top) / r.height * M.filas - 0.5, (ev.clientX - r.left) / r.width * M.columnas - 0.5).k);
});
/* "Hoy" y "mañana" cambian con la hora: la rancha en vivo se vuelve a pedir cada 10 minutos, sin borrar lo que se ve. */
setInterval(() => { if (!document.hidden && S.modo === 'vivo' && S.rancha.vivo && (esRancha() || S.vista === 'muni')) cargarRancha(true); }, 600000);
/* Al volver a esta pestaña (por ejemplo, de la del agricultor a la del municipio) los avisos se piden de inmediato, sin esperar el ciclo. */
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.datos) { cargarCampo(); vigilar(); } });

/* ------------------------------------------------------------------ arranque */
(async function iniciar() {
  try { await A.cargarIconos(); } catch (e) { /* sin íconos la app sigue siendo usable */ }
  $$('[data-ico]').forEach(el => el.insertAdjacentHTML('afterbegin', ico(el.dataset.ico)));
  pintarCabecera(); pintarBotonPlay();
  try { S.malla = await (await fetch('/api/malla')).json(); } catch (e) { S.malla = null; return fallaEspera('No se pudo conectar con el servidor de Qasa. Ábrelo con: python app/servidor.py'); }
  if (!S.malla.api || S.malla.api < 9) return (S.malla = null, fallaEspera('El servidor de Qasa que está abierto es de una versión anterior. Ciérralo con Ctrl+C y vuelve a abrirlo con: python app/servidor.py'));
  /* La vista del municipio solo abre con su código (guardado en este equipo o en el enlace); si falta, se pide. */
  const quiereMuni = Q.get('vista') === 'muni';
  if (MUNI.clave) MUNI.ok = await comprobarClave(MUNI.clave);
  if (quiereMuni && MUNI.ok) S.vista = 'muni';
  if (!S.malla.perfiles[S.perfil]) S.perfil = 'papa';
  /* Sin chacra elegida se abre en un sector de valle donde se siembra papa; quien cría alpacas u ovejas, en uno de puna. */
  const quiere = Q.get('sector') || guardado.sector || (S.malla.perfiles[S.perfil].tipo === 'ganado' ? SECTOR_PUNA : SECTOR_VALLE);
  S.bienvenida = Q.get('modal') === 'bienvenida' || (!guardado.sector && !Q.has('sector') && !Q.has('quieto') && !quiereMuni);
  S.sector = Math.max(0, S.malla.sectores.findIndex(s => s.nombre.toLowerCase() === quiere.toLowerCase()));
  if (!perfilActual().fases.some(f => f.clave === S.fase)) S.fase = perfilActual().fases[0].clave;
  S.items = itemsIniciales(); if (S.items.length) { S.perfil = S.items[0].id; S.fase = S.items[0].fase; }
  MAPA.iniciar($('#mapa'), S.malla, alTocarMapa);
  requestAnimationFrame(avanzar);
  if (S.bienvenida) abrirBienvenida(true);           // la primera vez se elige la chacra mientras el servidor prepara el pronóstico
  await cargarDatos();
  if (!S.datos) return;
  if (Q.has('fila')) await elegirPunto(+Q.get('fila'), +Q.get('columna'));
  else if (guardado.punto && !Q.has('sector')) await elegirPunto(guardado.punto[0], guardado.punto[1]);
  const m = Q.get('modal'), anexo = Q.get('anexo');
  if (S.bienvenida) { /* la bienvenida ya está abierta */ }
  else if (m === 'info') hojaInfo(); else if (m === 'sector') abrirBienvenida(false); else if (m === 'perfil') hojaPerfil();
  else if (quiereMuni && !MUNI.ok) hojaMuni();
  else if (anexo && S.vista === 'muni') { const i = S.malla.sectores.findIndex(s => s.nombre.toLowerCase() === anexo.toLowerCase()); if (i >= 0) hojaAnexo(i); }
})();
