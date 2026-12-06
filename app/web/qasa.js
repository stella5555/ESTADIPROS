/* Qasa · Escudo contra Heladas · interfaz.
   Sin librerías: el relieve 3D se dibuja en un <canvas> 2D (malla de 3 km del modelo, pintada de atrás hacia adelante).
   Los datos vienen de app/servidor.py: /api/malla (relieve y sectores) y /api/datos (modelo + capa de decisión). */
'use strict';

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (x, d = 1) => { const t = Math.abs(x).toFixed(d); return (x < 0 && +t !== 0 ? '−' : '') + t; };
const miles = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const limita = (x, a, b) => Math.max(a, Math.min(b, x));
const COLOR = { rojo: '#ff5d52', ambar: '#ffb224', verde: '#3fd08a' };

const Q = new URLSearchParams(location.search);
const guardado = (() => { try { return JSON.parse(localStorage.getItem('qasa') || '{}'); } catch (e) { return {}; } })();
const S = {
  malla: null, datos: null, noche: 0, reportes: [],
  modo: Q.get('modo') || 'vivo', vista: Q.get('vista') || 'chacra',
  sector: 0, perfil: Q.get('perfil') || guardado.perfil || 'papa', fase: Q.get('fase') || guardado.fase || 'floracion',
  hora: 0, fuente: Q.get('fuente') || 'qasa', idioma: 'es', jugando: false,
  punto: null, bienvenida: false, costo: guardado.costo ?? 150, perdida: guardado.perdida ?? 1000,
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

/* Zona libre de la pantalla (sin el panel ni la línea de tiempo) y escala para que el valle entre completo. */
function zonaLibre() {
  const movil = VW <= 820;
  return movil ? { x0: 6, x1: VW - 6, y0: 100, y1: VH * 0.46 - 66 } : { x0: 446, x1: VW - 16, y0: 80, y1: VH - 96 };
}
function encuadrar() {
  if (!T3.listo) return;
  angulos(); const z = zonaLibre(), g = { esc: T3.esc, zoom: T3.zoom, cx: T3.cx, cy: T3.cy };
  T3.esc = 1; T3.zoom = 1; T3.cx = 0; T3.cy = 0;
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const sx of [-0.5, 0.5]) for (const sy of [-0.5, 0.5]) for (const zz of [BASE, 6 * EXAG]) {
    const p = proyectar(sx * ANCHO, sy * LARGO, zz); x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]);
  }
  T3.esc = Math.max(0.2, Math.min((z.x1 - z.x0) / (x1 - x0), (z.y1 - z.y0) / (y1 - y0)));
  T3.zoom = g.zoom; T3.cx = (z.x0 + z.x1) / 2 - (x0 + x1) / 2 * T3.esc; T3.cy = (z.y0 + z.y1) / 2 - (y0 + y1) / 2 * T3.esc;
  T3.sucio = true;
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
  const w = g.measureText(txt).width + (fuerte ? 18 : 12), h = fuerte ? 24 : 18, bx = limita(x - w / 2, 4, VW - w - 4); let by = y - h - (fuerte ? 16 : 10);
  const y0 = by;
  for (let i = 0; i < 6; i++) {   /* que no se encimen: sube lo justo para quedar encima de la que estorba */
    const c = CAJAS.find(c => bx < c[0] + c[2] && c[0] < bx + w && by < c[1] + c[3] + 1 && c[1] < by + h + 1); if (!c) break;
    by = c[1] - h - 2;
  }
  if (by < y0) { g.strokeStyle = color; g.globalAlpha = 0.7; g.lineWidth = 1; g.beginPath(); g.moveTo(x, by + h); g.lineTo(x, y - 6); g.stroke(); g.globalAlpha = 1; }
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
  if (nn) {   /* la luna cruza el cielo durante la noche */
    const z = zonaLibre(), f = S.hora / (nn.horas.length - 1), lx = z.x0 + (0.1 + 0.8 * f) * (z.x1 - z.x0), ly = z.y0 + 70 - 46 * Math.sin(Math.PI * f);
    const halo = g.createRadialGradient(lx, ly, 2, lx, ly, 46); halo.addColorStop(0, 'rgba(255,250,225,' + 0.5 * osc + ')'); halo.addColorStop(1, 'rgba(255,250,225,0)');
    g.globalAlpha = 1; g.fillStyle = halo; g.beginPath(); g.arc(lx, ly, 46, 0, 6.3); g.fill();
    g.globalAlpha = 0.25 + 0.75 * osc; g.fillStyle = '#fff8dc'; g.beginPath(); g.arc(lx, ly, 11, 0, 6.3); g.fill();
  }
  g.globalAlpha = 1; g.drawImage(capa, 0, 0, VW, VH);
  dibujarSectores(g, ms); brujula(g);
  if (S.fuente === 'gfs' && S.datos) {
    const z = zonaLibre(); g.font = '700 14px "Segoe UI", system-ui, sans-serif'; g.textAlign = 'center'; g.fillStyle = 'rgba(255,255,255,0.92)';
    g.fillText('Así lo ve el pronóstico global solo: una cifra cada 27 km', (z.x0 + z.x1) / 2, z.y0 + 4); g.textAlign = 'left';
  }
}

/* Brújula: hacia dónde queda el norte con el giro actual. */
function brujula(g) {
  const z = zonaLibre(), x = z.x1 - 30, y = z.y0 + (VW <= 820 ? 46 : 54), dx = -T3.sa, dy = -T3.ca * T3.se, n = Math.hypot(dx, dy) || 1, ux = dx / n, uy = dy / n;
  g.fillStyle = 'rgba(8,12,32,0.7)'; g.strokeStyle = 'rgba(255,255,255,0.25)'; g.lineWidth = 1; g.beginPath(); g.arc(x, y, 18, 0, 6.3); g.fill(); g.stroke();
  g.strokeStyle = g.fillStyle = '#9fe8ff'; g.lineWidth = 2; g.beginPath(); g.moveTo(x - ux * 9, y - uy * 9); g.lineTo(x + ux * 6, y + uy * 6); g.stroke();
  g.beginPath(); g.moveTo(x + ux * 13, y + uy * 13); g.lineTo(x + ux * 5 - uy * 4.5, y + uy * 5 + ux * 4.5); g.lineTo(x + ux * 5 + uy * 4.5, y + uy * 5 - ux * 4.5); g.closePath(); g.fill();
  g.font = '700 10px "Segoe UI", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#f3f6ff'; g.fillText('N', x + ux * 26, y + uy * 26); g.textAlign = 'left';
}

function dibujarSectores(g, ms) {
  CAJAS.length = 0;
  const n = nocheActual(), evs = n ? n.ev[S.perfil + '|' + S.fase] : null, ss = S.malla.sectores;
  const pts = ss.map((s, k) => { const p = proyectar(s.x, s.y, s.z + 0.6); s.sx = p[0]; s.sy = p[1]; return [p[2], k]; }).sort((a, b) => b[0] - a[0]);
  const top = S.vista === 'muni' && evs ? ordenMuni(evs).filter(k => evs[k].c === 'rojo').slice(0, 5) : [];
  for (const [, k] of pts) {
    const s = ss[k], e = evs && evs[k], col = e ? COLOR[e.c] : '#dfe6ff', sel = !S.punto && k === S.sector, r = sel ? 7.5 : S.vista === 'muni' ? 5 : 3.6;
    g.globalAlpha = sel || S.vista === 'muni' ? 1 : 0.8;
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
  const s = lugar(), e = evaluacion();
  if (S.punto) {   /* la chacra que el usuario tocó en el relieve: un rombo con su color */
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

/* Girar con el dedo o el mouse, acercar con la rueda o con dos dedos, tocar un punto para elegir el sector. */
const punteros = new Map(); let arrastre = null, pellizco = 0;
lienzo.addEventListener('pointerdown', ev => {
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

/* Celda de 3 km que está bajo el dedo: se recorren las celdas de adelante hacia atrás y se toma la primera que contiene el punto. */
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
const perfilActual = () => S.malla.perfiles[S.perfil];
const faseActual = () => perfilActual().fases.find(f => f.clave === S.fase) || perfilActual().fases[0];
const fechaCaso = () => { const [a, m, d] = S.malla.caso_real.split('-'); return +d + ' ' + ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'][m - 1] + ' ' + a; };

function recordar() {
  try {
    localStorage.setItem('qasa', JSON.stringify({ sector: S.malla.sectores[S.sector].nombre, perfil: S.perfil, fase: S.fase, costo: S.costo, perdida: S.perdida,
                                                   punto: S.punto ? [S.punto.fila, S.punto.columna] : null }));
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
    S.datos = d; S.noche = Math.max(0, d.noches.findIndex(n => n.relativa === 0));
    if (S.punto) await traerPunto(S.punto.fila, S.punto.columna);
    c.classList.add('oculto'); $('#tiempo').classList.remove('oculto'); $('#leyenda').classList.remove('oculto');
    alCambiarNoche();
  } catch (e) {
    $('#cargandoTxt').textContent = 'No se pudo leer el pronóstico (' + e.message + '). Revisa la conexión a internet y recarga la página.';
    c.querySelector('.aro').style.display = 'none';
  }
}

function alCambiarNoche() {
  const n = nocheActual(), e = evaluacion();
  $('#deslizador').max = n.horas.length - 1; ponerHora(Q.has('hora') ? +Q.get('hora') : e.kmin);
  cargarReportes(); pintar();
}
async function cargarReportes() {
  try { S.reportes = await (await fetch('/api/reportes?noche=' + nocheActual().clave)).json(); } catch (e) { S.reportes = []; }
  if (S.vista === 'muni') pintar();
}

function ponerHora(h) {
  const n = nocheActual(); if (!n) return;
  S.hora = limita(h, 0, n.horas.length - 1); $('#deslizador').value = Math.round(S.hora);
  const k = Math.round(S.hora), e = evaluacion(), serie = S.fuente === 'gfs' ? e.serie_gfs : e.serie;
  $('#relojHora').textContent = n.horas[k]; $('#relojDato').textContent = num(serie[k]) + ' °C · ' + lugar().nombre;
  document.querySelectorAll('.tira button').forEach((b, i) => b.classList.toggle('ahora', i === k));
  const osc = oscuridad(), mez = (a, b) => 'rgb(' + a.map((v, i) => Math.round(v + (b[i] - v) * osc)).join(',') + ')';
  const amanece = S.hora > n.horas.length / 2, st = document.body.style;
  st.setProperty('--cielo-a', mez(amanece ? [38, 44, 96] : [44, 30, 84], [7, 10, 28]));
  st.setProperty('--cielo-b', mez(amanece ? [120, 104, 168] : [122, 62, 120], [16, 26, 68]));
  st.setProperty('--cielo-c', mez(amanece ? [240, 170, 130] : [232, 126, 84], [29, 42, 94]));
  colorear();
}
let ultimo = 0;
function avanzar(ms) {
  const n = nocheActual(), dt = Math.min(80, ms - (ultimo || ms)); ultimo = ms;
  let h = S.hora + dt / 1000 * 1.7;
  if (h >= n.horas.length - 1) { h = n.horas.length - 1; S.jugando = false; $('#btnPlay').textContent = '▶'; setTimeout(() => { if (!S.jugando) ponerHora(evaluacion().kmin); }, 1400); }
  ponerHora(h);
}

function elegirSector(k) { S.sector = k; S.punto = null; recordar(); detenerVoz(); if (nocheActual()) ponerHora(S.jugando ? S.hora : evaluacion().kmin); pintar(); }
async function traerPunto(fila, columna) {
  const m = S.malla, r = await fetch(`/api/punto?modo=${S.modo}&fila=${fila}&columna=${columna}`), p = await r.json();
  if (!r.ok || p.error) throw new Error(p.error || 'sin respuesta');
  p.x = (p.columna / (m.columnas - 1) - 0.5) * ANCHO; p.y = (p.fila / (m.filas - 1) - 0.5) * LARGO; p.z = m.dem[p.fila * m.columnas + p.columna] / 1000 * EXAG;
  S.punto = p;
}
async function elegirPunto(fila, columna) {
  try { await traerPunto(fila, columna); } catch (e) { return aviso('No se pudo leer ese punto. Inténtalo otra vez.'); }
  recordar(); detenerVoz(); ponerHora(S.jugando ? S.hora : evaluacion().kmin); pintar();
}

/* ------------------------------------------------------------------ panel */
function fichas(conSector) {
  const s = lugar(), p = perfilActual(), f = faseActual(), n = S.datos.noches;
  let h = '<div class="fichas">';
  if (conSector) h += `<button class="ficha" data-a="sector">📍 <span>${esc(s.nombre)} <small>· ${miles(s.altura)} m</small></span><span class="cambia">▼</span></button>`;
  h += `<button class="ficha" data-a="perfil">${p.emoji} <span>${esc(p.nombre)} <small>· ${esc(f.nombre.replace(/\s*\(.*\)/, ''))}</small></span><span class="cambia">▼</span></button></div>`;
  if (n.length > 1) h += '<div class="noches">' + n.map((x, k) => `<button data-noche="${k}" class="${k === S.noche ? 'on' : ''}">${esc(x.nombre)}</button>`).join('') + '</div>';
  return h;
}

function cuentaRegresiva(e) {
  const n = nocheActual(); if (S.modo !== 'vivo' || n.relativa !== 0 || e.c === 'verde') return '';
  const min = Math.round((Date.parse(e.lim_iso + 'Z') - (Date.now() - 5 * 3600e3)) / 60000);
  if (min <= 0) return '<div class="cuenta">⏰ Hazlo ahora</div>';
  return `<div class="cuenta">⏳ Te quedan ${min >= 60 ? Math.floor(min / 60) + ' h ' : ''}${min % 60} min</div>`;
}

function pintarChacra() {
  const n = nocheActual(), e = evaluacion(), p = perfilActual(), f = faseActual(), s = lugar(), ganado = p.tipo === 'ganado';
  const icono = e.c === 'rojo' ? (ganado ? '🥶' : '❄️') : e.c === 'ambar' ? '⚠️' : '✅';
  const k = Math.round(S.hora), u = e.umbral;
  const tira = e.serie.map((v, i) => {
    const col = v <= u ? COLOR.rojo : v <= u + e.sigma ? COLOR.ambar : `rgba(63,208,138,${limita(0.95 - (v - u) * 0.06, 0.35, 0.95)})`;
    return `<button data-hora="${i}" class="${i === k ? 'ahora' : ''}" style="background:${col}" title="${n.horas[i]}: ${num(v)} °C">${num(v, 0)}°</button>`;
  }).join('');
  const horas = n.horas.map((h, i) => `<span>${i % 2 ? '' : h.replace(' a. m.', 'a').replace(' p. m.', 'p')}</span>`).join('');
  const nota = ganado
    ? `Para las crías contamos la sensación de frío, que une temperatura y viento. Avisamos desde ${num(u, 0)} °C.`
    : `Tu ${p.nombre.toLowerCase()} (${f.nombre.toLowerCase()}) se daña desde ${num(e.critico, 0)} °C. Avisamos desde ${num(u, 0)} °C porque la hoja se enfría más que el aire.`;
  const msg = e.msg[S.idioma], borrador = S.idioma === 'qu' && !S.malla.quechua_revisado;
  const todoVerde = S.modo === 'vivo' && n.ev[S.perfil + '|' + S.fase].every(x => x.c === 'verde');
  $('#panel').innerHTML = fichas(true) + `
    <div class="veredicto ${e.c}">
      <div class="cuando">${esc(n.nombre)} · ${esc(s.nombre)}</div><div class="icono">${icono}</div>
      <h1>${esc(e.titulo)}</h1><p class="orden">${esc(e.orden)}</p>${cuentaRegresiva(e)}
    </div>
    <div class="datos">
      <div class="dato"><b>${num(ganado ? e.st : e.tmin)} °C</b><span>${ganado ? 'sensación mínima' : 'mínima de la noche'}</span></div>
      <div class="dato"><b>${esc(e.hmin)}</b><span>hora más fría</span></div>
      <div class="dato"><b>${e.p} %</b><span>riesgo de daño</span></div>
    </div>
    ${e.pasos.length ? '<h2>Qué hacer</h2><ul class="pasos">' + e.pasos.map(x => `<li><span class="em">${x[0]}</span>${esc(x[1])}</li>`).join('') + '</ul>' : ''}
    <div class="acciones">
      <button class="boton" data-a="voz">🔊 Escuchar</button>
      <a class="boton wsp" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(msg)}">💬 WhatsApp</a>
    </div>
    <details id="cuenta" ${e.c === 'ambar' || Q.get('abrir') === 'cuenta' ? 'open' : ''}><summary>🧮 ¿Me conviene proteger?</summary>
      <div class="cuentas">
        <label>Proteger me cuesta<span>S/ <input type="number" id="costo" inputmode="numeric" min="0" step="10" value="${S.costo}"></span></label>
        <label>Si se daña, pierdo<span>S/ <input type="number" id="perdida" inputmode="numeric" min="0" step="50" value="${S.perdida}"></span></label>
      </div>
      <p id="conviene"></p>
    </details>
    <h2>La noche, hora por hora</h2>
    <div class="tira">${tira}</div><div class="tira-horas">${horas}</div>
    <p class="tira-nota">${esc(nota)}</p>
    <details ${Q.get('abrir') === 'mensaje' ? 'open' : ''}><summary>💬 El mensaje que se envía</summary>
      <div class="idiomas"><button data-idioma="es" class="${S.idioma === 'es' ? 'on' : ''}">Español</button><button data-idioma="qu" class="${S.idioma === 'qu' ? 'on' : ''}">Quechua ancashino</button></div>
      <div class="mensaje">${esc(msg)}</div>
      <p style="margin-top:8px">${borrador ? 'Borrador: falta la revisión de un hablante de quechua ancashino.' : ''}</p>
    </details>
    <details ${Q.get('abrir') === 'porque' ? 'open' : ''}><summary>🔍 ¿Por qué aquí sí y allá no?</summary>
      <div class="comparar">
        <div><b>${num(e.gfs)} °C</b><span>Pronóstico global solo<br>celdas de 27 km</span></div>
        <div class="nuestro"><b>${num(e.tmin)} °C</b><span>Qasa<br>celdas de 3 km</span></div>
      </div>
      <p>${esc(e.porque)}</p>
    </details>
    <details><summary>📝 ¿Heló en tu chacra? Cuéntanos</summary>
      <div class="reporte">
        <button data-rep="sí|fuerte">❄️ Sí heló y hubo daño</button>
        <button data-rep="sí|ninguno">🌬️ Sí heló, pero sin daño</button>
        <button data-rep="no|ninguno">✅ No heló</button>
      </div>
      <p>Tu respuesta le llega al municipio y sirve para afinar el margen de la alerta.</p>
    </details>
    ${todoVerde ? `<button class="sugerencia" data-a="caso">Hoy no hiela en la zona. Mira una noche real de helada (${fechaCaso()}) →</button>` : ''}`;
}

function pintarMuni() {
  const n = nocheActual(), evs = n.ev[S.perfil + '|' + S.fase], ss = S.malla.sectores, ord = ordenMuni(evs);
  const cta = c => evs.filter(e => e.c === c).length, conDano = S.reportes.filter(r => r.dano !== 'ninguno').length;
  const filas = ord.map((k, i) => {
    const e = evs[k], s = ss[k], ganado = perfilActual().tipo === 'ganado', nrep = S.reportes.filter(r => r.sector === s.nombre).length;
    return `<li class="${e.c} ${!S.punto && k === S.sector ? 'sel' : ''}" data-sector="${k}"><span class="n">${i + 1}</span>
      <span class="nom"><b>${esc(s.nombre)}${nrep ? ' · 📝' + nrep : ''}</b><span>${esc(s.provincia)} · ${miles(s.altura)} m</span></span>
      <span class="val">${num(ganado ? e.st : e.tmin)} °C<span>${e.p} % · ${esc(e.hmin)}</span></span></li>`;
  }).join('');
  const reps = S.reportes.length
    ? S.reportes.slice().reverse().map(r => `<div class="rep"><b>${esc(r.sector)}</b> · ${r.hubo_helada === 'sí' ? (r.dano !== 'ninguno' ? 'heló y hubo daño' : 'heló, sin daño') : 'no heló'} · el modelo dio ${esc(r.tmin_modelo)} °C</div>`).join('')
    : '<p class="vacio">Todavía no hay reportes de esta noche. Aparecen aquí cuando un agricultor responde “¿Heló en tu chacra?”.</p>';
  $('#panel').innerHTML = fichas(false) + `
    <h2>${esc(n.nombre)} · ${ss.length} sectores</h2>
    <div class="conteo">
      <div class="rojo"><b>${cta('rojo')}</b><span>en rojo</span></div><div class="ambar"><b>${cta('ambar')}</b><span>en ámbar</span></div>
      <div class="verde"><b>${cta('verde')}</b><span>en verde</span></div><div><b>${S.reportes.length}</b><span>${conDano} con daño</span></div>
    </div>
    <div class="acciones"><a class="boton wsp ancho" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(n.muni[S.perfil + '|' + S.fase])}">💬 Enviar el orden a las brigadas</a></div>
    <h2>Reportes del campo</h2>${reps}
    <h2>A dónde mandar ayuda primero</h2><ol class="lista">${filas}</ol>`;
}

/* Regla de costo y pérdida: conviene proteger cuando el riesgo supera costo / pérdida. */
function conviene() {
  const c = $('#conviene'), e = evaluacion(); if (!c || !e) return;
  const C = Math.max(0, S.costo), L = Math.max(0, S.perdida), p = e.p / 100, espera = Math.round(p * L);
  if (!L) { c.textContent = 'Escribe cuánto perderías si la helada daña lo que cuidas.'; return; }
  const desde = Math.min(100, Math.ceil(100 * C / L));
  const calma = e.c === 'verde', cuenta = `Con ${e.p} % de riesgo, no proteger te cuesta en promedio S/ ${miles(espera)} y proteger, S/ ${miles(C)}.`;
  c.innerHTML = espera > C
    ? (calma ? `<b>Con tus números, igual conviene.</b> El riesgo es bajo, pero perderías mucho. ${cuenta}` : `<b>✅ Sí te conviene.</b> ${cuenta}`)
    : (calma ? `<b>Hoy no hace falta.</b> ${cuenta}` : `<b>Proteger todo te sale caro.</b> ${cuenta} Protege primero lo más valioso.`);
  c.innerHTML += ` <span>Con tus números, conviene proteger desde ${desde} % de riesgo. La cuenta supone que proteger evita el daño.</span>`;
}
document.addEventListener('input', ev => {
  if (ev.target.id !== 'costo' && ev.target.id !== 'perdida') return;
  S[ev.target.id] = Math.max(0, +ev.target.value || 0); recordar(); conviene();
});

function pintar() {
  if (!S.datos) return;
  const y = $('#panel').scrollTop;
  (S.vista === 'muni' ? pintarMuni : pintarChacra)();
  $('#panel').scrollTop = y; ponerHoraSinColor(); conviene();
}
function ponerHoraSinColor() {
  const n = nocheActual(), k = Math.round(S.hora), e = evaluacion(), serie = S.fuente === 'gfs' ? e.serie_gfs : e.serie;
  $('#relojHora').textContent = n.horas[k]; $('#relojDato').textContent = num(serie[k]) + ' °C · ' + lugar().nombre;
}

/* ------------------------------------------------------------------ voz */
function detenerVoz() { if ('speechSynthesis' in window) speechSynthesis.cancel(); const b = $('[data-a="voz"]'); if (b) { b.classList.remove('sonando'); b.textContent = '🔊 Escuchar'; } }
function hablar(boton) {
  if (!('speechSynthesis' in window)) return aviso('Este navegador no puede leer en voz alta.');
  if (speechSynthesis.speaking) return detenerVoz();
  const u = new SpeechSynthesisUtterance(evaluacion().voz), voces = speechSynthesis.getVoices();
  u.voice = voces.find(v => /es[-_](PE|MX|US|419)/i.test(v.lang)) || voces.find(v => /^es/i.test(v.lang)) || null; u.lang = u.voice ? u.voice.lang : 'es-ES'; u.rate = 0.95;
  u.onend = u.onerror = detenerVoz; boton.classList.add('sonando'); boton.textContent = '⏹ Detener'; speechSynthesis.speak(u);
}

/* ------------------------------------------------------------------ ventanas */
function abrirModal(html) { $('#hoja').innerHTML = html; $('#modal').classList.remove('oculto'); }
function cerrarModal() { $('#modal').classList.add('oculto'); }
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
    <input type="search" id="buscaSector" placeholder="Escribe tu pueblo o sector" autocomplete="off">
    <p style="margin:0 0 4px;color:var(--tenue);font-size:.82rem">¿No está en la lista? Cierra esta ventana y toca el lugar exacto en el relieve.</p><div id="listaSectores">${cuerpo}</div>`);
  $('#buscaSector').addEventListener('input', ev => modalSector(ev.target.value));
}

function modalPerfil() {
  const ps = S.malla.perfiles, p = perfilActual();
  abrirModal(`<h3>¿Qué quieres proteger?<button data-cerrar>✕</button></h3>
    <div class="azulejos">${Object.entries(ps).map(([k, v]) => `<button data-perfil="${k}" class="${k === S.perfil ? 'on' : ''}"><span class="em">${v.emoji}</span>${esc(v.nombre)}</button>`).join('')}</div>
    <div class="grupo">${p.tipo === 'ganado' ? '¿Qué edad tienen?' : '¿En qué etapa está?'}</div>
    <div class="azulejos">${p.fases.map(f => `<button data-fase="${f.clave}" class="${f.clave === S.fase ? 'on' : ''}"><span class="em">${f.emoji}</span>${esc(f.nombre)}</button>`).join('')}</div>
    <div class="acciones"><button class="boton ancho" data-cerrar>Listo</button></div>`);
}

function modalInfo() {
  const c = S.malla.calibracion, a = c.aciertos_modelo_sin_sesgo, g = c.aciertos_gfs;
  abrirModal(`<h3>Cómo funciona Qasa<button data-cerrar>✕</button></h3>
    <ol>
      <li><b>Lee el pronóstico global de hoy</b> (GFS, de Open-Meteo). Sus celdas miden 27 km: da una sola cifra para el valle, la puna y el nevado.</li>
      <li><b>Nuestro modelo de la competencia</b> lo convierte en un mapa de 3 km de temperatura, humedad y viento. Es el relieve que ves en pantalla.</li>
      <li><b>Compara la mínima de tu sector</b> con el umbral de tu cultivo y su etapa, o con la sensación de frío para las crías.</li>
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
  if (d.v) { S.vista = d.v; document.querySelectorAll('#vista button').forEach(x => x.classList.toggle('on', x === b)); detenerVoz(); pintar(); cargarReportes(); }
  else if (d.f) { S.fuente = d.f; document.querySelectorAll('#fuente button').forEach(x => x.classList.toggle('on', x === b)); ponerHora(S.hora); }
  else if (d.a === 'sector') modalSector();
  else if (d.a === 'perfil') modalPerfil();
  else if (d.a === 'voz') hablar(b);
  else if (d.a === 'caso') { S.modo = 'caso'; cargarDatos(); }
  else if (d.noche !== undefined) { S.noche = +d.noche; detenerVoz(); alCambiarNoche(); }
  else if (d.hora !== undefined) { S.jugando = false; $('#btnPlay').textContent = '▶'; ponerHora(+d.hora); }
  else if (d.idioma) { S.idioma = d.idioma; pintar(); const det = [...document.querySelectorAll('#panel details')][0]; if (det) det.open = true; }
  else if (d.sector !== undefined) {
    const enModal = !!b.closest('#modal'); elegirSector(+d.sector);
    if (enModal && S.bienvenida) { S.bienvenida = false; modalPerfil(); } else if (enModal) cerrarModal();
  }
  else if (d.perfil) { S.perfil = d.perfil; S.fase = (perfilActual().fases.find(f => f.clave === 'floracion') || perfilActual().fases[0]).clave; recordar(); modalPerfil(); ponerHora(evaluacion().kmin); pintar(); }
  else if (d.fase) { S.fase = d.fase; recordar(); modalPerfil(); ponerHora(evaluacion().kmin); pintar(); }
  else if (d.rep) {
    const [hubo, dano] = d.rep.split('|'), n = nocheActual();
    try {
      const r = await fetch('/api/reporte', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ modo: S.modo, fecha: S.datos.fecha, noche: n.clave, sector: S.sector, fila: S.punto ? S.punto.fila : null, columna: S.punto ? S.punto.columna : null,
                               perfil: S.perfil, fase: S.fase, hubo, dano }) });
      if (!r.ok) throw new Error();
      aviso('Gracias. Tu reporte ya lo ve el municipio.'); cargarReportes();
    } catch (e) { aviso('No se pudo enviar el reporte. Inténtalo otra vez.'); }
  }
});
$('#btnDatos').addEventListener('click', () => { S.modo = S.modo === 'caso' ? 'vivo' : 'caso'; cargarDatos(); });
$('#btnInfo').addEventListener('click', modalInfo);
$('#btnPlay').addEventListener('click', () => {
  const n = nocheActual(); if (!n) return;
  S.jugando = !S.jugando; $('#btnPlay').textContent = S.jugando ? '⏸' : '▶'; ultimo = 0;
  if (S.jugando) ponerHora(0);
});
$('#deslizador').addEventListener('input', ev => { S.jugando = false; $('#btnPlay').textContent = '▶'; ponerHora(+ev.target.value); });
document.addEventListener('keydown', ev => { if (ev.key === 'Escape') cerrarModal(); });
setInterval(() => { const c = $('.cuenta'), e = evaluacion(); if (c && e) c.outerHTML = cuentaRegresiva(e); }, 30000);

/* ------------------------------------------------------------------ arranque */
(async function iniciar() {
  ajustarLienzo(); requestAnimationFrame(cuadro);
  document.querySelectorAll('#vista button').forEach(x => x.classList.toggle('on', x.dataset.v === S.vista));
  document.querySelectorAll('#fuente button').forEach(x => x.classList.toggle('on', x.dataset.f === S.fuente));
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
  else if (Q.get('modal') === 'info') modalInfo(); else if (Q.get('modal') === 'sector') modalSector(); else if (Q.get('modal') === 'perfil') modalPerfil();
})();
