/* Qasa · Escudo contra Heladas · lógica e interacción.
   Los colores están en tema.css y los dibujos SVG en arte.js.
   El relieve 3D se dibuja en <canvas> 2D; los datos vienen de app/servidor.py (/api/malla, /api/datos, /api/punto, /api/reporte). */
'use strict';

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (x, d = 1) => { const t = Math.abs(x).toFixed(d); return (x < 0 && +t !== 0 ? '−' : '') + t; };
const miles = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const limita = (x, a, b) => Math.max(a, Math.min(b, x));
const COLOR = { rojo: '#ff5d52', ambar: '#ffb224', verde: '#3fd08a' };
const ETIQ = { rojo: 'ROJO · protege hoy', ambar: 'ÁMBAR · prepárate', verde: 'VERDE · sin helada' };
const nivelRiesgo = e => (e && e.nivel) || (e && e.p >= 75 ? 'Muy alto' : e && e.p >= 50 ? 'Alto' : e && e.p >= 15 ? 'Medio' : 'Bajo');
const nivelPorPct = p => (p >= 75 ? 'Muy alto' : p >= 50 ? 'Alto' : p >= 15 ? 'Medio' : 'Bajo');

const Q = new URLSearchParams(location.search);
const guardado = (() => { try { return JSON.parse(localStorage.getItem('qasa') || '{}'); } catch (e) { return {}; } })();
const S = {
  malla: null, datos: null, noche: 0, reportes: [],
  modo: Q.get('modo') === 'caso' ? 'caso' : 'vivo', vista: Q.get('vista') === 'muni' ? 'muni' : 'chacra',
  sector: 0, perfil: Q.get('perfil') || guardado.perfil || 'papa', fase: Q.get('fase') || guardado.fase || 'floracion',
  faseNoSe: !!guardado.faseNoSe,
  hora: 0, fuente: Q.get('fuente') === 'gfs' ? 'gfs' : 'qasa', idioma: Q.get('idioma') || 'es', jugando: false,
  subtab: Q.get('abrir') || 'noche', provincia: Q.get('provincia') || '',
  punto: null, bienvenida: false, costo: guardado.costo ?? 150, perdida: guardado.perdida ?? 1000,
  protegidos: guardado.protegidos || {}, tutorialVisto: !!guardado.tutorial && !Q.has('tutorial'),
};

/* ------------------------------------------------------------------ relieve 3D */
const ANCHO = 105, LARGO = 210, EXAG = 7, BASE = -4, FINO = 2, LEJOS = 560;   // km; EXAG = exageración vertical
const T3 = { listo: false, sucio: true, az: 1.78, el: 0.6, zoom: 1, esc: 1, cx: 0, cy: 0, azOrden: null, intro: 0 };
const lienzo = $('#escena'), ctx = lienzo.getContext('2d');
const capa = document.createElement('canvas'), ctxCapa = capa.getContext('2d');
let DPR = 1, VW = 0, VH = 0;

const PALETA = [[0, 62, 54, 44], [1200, 76, 66, 48], [2400, 52, 84, 60], [3300, 78, 104, 64], [4000, 116, 112, 80],
                [4600, 126, 124, 118], [5000, 180, 190, 204], [5500, 238, 245, 252]];
function colorAltura(m) {
  for (let k = 1; k < PALETA.length; k++) {
    if (m <= PALETA[k][0] || k === PALETA.length - 1) {
      const a = PALETA[k - 1], b = PALETA[k], t = limita((m - a[0]) / (b[0] - a[0]), 0, 1);
      return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t];
    }
  }
}

function bilineal(campo, R, C, r, c) {
  const r0 = Math.min(Math.floor(r), R - 2), c0 = Math.min(Math.floor(c), C - 2), fr = r - r0, fc = c - c0, i = r0 * C + c0;
  return (campo[i] * (1 - fc) + campo[i + 1] * fc) * (1 - fr) + (campo[i + C] * (1 - fc) + campo[i + C + 1] * fc) * fr;
}

function prepararTerreno() {
  const m = S.malla, R = m.filas, C = m.columnas, nr = (R - 1) * FINO + 1, nc = (C - 1) * FINO + 1, nq = (nr - 1) * (nc - 1);
  const vx = new Float32Array(nr * nc), vy = new Float32Array(nr * nc), vz = new Float32Array(nr * nc);
  for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) {
    const v = i * nc + j;
    vx[v] = (j / (nc - 1) - 0.5) * ANCHO; vy[v] = (i / (nr - 1) - 0.5) * LARGO; vz[v] = bilineal(m.dem, R, C, i / FINO, j / FINO) / 1000 * EXAG;
  }
  const base = new Float32Array(nq * 3), qx = new Float32Array(nq), qy = new Float32Array(nq), qr = new Float32Array(nq), qc = new Float32Array(nq);
  const dx = ANCHO / (nc - 1), dy = LARGO / (nr - 1), L = [-0.56, 0.3, 0.77];
  for (let i = 0; i < nr - 1; i++) for (let j = 0; j < nc - 1; j++) {
    const q = i * (nc - 1) + j, a = i * nc + j, b = a + 1, c = a + nc, d = c + 1;
    const gx = ((vz[b] + vz[d]) - (vz[a] + vz[c])) / (2 * dx), gy = ((vz[c] + vz[d]) - (vz[a] + vz[b])) / (2 * dy);
    const n = 1 / Math.hypot(gx, gy, 1), luz = Math.max(0, (-gx * L[0] - gy * L[1] + L[2]) * n), sombra = Math.min(0.42 + 0.85 * luz, 1.3);
    const alt = (vz[a] + vz[b] + vz[c] + vz[d]) / 4 / EXAG * 1000, col = colorAltura(alt);
    base[q * 3] = col[0] * sombra; base[q * 3 + 1] = col[1] * sombra; base[q * 3 + 2] = col[2] * sombra;
    qx[q] = (vx[a] + vx[b]) / 2; qy[q] = (vy[a] + vy[c]) / 2; qr[q] = (i + 0.5) / FINO; qc[q] = (j + 0.5) / FINO;
  }
  Object.assign(T3, { nr, nc, nq, vx, vy, vz, base, qx, qy, qr, qc, px: new Float32Array(nr * nc), py: new Float32Array(nr * nc),
                      orden: new Uint32Array(nq).map((_, k) => k), clave: new Float32Array(nq), colores: new Array(nq), listo: true, sucio: true });
  S.malla.sectores.forEach(s => {
    s.x = (s.columna / (C - 1) - 0.5) * ANCHO; s.y = (s.fila / (R - 1) - 0.5) * LARGO; s.z = m.dem[s.fila * C + s.columna] / 1000 * EXAG;
  });
  colorear(); encuadrar();
}

function proyectar(x, y, z) {
  const xr = x * T3.ca - y * T3.sa, yr = x * T3.sa + y * T3.ca, p = LEJOS / (LEJOS + yr * T3.ce - z * T3.se), e = T3.esc * T3.zoom * p;
  return [T3.cx + xr * e, T3.cy - (yr * T3.se + z * T3.ce) * e, yr];
}
function angulos() { T3.ca = Math.cos(T3.az); T3.sa = Math.sin(T3.az); T3.ce = Math.cos(T3.el); T3.se = Math.sin(T3.el); }

function limiteSuperiorMapa() {
  const barra = $('.barra');
  return Math.max(4, (barra ? Math.ceil(barra.getBoundingClientRect().bottom) : (VW <= 860 ? 96 : 60)) + 4);
}

/* Zona libre de la pantalla (sin el panel ni la línea de tiempo) y escala para que el valle entre completo. */
function zonaLibre() {
  const movil = VW <= 860, yBarra = limiteSuperiorMapa();
  if (!movil) return { x0: 526, x1: VW - 16, y0: Math.max(72, yBarra + 12), y1: VH - 86 };
  const tiempo = $('#tiempo'), yTiempo = tiempo && !tiempo.classList.contains('oculto')
    ? Math.floor(tiempo.getBoundingClientRect().top) - 6
    : Math.floor(VH * 0.36 - 60);
  const y0 = Math.min(yBarra + 28, Math.max(yBarra + 6, yTiempo - 48));
  return { x0: 6, x1: VW - 6, y0, y1: Math.max(y0 + 44, yTiempo) };
}
function encuadrar() {
  if (!T3.listo) return;
  /* Se encuadra para la vista final, no para un instante del giro de entrada: si los datos llegaban durante el giro,
     el valle quedaba más chico (70 % en celular) y descentrado. */
  const azAhora = T3.az; if (T3.intro > 0 && T3.azFinal !== undefined) T3.az = T3.azFinal;
  angulos(); const z = zonaLibre(), g = { esc: T3.esc, zoom: T3.zoom, cx: T3.cx, cy: T3.cy };
  T3.esc = 1; T3.zoom = 1; T3.cx = 0; T3.cy = 0;
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const sx of [-0.5, 0.5]) for (const sy of [-0.5, 0.5]) for (const zz of [BASE, 6 * EXAG]) {
    const p = proyectar(sx * ANCHO, sy * LARGO, zz); x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]);
  }
  T3.esc = Math.max(0.2, Math.min((z.x1 - z.x0) / (x1 - x0), (z.y1 - z.y0) / (y1 - y0)));
  T3.zoom = g.zoom; T3.cx = (z.x0 + z.x1) / 2 - (x0 + x1) / 2 * T3.esc; T3.cy = (z.y0 + z.y1) / 2 - (y0 + y1) / 2 * T3.esc;
  T3.az = azAhora; angulos(); T3.sucio = true;
}

/* Luz de la noche: 0 = atardecer o amanecer, 1 = noche cerrada. */
function oscuridad() {
  const n = nocheActual(); if (!n) return 0.75;
  const H = n.horas.length - 1, h = S.hora;
  return limita(Math.min(h / 2, (H - h) / 2.2), 0, 1);
}

/* Color de cada celda: relieve sombreado + tinte azul del frío + hielo donde la temperatura baja de 0 °C. */
function colorear() {
  if (!T3.listo) return;
  const n = nocheActual(), R = S.malla.filas, C = S.malla.columnas, osc = oscuridad(), luz = 1.02 - 0.3 * osc;
  let campo = null;
  if (n) {
    const F = S.fuente === 'gfs' ? n.G : n.T, h0 = Math.min(Math.floor(S.hora), F.length - 1), h1 = Math.min(h0 + 1, F.length - 1), f = S.hora - h0;
    if (f < 0.001 || h0 === h1) campo = F[h0];
    else { campo = T3.tmp || (T3.tmp = new Float32Array(R * C)); const a = F[h0], b = F[h1]; for (let k = 0; k < campo.length; k++) campo[k] = a[k] + (b[k] - a[k]) * f; }
  }
  for (let q = 0; q < T3.nq; q++) {
    let r = T3.base[q * 3] * luz, g = T3.base[q * 3 + 1] * luz, b = T3.base[q * 3 + 2] * (luz + 0.1 * osc);
    if (campo) {
      const t = bilineal(campo, R, C, T3.qr[q], T3.qc[q]) / 10;
      const frio = limita((4 - t) / 4, 0, 1) * 0.5, hielo = limita((0.8 - t) / 2.2, 0, 1) * 0.9, brillo = 0.72 + 0.28 * (T3.base[q * 3 + 2] / 200);
      r += (60 - r) * frio; g += (112 - g) * frio; b += (205 - b) * frio;
      r += (168 * brillo - r) * hielo; g += (236 * brillo - g) * hielo; b += (255 * brillo - b) * hielo;
    }
    T3.colores[q] = 'rgb(' + (r > 255 ? 255 : r | 0) + ',' + (g > 255 ? 255 : g | 0) + ',' + (b > 255 ? 255 : b | 0) + ')';
  }
  T3.sucio = true;
}

function dibujarTerreno() {
  const g = ctxCapa, { nr, nc, nq, vx, vy, vz, px, py } = T3; angulos();
  g.setTransform(DPR, 0, 0, DPR, 0, 0); g.clearRect(0, 0, VW, VH);
  for (let v = 0; v < nr * nc; v++) { const p = proyectar(vx[v], vy[v], vz[v]); px[v] = p[0]; py[v] = p[1]; }
  if (T3.azOrden === null || Math.abs(T3.azOrden - T3.az) > 0.002) {
    for (let q = 0; q < nq; q++) T3.clave[q] = T3.qx[q] * T3.sa + T3.qy[q] * T3.ca;
    T3.orden.sort((a, b) => T3.clave[b] - T3.clave[a]); T3.azOrden = T3.az;
  }
  g.lineWidth = 0.7; g.lineJoin = 'round';
  for (let k = 0; k < nq; k++) {
    const q = T3.orden[k], i = (q / (nc - 1)) | 0, j = q - i * (nc - 1), a = i * nc + j, b = a + 1, c = a + nc, d = c + 1;
    g.fillStyle = g.strokeStyle = T3.colores[q];
    g.beginPath(); g.moveTo(px[a], py[a]); g.lineTo(px[b], py[b]); g.lineTo(px[d], py[d]); g.lineTo(px[c], py[c]); g.closePath(); g.fill(); g.stroke();
  }
  /* Paredes de la maqueta: solo los dos bordes que miran a la cámara. */
  const bordes = [
    { ids: Array.from({ length: nc }, (_, j) => j), mx: 0, my: -0.5 }, { ids: Array.from({ length: nc }, (_, j) => (nr - 1) * nc + j), mx: 0, my: 0.5 },
    { ids: Array.from({ length: nr }, (_, i) => i * nc), mx: -0.5, my: 0 }, { ids: Array.from({ length: nr }, (_, i) => i * nc + nc - 1), mx: 0.5, my: 0 }];
  bordes.forEach(b => { b.prof = b.mx * ANCHO * T3.sa + b.my * LARGO * T3.ca; });
  bordes.sort((a, b) => a.prof - b.prof).slice(0, 2).reverse().forEach((b, k) => {
    g.beginPath(); b.ids.forEach((v, n) => n ? g.lineTo(px[v], py[v]) : g.moveTo(px[v], py[v]));
    for (let n = b.ids.length - 1; n >= 0; n--) { const v = b.ids[n], p = proyectar(vx[v], vy[v], BASE); g.lineTo(p[0], p[1]); }
    g.closePath(); g.fillStyle = k ? '#0d1433' : '#141d47'; g.fill(); g.strokeStyle = 'rgba(159,232,255,0.18)'; g.lineWidth = 1; g.stroke();
  });
  T3.sucio = false;
}

/* Estrellas fijas (se apagan al atardecer y al amanecer). */
const ESTRELLAS = (() => { let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; return Array.from({ length: 150 }, () => [r(), r() * 0.62, 0.4 + r() * 1.1, 0.3 + r() * 0.7]); })();

const CAJAS = [];   /* etiquetas ya dibujadas en este cuadro */
function etiqueta(g, x, y, txt, color, fuerte) {
  g.font = (fuerte ? '700 13px' : '600 11px') + ' "Segoe UI", system-ui, sans-serif';
  const w = g.measureText(txt).width + (fuerte ? 18 : 12), h = fuerte ? 24 : 18;
  const yMin = limiteSuperiorMapa(), z = zonaLibre(), yMax = Math.max(yMin + h, (VW <= 860 ? z.y1 : VH - 16) - h);
  const bx = limita(x - w / 2, 4, VW - w - 4);
  let by = y - h - (fuerte ? 16 : 10);
  const y0 = by;
  const choca = yy => CAJAS.find(c => bx < c[0] + c[2] && c[0] < bx + w && yy < c[1] + c[3] + 1 && c[1] < yy + h + 1);
  for (let i = 0; i < 6; i++) {   /* que no se encimen: sube lo justo para quedar encima de la que estorba */
    const c = choca(by); if (!c) break;
    by = c[1] - h - 2;
  }
  if (by < yMin) {
    /* Si no cabe arriba (p. ej. en celular bajo la barra), prueba debajo del punto */
    let alt = y + (fuerte ? 14 : 10);
    for (let i = 0; i < 6; i++) {
      const c = choca(alt); if (!c) break;
      alt = c[1] + c[3] + 2;
    }
    by = (alt >= yMin && alt <= yMax) ? alt : limita(by, yMin, yMax);
  }
  if (by < y0 && by + h < y - 6) {
    g.strokeStyle = color; g.globalAlpha = 0.7; g.lineWidth = 1; g.beginPath(); g.moveTo(x, by + h); g.lineTo(x, y - 6); g.stroke(); g.globalAlpha = 1;
  } else if (by > y + 6) {
    g.strokeStyle = color; g.globalAlpha = 0.7; g.lineWidth = 1; g.beginPath(); g.moveTo(x, by); g.lineTo(x, y + 6); g.stroke(); g.globalAlpha = 1;
  }
  CAJAS.push([bx, by, w, h]);
  g.fillStyle = 'rgba(8,12,32,0.86)'; g.beginPath(); g.roundRect(bx, by, w, h, h / 2); g.fill();
  g.strokeStyle = color; g.lineWidth = fuerte ? 1.6 : 1; g.stroke();
  g.fillStyle = '#f3f6ff'; g.textBaseline = 'middle'; g.fillText(txt, bx + (fuerte ? 9 : 6), by + h / 2 + 0.5);
}

function cuadro(ms) {
  requestAnimationFrame(cuadro);
  if (!T3.listo) return;
  if (T3.intro > 0) { T3.intro = Math.max(0, T3.intro - 0.018); T3.az = T3.azFinal + 0.9 * T3.intro * T3.intro; T3.sucio = true; }
  if (S.jugando) { avanzar(ms); if (!arrastre) { T3.az += 0.0011; T3.sucio = true; } }
  if (T3.sucio) dibujarTerreno();
  const g = ctx; g.setTransform(DPR, 0, 0, DPR, 0, 0); g.clearRect(0, 0, VW, VH);
  const osc = oscuridad();
  for (const e of ESTRELLAS) { g.globalAlpha = e[3] * (0.25 + 0.75 * osc) * (0.8 + 0.2 * Math.sin(ms / 900 + e[0] * 40)); g.fillStyle = '#fff'; g.beginPath(); g.arc(e[0] * VW, e[1] * VH, e[2], 0, 6.3); g.fill(); }
  const nn = nocheActual();
  if (nn) {   /* la luna cruza el cielo del relieve en sincronía con la de la chacra */
    const z = zonaLibre(), f = S.hora / (nn.horas.length - 1), lx = z.x0 + (0.1 + 0.8 * f) * (z.x1 - z.x0), ly = z.y0 + 70 - 46 * Math.sin(Math.PI * f);
    const halo = g.createRadialGradient(lx, ly, 2, lx, ly, 46); halo.addColorStop(0, 'rgba(255,250,225,' + 0.5 * osc + ')'); halo.addColorStop(1, 'rgba(255,250,225,0)');
    g.globalAlpha = 1; g.fillStyle = halo; g.beginPath(); g.arc(lx, ly, 46, 0, 6.3); g.fill();
    g.globalAlpha = 0.25 + 0.75 * osc; g.fillStyle = '#fff8dc'; g.beginPath(); g.arc(lx, ly, 11, 0, 6.3); g.fill();
  }
  g.globalAlpha = 1; g.drawImage(capa, 0, 0, VW, VH);
  dibujarSectores(g, ms); brujula(g);
  if (S.fuente === 'gfs' && S.datos) {
    const z = zonaLibre(); g.font = '700 14px "Segoe UI", system-ui, sans-serif'; g.textAlign = 'center'; g.fillStyle = 'rgba(255,255,255,0.92)';
    g.fillText('Así lo ve el pronóstico global solo: una cifra cada 27 km', (z.x0 + z.x1) / 2, Math.max(limiteSuperiorMapa() + 10, z.y0 + 4)); g.textAlign = 'left';
  }
}

/* Brújula: hacia dónde queda el norte con el giro actual. */
function brujula(g) {
  const z = zonaLibre(), x = z.x1 - 30, y = z.y0 + (VW <= 860 ? 22 : 54), dx = -T3.sa, dy = -T3.ca * T3.se, n = Math.hypot(dx, dy) || 1, ux = dx / n, uy = dy / n;
  g.fillStyle = 'rgba(8,12,32,0.7)'; g.strokeStyle = 'rgba(255,255,255,0.25)'; g.lineWidth = 1; g.beginPath(); g.arc(x, y, 18, 0, 6.3); g.fill(); g.stroke();
  g.strokeStyle = g.fillStyle = '#9fe8ff'; g.lineWidth = 2; g.beginPath(); g.moveTo(x - ux * 9, y - uy * 9); g.lineTo(x + ux * 6, y + uy * 6); g.stroke();
  g.beginPath(); g.moveTo(x + ux * 13, y + uy * 13); g.lineTo(x + ux * 5 - uy * 4.5, y + uy * 5 + ux * 4.5); g.lineTo(x + ux * 5 + uy * 4.5, y + uy * 5 - ux * 4.5); g.closePath(); g.fill();
  g.font = '700 10px "Segoe UI", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#f3f6ff'; g.fillText('N', x + ux * 26, y + uy * 26); g.textAlign = 'left';
}

function dibujarSectores(g, ms) {
  CAJAS.length = 0;
  const n = nocheActual(), ss = S.malla.sectores;
  const evs = n ? (S.vista === 'muni' ? muniEvaluaciones(n) : n.ev[S.perfil + '|' + S.fase]) : null;
  const enProv = k => S.vista !== 'muni' || !S.provincia || ss[k].provincia === S.provincia;
  const pts = ss.map((s, k) => { const p = proyectar(s.x, s.y, s.z + 0.6); s.sx = p[0]; s.sy = p[1]; return [p[2], k]; }).sort((a, b) => b[0] - a[0]);
  /* En celular el relieve es chico: solo se rotulan los 3 primeros (los que llevan "Enviar" en la lista), para que no lo tapen. */
  const top = S.vista === 'muni' && evs ? ordenMuni(evs).filter(k => enProv(k) && evs[k].c === 'rojo').slice(0, VW <= 860 ? 3 : 5) : [];
  for (const [, k] of pts) {
    const s = ss[k], e = evs && evs[k], col = e ? COLOR[e.c] : '#dfe6ff', sel = !S.punto && k === S.sector, r = sel ? 7.5 : S.vista === 'muni' ? 5 : 3.6;
    g.globalAlpha = enProv(k) ? (sel || S.vista === 'muni' ? 1 : 0.8) : 0.22;
    g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 1; g.beginPath(); g.moveTo(s.sx, s.sy); g.lineTo(s.sx, s.sy + (sel ? 12 : 7)); g.stroke();
    if (sel) {
      const pulso = (ms / 1400) % 1; g.strokeStyle = col; g.globalAlpha = 1 - pulso; g.lineWidth = 2.2;
      g.beginPath(); g.arc(s.sx, s.sy, r + 3 + pulso * 16, 0, 6.3); g.stroke(); g.globalAlpha = 1;
    }
    g.fillStyle = col; g.shadowColor = col; g.shadowBlur = sel ? 16 : 6; g.beginPath(); g.arc(s.sx, s.sy, r, 0, 6.3); g.fill();
    g.shadowBlur = 0; g.strokeStyle = '#fff'; g.lineWidth = sel ? 2 : 1; g.stroke();
  }
  g.globalAlpha = 1;
  for (const k of top) if (S.punto || k !== S.sector) etiqueta(g, ss[k].sx, ss[k].sy, ss[k].nombre, COLOR.rojo, false);
  const s = lugar(), e = evaluacionVista();
  if (S.punto) {
    const p = proyectar(s.x, s.y, s.z + 0.6), col = e ? COLOR[e.c] : '#dfe6ff', pulso = (ms / 1400) % 1; s.sx = p[0]; s.sy = p[1];
    g.strokeStyle = col; g.globalAlpha = 1 - pulso; g.lineWidth = 2.2; g.beginPath(); g.arc(s.sx, s.sy, 11 + pulso * 16, 0, 6.3); g.stroke(); g.globalAlpha = 1;
    g.fillStyle = col; g.shadowColor = col; g.shadowBlur = 16; g.beginPath(); g.moveTo(s.sx, s.sy - 10); g.lineTo(s.sx + 9, s.sy); g.lineTo(s.sx, s.sy + 10); g.lineTo(s.sx - 9, s.sy); g.closePath(); g.fill();
    g.shadowBlur = 0; g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke();
  }
  if (e) {
    const serie = S.fuente === 'gfs' ? e.serie_gfs : e.serie, h = limita(Math.round(S.hora), 0, serie.length - 1);
    etiqueta(g, s.sx, s.sy, s.nombre + ' · ' + num(serie[h]) + ' °C', COLOR[e.c], true);
  } else etiqueta(g, s.sx, s.sy, s.nombre, '#dfe6ff', true);
}

function ajustarLienzo() {
  DPR = Math.min(window.devicePixelRatio || 1, 2); VW = window.innerWidth; VH = window.innerHeight;
  for (const c of [lienzo, capa]) { c.width = Math.round(VW * DPR); c.height = Math.round(VH * DPR); }
  encuadrar(); T3.sucio = true;
}
window.addEventListener('resize', ajustarLienzo);

/* Girar el relieve 3D con el dedo o el mouse, acercar con rueda/pellizco, tocar un punto para elegir sector. */
const punteros = new Map(); let arrastre = null, pellizco = 0;
lienzo.addEventListener('pointerdown', ev => {
  detenerTutorial(false);
  lienzo.setPointerCapture(ev.pointerId); punteros.set(ev.pointerId, [ev.clientX, ev.clientY]);
  arrastre = { x: ev.clientX, y: ev.clientY, x0: ev.clientX, y0: ev.clientY, movido: false }; lienzo.classList.add('agarrando'); T3.intro = 0;
  if (punteros.size === 2) { const p = [...punteros.values()]; pellizco = Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]); }
});
lienzo.addEventListener('pointermove', ev => {
  if (!punteros.has(ev.pointerId)) return; punteros.set(ev.pointerId, [ev.clientX, ev.clientY]);
  if (punteros.size === 2) {
    const p = [...punteros.values()], d = Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]);
    if (pellizco) { T3.zoom = limita(T3.zoom * d / pellizco, 0.6, 3.5); T3.sucio = true; } pellizco = d; arrastre.movido = true; return;
  }
  if (!arrastre) return;
  const dx = ev.clientX - arrastre.x, dy = ev.clientY - arrastre.y; arrastre.x = ev.clientX; arrastre.y = ev.clientY;
  if (Math.hypot(ev.clientX - arrastre.x0, ev.clientY - arrastre.y0) > 6) arrastre.movido = true;
  if (arrastre.movido) { T3.az += dx * 0.006; T3.el = limita(T3.el + dy * 0.004, 0.28, 1.3); T3.sucio = true; }
});
const soltar = ev => {
  punteros.delete(ev.pointerId); lienzo.classList.remove('agarrando'); pellizco = 0;
  if (arrastre && !arrastre.movido && S.malla) {
    let mejor = -1, dm = 26;
    S.malla.sectores.forEach((s, k) => { const d = Math.hypot(s.sx - ev.clientX, s.sy - ev.clientY); if (d < dm) { dm = d; mejor = k; } });
    if (mejor >= 0) elegirSector(mejor);
    else if (S.vista === 'chacra' && S.datos) { const q = celdaEn(ev.clientX, ev.clientY); if (q) elegirPunto(q[0], q[1]); }
  }
  if (!punteros.size) arrastre = null;
};
lienzo.addEventListener('pointerup', soltar); lienzo.addEventListener('pointercancel', soltar);
lienzo.addEventListener('wheel', ev => { ev.preventDefault(); T3.zoom = limita(T3.zoom * Math.exp(-ev.deltaY * 0.0012), 0.6, 3.5); T3.sucio = true; }, { passive: false });

function celdaEn(x, y) {
  const { nc, nq, px, py } = T3, lado = (ax, ay, bx, by) => (bx - ax) * (y - ay) - (by - ay) * (x - ax);
  for (let k = nq - 1; k >= 0; k--) {
    const q = T3.orden[k], i = (q / (nc - 1)) | 0, j = q - i * (nc - 1), a = i * nc + j, b = a + 1, c = a + nc, d = c + 1;
    const s1 = lado(px[a], py[a], px[b], py[b]), s2 = lado(px[b], py[b], px[d], py[d]), s3 = lado(px[d], py[d], px[c], py[c]), s4 = lado(px[c], py[c], px[a], py[a]);
    if ((s1 >= 0 && s2 >= 0 && s3 >= 0 && s4 >= 0) || (s1 <= 0 && s2 <= 0 && s3 <= 0 && s4 <= 0)) return [Math.round(T3.qr[q]), Math.round(T3.qc[q])];
  }
  return null;
}

/* ------------------------------------------------------------------ datos */
const nocheActual = () => S.datos && S.datos.noches[S.noche];
const lugar = () => S.punto || S.malla.sectores[S.sector];
const evaluacion = () => { const n = nocheActual(); if (!n) return null; return S.punto ? S.punto.ev[n.clave][S.perfil + '|' + S.fase] : n.ev[S.perfil + '|' + S.fase][S.sector]; };
const ordenMuni = evs => evs.map((_, k) => k).sort((a, b) => (evs[b].p - evs[a].p) || (evs[a].v - evs[b].v));
/* La evaluación que manda en la vista abierta: en "Mi chacra", el perfil elegido; en "Municipio", el peor caso
   (papa en flor o crías recién nacidas), igual que la lista. Así la fila, la etiqueta del mapa y la barra dicen lo mismo. */
function evaluacionVista() {
  const n = nocheActual(); if (!n) return null;
  if (S.vista !== 'muni') return evaluacion();
  if (!S.punto) return muniEvaluaciones(n)[S.sector];
  const ev = S.punto.ev[n.clave], ep = ev['papa|floracion'] || Object.values(ev)[0];
  return peorCaso(ep, ev['crias|recien_nacidas'] || ep);
}
const perfilActual = () => S.malla.perfiles[S.perfil];
const faseActual = () => perfilActual().fases.find(f => f.clave === S.fase) || perfilActual().fases[0];
const faseMasSensible = p => p.fases.reduce((a, b) => (b.critico > a.critico ? b : a), p.fases[0]).clave;
const fechaCaso = () => { const [a, m, d] = S.malla.caso_real.split('-'); return +d + ' ' + ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'][m - 1] + ' ' + a; };

function claveProtegido() {
  const n = nocheActual(); if (!n) return '';
  const loc = S.punto ? `${S.punto.fila},${S.punto.columna}` : S.malla.sectores[S.sector].nombre;
  return `${n.clave}|${loc}|${S.perfil}`;
}
const estaProtegido = () => !!S.protegidos[claveProtegido()];

function recordar() {
  try {
    localStorage.setItem('qasa', JSON.stringify({ sector: S.malla.sectores[S.sector].nombre, perfil: S.perfil, fase: S.fase, faseNoSe: S.faseNoSe, costo: S.costo, perdida: S.perdida,
                                                   punto: S.punto ? [S.punto.fila, S.punto.columna] : null, protegidos: S.protegidos, tutorial: S.tutorialVisto }));
  } catch (e) { /* sin almacenamiento */ }
}
function aviso(txt, ms = 3200) { const a = $('#aviso'); a.textContent = txt; a.classList.remove('oculto'); clearTimeout(aviso.t); aviso.t = setTimeout(() => a.classList.add('oculto'), ms); }

async function cargarDatos() {
  const c = $('#cargando'); c.classList.remove('oculto'); detenerVoz(); S.jugando = false;
  $('#cargandoTxt').textContent = S.modo === 'caso' ? 'Trayendo la noche real de helada…' : 'Leyendo el pronóstico de esta noche… (la primera vez tarda cerca de un minuto)';
  $('#btnDatos').textContent = S.modo === 'caso' ? '📅 Noche real · ' + fechaCaso() : '🛰️ Hoy · en vivo';
  try {
    const r = await fetch('/api/datos?modo=' + S.modo), d = await r.json();
    if (!r.ok || d.error) throw new Error(d.error || 'sin respuesta');
    if (!d.noches.length) throw new Error('el pronóstico no trae una noche completa');
    /* El punto elegido se vuelve a pedir ANTES de cambiar de datos: si no, por unos cuadros el relieve buscaba
       las noches nuevas en el punto viejo y fallaba. Si no llega, se vuelve al sector. */
    const punto = S.punto ? await pedirPunto(S.punto.fila, S.punto.columna).catch(() => null) : null;
    S.datos = d; S.punto = punto; S.noche = Math.max(0, d.noches.findIndex(n => n.relativa === 0));
    c.classList.add('oculto'); $('#tiempo').classList.remove('oculto'); $('#leyenda').classList.remove('oculto');
    sincronizarFuente(); encuadrar(); alCambiarNoche();
  } catch (e) {
    $('#cargandoTxt').textContent = 'No se pudo leer el pronóstico (' + e.message + '). Revisa la conexión a internet y recarga la página.';
    c.querySelector('.aro').style.display = 'none';
  }
}

function alCambiarNoche() {
  const n = nocheActual(), e = evaluacionVista();
  $('#deslizador').max = n.horas.length - 1; S.hora = limita(Q.has('hora') ? +Q.get('hora') : e.kmin, 0, n.horas.length - 1);
  cargarReportes(); pintar(); ponerHora(S.hora);
}
async function cargarReportes() {
  const n = nocheActual(); if (!n) { S.reportes = []; return; }
  try { S.reportes = await (await fetch('/api/reportes?noche=' + encodeURIComponent(n.clave))).json(); } catch (e) { S.reportes = []; }
  if (S.vista === 'muni' || S.subtab === 'reporte') pintar();
}

function ponerHora(h) {
  const n = nocheActual(); if (!n) return;
  S.hora = limita(h, 0, n.horas.length - 1); $('#deslizador').value = Math.round(S.hora);
  const k = limita(Math.round(S.hora), 0, n.horas.length - 1), e = evaluacionVista(), serie = S.fuente === 'gfs' ? e.serie_gfs : e.serie;
  $('#relojHora').textContent = n.horas[k]; $('#relojDato').textContent = num(serie[k]) + ' °C · ' + lugar().nombre;
  const exacto = $('#tiraExacto');
  if (exacto) exacto.textContent = `${n.horas[k]} · ${num(serie[k])} °C`;
  document.querySelectorAll('.tira button').forEach((b, i) => b.classList.toggle('ahora', i === k));
  const osc = oscuridad(), mez = (a, b) => 'rgb(' + a.map((v, i) => Math.round(v + (b[i] - v) * osc)).join(',') + ')';
  const amanece = S.hora > n.horas.length / 2, st = document.body.style;
  st.setProperty('--cielo-a', mez(amanece ? [38, 44, 96] : [44, 30, 84], [7, 10, 28]));
  st.setProperty('--cielo-b', mez(amanece ? [120, 104, 168] : [122, 62, 120], [16, 26, 68]));
  st.setProperty('--cielo-c', mez(amanece ? [240, 170, 130] : [232, 126, 84], [29, 42, 94]));
  st.setProperty('--escena-cielo-arriba', mez(amanece ? [34, 42, 92] : [42, 26, 76], [8, 14, 40]));
  st.setProperty('--escena-cielo-abajo', mez(amanece ? [150, 118, 152] : [132, 66, 106], [28, 46, 102]));
  actualizarChacraHora();
  colorear();
}
let ultimo = 0;
function avanzar(ms) {
  const n = nocheActual(), dt = Math.min(80, ms - (ultimo || ms)); ultimo = ms;
  let h = S.hora + dt / 1000 * 1.7;
  if (h >= n.horas.length - 1) { h = n.horas.length - 1; S.jugando = false; $('#btnPlay').textContent = '▶'; setTimeout(() => { if (!S.jugando) ponerHora(evaluacionVista().kmin); }, 1400); }
  ponerHora(h);
}

function elegirSector(k) { S.sector = k; S.punto = null; recordar(); detenerVoz(); if (nocheActual()) S.hora = S.jugando ? S.hora : evaluacionVista().kmin; pintar(); if (nocheActual()) ponerHora(S.hora); }
async function pedirPunto(fila, columna) {
  const m = S.malla, r = await fetch(`/api/punto?modo=${S.modo}&fila=${fila}&columna=${columna}`), p = await r.json();
  if (!r.ok || p.error) throw new Error(p.error || 'sin respuesta');
  p.x = (p.columna / (m.columnas - 1) - 0.5) * ANCHO; p.y = (p.fila / (m.filas - 1) - 0.5) * LARGO; p.z = m.dem[p.fila * m.columnas + p.columna] / 1000 * EXAG;
  return p;
}
async function traerPunto(fila, columna) { S.punto = await pedirPunto(fila, columna); }
async function elegirPunto(fila, columna) {
  try { await traerPunto(fila, columna); } catch (e) { return aviso('No se pudo leer ese punto. Inténtalo otra vez.'); }
  recordar(); detenerVoz(); S.hora = S.jugando ? S.hora : evaluacionVista().kmin; pintar(); ponerHora(S.hora);
}

function ubicarEnMalla(lat, lon) {
  const lats = S.malla && S.malla.lats, lons = S.malla && S.malla.lons;
  if (!lats || !lons || !lats.length || !lons.length) return null;
  const tol = 0.015;
  if (lat < lats[0] - tol || lat > lats[lats.length - 1] + tol || lon < lons[0] - tol || lon > lons[lons.length - 1] + tol) {
    return { fuera: true };
  }
  let fila = 0, df = 1e9, columna = 0, dc = 1e9;
  lats.forEach((v, i) => { const d = Math.abs(v - lat); if (d < df) { df = d; fila = i; } });
  lons.forEach((v, j) => { const d = Math.abs(v - lon); if (d < dc) { dc = d; columna = j; } });
  return { fuera: false, fila, columna };
}

function usarMiUbicacion() {
  const msgEl = $('#ubiMsg');
  const avisarUbi = txt => {
    if (msgEl) { msgEl.textContent = txt; msgEl.classList.remove('oculto'); }
    aviso(txt, 4200);
  };
  if (!navigator.geolocation) return avisarUbi('Tu navegador no permite obtener la ubicación.');
  if (msgEl) { msgEl.textContent = 'Buscando tu ubicación…'; msgEl.classList.remove('oculto'); }
  navigator.geolocation.getCurrentPosition(async pos => {
    const res = ubicarEnMalla(pos.coords.latitude, pos.coords.longitude);
    if (!res) return avisarUbi('Espera un segundo a que cargue el mapa.');
    if (res.fuera) return avisarUbi('Qasa todavía no cubre tu zona (solo Cordillera Blanca)');
    await elegirPunto(res.fila, res.columna);
    if (!$('#modal').classList.contains('oculto')) {
      if (S.bienvenida) { S.bienvenida = false; modalPerfil(); } else cerrarModal();
    }
    aviso(`Ubicación lista: ${lugar().nombre} (${miles(lugar().altura)} m).`);
  }, err => {
    const txt = err && err.code === 1
      ? 'Activa el permiso de ubicación en tu navegador para usar este botón.'
      : 'No se pudo obtener tu ubicación. Elige tu sector de la lista.';
    avisarUbi(txt);
  }, { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 });
}

/* ------------------------------------------------------------------ Chacra viva (actualización 60fps sin recrear el SVG) */
function actualizarChacraHora() {
  const svg = $('#chacra-svg'), n = nocheActual(), e = evaluacion();
  if (!svg || !n || !e) return;
  const H = Math.max(1, n.horas.length - 1), f = limita(S.hora / H, 0, 1), k = limita(Math.round(S.hora), 0, n.horas.length - 1);
  const lx = 48 + 364 * f, ly = 96 - 124 * f * (1 - f);
  const luna = $('#luna-grupo', svg);
  if (luna) luna.setAttribute('transform', `translate(${lx.toFixed(1)}, ${ly.toFixed(1)})`);

  const serie = S.fuente === 'gfs' ? e.serie_gfs : e.serie;
  const valorHora = serie[k];
  const protegido = estaProtegido(), esGanado = perfilActual().tipo === 'ganado';
  const helando = !esGanado && valorHora <= e.umbral && !protegido;

  const escarcha = $('#capa-escarcha', svg);
  if (escarcha) escarcha.classList.toggle('helando', helando);

  const chip = $('#chacraChip');
  if (chip) {
    chip.classList.toggle('helando', helando);
    const etiquetaDato = esGanado ? `sensación ${num(valorHora)} °C` : `${num(valorHora)} °C`;
    chip.textContent = `🌙 ${n.horas[k]} · ${etiquetaDato}` + (helando ? ' · ❄️ Escarcha' : protegido ? ' · 🛡️ Protegida' : '');
  }

  /* La cría entra al cobertizo cuando hace frío / hay riesgo o cuando proteges las crías. */
  const cria = $('#cria-grupo', svg), luzCob = $('#cobertizo-luz', svg);
  const entraCobertizo = (e.c !== 'verde' && valorHora <= e.umbral + 2.0) || (esGanado && protegido) || valorHora <= 1.0;
  if (cria) cria.setAttribute('transform', entraCobertizo ? 'translate(56, 169) scale(0.84)' : 'translate(86, 174)');
  if (luzCob) luzCob.setAttribute('opacity', entraCobertizo ? '0.46' : '0.16');

  /* Ráfagas de viento según la velocidad del modelo a esa hora. */
  const viento = $('#viento-grupo', svg);
  if (viento && e.vientos) {
    const vKmh = e.vientos[k] || 0;
    viento.setAttribute('opacity', limita((vKmh - 8) / 20, 0, 0.85).toFixed(2));
  }

  /* Estrellas se atenúan al amanecer / atardecer. */
  const opEst = (0.2 + 0.8 * oscuridad()).toFixed(2);
  const est = $('#estrellas-escena', svg);
  if (est) est.setAttribute('opacity', opEst);
}

function puntoSvg(svg, clientX, clientY) {
  const r = svg.getBoundingClientRect();
  return [(clientX - r.left) / r.width * 460, (clientY - r.top) / r.height * 245];
}

function enlazarEscenaChacra() {
  const svg = $('#chacra-svg'); if (!svg) return;
  const luna = $('#luna-grupo', svg), manta = $('#manta-drag', svg);

  /* En celular el navegador no respeta touch-action en los <g> de un SVG: tomaba el gesto para desplazar el panel
     y cortaba el arrastre a los pocos píxeles. Con esto el dedo arrastra la luna y la manta hasta el final. */
  const sinDesplazar = ev => { if (ev.cancelable) ev.preventDefault(); };
  for (const el of [luna, manta]) {
    if (!el) continue;
    el.addEventListener('touchstart', sinDesplazar, { passive: false });
    el.addEventListener('touchmove', sinDesplazar, { passive: false });
  }

  if (luna) {
    let arrastrandoLuna = false;
    luna.addEventListener('pointerdown', ev => {
      ev.stopPropagation(); detenerTutorial(false); luna.setPointerCapture(ev.pointerId); arrastrandoLuna = true;
      luna.classList.add('arrastrando'); S.jugando = false; $('#btnPlay').textContent = '▶';
    });
    luna.addEventListener('pointermove', ev => {
      if (!arrastrandoLuna) return;
      const [sx] = puntoSvg(svg, ev.clientX, ev.clientY), n = nocheActual(); if (!n) return;
      ponerHora(limita((sx - 48) / 364, 0, 1) * (n.horas.length - 1));
    });
    const finLuna = () => { arrastrandoLuna = false; luna.classList.remove('arrastrando'); };
    luna.addEventListener('pointerup', finLuna); luna.addEventListener('pointercancel', finLuna);
    luna.addEventListener('keydown', ev => {
      if (ev.key === 'ArrowRight') { ev.preventDefault(); ponerHora(S.hora + 1); }
      if (ev.key === 'ArrowLeft') { ev.preventDefault(); ponerHora(S.hora - 1); }
    });
  }

  if (manta) {
    let dragManta = null;
    const zona = $('#zona-drop', svg), zonaTxt = $('#zona-drop-txt', svg);
    manta.addEventListener('pointerdown', ev => {
      ev.stopPropagation(); detenerTutorial(false); manta.setPointerCapture(ev.pointerId);
      const [sx, sy] = puntoSvg(svg, ev.clientX, ev.clientY);
      dragManta = { sx0: sx, sy0: sy, movido: false, sx, sy };
      manta.classList.add('arrastrando');
      if (zona) zona.classList.remove('oculto'); if (zonaTxt) zonaTxt.classList.remove('oculto');
    });
    manta.addEventListener('pointermove', ev => {
      if (!dragManta) return;
      const [sx, sy] = puntoSvg(svg, ev.clientX, ev.clientY);
      dragManta.sx = sx; dragManta.sy = sy;
      if (Math.hypot(sx - dragManta.sx0, sy - dragManta.sy0) > 6) dragManta.movido = true;
      manta.setAttribute('transform', `translate(${(sx - 18).toFixed(1)}, ${(sy - 10).toFixed(1)})`);
    });
    const finManta = () => {
      if (!dragManta) return;
      const { sx, sy, movido } = dragManta; dragManta = null;
      manta.classList.remove('arrastrando');
      if (zona) zona.classList.add('oculto'); if (zonaTxt) zonaTxt.classList.add('oculto');
      const esGanado = perfilActual().tipo === 'ganado';
      const enZona = esGanado ? (sx >= 15 && sx <= 115 && sy >= 115 && sy <= 198) : (sx >= 88 && sx <= 282 && sy >= 145 && sy <= 225);
      if (!movido || enZona) {
        marcarProtegido(true);
      } else {
        manta.setAttribute('transform', 'translate(292, 198)');
      }
    };
    manta.addEventListener('pointerup', finManta); manta.addEventListener('pointercancel', finManta);
    manta.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); marcarProtegido(true); } });
  }
}

function marcarProtegido(si) {
  const k = claveProtegido(); if (!k) return;
  if (si) S.protegidos[k] = true; else delete S.protegidos[k];
  recordar();
  pintar();
  ponerHora(S.hora);
  if (si) aviso(perfilActual().tipo === 'ganado' ? '🛡️ Listo: crías guardadas en el cobertizo.' : '🛡️ Listo: registraste “protegí mi chacra”.');
}

/* ------------------------------------------------------------------ panel */
function fichas(conSector) {
  const s = lugar(), p = perfilActual(), f = faseActual(), n = S.datos.noches;
  const faseTxt = S.faseNoSe ? 'No sé · más sensible' : f.nombre.replace(/\s*\(.*\)/, '');
  let h = '<div class="fichas">';
  if (conSector) h += `<button class="ficha" data-a="sector">📍 <span>${esc(s.nombre)} <small>· ${miles(s.altura)} m</small></span><span class="cambia">▼</span></button><button class="ficha" data-a="ubicacion" title="Usar la celda de 3 km más cercana a tu ubicación">🧭 <span>Usar mi ubicación</span></button>`;
  h += `<button class="ficha" data-a="perfil">${p.emoji} <span>${esc(p.nombre)} <small>· ${esc(faseTxt)}</small></span><span class="cambia">▼</span></button></div>`;
  if (n.length > 1) h += '<div class="noches">' + n.map((x, k) => `<button data-noche="${k}" class="${k === S.noche ? 'on' : ''}">${esc(x.nombre)}</button>`).join('') + '</div>';
  return h;
}

function cuentaRegresiva(e) {
  const n = nocheActual(); if (S.modo !== 'vivo' || n.relativa !== 0 || e.c === 'verde') return '';
  const min = Math.round((Date.parse(e.lim_iso + 'Z') - (Date.now() - 5 * 3600e3)) / 60000);
  if (min <= 0) return '<div class="cuenta">⏰ Hazlo ahora</div>';
  return `<div class="cuenta">⏳ Quedan ${min >= 60 ? Math.floor(min / 60) + ' h ' : ''}${min % 60} min</div>`;
}

function explicarChacra(e, s) {
  const huaraz = S.malla && S.malla.sectores.find(x => x.nombre === 'Huaraz');
  const difAlt = huaraz ? s.altura - huaraz.altura : 0;
  let relHuaraz = '';
  if (huaraz && s.nombre !== 'Huaraz') {
    if (Math.abs(difAlt) < 50) relHuaraz = ', casi a la misma altura que Huaraz';
    else if (difAlt > 0) relHuaraz = `, ${miles(difAlt)} m más alta que Huaraz`;
    else relHuaraz = `, ${miles(-difAlt)} m más baja que Huaraz`;
  }
  const difT = e.tmin - e.gfs;
  const dirT = difT < -0.05 ? `${num(Math.abs(difT))} °C más frío` : difT > 0.05 ? `${num(Math.abs(difT))} °C más cálido` : 'casi igual';
  const esGanado = perfilActual().tipo === 'ganado';
  const extraViento = esGanado && (e.viento >= 5 || e.st < e.tmin - 0.05)
    ? ` Con viento de ${e.viento} km/h (U y V del modelo), la sensación térmica baja a ${num(e.st)} °C.`
    : '';
  return `Tu chacra está a ${miles(s.altura)} m${relHuaraz}. El pronóstico global de 27 km dice ${num(e.gfs)} °C; Qasa a 3 km dice ${num(e.tmin)} °C (${dirT}).${extraViento}`;
}

function subtabContenido(e, n, p, f, ganado) {
  const k = Math.round(S.hora), u = e.umbral;
  if (S.subtab === 'porque') {
    const exp = explicarChacra(e, lugar());
    return `
      <div class="comparar">
        <div><b>${num(e.gfs)} °C</b><span>Pronóstico global solo · 27 km</span></div>
        <div class="nuestro"><b>${num(e.tmin)} °C</b><span>Qasa · 3 km</span></div>
      </div>
      <p>${esc(exp)}</p>
      <p style="margin-top:6px;color:var(--tenue);font-size:.76rem">${esc(e.porque)}</p>`;
  }
  if (S.subtab === 'costo') {
    return `
      <div class="cuentas">
        <label>Proteger me cuesta<span>S/ <input type="number" id="costo" inputmode="numeric" min="0" step="10" value="${S.costo}"></span></label>
        <label>Si se daña, pierdo<span>S/ <input type="number" id="perdida" inputmode="numeric" min="0" step="50" value="${S.perdida}"></span></label>
      </div>
      <p id="conviene"></p>`;
  }
  if (S.subtab === 'reporte') {
    const loc = lugar().nombre, propios = S.reportes.filter(r => r.sector === loc);
    const ultimoRep = propios[propios.length - 1];
    const estadoRep = ultimoRep
      ? `<p class="rep-ok">✅ Guardado en el servidor para <b>${esc(loc)}</b> (${propios.length} ${propios.length === 1 ? 'reporte' : 'reportes'}): ${ultimoRep.hubo_helada === 'sí' ? (ultimoRep.dano !== 'ninguno' ? 'sí heló y hubo daño' : 'sí heló, sin daño') : 'no heló'}. Ya aparece en Municipio.</p>`
      : '<p>Tu respuesta se guarda en el servidor, le llega al municipio y ayuda a afinar el margen de la alerta.</p>';
    return `
      <div class="reporte">
        <button type="button" data-rep="sí|fuerte">❄️ Sí heló y hubo daño</button>
        <button type="button" data-rep="sí|ninguno">🌬️ Sí heló, pero sin daño</button>
        <button type="button" data-rep="no|ninguno">✅ No heló</button>
      </div>
      ${estadoRep}`;
  }
  const serie = S.fuente === 'gfs' ? e.serie_gfs : e.serie;
  /* Cada hora se pinta con la misma regla del semáforo (la calcula el servidor): la hora más fría siempre sale del color de la alerta. */
  const porHora = (S.fuente === 'gfs' ? e.cg : e.cs) || '', CELDA = { r: COLOR.rojo, a: COLOR.ambar };
  const tira = serie.map((v, i) => {
    const col = CELDA[porHora[i]] || `rgba(63,208,138,${limita(0.95 - (v - u) * 0.06, 0.35, 0.95)})`;
    return `<button data-hora="${i}" class="${i === k ? 'ahora' : ''}" style="background:${col}" title="${n.horas[i]}: ${num(v)} °C">${num(v)}</button>`;
  }).join('');
  const horas = n.horas.map((h, i) => `<span>${i % 2 ? '' : h.replace(' a. m.', 'a').replace(' p. m.', 'p')}</span>`).join('');
  const nota = ganado
    ? `Para las crías usamos la sensación térmica (temperatura + viento, U y V del modelo). A la hora más fría: viento de ${e.viento} km/h → se siente como ${num(e.st)} °C. Avisamos desde ${num(u, 0)} °C.`
    : `Tu ${p.nombre.toLowerCase()} (${f.nombre.toLowerCase()}) se daña desde ${num(e.critico, 0)} °C. Avisamos desde ${num(u, 0)} °C por el enfriamiento de la hoja.`;
  return `<div class="tira-cab"><span>Hora a hora (°C)</span><b id="tiraExacto">${esc(n.horas[k])} · ${num(serie[k])} °C</b></div><div class="tira">${tira}</div><div class="tira-horas">${horas}</div><p class="tira-nota">${esc(nota)}</p>`;
}

function pintarChacra() {
  const n = nocheActual(), e = evaluacion(), p = perfilActual(), f = faseActual(), ganado = p.tipo === 'ganado';
  const protegido = estaProtegido();
  const msg = e.msg[S.idioma], borrador = S.idioma === 'qu' && !S.malla.quechua_revisado;
  const todoVerde = S.modo === 'vivo' && n.ev[S.perfil + '|' + S.fase].every(x => x.c === 'verde');
  const escenaHtml = window.QASA_ARTE.escenaChacra({ perfil: S.perfil, riesgo: e.c, protegido });

  const avisoLimite = S.modo === 'vivo'
    ? '<p class="nota-limite">Modelo entrenado con datos de febrero a junio de 2024: en esta época del año tómalo con margen.</p>'
    : '';

  $('#panel').innerHTML = fichas(true) + avisoLimite + `
    <div class="chacra-caja">
      <div class="chacra-barra">
        <div id="chacraChip" class="chacra-chip">🌙 –</div>
        <div class="chacra-pista">Arrastra la luna${!protegido && e.c !== 'verde' ? ' · Arrastra la manta' : ''}</div>
      </div>
      ${escenaHtml}
      ${protegido ? `<div class="protegido-pill">🛡️ Protegí mi chacra <button data-a="quitar-manta">Quitar</button></div>` : ''}
      <div id="tutorialBanner" class="tutorial-banner oculto">
        <span id="tutorialTxt"></span>
        <button type="button" data-a="saltar-tutorial">Saltar</button>
        <i id="tutorialProg" class="tutorial-prog"></i>
      </div>
    </div>

    <div class="globo-alpaca ${e.c}">
      <div class="globo-top">
        <span class="semaforo-tag ${e.c}">${ETIQ[e.c]}</span>
        ${cuentaRegresiva(e)}
        <div class="idiomas-mini">
          <button data-idioma="es" class="${S.idioma === 'es' ? 'on' : ''}">ES</button>
          <button data-idioma="qu" class="${S.idioma === 'qu' ? 'on' : ''}">Quechua</button>
        </div>
      </div>
      <h1>${esc(e.titulo)}</h1>
      <p class="orden">${esc(e.orden)}</p>
      ${ganado && (e.viento >= 5 || e.st < e.tmin - 0.05) ? `<p class="viento-sens">💨 viento ${e.viento} km/h → se siente como <b>${num(e.st)} °C</b></p>` : ''}
      <p class="globo-msg">${esc(msg)}</p>
      ${borrador ? '<p class="globo-nota">Borrador de quechua ancashino (pendiente de revisión por hablante).</p>' : ''}
      <div class="acciones-fila">
        <button class="boton-mini" data-a="voz">🔊 Escuchar</button>
        <a class="boton-mini wsp" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(msg)}">💬 WhatsApp</a>
        <button type="button" class="boton-mini" data-a="porque-chacra">🔍 ¿Por qué en mi chacra?</button>
        ${!protegido ? `<button class="boton-mini proteger" data-a="proteger">🛡️ ${ganado ? 'Guardar crías' : 'Cubrir chacra'}</button>` : ''}
      </div>
    </div>

    <div class="datos-mini">
      <div class="dato"><b>${num(ganado ? e.st : e.tmin)} °C</b><span>${ganado ? 'sensación mínima' : 'mínima noche'}</span></div>
      <div class="dato"><b>${esc(e.hmin)}</b><span>hora más fría</span></div>
      <div class="dato"><b>${esc(nivelRiesgo(e))}</b><span>riesgo de daño</span></div>
    </div>

    <div class="subtabs" role="tablist">
      <button data-subtab="noche" class="${S.subtab === 'noche' ? 'on' : ''}">⏱️ Noche</button>
      <button data-subtab="porque" class="${S.subtab === 'porque' ? 'on' : ''}">🔍 27 vs 3 km</button>
      <button data-subtab="costo" class="${S.subtab === 'costo' ? 'on' : ''}">🧮 Costo</button>
      <button data-subtab="reporte" class="${S.subtab === 'reporte' ? 'on' : ''}">📝 ¿Heló?</button>
    </div>
    <div class="subtab-panel">${subtabContenido(e, n, p, f, ganado)}</div>
    ${todoVerde ? `<button class="sugerencia" data-a="caso">Hoy no hiela en la zona. Mira una noche real de helada (${fechaCaso()}) →</button>` : ''}`;

  enlazarEscenaChacra();
  const svg = $('#chacra-svg'), manta = $('#manta-drag', svg), mantaPuesta = $('#manta-puesta', svg);
  if (manta && !protegido && e.c !== 'verde') manta.classList.add('animar');
  if (mantaPuesta) mantaPuesta.classList.toggle('oculto', !protegido);
}

function peorCaso(ep, ec) {
  const ganaCrias = ec.p > ep.p || (ec.p === ep.p && ec.v < ep.v);
  const peor = ganaCrias ? ec : ep;
  const motivo = ganaCrias ? 'crias' : 'cultivo';
  const envio = ganaCrias ? 'frazadas, heno y kit veterinario' : 'plástico y frazadas';
  return { ...peor, motivo, envio, valorMostrar: ganaCrias ? ec.st : ep.tmin, esCrias: ganaCrias };
}
function muniEvaluaciones(n) {
  const papas = n.ev['papa|floracion'] || Object.values(n.ev)[0];
  const crias = n.ev['crias|recien_nacidas'] || papas;
  return papas.map((ep, k) => peorCaso(ep, crias[k]));
}

function textoBrigadas(n, ss, evs, ord, prov) {
  const cta = c => ord.filter(k => evs[k].c === c).length;
  let txt = `QASA · Defensa Civil${prov ? ' · ' + prov : ''} · ${n.nombre}\n`;
  txt += `🔴 ${cta('rojo')} en rojo · 🟡 ${cta('ambar')} en ámbar · 🟢 ${cta('verde')} en verde\n`;
  ord.slice(0, 3).forEach((k, i) => {
    const e = evs[k], s = ss[k];
    txt += `${i + 1}. ${s.nombre} (${s.provincia}, ${miles(s.altura)} m): ${e.esCrias ? 'sensación' : 'mínima'} ${num(e.valorMostrar)} °C · enviar ${e.envio}\n`;
  });
  return txt.trim();
}

function pintarMuni() {
  const n = nocheActual(), ss = S.malla.sectores, evs = muniEvaluaciones(n);
  const emPapa = S.malla.perfiles.papa.emoji, emCrias = S.malla.perfiles.crias.emoji;
  const provs = [...new Set(ss.map(s => s.provincia))].sort();
  if (S.provincia && !provs.includes(S.provincia)) S.provincia = '';
  const ord = ordenMuni(evs).filter(k => !S.provincia || ss[k].provincia === S.provincia);
  const cta = c => ord.filter(k => evs[k].c === c).length;
  const repsVis = S.provincia ? S.reportes.filter(r => r.provincia === S.provincia) : S.reportes;
  const conDano = repsVis.filter(r => r.dano !== 'ninguno').length;
  const filas = ord.map((k, i) => {
    const e = evs[k], s = ss[k], nrep = repsVis.filter(r => r.sector === s.nombre).length;
    const envioHtml = i < 3
      ? `<span class="envio">📦 Enviar: <b>${esc(e.envio)}</b> (${e.esCrias ? 'riesgo por crías' : 'riesgo por cultivo'})</span>`
      : '';
    return `<li class="${e.c} ${!S.punto && k === S.sector ? 'sel' : ''}" data-sector="${k}"><span class="n">${i + 1}</span>
      <span class="nom"><b>${esc(s.nombre)}${nrep ? ' · 📝' + nrep : ''}</b><span>${esc(s.provincia)} · ${miles(s.altura)} m</span>${envioHtml}</span>
      <span class="val"><i title="${e.esCrias ? 'Sensación térmica (temperatura + viento) para las crías' : 'Temperatura mínima del aire para la papa'}">${e.esCrias ? emCrias : emPapa}</i> ${num(e.valorMostrar)} °C<span>${esc(nivelRiesgo(e))} · ${esc(e.hmin)}</span></span></li>`;
  }).join('');
  const reps = repsVis.length
    ? repsVis.slice().reverse().map(r => {
        const txt = r.hubo_helada === 'sí' ? (r.dano !== 'ninguno' ? '❄️ heló y hubo daño' : '🌬️ heló, sin daño') : '✅ no heló';
        const hora = (r.registrado || '').slice(11, 16);
        const perf = r.perfil && S.malla.perfiles[r.perfil] ? S.malla.perfiles[r.perfil].nombre.toLowerCase() : '';
        const meta = [perf, hora].filter(Boolean).join(' · ');
        return `<div class="rep"><b>${esc(r.sector)}</b> · ${txt} · modelo ${esc(r.tmin_modelo)} °C${meta ? ` <span class="rep-meta">(${esc(meta)})</span>` : ''}</div>`;
      }).join('')
    : '<p class="vacio">Todavía no hay reportes de esta noche. Aparecen aquí cuando un agricultor responde “📝 ¿Heló?”.</p>';
  const avisoLimite = S.modo === 'vivo'
    ? '<p class="nota-limite">Modelo entrenado con datos de febrero a junio de 2024: en esta época del año tómalo con margen.</p>'
    : '';
  const nochesHtml = S.datos.noches.length > 1
    ? '<div class="noches">' + S.datos.noches.map((x, k) => `<button data-noche="${k}" class="${k === S.noche ? 'on' : ''}">${esc(x.nombre)}</button>`).join('') + '</div>'
    : '';
  const opsProv = provs.map(pr => {
    const cnt = ss.filter(s => s.provincia === pr).length;
    return `<option value="${esc(pr)}" ${S.provincia === pr ? 'selected' : ''}>${esc(pr)} (${cnt})</option>`;
  }).join('');
  $('#panel').innerHTML = nochesHtml + `
    <div class="muni-filtros">
      <label>Provincia: <select id="filtroProv" aria-label="Filtrar ranking por provincia"><option value="">Todas (${ss.length})</option>${opsProv}</select></label>
      <span class="muni-criterio">Peor caso: ${emPapa} mínima de la papa o ${emCrias} sensación de las crías</span>
    </div>` + avisoLimite + `
    <h2>${esc(n.nombre)} · ${ord.length} ${ord.length === 1 ? 'sector' : 'sectores'}</h2>
    <div class="conteo">
      <div class="rojo"><b>${cta('rojo')}</b><span>en rojo</span></div><div class="ambar"><b>${cta('ambar')}</b><span>en ámbar</span></div>
      <div class="verde"><b>${cta('verde')}</b><span>en verde</span></div><div><b>${repsVis.length}</b><span>${conDano} con daño</span></div>
    </div>
    <div class="acciones"><a class="boton wsp ancho" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(textoBrigadas(n, ss, evs, ord, S.provincia))}">💬 Enviar el orden a las brigadas</a></div>
    <h2>Reportes del campo</h2>${reps}
    <h2>A dónde mandar ayuda primero</h2><ol class="lista">${filas}</ol>`;
}

/* Regla de costo y pérdida: conviene proteger cuando el riesgo supera costo / pérdida. */
function conviene() {
  const c = $('#conviene'), e = evaluacion(); if (!c || !e) return;
  const C = Math.max(0, S.costo), L = Math.max(0, S.perdida), p = limita(e.p, 0, 99) / 100, espera = Math.round(p * L);
  if (!L) { c.textContent = 'Escribe cuánto perderías si la helada daña lo que cuidas.'; return; }
  const desde = Math.min(99, Math.ceil(100 * C / L));
  const calma = e.c === 'verde', nv = nivelRiesgo(e).toLowerCase(), cuenta = `Con riesgo ${nv}, no proteger te cuesta en promedio S/ ${miles(espera)} y proteger, S/ ${miles(C)}.`;
  c.innerHTML = espera > C
    ? (calma ? `<b>Con tus números, igual conviene.</b> El riesgo es bajo, pero perderías mucho. ${cuenta}` : `<b>✅ Sí te conviene.</b> ${cuenta}`)
    : (calma ? `<b>Hoy no hace falta.</b> ${cuenta}` : `<b>Proteger todo te sale caro.</b> ${cuenta} Protege primero lo más valioso.`);
  c.innerHTML += ` <span>Con tus números, conviene proteger desde riesgo ${nivelPorPct(desde).toLowerCase()}.</span>`;
}
document.addEventListener('change', ev => {
  if (ev.target.id === 'filtroProv') { S.provincia = ev.target.value; pintar(); }
});
document.addEventListener('input', ev => {
  if (ev.target.id !== 'costo' && ev.target.id !== 'perdida') return;
  S[ev.target.id] = Math.max(0, +ev.target.value || 0); recordar(); conviene();
});

function pintar() {
  if (!S.datos) return;
  const y = $('#panel').scrollTop;
  (S.vista === 'muni' ? pintarMuni : pintarChacra)();
  $('#panel').scrollTop = y; ponerHoraSinColor(); conviene(); actualizarChacraHora();
}
function ponerHoraSinColor() {
  const n = nocheActual(), k = limita(Math.round(S.hora), 0, n.horas.length - 1), e = evaluacionVista(), serie = S.fuente === 'gfs' ? e.serie_gfs : e.serie;
  $('#relojHora').textContent = n.horas[k]; $('#relojDato').textContent = num(serie[k]) + ' °C · ' + lugar().nombre;
  const exacto = $('#tiraExacto');
  if (exacto) exacto.textContent = `${n.horas[k]} · ${num(serie[k])} °C`;
}

/* ------------------------------------------------------------------ voz */
function detenerVoz() { if ('speechSynthesis' in window) speechSynthesis.cancel(); const b = $('[data-a="voz"]'); if (b) { b.classList.remove('sonando'); b.textContent = '🔊 Escuchar'; } }
function hablar(boton) {
  if (!('speechSynthesis' in window)) return aviso('Este navegador no puede leer en voz alta.');
  if (speechSynthesis.speaking) return detenerVoz();
  const e = evaluacion();
  const texto = S.idioma === 'qu' ? e.msg.qu.replace(/[\u{1F300}-\u{1FAFF}·]/gu, ' ') : e.voz;
  const u = new SpeechSynthesisUtterance(texto), voces = speechSynthesis.getVoices();
  u.voice = voces.find(v => /es[-_](PE|MX|US|419)/i.test(v.lang)) || voces.find(v => /^es/i.test(v.lang)) || null; u.lang = u.voice ? u.voice.lang : 'es-ES'; u.rate = 0.94;
  u.onend = u.onerror = detenerVoz; boton.classList.add('sonando'); boton.textContent = '⏹ Detener'; speechSynthesis.speak(u);
}

/* ------------------------------------------------------------------ ventanas */
function abrirModal(html) { detenerTutorial(false); $('#hoja').innerHTML = html; $('#modal').classList.remove('oculto'); }
/* El tutorial arranca cuando termina el clic que cierra la ventana: si no, ese mismo clic (en "Listo" o "✕") lo detenía. */
function cerrarModal() { $('#modal').classList.add('oculto'); setTimeout(iniciarTutorialSiToca, 0); }
$('#modal').addEventListener('click', ev => { if (ev.target.id === 'modal' || ev.target.closest('[data-cerrar]')) cerrarModal(); });

function modalSector(filtro = '') {
  const evs = S.datos ? nocheActual().ev[S.perfil + '|' + S.fase] : null, f = filtro.trim().toLowerCase();
  const provs = [...new Set(S.malla.sectores.map(s => s.provincia))].sort();
  const cuerpo = provs.map(pr => {
    const ops = S.malla.sectores.map((s, k) => [s, k]).filter(([s]) => s.provincia === pr && (!f || (s.nombre + ' ' + pr).toLowerCase().includes(f)));
    if (!ops.length) return '';
    return `<div class="grupo">${esc(pr)}</div><div class="opciones">` + ops.map(([s, k]) =>
      `<button data-sector="${k}" class="${!S.punto && k === S.sector ? 'on' : ''}"><span style="color:${evs ? COLOR[evs[k].c] : '#fff'}">●</span> ${esc(s.nombre)}<small>${miles(s.altura)} m</small></button>`).join('') + '</div>';
  }).join('');
  if ($('#listaSectores')) { $('#listaSectores').innerHTML = cuerpo || '<p>No hay sectores con ese nombre.</p>'; return; }
  abrirModal(`<h3>${S.bienvenida ? '❄ Hola. ¿Dónde está tu chacra?' : '¿Dónde está tu chacra?'}<button data-cerrar>✕</button></h3>
    ${S.bienvenida ? '<p style="margin-top:0">Qasa te dice si esta noche hiela ahí y hasta qué hora puedes proteger.</p>' : ''}
    <button type="button" class="boton ancho ubi" id="btnUbicacion" data-a="ubicacion">📍 Usar mi ubicación</button>
    <p id="ubiMsg" class="ubi-msg oculto"></p>
    <input type="search" id="buscaSector" placeholder="Escribe tu pueblo o sector" autocomplete="off">
    <p style="margin:0 0 4px;color:var(--tenue);font-size:.82rem">¿No está en la lista? Cierra esta ventana y toca el lugar exacto en el relieve.</p><div id="listaSectores">${cuerpo}</div>`);
  $('#buscaSector').addEventListener('input', ev => modalSector(ev.target.value));
}

function modalPerfil() {
  const ps = S.malla.perfiles, p = perfilActual(), esCultivo = p.tipo === 'cultivo';
  const fSensible = p.fases.find(f => f.clave === faseMasSensible(p)) || p.fases[0];
  const fasesHtml = p.fases.map(f => `<button data-fase="${f.clave}" class="${!S.faseNoSe && f.clave === S.fase ? 'on' : ''}"><span class="em">${f.emoji}</span>${esc(f.nombre)}</button>`).join('')
    + (esCultivo ? `<button data-fase="no_se" class="${S.faseNoSe ? 'on' : ''}"><span class="em">🤷</span>No sé<small>Usa ${esc(fSensible.nombre.replace(/\s*\(.*\)/, '').toLowerCase())}</small></button>` : '');
  abrirModal(`<h3>¿Qué quieres proteger?<button data-cerrar>✕</button></h3>
    <div class="azulejos">${Object.entries(ps).map(([k, v]) => `<button data-perfil="${k}" class="${k === S.perfil ? 'on' : ''}"><span class="em">${v.emoji}</span>${esc(v.nombre)}</button>`).join('')}</div>
    <div class="grupo">${p.tipo === 'ganado' ? '¿Qué edad tienen?' : '¿En qué etapa está?'}</div>
    <div class="azulejos ${esCultivo ? 'cuatro' : ''}">${fasesHtml}</div>
    <div class="acciones">
      <button class="boton" data-a="escalar">🚀 Otros usos (mismo modelo)</button>
      <button class="boton" data-cerrar>Listo</button>
    </div>`);
}

function modalPorqueChacra() {
  const n = nocheActual(), e = evaluacion(), s = lugar();
  if (!n || !e) return aviso('Espera un segundo a que cargue el pronóstico.');
  const exp = explicarChacra(e, s);
  abrirModal(`<h3>¿Por qué en mi chacra?<button data-cerrar>✕</button></h3>
    <p style="margin-top:0"><b>${esc(s.nombre)}</b> (${esc(s.provincia)}) · ${esc(n.nombre)}</p>
    <div class="comparar">
      <div><b>${num(e.gfs)} °C</b><span>Pronóstico global · 27 km</span></div>
      <div class="nuestro"><b>${num(e.tmin)} °C</b><span>Qasa · 3 km</span></div>
    </div>
    <p>${esc(exp)}</p>
    <p style="font-size:.86rem;color:var(--tenue)">${esc(e.porque)}</p>
    <div class="acciones"><button class="boton ancho" data-cerrar>Entendido</button></div>`);
}

function modalEscalar() {
  const n = nocheActual(), e = evaluacion(), s = lugar();
  if (!n || !e) return aviso('Espera un segundo a que cargue el pronóstico.');
  const vmax = e.vientos ? Math.max(...e.vientos) : e.viento;
  const vmin = e.vientos ? Math.min(...e.vientos) : e.viento;
  const rhMin = e.rhs ? Math.min(...e.rhs) : e.rh;
  const rhMax = e.rhs ? Math.max(...e.rhs) : e.rh;
  const chunoApto = e.tmin <= -2 && rhMin <= 75;
  const chunoParcial = !chunoApto && e.tmin <= 0;
  const rutaFria = e.st <= -3 || (e.tmin <= 0 && vmax >= 20);
  const hieloVia = e.tmin <= 0;
  const quemaPeligro = rhMin <= 50 && vmax >= 15;
  const fumigaViento = vmin > 12;

  const usos = [
    {
      clase: chunoApto ? 'destacado' : chunoParcial ? 'alerta' : '',
      titulo: '🥔❄️ Productor de chuño (oportunidad)',
      tag: chunoApto ? '✅ Noche ideal para chuño' : chunoParcial ? '🟡 Helada suave' : '⛔ No alcanza helada',
      dec: chunoApto ? `Mínima de ${num(e.tmin)} °C cerca de las ${e.hmin} y aire seco (hasta ${rhMin} % RH): la misma helada que daña la papa fresca sirve para deshidratar chuño.`
        : `Mínima de ${num(e.tmin)} °C (RH ${rhMin}–${rhMax} %). Para buen chuño convienen heladas bajo −2 °C y noches secas.`,
      vars: 'Variables del modelo: T mínima + humedad relativa (RH)'
    },
    {
      clase: rutaFria ? 'peligro' : e.st <= 2 ? 'alerta' : 'destacado',
      titulo: '🥾 Guía de montaña en ruta alta',
      tag: rutaFria ? '🔴 Postergar ascenso' : e.st <= 2 ? '🟡 Ir con abrigo técnico' : '🟢 Ruta estable',
      dec: rutaFria ? `Sensación mínima de ${num(e.st)} °C con viento de hasta ${vmax} km/h: conviene postergar la salida de madrugada.`
        : `Sensación de ${num(e.st)} °C y viento de hasta ${vmax} km/h. Revisa el sector más alto de la ruta en el relieve 3D.`,
      vars: 'Variables del modelo: T + viento (U, V)'
    },
    {
      clase: hieloVia ? 'peligro' : e.tmin <= 2 ? 'alerta' : 'destacado',
      titulo: '🚌 Transporte en abras y pasos altos',
      tag: hieloVia ? `🔴 Riesgo de hielo (${esc(e.hmin)})` : e.tmin <= 2 ? '🟡 Precaución al alba' : '🟢 Vía sin hielo',
      dec: hieloVia ? `Temperatura bajo 0 °C (mín. ${num(e.tmin)} °C hacia las ${e.hmin}). Conviene salir después del amanecer.`
        : `Mínima de ${num(e.tmin)} °C: baja probabilidad de escarcha sobre el asfalto en esta celda.`,
      vars: 'Variables del modelo: T horaria en celdas de 3 km'
    },
    {
      clase: quemaPeligro ? 'peligro' : rhMin <= 55 ? 'alerta' : 'destacado',
      titulo: '🔥 Prevención de incendios y quemas',
      tag: quemaPeligro ? '🔴 No quemar hoy' : rhMin <= 55 ? '🟡 Vigilar viento' : '🟢 Humedad segura',
      dec: quemaPeligro ? `Aire seco (${rhMin} % RH) y ráfagas de ${vmax} km/h: alto riesgo de propagación si se quema rastrojo.`
        : `Humedad mínima de ${rhMin} % y viento máximo de ${vmax} km/h en esta noche.`,
      vars: 'Variables del modelo: RH + viento (U, V)'
    },
    {
      clase: fumigaViento ? 'alerta' : 'destacado',
      titulo: '🌾💨 Fumigación agrícola sin deriva',
      tag: fumigaViento ? '🟡 Ventana estrecha' : '🟢 Buena ventana nocturna/alba',
      dec: fumigaViento ? `El viento no baja de ${vmin} km/h (máx. ${vmax} km/h): riesgo de arrastre del producto.`
        : `Hay horas con viento calmo (desde ${vmin} km/h) para aplicar sin que el viento arrastre el producto.`,
      vars: 'Variables del modelo: velocidad del viento (√(U²+V²))'
    }
  ];

  abrirModal(`<h3>Escalamiento · mismo modelo, más usos<button data-cerrar>✕</button></h3>
    <p style="margin-top:0">El modelo de Kaggle queda congelado y entrega <b>4 variables cada hora en celdas de 3 km</b>. Para abrir un nuevo servicio solo cambia la tabla de umbrales. Así se ve <b>${esc(s.nombre)}</b> (${miles(s.altura)} m) en ${esc(n.nombre)}:</p>
    <div class="escalar-vars">
      <div><b>${num(e.tmin)} °C</b><span>T mínima</span></div>
      <div><b>${num(e.st)} °C</b><span>Sensación</span></div>
      <div><b>${vmax} km/h</b><span>Viento máx.</span></div>
      <div><b>${rhMin}–${rhMax}%</b><span>Humedad RH</span></div>
    </div>
    <div class="escalar-lista">
      ${usos.map(u => `<div class="escalar-item ${u.clase}">
        <div class="escalar-cab"><span>${u.titulo}</span><span class="escalar-tag">${u.tag}</span></div>
        <p>${esc(u.dec)}</p>
        <small>${u.vars}</small>
      </div>`).join('')}
    </div>
    <p style="font-size:.78rem;color:var(--tenue);margin-top:12px">En esta hackathon implementamos Agricultor (papa/maíz), Ganadero (crías) y Municipio. Estos 5 perfiles muestran cómo escala el mismo motor sin reentrenar.</p>`);
}

function modalInfo() {
  const c = S.malla.calibracion, a = c.aciertos_modelo_sin_sesgo, g = c.aciertos_gfs;
  abrirModal(`<h3>Cómo funciona Qasa<button data-cerrar>✕</button></h3>
    <ol>
      <li><b>Lee el pronóstico global de hoy</b> (GFS, de Open-Meteo). Sus celdas miden 27 km: da una sola cifra para el valle, la puna y el nevado.</li>
      <li><b>Nuestro modelo de la competencia</b> lo convierte en un mapa de 3 km de temperatura, humedad y viento. Es el relieve que ves en pantalla.</li>
      <li><b>Compara la mínima de tu sector</b> con el umbral de tu cultivo y su etapa, o con la sensación de frío para las crías.</li>
      <li><b>Regla del semáforo:</b> usando el error del modelo (±${num(c.sigma)} °C), calculamos el riesgo de bajar del umbral. <b>Rojo</b> = riesgo <b>Muy alto</b> (≥ 75 %); <b>Ámbar</b> = riesgo <b>Alto</b> (50–74 %) o <b>Medio</b> (15–49 %); <b>Verde</b> = riesgo <b>Bajo</b> (&lt; 15 %). La palabra “HELADA” solo aparece si la mínima del aire es ≤ 0 °C; entre 0 °C y el umbral avisamos “riesgo de helada en la hoja”.</li>
      <li><b>Te da una orden con hora</b>, y al municipio, el orden para repartir la ayuda.</li>
    </ol>
    ${a ? `<div class="tres">
      <div><b>${num(c.rmse_modelo)} °C</b><span>error de la mínima<br>(global solo: ${num(c.rmse_gfs)} °C)</span></div>
      <div><b>${a.detecta} %</b><span>heladas detectadas<br>(global solo: ${g.detecta} %)</span></div>
      <div><b>${a.falsas_alarmas} %</b><span>falsas alarmas<br>(global solo: ${g.falsas_alarmas} %)</span></div>
    </div><p style="font-size:.8rem;color:var(--tenue)">Medido con la data oficial en ${c.noches} noches que el modelo no vio (${esc(c.validacion)}), en celdas sobre ${miles(Math.round(c.altura_minima_m))} m.</p>` : ''}
    <div class="grupo">Lo que conviene saber</div>
    <ul>
      <li>Los umbrales de papa y maíz son de la FAO (Frost Protection, tabla 4.5). El de las crías es provisional.</li>
      <li>El modelo predice el aire a 2 m. La hoja se enfría más, por eso avisamos ${S.malla.margen_hoja} °C antes.</li>
      <li>Se entrenó con datos de febrero a junio de 2024. En otros meses puede fallar más.</li>
      <li>Los reportes de los agricultores afinan el margen de la alerta. El modelo no se reentrena con ellos.</li>
    </ul>
    <p style="font-size:.8rem;color:var(--tenue)">${S.datos ? 'GFS usado: del ' + esc(S.datos.gfs_desde) + ' al ' + esc(S.datos.gfs_hasta) + ' (hora de Perú). ' : ''}Equipo ESTADIPROS · Hackathon IA PUCP 2026.</p>`);
}

/* ------------------------------------------------------------------ eventos */
document.addEventListener('click', async ev => {
  const b = ev.target.closest('button, li[data-sector]'); if (!b) return;
  const d = b.dataset;
  if (d.a === 'saltar-tutorial') { detenerTutorial(true); return; }
  detenerTutorial(false);
  if (d.v) { S.vista = d.v; document.querySelectorAll('#vista button').forEach(x => x.classList.toggle('on', x === b)); detenerVoz(); pintar(); if (S.datos) ponerHora(S.jugando ? S.hora : evaluacionVista().kmin); cargarReportes(); }
  else if (d.f) { S.fuente = d.f === 'gfs' ? 'gfs' : 'qasa'; sincronizarFuente(); pintar(); ponerHora(S.hora); }
  else if (d.a === 'sector') modalSector();
  else if (d.a === 'ubicacion') usarMiUbicacion();
  else if (d.a === 'perfil') modalPerfil();
  else if (d.a === 'porque-chacra') modalPorqueChacra();
  else if (d.a === 'escalar') modalEscalar();
  else if (d.a === 'voz') hablar(b);
  else if (d.a === 'caso') { S.modo = 'caso'; cargarDatos(); }
  else if (d.a === 'proteger') marcarProtegido(true);
  else if (d.a === 'quitar-manta') marcarProtegido(false);
  else if (d.noche !== undefined) { S.noche = +d.noche; detenerVoz(); alCambiarNoche(); }
  else if (d.hora !== undefined) { S.jugando = false; $('#btnPlay').textContent = '▶'; ponerHora(+d.hora); }
  else if (d.idioma) { S.idioma = d.idioma; pintar(); }
  else if (d.subtab) { S.subtab = d.subtab; pintar(); }
  else if (d.sector !== undefined) {
    const enModal = !!b.closest('#modal'); elegirSector(+d.sector);
    if (enModal && S.bienvenida) { S.bienvenida = false; modalPerfil(); } else if (enModal) cerrarModal();
  }
  else if (d.perfil) { S.perfil = d.perfil; S.faseNoSe = false; S.fase = (perfilActual().fases.find(f => f.clave === 'floracion') || perfilActual().fases[0]).clave; recordar(); modalPerfil(); S.hora = evaluacion().kmin; pintar(); ponerHora(S.hora); }
  else if (d.fase) {
    if (d.fase === 'no_se') { S.faseNoSe = true; S.fase = faseMasSensible(perfilActual()); }
    else { S.faseNoSe = false; S.fase = d.fase; }
    recordar(); modalPerfil(); S.hora = evaluacion().kmin; pintar(); ponerHora(S.hora);
  }
  else if (d.rep) {
    const [hubo, dano] = d.rep.split('|'), n = nocheActual();
    document.querySelectorAll('[data-rep]').forEach(x => { x.disabled = true; });
    try {
      const r = await fetch('/api/reporte', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ modo: S.modo, fecha: S.datos.fecha, noche: n.clave, sector: S.sector, fila: S.punto ? S.punto.fila : null, columna: S.punto ? S.punto.columna : null,
                               perfil: S.perfil, fase: S.fase, hubo, dano }) });
      const res = await r.json();
      if (!r.ok || !res.ok) throw new Error(res.error || 'error');
      if (Array.isArray(res.reportes)) S.reportes = res.reportes;
      else await cargarReportes();
      pintar();
      aviso('Gracias. Tu reporte se guardó y ya aparece en Municipio.');
    } catch (e) { aviso('No se pudo enviar el reporte. Inténtalo otra vez.'); }
    finally { document.querySelectorAll('[data-rep]').forEach(x => { x.disabled = false; }); }
  }
});
$('#btnDatos').addEventListener('click', () => { S.modo = S.modo === 'caso' ? 'vivo' : 'caso'; cargarDatos(); });
$('#btnEscalar').addEventListener('click', modalEscalar);
$('#btnInfo').addEventListener('click', modalInfo);
$('#btnPlay').addEventListener('click', () => {
  const n = nocheActual(); if (!n) return;
  S.jugando = !S.jugando; $('#btnPlay').textContent = S.jugando ? '⏸' : '▶'; ultimo = 0;
  if (S.jugando) ponerHora(0);
});
$('#deslizador').addEventListener('input', ev => { detenerTutorial(false); S.jugando = false; $('#btnPlay').textContent = '▶'; ponerHora(+ev.target.value); });
document.addEventListener('keydown', ev => { if (ev.key === 'Escape') cerrarModal(); });
setInterval(() => { const c = $('.cuenta'), e = evaluacion(); if (c && e) c.outerHTML = cuentaRegresiva(e); }, 30000);

function sincronizarFuente() {
  document.querySelectorAll('#fuente button').forEach(x => x.classList.toggle('on', x.dataset.f === S.fuente));
}

/* ------------------------------------------------------------------ tutorial de 10 s (primer uso) */
const TUT = { activo: false, raf: 0, t0: 0, horaBase: 0 };
const easeTut = u => (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2);
const lerpTut = (a, b, u) => a + (b - a) * u;

function detenerTutorial(restaurarHora = false) {
  if (!TUT.activo) return;
  TUT.activo = false;
  cancelAnimationFrame(TUT.raf);
  const svg = $('#chacra-svg'), mano = svg && $('#tutorial-mano', svg), banner = $('#tutorialBanner');
  if (mano) mano.classList.add('oculto');
  if (banner) banner.classList.add('oculto');
  if (svg) {
    const luna = $('#luna-grupo', svg), manta = $('#manta-drag', svg), zona = $('#zona-drop', svg),
          zonaTxt = $('#zona-drop-txt', svg), mantaPuesta = $('#manta-puesta', svg);
    if (luna) luna.classList.remove('arrastrando');
    if (zona) zona.classList.add('oculto');
    if (zonaTxt) zonaTxt.classList.add('oculto');
    if (manta) { manta.setAttribute('transform', 'translate(292, 198)'); manta.classList.toggle('oculto', estaProtegido()); }
    if (mantaPuesta) mantaPuesta.classList.toggle('oculto', !estaProtegido());
  }
  if (restaurarHora && nocheActual()) ponerHora(TUT.horaBase);
  else actualizarChacraHora();
}

function iniciarTutorialSiToca() {
  if (TUT.activo || S.tutorialVisto || Q.has('quieto') || S.vista !== 'chacra' || !S.datos) return;
  if (!$('#modal').classList.contains('oculto')) return;
  const svg = $('#chacra-svg'); if (!svg) return;
  S.tutorialVisto = true;
  recordar();

  const n = nocheActual(), e = evaluacion(); if (!n || !e) return;
  const H = Math.max(1, n.horas.length - 1), ganado = perfilActual().tipo === 'ganado';
  const kMin = limita(e.kmin, 0, H);
  TUT.horaBase = S.hora;
  TUT.activo = true;
  TUT.t0 = performance.now();

  const mano = $('#tutorial-mano', svg), pulso = $('#tutorial-pulso', svg),
        banner = $('#tutorialBanner'), txt = $('#tutorialTxt'), prog = $('#tutorialProg'),
        luna = $('#luna-grupo', svg), manta = $('#manta-drag', svg),
        zona = $('#zona-drop', svg), zonaTxt = $('#zona-drop-txt', svg),
        mantaPuesta = $('#manta-puesta', svg), escarcha = $('#capa-escarcha', svg),
        cria = $('#cria-grupo', svg);
  if (!mano || !banner) { TUT.activo = false; return; }
  mano.classList.remove('oculto');
  banner.classList.remove('oculto');

  const posLuna = h => {
    const f = limita(h / H, 0, 1);
    return [48 + 364 * f, 96 - 124 * f * (1 - f)];
  };
  const tx = ganado ? 62 : 184, ty = ganado ? 158 : 189;
  const mx0 = 310, my0 = 208;

  const paso = ahora => {
    if (!TUT.activo || !document.body.contains(svg)) { TUT.activo = false; return; }
    const dt = ahora - TUT.t0;
    if (dt >= 10000) { detenerTutorial(true); return; }
    if (prog) prog.style.width = (dt / 100).toFixed(1) + '%';

    if (dt < 5000) {
      txt.textContent = '👆 1/2 · Arrastra la luna para ver cada hora';
      const p = dt / 5000, [lxBase, lyBase] = posLuna(TUT.horaBase);
      let hx, hy, grab = false, h = TUT.horaBase;
      if (p < 0.14) {
        const u = easeTut(p / 0.14);
        hx = lerpTut(lxBase - 32, lxBase, u); hy = lerpTut(lyBase + 32, lyBase, u);
      } else if (p < 0.44) {
        grab = true;
        h = lerpTut(TUT.horaBase, 0.12 * H, easeTut((p - 0.14) / 0.30));
        [hx, hy] = posLuna(h);
      } else if (p < 0.76) {
        grab = true;
        h = lerpTut(0.12 * H, 0.86 * H, easeTut((p - 0.44) / 0.32));
        [hx, hy] = posLuna(h);
      } else if (p < 0.90) {
        grab = true;
        h = lerpTut(0.86 * H, kMin, easeTut((p - 0.76) / 0.14));
        [hx, hy] = posLuna(h);
      } else {
        h = kMin;
        const [lx, ly] = posLuna(kMin), u = easeTut((p - 0.90) / 0.10);
        hx = lerpTut(lx, mx0, u); hy = lerpTut(ly, my0, u);
      }
      if (luna) luna.classList.toggle('arrastrando', grab);
      if (Math.abs(S.hora - h) > 0.01) ponerHora(h);
      mano.setAttribute('transform', `translate(${hx.toFixed(1)}, ${hy.toFixed(1)})`);
      if (pulso) pulso.setAttribute('opacity', grab ? (0.45 + 0.35 * Math.sin(dt / 90)).toFixed(2) : '0');
    } else {
      txt.textContent = ganado ? '👆 2/2 · Arrastra la manta al cobertizo' : '👆 2/2 · Arrastra la manta sobre tu chacra';
      if (luna) luna.classList.remove('arrastrando');
      const p = (dt - 5000) / 5000;
      let hx = mx0, hy = my0, grab = false;
      if (p < 0.10) {
        grab = true;
        if (manta) { manta.classList.toggle('oculto', estaProtegido()); manta.setAttribute('transform', 'translate(292, 198)'); }
        if (zona) zona.classList.add('oculto'); if (zonaTxt) zonaTxt.classList.add('oculto');
      } else if (p < 0.56) {
        grab = true;
        const u = easeTut((p - 0.10) / 0.46);
        hx = lerpTut(mx0, tx, u); hy = lerpTut(my0, ty, u) - 24 * Math.sin(Math.PI * u);
        if (zona) zona.classList.remove('oculto'); if (zonaTxt) zonaTxt.classList.remove('oculto');
        if (manta) { manta.classList.remove('oculto'); manta.setAttribute('transform', `translate(${(hx - 18).toFixed(1)}, ${(hy - 10).toFixed(1)})`); }
      } else {
        const u = (p - 0.56) / 0.44;
        hx = tx; hy = ty - 6 * Math.sin(Math.PI * Math.min(1, u * 2));
        if (zona) zona.classList.add('oculto'); if (zonaTxt) zonaTxt.classList.add('oculto');
        if (manta) manta.classList.add('oculto');
        if (mantaPuesta) mantaPuesta.classList.remove('oculto');
        if (escarcha) escarcha.classList.remove('helando');
        if (cria && ganado) cria.setAttribute('transform', 'translate(56, 169) scale(0.84)');
      }
      mano.setAttribute('transform', `translate(${hx.toFixed(1)}, ${hy.toFixed(1)})`);
      if (pulso) pulso.setAttribute('opacity', grab ? (0.45 + 0.35 * Math.sin(dt / 90)).toFixed(2) : '0');
    }
    TUT.raf = requestAnimationFrame(paso);
  };
  TUT.raf = requestAnimationFrame(paso);
}

/* ------------------------------------------------------------------ arranque */
window.addEventListener('pageshow', ev => { if (ev.persisted && !Q.has('fuente')) { S.fuente = 'qasa'; sincronizarFuente(); if (S.datos) ponerHora(S.hora); } });
(async function iniciar() {
  ajustarLienzo(); requestAnimationFrame(cuadro);
  document.querySelectorAll('#vista button').forEach(x => x.classList.toggle('on', x.dataset.v === S.vista));
  sincronizarFuente();
  try {
    S.malla = await (await fetch('/api/malla')).json();
  } catch (e) { $('#cargandoTxt').textContent = 'No se pudo conectar con el servidor de Qasa.'; return; }
  const quiere = Q.get('sector') || guardado.sector || 'Carpa';
  S.bienvenida = !guardado.sector && !Q.has('sector') && !Q.has('quieto') && S.vista === 'chacra';
  S.sector = Math.max(0, S.malla.sectores.findIndex(s => s.nombre.toLowerCase() === quiere.toLowerCase()));
  if (!S.malla.perfiles[S.perfil]) S.perfil = 'papa';
  if (!perfilActual().fases.some(f => f.clave === S.fase)) S.fase = perfilActual().fases[0].clave;
  prepararTerreno(); T3.azFinal = T3.az; T3.intro = Q.has('quieto') ? 0 : 1;
  await cargarDatos();
  if (S.datos && Q.has('fila')) await elegirPunto(+Q.get('fila'), +Q.get('columna'));
  else if (S.datos && guardado.punto && !Q.has('sector')) await elegirPunto(guardado.punto[0], guardado.punto[1]);
  if (S.bienvenida && S.datos) modalSector();
  else if (Q.get('modal') === 'info') modalInfo(); else if (Q.get('modal') === 'sector') modalSector(); else if (Q.get('modal') === 'perfil') modalPerfil(); else if (Q.get('modal') === 'escalar') modalEscalar();
  else iniciarTutorialSiToca();
})();
