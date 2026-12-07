/* Qasa · Mapa 2D fijo, visto desde arriba (norte arriba, sin giro).
   Dibuja en un <canvas>: relieve sombreado de la malla de 3 km, la capa de temperatura de la hora elegida,
   los sectores con su semáforo, la chacra y los avisos del campo. No pide datos: recibe todo en pintar(). */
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
  const limita = (x, a, b) => Math.max(a, Math.min(b, x));

  const M = { lienzo: null, g: null, malla: null, R: 0, C: 0, w: 0, h: 0, dpr: 1, bases: {}, capa: null, capaDe: null,
              estado: null, enc: null, alTocar: null, puntos: [] };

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

  function capaTemperatura(campo, tema) {     // campo: temperatura en décimas de °C, una por celda
    if (M.capaDe === campo && M.capaTema === tema) return M.capa;
    const W = M.C * PX, H = M.R * PX;
    if (!M.capa) { M.capa = document.createElement('canvas'); M.capa.width = W; M.capa.height = H; }
    const g = M.capa.getContext('2d'), img = g.createImageData(W, H), d = img.data, claro = tema === 'claro';
    for (let y = 0, o = 0; y < H; y++) {
      const r = filaDe(y);
      for (let x = 0; x < W; x++, o += 4) {
        const t = bilineal(campo, r, colDe(x)) / 10;
        if (t > 3) continue;
        /* bajo 0 °C: azul hielo, más blanco cuanto más frío · de 0 a 3 °C: celeste que se desvanece */
        const b = limita(-t / 8, 0, 1), f = limita(1 - t / 3, 0, 1), h = limita(0.5 - t / 0.24, 0, 1);       // h: borde suave en 0 °C
        const hr = (claro ? 30 : 120) + 110 * b, hg = (claro ? 120 : 214) + (claro ? 90 : 34) * b, hb = claro ? 225 : 255, ha = claro ? 0.66 : 0.74;
        const fr = claro ? 70 : 96, fg = claro ? 150 : 168, fb = claro ? 235 : 255, fa = 0.1 + 0.34 * f;
        d[o] = fr + (hr - fr) * h; d[o + 1] = fg + (hg - fg) * h; d[o + 2] = fb + (hb - fb) * h; d[o + 3] = 255 * (fa + (ha - fa) * h);
      }
    }
    g.putImageData(img, 0, 0); M.capaDe = campo; M.capaTema = tema;
    return M.capa;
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

  function rotulo(g, x, y, txt, cajas, fuerte, claro) {
    g.font = (fuerte ? '700 13px ' : '600 12px ') + '"Segoe UI", system-ui, Roboto, Arial, sans-serif';
    const a = g.measureText(txt).width + 10, alto = 19;
    const opciones = [[x + 10, y - alto / 2], [x - a - 10, y - alto / 2], [x - a / 2, y - alto - 10], [x - a / 2, y + 10]];
    for (const [bx, by] of opciones) {
      if (bx < 2 || by < 2 || bx + a > M.w - 2 || by + alto > M.h - 2) continue;
      if (!fuerte && cajas.some(c => bx < c[0] + c[2] && bx + a > c[0] && by < c[1] + c[3] && by + alto > c[1])) continue;
      cajas.push([bx, by, a, alto]);
      g.fillStyle = claro ? 'rgba(255,255,255,.92)' : 'rgba(11,16,38,.86)'; g.beginPath(); g.roundRect(bx, by, a, alto, 5); g.fill();
      if (fuerte) { g.lineWidth = 1.5; g.strokeStyle = claro ? '#131936' : '#fff'; g.stroke(); }
      g.fillStyle = claro ? '#131936' : '#f4f6ff'; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText(txt, bx + 5, by + alto / 2 + 0.5);
      return true;
    }
    return false;
  }

  function insignia(g, x, y, tipo, n) {       // aviso del campo: "hecho" (visto) o "heló" (copo)
    g.beginPath(); g.arc(x, y, 8, 0, 6.2832); g.fillStyle = tipo === 'hecho' ? '#1f7a48' : '#1f5fbf'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#fff'; g.stroke();
    g.beginPath(); g.lineWidth = 1.8; g.lineCap = 'round'; g.lineJoin = 'round';
    if (tipo === 'hecho') { g.moveTo(x - 3.6, y + 0.2); g.lineTo(x - 1, y + 2.8); g.lineTo(x + 3.8, y - 2.6); }
    else for (let a = 0; a < 3; a++) { const t = a * Math.PI / 3; g.moveTo(x - 4.4 * Math.cos(t), y - 4.4 * Math.sin(t)); g.lineTo(x + 4.4 * Math.cos(t), y + 4.4 * Math.sin(t)); }
    g.stroke();
    if (n > 1) { g.font = '700 10px "Segoe UI", system-ui, sans-serif'; g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 2.5; g.strokeText(n, x + 10, y - 6); g.fillText(n, x + 10, y - 6); }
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
    g.drawImage(base(s.tema), x0, y0, ancho, alto);
    if (s.campo) g.drawImage(capaTemperatura(s.campo, s.tema), x0, y0, ancho, alto);
    if (s.gfs) celdasGFS(g, claro);
    g.strokeStyle = claro ? '#aab1c8' : '#3a4680'; g.lineWidth = 1; g.strokeRect(x0 + 0.5, y0 + 0.5, ancho - 1, alto - 1);

    const cajas = []; M.puntos = [];
    const visibles = (s.sectores || []).map((p, k) => ({ ...p, k, xy: px(p.fila, p.columna) })).filter(p => p.xy[0] > -10 && p.xy[0] < M.w + 10 && p.xy[1] > -10 && p.xy[1] < M.h + 10);
    visibles.forEach(p => { marca(g, p.xy[0], p.xy[1], p.color, p.sel); M.puntos.push([p.xy[0], p.xy[1], p.k]); });
    (s.marcas || []).forEach(m => {
      const [x, y] = px(m.fila, m.columna);
      if (m.hechos) insignia(g, x + 11, y - 11, 'hecho', m.hechos);
      if (m.helo) insignia(g, x + (m.hechos ? 30 : 11), y - 11, 'helo', m.helo);
    });
    if (s.pin) {                              // la chacra: un pin con borde blanco
      const [x, y] = px(s.pin.fila, s.pin.columna);
      g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x - 11, y - 12, x - 11, y - 27, x, y - 27); g.bezierCurveTo(x + 11, y - 27, x + 11, y - 12, x, y); g.closePath();
      g.fillStyle = SEMAFORO[s.pin.color] || '#1b2450'; g.fill(); g.lineWidth = 2.5; g.strokeStyle = '#fff'; g.stroke();
      g.beginPath(); g.arc(x, y - 17, 3.6, 0, 6.2832); g.fillStyle = '#fff'; g.fill();
      rotulo(g, x, y - 14, s.pin.nombre, cajas, true, claro);
    }
    visibles.filter(p => p.rotulo).sort((a, b) => (b.sel ? 1 : 0) - (a.sel ? 1 : 0) || (b.peso || 0) - (a.peso || 0))
      .forEach(p => rotulo(g, p.xy[0], p.xy[1], p.nombre, cajas, !!p.sel, claro));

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
  }

  function iniciar(lienzo, malla, alTocar) {
    M.lienzo = lienzo; M.g = lienzo.getContext('2d'); M.malla = malla; M.R = malla.filas; M.C = malla.columnas; M.alTocar = alTocar;
    lienzo.addEventListener('click', tocar);
    if ('ResizeObserver' in window) new ResizeObserver(ajustar).observe(lienzo.parentElement);
    window.addEventListener('resize', ajustar);
    ajustar();
  }

  /* estado: { tema, campo, gfs, zoom: 'todo' | 'zona', centro: {fila, columna}, sectores: [{fila, columna, nombre, color, sel, rotulo, peso}],
               pin: {fila, columna, nombre, color}, marcas: [{fila, columna, hechos, helo}] } */
  function pintar(estado) { M.estado = estado; ajustar(); dibujar(); }

  return { iniciar, pintar, ajustar };
})();
