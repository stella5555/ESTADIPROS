/* Qasa · Mapa 2D fijo, visto desde arriba (norte arriba, sin giro).
   Dibuja en un <canvas>: el mapa base topográfico (una imagen de referencia: no entra al modelo), encima las celdas
   de 3 km del modelo con la temperatura de la hora elegida, sin difuminar, la línea de 0 °C, los sectores con su
   semáforo, la chacra y los avisos del campo. No pide datos: recibe todo en pintar(). */
'use strict';

window.QASA_MAPA = (() => {
  const PX = 14;                              // píxeles por celda de 3 km en las capas internas (nitidez al acercar)
  const KM = 3;                               // lado de una celda
  const ZONA = 20;                            // celdas de ancho al acercar ("Mi zona"): unos 60 km
  /* Color del terreno según la altura (m): [altura, R, G, B]. Oscuro para la vista de noche y claro para el municipio. */
  const PALETA = {
    oscuro: [[0, 44, 46, 50], [1500, 54, 60, 58], [2600, 48, 76, 66], [3400, 70, 96, 72], [4000, 104, 106, 84],
             [4600, 122, 122, 118], [5000, 176, 188, 204], [5600, 236, 244, 252]],
    claro: [[0, 214, 214, 200], [1500, 222, 224, 204], [2600, 204, 222, 196], [3400, 214, 220, 186], [4000, 224, 214, 190],
            [4600, 220, 216, 210], [5000, 236, 240, 246], [5600, 255, 255, 255]],
  };
  const SEMAFORO = { rojo: '#e5483d', ambar: '#f5a623', verde: '#2f9e62' };
  /* Temperatura por celda, en clases: [hasta (°C), R, G, B, opacidad, rótulo]. Más frío = más intenso. Sobre 3 °C no se pinta. */
  const CLASES = {
    oscuro: [[-4, 240, 250, 255, 0.82, 'bajo −4 °C'], [-2, 150, 224, 255, 0.68, '−4 a −2'], [0, 80, 176, 255, 0.60, '−2 a 0'], [3, 88, 150, 255, 0.28, '0 a 3 °C']],
    claro: [[-4, 96, 44, 176, 0.72, 'bajo −4 °C'], [-2, 36, 78, 204, 0.66, '−4 a −2'], [0, 44, 132, 240, 0.58, '−2 a 0'], [3, 104, 180, 244, 0.36, '0 a 3 °C']],
  };
  const limita = (x, a, b) => Math.max(a, Math.min(b, x));

  const M = { lienzo: null, g: null, malla: null, R: 0, C: 0, w: 0, h: 0, dpr: 1, bases: {}, capa: null, capaDe: null,
              estado: null, enc: null, alTocar: null, puntos: [], fotos: {} };

  /* ------------------------------------------------------------------ muestreo de la malla (fila 0 = sur) */
  function bilineal(campo, r, c) {
    const R = M.R, C = M.C, r0 = Math.min(Math.floor(r), R - 2), c0 = Math.min(Math.floor(c), C - 2), fr = r - r0, fc = c - c0, i = r0 * C + c0;
    return (campo[i] * (1 - fc) + campo[i + 1] * fc) * (1 - fr) + (campo[i + C] * (1 - fc) + campo[i + C + 1] * fc) * fr;
  }
  const cr = (a, b, c, d, t) => 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
  function cubica(campo, r, c) {              // Catmull-Rom: relieve suave, sin los pliegues de la interpolación lineal
    const R = M.R, C = M.C, r1 = Math.floor(r), c1 = Math.floor(c), fr = r - r1, fc = c - c1, f = [0, 0, 0, 0];
    for (let a = 0; a < 4; a++) {
      const i = limita(r1 - 1 + a, 0, R - 1) * C;
      f[a] = cr(campo[i + limita(c1 - 1, 0, C - 1)], campo[i + limita(c1, 0, C - 1)], campo[i + limita(c1 + 1, 0, C - 1)], campo[i + limita(c1 + 2, 0, C - 1)], fc);
    }
    return cr(f[0], f[1], f[2], f[3], fr);
  }
  function colorAltura(pal, m) {
    for (let k = 1; k < pal.length; k++) {
      if (m <= pal[k][0] || k === pal.length - 1) {
        const a = pal[k - 1], b = pal[k], t = limita((m - a[0]) / (b[0] - a[0]), 0, 1);
        return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t];
      }
    }
    return [0, 0, 0];
  }
  /* Centro de cada píxel de las capas -> coordenadas de malla (fila, columna), con decimales. */
  const filaDe = y => limita(M.R - (y + 0.5) / PX - 0.5, 0, M.R - 1.001);
  const colDe = x => limita((x + 0.5) / PX - 0.5, 0, M.C - 1.001);

  /* ------------------------------------------------------------------ capas */
  function base(tema) {                       // relieve sombreado: se calcula una vez por tema
    if (M.bases[tema]) return M.bases[tema];
    const W = M.C * PX, H = M.R * PX, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d'), img = g.createImageData(W, H), d = img.data, dem = M.malla.dem, pal = PALETA[tema] || PALETA.oscuro;
    if (!M.alturas) {                         // la altura de cada píxel se calcula una vez y sirve para los dos temas
      M.alturas = new Float32Array(W * H);
      for (let y = 0, o = 0; y < H; y++) { const r = filaDe(y); for (let x = 0; x < W; x++, o++) M.alturas[o] = cubica(dem, r, colDe(x)); }
    }
    const Z = M.alturas, m = PX >> 1, L = [-0.52, 0.56, 0.645], k = (tema === 'claro' ? 1.7 : 2.3) / (2 * (m / PX) * KM * 1000);
    for (let y = 0, o = 0; y < H; y++) {
      const fila = y * W, norte = Math.max(0, y - m) * W, sur = Math.min(H - 1, y + m) * W;
      for (let x = 0; x < W; x++, o += 4) {
        const z = Z[fila + x];
        const nx = -(Z[fila + Math.min(W - 1, x + m)] - Z[fila + Math.max(0, x - m)]) * k, ny = -(Z[norte + x] - Z[sur + x]) * k;
        const luz = limita((nx * L[0] + ny * L[1] + L[2]) / Math.sqrt(nx * nx + ny * ny + 1), 0, 1);
        const f = tema === 'claro' ? 0.72 + 0.38 * luz : 0.5 + 0.8 * luz, col = colorAltura(pal, z);
        d[o] = Math.min(255, col[0] * f); d[o + 1] = Math.min(255, col[1] * f); d[o + 2] = Math.min(255, col[2] * f); d[o + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    return (M.bases[tema] = cv);
  }

  /* El mapa base topográfico es una imagen ya alineada con la malla. Mientras carga, o si falta, se usa el relieve de la malla. */
  function foto(tema) {
    const nombre = 'mapa_base_' + (tema === 'claro' ? 'claro' : 'oscuro') + '.webp';
    if (!(M.malla.assets || []).includes(nombre)) return null;
    let f = M.fotos[tema];
    if (!f) { f = M.fotos[tema] = new Image(); f.onload = () => { f.lista = true; dibujar(); }; f.src = 'assets/' + nombre; }
    return f.lista ? f : null;
  }

  /* Una celda de 3 km = un píxel de esta capa. Se amplía sin suavizar: cada celda se ve como un cuadro entero. */
  function capaCeldas(campo, tema) {          // campo: temperatura en décimas de °C, una por celda
    if (M.capaDe === campo && M.capaTema === tema) return M.capa;
    const R = M.R, C = M.C, cl = CLASES[tema] || CLASES.oscuro;
    if (!M.capa) { M.capa = document.createElement('canvas'); M.capa.width = C; M.capa.height = R; }
    const g = M.capa.getContext('2d'), img = g.createImageData(C, R), d = img.data;
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
      const v = campo[r * C + c], k = cl.find(x => v <= x[0] * 10); if (!k) continue;
      const o = ((R - 1 - r) * C + c) * 4; d[o] = k[1]; d[o + 1] = k[2]; d[o + 2] = k[3]; d[o + 3] = Math.round(255 * k[4]);
    }
    g.putImageData(img, 0, 0); M.capaDe = campo; M.capaTema = tema;
    return M.capa;
  }

  /* El pronóstico global, como es: cada celda de 3 km toma el valor del punto del GFS más cercano (un solo dato cada 27 km). */
  function bloquesGFS(campo) {
    if (M.gfsDe === campo) return M.gfsCampo;
    const la = M.malla.gfs_lats, lo = M.malla.gfs_lons, lats = M.malla.lats, lons = M.malla.lons, R = M.R, C = M.C;
    if (!la || !lo) return campo;
    const cerca = (v, lista) => lista.reduce((m, x) => (Math.abs(x - v) < Math.abs(m - v) ? x : m), lista[0]);
    const indice = (v, eje) => limita(Math.round((v - eje[0]) / (eje[eje.length - 1] - eje[0]) * (eje.length - 1)), 0, eje.length - 1);
    const fr = lats.map(v => indice(cerca(v, la), lats)), fc = lons.map(v => indice(cerca(v, lo), lons)), out = new Array(R * C);
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) out[r * C + c] = campo[fr[r] * C + fc[c]];
    M.gfsDe = campo;
    return (M.gfsCampo = out);
  }

  /* Línea de 0 °C: tramos entre centros de celda (marching squares), en coordenadas de malla [fila, columna]. */
  function isoterma(campo) {
    if (M.isoDe === campo) return M.iso;
    const R = M.R, C = M.C, U = 0.5, tramos = [];      // el umbral va medio paso sobre 0.0 °C: así 0.0 queda del lado frío
    const corte = (r1, c1, r2, c2) => { const a = campo[r1 * C + c1], b = campo[r2 * C + c2], f = (U - a) / (b - a); return [r1 + (r2 - r1) * f, c1 + (c2 - c1) * f]; };
    for (let r = 0; r < R - 1; r++) for (let c = 0; c < C - 1; c++) {
      const n = (campo[r * C + c] < U ? 1 : 0) | (campo[r * C + c + 1] < U ? 2 : 0) | (campo[(r + 1) * C + c + 1] < U ? 4 : 0) | (campo[(r + 1) * C + c] < U ? 8 : 0);
      if (n === 0 || n === 15) continue;
      const S = () => corte(r, c, r, c + 1), E = () => corte(r, c + 1, r + 1, c + 1), N = () => corte(r + 1, c, r + 1, c + 1), O = () => corte(r, c, r + 1, c);
      const pares = { 1: [[O, S]], 2: [[S, E]], 3: [[O, E]], 4: [[E, N]], 5: [[O, S], [E, N]], 6: [[S, N]], 7: [[O, N]], 8: [[O, N]], 9: [[S, N]],
                      10: [[S, E], [O, N]], 11: [[E, N]], 12: [[O, E]], 13: [[S, E]], 14: [[O, S]] }[n];
      pares.forEach(([p, q]) => tramos.push([p(), q()]));
    }
    M.isoDe = campo;
    return (M.iso = tramos);
  }

  /* ------------------------------------------------------------------ encuadre */
  /* x0, y0: esquina de la pantalla donde cae la esquina noroeste de la malla · e: píxeles de pantalla por celda. */
  function encuadrar() {
    const { w, h, R, C } = M, s = M.estado || {};
    if (s.zoom === 'zona' && s.centro) {
      const e = Math.max(w / Math.min(C, ZONA), h / R), ancho = C * e, alto = R * e;
      const cx = (s.centro.columna + 0.5) * e, cy = (R - 1 - s.centro.fila + 0.5) * e;
      return (M.enc = { e, x0: ancho <= w ? (w - ancho) / 2 : limita(w / 2 - cx, w - ancho, 0), y0: alto <= h ? (h - alto) / 2 : limita(h / 2 - cy, h - alto, 0) });
    }
    const e = Math.min(w / C, h / R);
    return (M.enc = { e, x0: (w - C * e) / 2, y0: (h - R * e) / 2 });
  }
  const px = (fila, columna) => [M.enc.x0 + (columna + 0.5) * M.enc.e, M.enc.y0 + (M.R - 1 - fila + 0.5) * M.enc.e];

  /* ------------------------------------------------------------------ dibujo */
  function marca(g, x, y, color, grande) {    // forma según el semáforo: triángulo, rombo o círculo
    const r = grande ? 8 : 6;
    g.beginPath();
    if (color === 'rojo') { g.moveTo(x, y - r - 1); g.lineTo(x + r, y + r - 2); g.lineTo(x - r, y + r - 2); g.closePath(); }
    else if (color === 'ambar') { g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.closePath(); }
    else g.arc(x, y, r - 1, 0, 6.2832);
    g.fillStyle = SEMAFORO[color] || '#8892b0'; g.fill(); g.lineWidth = grande ? 2.5 : 1.6; g.strokeStyle = '#fff'; g.stroke();
  }

  /* fuerte: el elegido (con borde) · fijo: va siempre, aunque tape algo. Los demás solo se ponen si hay sitio libre. */
  function rotulo(g, x, y, txt, cajas, fuerte, claro, fijo) {
    g.font = (fuerte ? '700 13px ' : '600 12px ') + '"Segoe UI", system-ui, Roboto, Arial, sans-serif';
    const a = g.measureText(txt).width + 10, alto = 19;
    const dentro = ([bx, by]) => !(bx < 2 || by < 2 || bx + a > M.w - 2 || by + alto > M.h - 2);
    const libre = ([bx, by]) => !cajas.some(c => bx < c[0] + c[2] && bx + a > c[0] && by < c[1] + c[3] && by + alto > c[1]);
    const opciones = [[x + 10, y - alto / 2], [x - a - 10, y - alto / 2], [x - a / 2, y - alto - 10], [x - a / 2, y + 10]].filter(dentro);
    const elegida = opciones.find(libre) || (fuerte || fijo ? opciones[0] : null);
    for (const [bx, by] of elegida ? [elegida] : []) {
      cajas.push([bx, by, a, alto]);
      g.fillStyle = claro ? 'rgba(255,255,255,.92)' : 'rgba(11,16,38,.86)'; g.beginPath(); g.roundRect(bx, by, a, alto, 5); g.fill();
      if (fuerte) { g.lineWidth = 1.5; g.strokeStyle = claro ? '#131936' : '#fff'; g.stroke(); }
      g.fillStyle = claro ? '#131936' : '#f4f6ff'; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText(txt, bx + 5, by + alto / 2 + 0.5);
      return true;
    }
    return false;
  }

  function nombrePueblo(g, x, y, txt, cajas, claro) {      // nombre de referencia: texto con halo, sin caja
    g.font = '600 12px "Segoe UI", system-ui, Roboto, Arial, sans-serif';
    const a = g.measureText(txt).width + 6, alto = 16;
    const opciones = [[x + 9, y - alto / 2], [x - a - 9, y - alto / 2], [x - a / 2, y - alto - 8], [x - a / 2, y + 8]];
    for (const [bx, by] of opciones) {
      if (bx < 2 || by < 2 || bx + a > M.w - 2 || by + alto > M.h - 2) continue;
      if (cajas.some(c => bx < c[0] + c[2] && bx + a > c[0] && by < c[1] + c[3] && by + alto > c[1])) continue;
      cajas.push([bx, by, a, alto]);
      g.textBaseline = 'middle'; g.textAlign = 'left'; g.lineJoin = 'round'; g.lineWidth = 3.5;
      g.strokeStyle = claro ? 'rgba(255,255,255,.94)' : 'rgba(9,13,32,.92)'; g.strokeText(txt, bx + 3, by + alto / 2 + 0.5);
      g.fillStyle = claro ? '#1b2244' : '#eef1ff'; g.fillText(txt, bx + 3, by + alto / 2 + 0.5);
      return true;
    }
    return false;
  }

  function lineaCero(g, campo, claro) {       // dibuja la línea y devuelve el punto medio de cada tramo, para rotularla después
    const tramos = isoterma(campo), fino = M.enc.e < 9, medios = []; if (!tramos.length) return medios;
    g.save(); g.beginPath(); g.rect(M.enc.x0, M.enc.y0, M.C * M.enc.e, M.R * M.enc.e); g.clip();
    g.lineCap = 'round'; g.lineJoin = 'round'; g.setLineDash([]); g.beginPath();
    tramos.forEach(([p, q]) => { const a = px(p[0], p[1]), b = px(q[0], q[1]); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); medios.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]); });
    g.lineWidth = fino ? 3 : 4.6; g.strokeStyle = claro ? 'rgba(255,255,255,.9)' : 'rgba(9,13,32,.85)'; g.stroke();
    g.lineWidth = fino ? 1.3 : 2.1; g.strokeStyle = claro ? '#131936' : '#ffffff'; g.stroke();
    g.restore();
    return medios;
  }

  /* Hasta dos rótulos "0 °C", en los tramos más alejados de los sectores y lejos uno del otro. */
  function rotulosCero(g, medios, claro, cajas, ocupados) {
    g.font = '700 11px "Segoe UI", system-ui, Roboto, Arial, sans-serif';
    const a = g.measureText('0 °C').width + 10, alto = 17, puestos = [];
    const libres = medios.filter(m => m[0] > a && m[0] < M.w - a && m[1] > 30 && m[1] < M.h - 40)
      .map(m => [m, ocupados.reduce((d, o) => Math.min(d, Math.hypot(o[0] - m[0], o[1] - m[1])), 999)]).sort((u, v) => v[1] - u[1]);
    for (const [m, d] of libres) {
      if (puestos.length === 2 || d < 22) break;
      if (puestos.some(o => Math.hypot(o[0] - m[0], o[1] - m[1]) < Math.min(M.w, M.h) * 0.45)) continue;
      const bx = m[0] - a / 2, by = m[1] - alto / 2;
      if (cajas.some(c => bx < c[0] + c[2] && bx + a > c[0] && by < c[1] + c[3] && by + alto > c[1])) continue;
      cajas.push([bx, by, a, alto]); puestos.push(m);
      g.fillStyle = claro ? '#131936' : '#ffffff'; g.beginPath(); g.roundRect(bx, by, a, alto, 8); g.fill();
      g.fillStyle = claro ? '#ffffff' : '#0b1026'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('0 °C', m[0], m[1] + 0.5);
    }
  }

  function rejilla(g, claro) {                // bordes de las celdas de 3 km, muy tenues: se ven solo al acercar
    const { x0, y0, e } = M.enc; g.beginPath();
    for (let c = 1; c < M.C; c++) { const x = Math.round(x0 + c * e) + 0.5; g.moveTo(x, y0); g.lineTo(x, y0 + M.R * e); }
    for (let r = 1; r < M.R; r++) { const y = Math.round(y0 + r * e) + 0.5; g.moveTo(x0, y); g.lineTo(x0 + M.C * e, y); }
    g.lineWidth = 1; g.strokeStyle = claro ? 'rgba(19,25,54,.10)' : 'rgba(255,255,255,.09)'; g.stroke();
  }

  function insignia(g, x, y, n, dano) {       // avisos del campo de un sector: un solo punto con su conteo
    const txt = n > 99 ? '99+' : String(n); g.font = '800 11px "Segoe UI", system-ui, Roboto, Arial, sans-serif';
    const a = Math.max(18, g.measureText(txt).width + 10), alto = 18;
    g.beginPath(); g.roundRect(x - a / 2, y - alto / 2, a, alto, 9); g.fillStyle = dano ? '#b0124e' : '#131936'; g.fill(); g.lineWidth = 1.8; g.strokeStyle = '#fff'; g.stroke();
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, x, y + 0.5);
  }

  function celdasGFS(g, claro) {              // la cuadrícula del pronóstico global: cada celda mide unos 27 km
    const la = M.malla.gfs_lats, lo = M.malla.gfs_lons, lats = M.malla.lats, lons = M.malla.lons; if (!la || !lo) return;
    const fila = v => (v - lats[0]) / (lats[M.R - 1] - lats[0]) * (M.R - 1), col = v => (v - lons[0]) / (lons[M.C - 1] - lons[0]) * (M.C - 1);
    const { x0, y0, e } = M.enc;
    g.save(); g.beginPath(); g.rect(x0, y0, M.C * e, M.R * e); g.clip();
    g.strokeStyle = claro ? 'rgba(19,25,54,.55)' : 'rgba(255,255,255,.6)'; g.lineWidth = 1; g.setLineDash([5, 4]); g.beginPath();
    for (let k = 0; k < la.length - 1; k++) { const y = y0 + (M.R - 1 - fila((la[k] + la[k + 1]) / 2) + 0.5) * e; g.moveTo(x0, y); g.lineTo(x0 + M.C * e, y); }
    for (let k = 0; k < lo.length - 1; k++) { const x = x0 + (col((lo[k] + lo[k + 1]) / 2) + 0.5) * e; g.moveTo(x, y0); g.lineTo(x, y0 + M.R * e); }
    g.stroke(); g.restore();
  }

  function dibujar() {
    const g = M.g, s = M.estado; if (!g || !s || !M.w) return;
    const claro = s.tema === 'claro', { e, x0, y0 } = encuadrar(), ancho = M.C * e, alto = M.R * e;
    g.setTransform(M.dpr, 0, 0, M.dpr, 0, 0); g.clearRect(0, 0, M.w, M.h);
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(foto(s.tema) || base(s.tema), x0, y0, ancho, alto);
    if (s.campo) {                            // las celdas del modelo, sin suavizar
      g.imageSmoothingEnabled = false;
      g.drawImage(capaCeldas(s.gfs ? bloquesGFS(s.campo) : s.campo, s.tema), x0, y0, ancho, alto);
      g.imageSmoothingEnabled = true;
      if (!s.gfs && e >= 12) rejilla(g, claro);
    }
    const medios = s.campo ? lineaCero(g, s.gfs ? bloquesGFS(s.campo) : s.campo, claro) : [];
    if (s.gfs) celdasGFS(g, claro);
    g.strokeStyle = claro ? '#aab1c8' : '#3a4680'; g.lineWidth = 1; g.strokeRect(x0 + 0.5, y0 + 0.5, ancho - 1, alto - 1);

    const cajas = []; M.puntos = [];
    const visibles = (s.sectores || []).map((p, k) => ({ ...p, k, xy: px(p.fila, p.columna) })).filter(p => p.xy[0] > -10 && p.xy[0] < M.w + 10 && p.xy[1] > -10 && p.xy[1] < M.h + 10);
    visibles.forEach(p => { marca(g, p.xy[0], p.xy[1], p.color, p.sel); M.puntos.push([p.xy[0], p.xy[1], p.k]); cajas.push([p.xy[0] - 7, p.xy[1] - 7, 14, 14]); });       // ningún nombre tapa una marca
    (s.marcas || []).forEach(m => {
      const [x, y] = px(m.fila, m.columna);
      if (m.n) { insignia(g, x + 12, y - 12, m.n, m.dano); cajas.push([x + 1, y - 22, 24, 20]); }
    });
    if (s.pin) {                              // la chacra: un pin con borde blanco
      const [x, y] = px(s.pin.fila, s.pin.columna);
      g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x - 11, y - 12, x - 11, y - 27, x, y - 27); g.bezierCurveTo(x + 11, y - 27, x + 11, y - 12, x, y); g.closePath();
      g.fillStyle = SEMAFORO[s.pin.color] || '#1b2450'; g.fill(); g.lineWidth = 2.5; g.strokeStyle = '#fff'; g.stroke();
      g.beginPath(); g.arc(x, y - 17, 3.6, 0, 6.2832); g.fillStyle = '#fff'; g.fill();
      rotulo(g, x, y - 14, s.pin.nombre, cajas, true, claro);
    }
    visibles.filter(p => p.rotulo).sort((a, b) => (b.sel ? 1 : 0) - (a.sel ? 1 : 0) || (b.peso || 0) - (a.peso || 0))
      .forEach(p => rotulo(g, p.xy[0], p.xy[1], p.nombre, cajas, !!p.sel, claro, !!p.fijo));
    rotulosCero(g, medios, claro, cajas, visibles.map(p => p.xy));
    visibles.filter(p => p.pueblo && !p.rotulo).forEach(p => nombrePueblo(g, p.xy[0], p.xy[1], p.nombre, cajas, claro));

    /* Escala y norte */
    const km = e * 10 > 150 ? 15 : 30, largo = km / KM * e, bx = Math.max(x0, 0) + 12, by = Math.min(y0 + alto, M.h) - 14;
    g.lineWidth = 3; g.strokeStyle = claro ? '#131936' : '#f4f6ff'; g.lineCap = 'butt'; g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + largo, by); g.stroke();
    g.font = '600 11px "Segoe UI", system-ui, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'bottom';
    g.lineWidth = 3; g.strokeStyle = claro ? 'rgba(255,255,255,.9)' : 'rgba(11,16,38,.9)'; g.strokeText(km + ' km', bx, by - 4);
    g.fillStyle = claro ? '#131936' : '#f4f6ff'; g.fillText(km + ' km', bx, by - 4);
    const nx = Math.min(x0 + ancho, M.w) - 20, ny = Math.max(y0, 0) + 30;
    g.beginPath(); g.moveTo(nx, ny - 14); g.lineTo(nx + 6, ny + 4); g.lineTo(nx, ny); g.lineTo(nx - 6, ny + 4); g.closePath();
    g.fillStyle = claro ? '#131936' : '#f4f6ff'; g.fill(); g.textAlign = 'center'; g.textBaseline = 'top'; g.strokeText('N', nx, ny + 6); g.fillText('N', nx, ny + 6);
  }

  /* ------------------------------------------------------------------ tamaño y toques */
  function ajustar() {
    if (!M.lienzo) return;
    const r = M.lienzo.parentElement.getBoundingClientRect(), w = Math.floor(r.width), h = Math.floor(r.height);
    if (!w || !h) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (w === M.w && h === M.h && dpr === M.dpr) return;
    M.w = w; M.h = h; M.dpr = dpr; M.lienzo.width = w * dpr; M.lienzo.height = h * dpr; M.lienzo.style.width = w + 'px'; M.lienzo.style.height = h + 'px';
    dibujar();
  }

  function tocar(ev) {
    if (!M.enc || !M.alTocar) return;
    const r = M.lienzo.getBoundingClientRect(), x = ev.clientX - r.left, y = ev.clientY - r.top;
    let mejor = -1, dm = 18;
    M.puntos.forEach(([sx, sy, k]) => { const d = Math.hypot(sx - x, sy - y); if (d < dm) { dm = d; mejor = k; } });
    if (mejor >= 0) return M.alTocar({ sector: mejor });
    const columna = Math.floor((x - M.enc.x0) / M.enc.e), fila = M.R - 1 - Math.floor((y - M.enc.y0) / M.enc.e);
    if (fila >= 0 && fila < M.R && columna >= 0 && columna < M.C) M.alTocar({ fila, columna });
    else M.alTocar({ fuera: true });            // fuera de la malla: la app lo dice en vez de no hacer nada
  }

  function iniciar(lienzo, malla, alTocar) {
    M.lienzo = lienzo; M.g = lienzo.getContext('2d'); M.malla = malla; M.R = malla.filas; M.C = malla.columnas; M.alTocar = alTocar;
    lienzo.addEventListener('click', tocar);
    if ('ResizeObserver' in window) new ResizeObserver(ajustar).observe(lienzo.parentElement);
    window.addEventListener('resize', ajustar);
    ajustar();
  }

  /* estado: { tema, campo, gfs, zoom: 'todo' | 'zona', centro: {fila, columna}, sectores: [{fila, columna, nombre, color, sel, rotulo, fijo, pueblo, peso}],
               pin: {fila, columna, nombre, color}, marcas: [{fila, columna, n, dano}] } */
  function pintar(estado) { M.estado = estado; ajustar(); dibujar(); }

  /* El mapa tal como se ve, con más resolución y fondo blanco, como JPEG: va en el informe PDF del municipio. */
  function captura(escala = 3) {
    if (!M.estado || !M.w || !M.enc) return null;
    const vivo = { g: M.g, dpr: M.dpr }, todo = document.createElement('canvas'); todo.width = M.w * escala; todo.height = M.h * escala;
    M.g = todo.getContext('2d'); M.dpr = escala;
    try { dibujar(); } finally { M.g = vivo.g; M.dpr = vivo.dpr; }
    const cv = document.createElement('canvas'); cv.width = todo.width; cv.height = todo.height;
    const g = cv.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(todo, 0, 0);
    return { url: cv.toDataURL('image/jpeg', 0.86), w: cv.width, h: cv.height };
  }

  /* Colores de la leyenda, los mismos de las celdas: [[rótulo, color CSS], ...] del más frío al menos frío. */
  const leyenda = tema => (CLASES[tema] || CLASES.oscuro).map(k => [k[5], `rgba(${k[1]},${k[2]},${k[3]},${k[4]})`]);

  /* Mapa chico del relieve, sin datos del pronóstico. Sirve para elegir la chacra en la bienvenida (los sectores van como
     puntos) y para la pantalla de espera: con bloque = 9 se ve en cuadros de 27 km, como mira el pronóstico global, y con
     bloque = 1 en las celdas de 3 km del modelo. Solo usa la altura oficial de la malla (fila 0 = sur). */
  const MINI = [[0, 22, 34, 58], [2400, 26, 52, 70], [3200, 40, 78, 84], [3800, 74, 100, 96], [4400, 112, 118, 126], [4900, 170, 186, 208], [5600, 240, 247, 255]];
  const minis = {};
  function relieveMini(malla, bloque) {
    if (minis[bloque]) return minis[bloque];
    const R = malla.filas, C = malla.columnas, dem = malla.dem, cv = document.createElement('canvas'); cv.width = C; cv.height = R;
    const g = cv.getContext('2d'), img = g.createImageData(C, R), d = img.data, L = [-0.52, 0.56, 0.645], k = 2.3 / (2 * KM * 1000);
    const medias = {};
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
      let z = dem[r * C + c], f = 1;
      if (bloque > 1) {                         // un solo color por cuadro: la altura media, como la ve una celda del pronóstico global
        const br = Math.floor((R - 1 - r) / bloque), bc = Math.floor(c / bloque), id = br * 1000 + bc;
        if (!(id in medias)) {
          let s = 0, n = 0;
          for (let a = 0; a < R; a++) if (Math.floor((R - 1 - a) / bloque) === br) for (let b = bc * bloque; b < Math.min(C, (bc + 1) * bloque); b++) { s += dem[a * C + b]; n++; }
          medias[id] = s / n;
        }
        z = medias[id];
      } else {                                  // sombra suave del relieve, con la luz desde el noroeste
        const nx = -(dem[r * C + Math.min(C - 1, c + 1)] - dem[r * C + Math.max(0, c - 1)]) * k, ny = -(dem[Math.min(R - 1, r + 1) * C + c] - dem[Math.max(0, r - 1) * C + c]) * k;
        f = 0.55 + 0.75 * limita((nx * L[0] + ny * L[1] + L[2]) / Math.sqrt(nx * nx + ny * ny + 1), 0, 1);
      }
      const col = colorAltura(MINI, z), o = ((R - 1 - r) * C + c) * 4;
      d[o] = Math.min(255, col[0] * f); d[o + 1] = Math.min(255, col[1] * f); d[o + 2] = Math.min(255, col[2] * f); d[o + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return (minis[bloque] = cv);
  }
  function mini(cv, malla, { px = 6, bloque = 1, suave = false, puntos = [] } = {}) {
    const R = malla.filas, C = malla.columnas, W = C * px, H = R * px;
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const g = cv.getContext('2d');
    g.imageSmoothingEnabled = suave; g.imageSmoothingQuality = 'high'; g.clearRect(0, 0, W, H); g.drawImage(relieveMini(malla, bloque), 0, 0, W, H);
    if (bloque > 1) {                           // la rejilla de 27 km
      g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = Math.max(1, px / 4); g.beginPath();
      for (let x = bloque; x < C; x += bloque) { g.moveTo(x * px, 0); g.lineTo(x * px, H); }
      for (let y = bloque; y < R; y += bloque) { g.moveTo(0, y * px); g.lineTo(W, y * px); }
      g.stroke();
    }
    const punto = (p, radio, relleno, borde, ancho) => {
      g.beginPath(); g.arc((p.columna + 0.5) * px, (R - 1 - p.fila + 0.5) * px, radio, 0, 2 * Math.PI);
      g.fillStyle = relleno; g.fill(); g.lineWidth = ancho; g.strokeStyle = borde; g.stroke();
    };
    puntos.filter(p => !p.sel).forEach(p => punto(p, px * 0.62, 'rgba(244,246,255,.92)', 'rgba(6,12,34,.85)', px * 0.22));
    puntos.filter(p => p.sel).forEach(p => { punto(p, px * 2.1, 'rgba(159,232,255,.28)', 'rgba(159,232,255,.9)', px * 0.25); punto(p, px * 1.05, '#9fe8ff', '#ffffff', px * 0.4); });
  }

  return { iniciar, pintar, ajustar, leyenda, captura, mini };
})();
