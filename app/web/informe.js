/* Qasa · Informe en PDF para el municipio o Defensa Civil, y constancia de helada (una hoja) para el agricultor.
   Arma el archivo en el navegador, sin librerías ni internet: texto con las fuentes estándar de PDF (Helvetica),
   rectángulos de color y el mapa como imagen JPEG. El archivo sirve para imprimir y para compartir desde el celular
   con el menú del sistema (Web Share); no usa ninguna API de mensajería. */
'use strict';

window.QASA_INFORME = (() => {
  const A4 = [595.28, 841.89], MX = 40;                 // puntos (1/72 de pulgada) y margen lateral
  const TINTA = [0.07, 0.10, 0.21], TENUE = [0.36, 0.40, 0.52], LINEA = [0.82, 0.84, 0.90];
  const COLOR = { 1: [0.78, 0.16, 0.15], 2: [0.87, 0.44, 0.40], 3: [0.93, 0.62, 0.10], 0: [0.14, 0.52, 0.31] };
  /* Los textos van en WinAnsi (un byte por letra): alcanza para el español. Lo que no existe ahí se reemplaza. */
  const WIN = { '–': 0x96, '—': 0x97, '“': 0x93, '”': 0x94, '‘': 0x91, '’': 0x92, '•': 0x95, '…': 0x85 };
  const bin = s => { let o = ''; for (const ch of String(s)) { const c = ch.codePointAt(0); o += c === 0x2212 ? '-' : c === 0xA0 || c === 0x202F ? ' ' : c < 256 ? ch : WIN[ch] ? String.fromCharCode(WIN[ch]) : '?'; } return o; };
  const lit = s => '(' + bin(s).replace(/[\\()]/g, '\\$&') + ')';
  const n2 = x => (Math.round(x * 100) / 100).toString();
  const medidor = document.createElement('canvas').getContext('2d');
  const ancho = (s, t, negrita) => { medidor.font = `${negrita ? 'bold ' : ''}${t}px Helvetica, Arial, sans-serif`; return medidor.measureText(bin(s)).width; };

  /* Parte un texto en las líneas que entran en un ancho. */
  function partir(s, w, t, negrita) {
    const lineas = []; let linea = '';
    for (const palabra of String(s).split(/\s+/)) {
      const prueba = linea ? linea + ' ' + palabra : palabra;
      if (linea && ancho(prueba, t, negrita) > w * 0.97) { lineas.push(linea); linea = palabra; } else linea = prueba;
    }
    if (linea) lineas.push(linea);
    return lineas;
  }

  function Pagina(tam = A4) {
    const ops = [], [W, H] = tam;
    const p = {
      W, H, ops,
      rect(x, y, w, h, c) { ops.push(`${c.map(n2).join(' ')} rg ${n2(x)} ${n2(H - y - h)} ${n2(w)} ${n2(h)} re f`); },
      linea(x1, y1, x2, y2, c = LINEA, g = 0.6) { ops.push(`${c.map(n2).join(' ')} RG ${g} w ${n2(x1)} ${n2(H - y1)} m ${n2(x2)} ${n2(H - y2)} l S`); },
      /* y es la línea base del texto, medida desde arriba · alinea: 'i' izquierda, 'd' derecha, 'c' centro */
      texto(x, y, s, { t = 9, negrita = false, c = TINTA, alinea = 'i' } = {}) {
        const w = alinea === 'i' ? 0 : ancho(s, t, negrita), x0 = alinea === 'd' ? x - w : alinea === 'c' ? x - w / 2 : x;
        ops.push(`BT /${negrita ? 'F2' : 'F1'} ${t} Tf ${c.map(n2).join(' ')} rg ${n2(x0)} ${n2(H - y)} Td ${lit(s)} Tj ET`);
      },
      /* Texto en varias líneas dentro de un ancho. Devuelve la y de la línea siguiente. */
      parrafo(x, y, s, w, { t = 9, negrita = false, c = TINTA, salto = 1.32 } = {}) {
        partir(s, w, t, negrita).forEach(linea => { p.texto(x, y, linea, { t, negrita, c }); y += t * salto; });
        return y;
      },
      imagen(x, y, w, h) { ops.push(`q ${n2(w)} 0 0 ${n2(h)} ${n2(x)} ${n2(H - y - h)} cm /Im1 Do Q`); },
    };
    return p;
  }
  const corta = (s, w, t, negrita) => { s = String(s); if (ancho(s, t, negrita) <= w) return s; while (s.length > 1 && ancho(s + '…', t, negrita) > w) s = s.slice(0, -1); return s.trimEnd() + '…'; };

  /* ------------------------------------------------------------------ contenido */
  function cabecera(p, d, n, total) {
    p.rect(0, 0, p.W, 46, TINTA);
    p.texto(MX, 28, 'QASA · Escudo contra heladas', { t: 12, negrita: true, c: [1, 1, 1] });
    p.texto(p.W - MX, 28, 'Informe para el municipio y Defensa Civil', { t: 9.5, c: [0.86, 0.90, 1], alinea: 'd' });
    p.linea(MX, p.H - 34, p.W - MX, p.H - 34);
    p.texto(MX, p.H - 22, `Qasa · equipo ESTADIPROS · ${d.generado}`, { t: 7.5, c: TENUE });
    p.texto(p.W - MX, p.H - 22, `Página ${n} de ${total}`, { t: 7.5, c: TENUE, alinea: 'd' });
  }

  function resumen(p, d) {
    let y = 76;
    p.texto(MX, y, '¿A dónde mandar ayuda primero?', { t: 18, negrita: true }); y += 16;
    p.texto(MX, y, `${d.noche} · ${d.ambito}`, { t: 10.5, c: TENUE }); y += 13;
    p.texto(MX, y, d.origen, { t: 8.5, c: TENUE }); y += 14;
    /* Cuatro cajas: cuántos sectores hay en cada prioridad */
    const cajas = [[1, 'Prioridad 1', 'enviar ayuda hoy'], [2, 'Prioridad 2', 'avisar y dejar lista la ayuda'], [3, 'Prioridad 3', 'vigilar'], [0, 'Sin riesgo', 'sin acción esta noche']];
    const w = (p.W - 2 * MX - 3 * 8) / 4;
    cajas.forEach(([g, titulo, accion], i) => {
      const x = MX + i * (w + 8);
      p.rect(x, y, w, 46, [0.95, 0.96, 0.98]); p.rect(x, y, 4, 46, COLOR[g]);
      p.texto(x + 12, y + 22, String(d.cuentas[g] || 0), { t: 19, negrita: true });
      p.texto(x + 12 + ancho(String(d.cuentas[g] || 0), 19, true) + 6, y + 15, titulo, { t: 9, negrita: true });
      p.texto(x + 12 + ancho(String(d.cuentas[g] || 0), 19, true) + 6, y + 25, d.cuentas[g] === 1 ? 'sector' : 'sectores', { t: 8, c: TENUE });
      p.texto(x + 12, y + 38, accion, { t: 7.5, c: TENUE });
    });
    y += 46 + 20;

    /* Columna derecha: el mapa */
    const xm = 352, wm = p.W - MX - xm; let ym = y;
    if (d.mapa) {
      const alto = Math.min(430, wm * d.mapa.h / d.mapa.w), w2 = alto * d.mapa.w / d.mapa.h;
      p.texto(xm, ym, `Mapa a las ${d.horaMapa}`, { t: 10, negrita: true }); ym += 8;
      p.imagen(xm, ym, w2, alto); ym += alto + 11;
      let xl = xm;
      d.leyenda.forEach(([txt, c]) => {
        const wt = ancho(txt, 7.5) + 16; if (xl + wt > xm + wm) { xl = xm; ym += 11; }
        p.rect(xl, ym - 6.5, 7, 7, c); p.texto(xl + 10, ym, txt, { t: 7.5, c: TENUE }); xl += wt;
      });
      ym += 12;
      ym = p.parrafo(xm, ym, 'Cada cuadro es una celda del modelo (3 km). La línea oscura es la de 0 °C. Triángulo: rojo · rombo: ámbar · círculo: verde. El número junto a un sector son sus avisos del campo.', wm, { t: 7.5, c: TENUE });
      ym = p.parrafo(xm, ym + 2, 'Mapa base de referencia (no entra al modelo): relieve SRTM (NASA y USGS); ríos, lagos y vías © colaboradores de OpenStreetMap.', wm, { t: 6.5, c: TENUE });
    }

    /* Columna izquierda: los 3 prioritarios, qué hacer y los avisos del campo */
    const wi = (d.mapa ? xm - 16 : p.W - MX) - MX;
    p.texto(MX, y, 'Los 3 sectores prioritarios', { t: 12, negrita: true }); y += 16;
    if (!d.prioritarios.length) y = p.parrafo(MX, y, 'Ningún sector tiene riesgo de helada esta noche.', wi, { t: 9.5 }) + 4;
    d.prioritarios.forEach((s, i) => {
      p.rect(MX, y - 9, 15, 15, COLOR[s.grupo]); p.texto(MX + 7.5, y + 2, String(i + 1), { t: 9.5, negrita: true, c: [1, 1, 1], alinea: 'c' });
      p.texto(MX + 22, y + 2, `${s.nombre}`, { t: 11, negrita: true });
      p.texto(MX + 22 + ancho(s.nombre, 11, true) + 6, y + 2, `${s.provincia} · ${s.altura} m`, { t: 8.5, c: TENUE }); y += 15;
      y = p.parrafo(MX + 22, y, s.frio, wi - 22, { t: 9 });
      y = p.parrafo(MX + 22, y, s.cuando, wi - 22, { t: 9 });
      if (s.expo) y = p.parrafo(MX + 22, y, s.expo, wi - 22, { t: 9 });
      y = p.parrafo(MX + 22, y, `Enviar: ${s.envio}.`, wi - 22, { t: 9, negrita: true }) + 7;
    });
    y += 6; p.texto(MX, y, 'Qué hacer ahora', { t: 12, negrita: true }); y += 16;
    d.acciones.forEach(a => {
      p.rect(MX, y - 8, 4, 10, COLOR[a.grupo]);
      p.texto(MX + 10, y, a.titulo, { t: 9.5, negrita: true }); y += 12.5;
      y = p.parrafo(MX + 10, y, a.texto, wi - 10, { t: 8.8 });
      if (a.sectores) y = p.parrafo(MX + 10, y, a.sectores, wi - 10, { t: 8.3, c: TENUE });
      y += 6;
    });
    y += 6; p.texto(MX, y, 'Avisos del campo', { t: 12, negrita: true }); y += 15;
    y = p.parrafo(MX, y, d.avisos.resumen, wi, { t: 9 });
    d.avisos.lineas.forEach(l => { y = p.parrafo(MX + 8, y, '• ' + l, wi - 8, { t: 8.5, c: TENUE }); });
    if (y < p.H - 70) p.parrafo(MX, y + 2, 'Los avisos sirven para ordenar la ayuda y ajustar el margen de la alerta; el modelo no se reentrena con ellos.', wi, { t: 7.5, c: TENUE });
    p.texto(MX, p.H - 42, 'La tabla completa, la fuente y las limitaciones están en las páginas siguientes.', { t: 7.5, c: TENUE });
  }

  const COLS_BASE = [['N.º', 20, 'c'], ['Sector', 84, 'i'], ['Provincia', 64, 'i'], ['Altura (m)', 40, 'd'], ['Riesgo', 30, 'd'], ['Fuerte', 30, 'd'], ['Mín. aire', 38, 'd'], ['Sens. crías', 42, 'd'],
                     ['Empieza', 40, 'd'], ['Horas', 26, 'd'], ['Avisos', 30, 'd'], ['Daños', 30, 'd'], ['Kit', 41, 'i']];
  /* Con la exposición del INEI la tabla cambia Provincia y Altura por Distrito, Habitantes y Alpacas. */
  const COLS_EXPO = [['N.º', 18, 'c'], ['Sector', 78, 'i'], ['Distrito', 66, 'i'], ['Hab.', 33, 'd'], ['Alpacas', 34, 'd'], ['Riesgo', 28, 'd'], ['Fuerte', 28, 'd'], ['Mín. aire', 38, 'd'], ['Sens. crías', 44, 'd'],
                     ['Empieza', 37, 'd'], ['Horas', 24, 'd'], ['Avisos', 28, 'd'], ['Daños', 28, 'd'], ['Kit', 31, 'i']];
  const COLS_DIST = [['Distrito', 92, 'i'], ['Provincia', 72, 'i'], ['Prioridad', 56, 'i'], ['Sectores en riesgo esta noche', 211, 'i'], ['Habitantes', 46, 'd'], ['Alpacas', 38, 'd']];
  function tabla(d, nuevaPagina) {
    const alto = 12.4, COLS = d.conExpo ? COLS_EXPO : COLS_BASE; let p = nuevaPagina(), y = 70;
    const encabezado = () => {
      p.texto(MX, y, 'Todos los sectores, por prioridad', { t: 12, negrita: true });
      p.texto(p.W - MX, y, `${d.noche} · ${d.ambito}`, { t: 8, c: TENUE, alinea: 'd' }); y += 12;
      p.rect(MX, y, p.W - 2 * MX, alto + 2, [0.91, 0.93, 0.97]);
      let x = MX; COLS.forEach(([t, w, al]) => { p.texto(al === 'i' ? x + 3 : al === 'd' ? x + w - 3 : x + w / 2, y + 10, t, { t: 7, negrita: true, c: TENUE, alinea: al }); x += w; });
      y += alto + 2;
    };
    encabezado();
    let grupo = null;
    d.filas.forEach(f => {
      if (y + alto * (f.grupo !== grupo ? 2.6 : 1) > p.H - 46) { p = nuevaPagina(); y = 70; encabezado(); grupo = null; }
      if (f.grupo !== grupo) {
        grupo = f.grupo; y += 5; p.rect(MX, y, 4, alto, COLOR[grupo]);
        p.texto(MX + 9, y + 9.5, d.titulos[grupo], { t: 8.5, negrita: true }); y += alto + 1;
      }
      const celdas = d.conExpo ? [f.n, f.nombre, f.distrito, f.pob, f.alp, f.p, f.pf, f.tmin, f.st, f.ini, f.hr, f.avisos, f.dano, f.kit]
                               : [f.n, f.nombre, f.provincia, f.altura, f.p, f.pf, f.tmin, f.st, f.ini, f.hr, f.avisos, f.dano, f.kit];
      let x = MX;
      COLS.forEach(([, w, al], i) => {
        const negrita = i === 1, txt = corta(celdas[i], w - 6, 7.5, negrita);
        p.texto(al === 'i' ? x + 3 : al === 'd' ? x + w - 3 : x + w / 2, y + 9.2, txt, { t: 7.5, negrita, c: i === 1 ? TINTA : [0.20, 0.23, 0.34], alinea: al }); x += w;
      });
      p.linea(MX, y + alto, p.W - MX, y + alto, [0.90, 0.91, 0.94], 0.4); y += alto;
    });
    /* Después de la tabla: cómo leerla, la fuente y las limitaciones. Si no entra en la hoja, pasa a otra. */
    const espacio = alto => { if (y + alto > p.H - 46) { p = nuevaPagina(); y = 76; return true; } return false; };
    /* Exposición por distrito (INEI): la misma noche vista por distrito, con la gente y las alpacas que hay en cada uno. */
    if (d.distritos && d.distritos.length) {
      const altoD = 11.6, cab = () => {
        p.rect(MX, y, p.W - 2 * MX, altoD + 2, [0.91, 0.93, 0.97]);
        let x = MX; COLS_DIST.forEach(([t, w, al]) => { p.texto(al === 'i' ? x + 3 : x + w - 3, y + 9.6, t, { t: 7, negrita: true, c: TENUE, alinea: al }); x += w; });
        y += altoD + 2;
      };
      y += 20; espacio(90);
      p.texto(MX, y, 'Qué hay expuesto en cada distrito', { t: 12, negrita: true });
      p.texto(p.W - MX, y, 'INEI: población censada 2017 y alpacas del censo agropecuario 2012', { t: 8, c: TENUE, alinea: 'd' }); y += 10;
      cab();
      d.distritos.forEach(f => {
        if (espacio(altoD)) cab();
        const celdas = [f.nombre, f.provincia, f.prioridad, f.sectores, f.pob, f.alp]; let x = MX;
        p.rect(MX, y + 1.5, 3, altoD - 3, COLOR[f.grupo]);
        COLS_DIST.forEach(([, w, al], i) => { p.texto(al === 'i' ? x + (i ? 3 : 7) : x + w - 3, y + 8.7, corta(celdas[i], w - (i ? 6 : 10), 7.5, !i), { t: 7.5, negrita: !i, c: i ? [0.20, 0.23, 0.34] : TINTA, alinea: al }); x += w; });
        p.linea(MX, y + altoD, p.W - MX, y + altoD, [0.90, 0.91, 0.94], 0.4); y += altoD;
      });
    }
    y += 14; espacio(60);
    p.texto(MX, y, 'Cómo leer la tabla', { t: 10, negrita: true }); y += 13;
    d.pieTabla.forEach(t => { espacio(28); y = p.parrafo(MX, y, t, p.W - 2 * MX, { t: 8, c: TENUE }) + 2; });
    y += 10; espacio(70);
    p.texto(MX, y, 'Fuente y limitaciones', { t: 10, negrita: true }); y += 13;
    d.notas.forEach(nota => { espacio(34); y = p.parrafo(MX, y, nota, p.W - 2 * MX, { t: 8, c: TENUE }) + 2; });
  }

  /* ------------------------------------------------------------------ constancia de helada (una hoja, para el agricultor) */
  const PIE_CONSTANCIA = 'Documento de apoyo generado por Qasa; no es un certificado oficial';
  const SEMAFORO = { rojo: COLOR[1], ambar: COLOR[3], verde: COLOR[0] };
  /* d: lo que arma qasa.js (ver datosConstancia). Devuelve un Blob con el PDF. */
  function constancia(d) {
    const p = Pagina(), W = p.W - 2 * MX, GRIS = [0.95, 0.96, 0.98], CUERPO = [0.20, 0.23, 0.34]; let y;
    p.rect(0, 0, p.W, 46, TINTA);
    p.texto(MX, 28, 'QASA · Escudo contra heladas', { t: 12, negrita: true, c: [1, 1, 1] });
    p.texto(p.W - MX, 28, 'Constancia para el agricultor', { t: 9.5, c: [0.86, 0.90, 1], alinea: 'd' });
    y = 82; p.texto(MX, y, 'Constancia de helada', { t: 21, negrita: true });
    y += 18; p.texto(MX, y, d.noche, { t: 11.5, c: TENUE });

    /* Ficha: lugar, qué protege y de qué pronóstico sale */
    const ficha = d.ficha.map(([k, v]) => [k, partir(v, W - 104, 9.5)]);
    y += 14; p.rect(MX, y, W, ficha.reduce((a, [, l]) => a + 14 + (l.length - 1) * 12, 10), GRIS); y += 15;
    ficha.forEach(([k, l]) => { p.texto(MX + 10, y, k, { t: 8.5, negrita: true, c: TENUE }); l.forEach((x, i) => p.texto(MX + 92, y + i * 12, x, { t: 9.5 })); y += 14 + (l.length - 1) * 12; });

    /* Lo que predijo el modelo */
    y += 16; p.texto(MX, y, 'Lo que predijo el modelo de Qasa', { t: 13, negrita: true });
    y += 9; p.rect(MX, y, W, 22, SEMAFORO[d.color] || COLOR[0]);
    p.texto(MX + 10, y + 14.5, corta(d.titulo, W - 20, 10.5, true), { t: 10.5, negrita: true, c: d.color === 'ambar' ? TINTA : [1, 1, 1] });
    y += 22 + 8;
    const wc = (W - 2 * 8) / 3;
    d.cifras.forEach(([nombre, valor, detalle], i) => {
      const x = MX + i * (wc + 8);
      p.rect(x, y, wc, 54, GRIS);
      p.texto(x + 10, y + 14, nombre, { t: 8.5, negrita: true, c: TENUE });
      p.texto(x + 10, y + 35, valor, { t: 19, negrita: true });
      p.texto(x + 10, y + 47, corta(detalle, wc - 20, 8), { t: 8, c: TENUE });
    });
    y += 54 + 15;
    d.lineas.forEach(l => { y = p.parrafo(MX, y, l, W, { t: 9.2, c: CUERPO }) + 1.5; });

    /* La noche, hora por hora */
    y += 9; p.texto(MX, y, d.serieTitulo, { t: 9, negrita: true });
    p.texto(p.W - MX, y, 'en azul, las horas con 0 °C o menos', { t: 7.5, c: TENUE, alinea: 'd' }); y += 6;
    const wh = W / d.horas.length;
    d.horas.forEach((h, i) => {
      const x = MX + i * wh, frio = d.serie[i] <= 0;
      p.rect(x + 0.6, y, wh - 1.2, 30, frio ? [0.78, 0.87, 0.98] : GRIS);
      if (i === d.kmin) p.rect(x + 0.6, y + 28, wh - 1.2, 2, TINTA);
      p.texto(x + wh / 2, y + 10, h, { t: 6.5, c: TENUE, alinea: 'c' });
      p.texto(x + wh / 2, y + 22.5, d.serieTxt[i], { t: 8.8, negrita: true, alinea: 'c' });
    });
    y += 30 + 22;

    /* Lo que reportó el agricultor */
    p.texto(MX, y, 'Lo que reportó el agricultor', { t: 13, negrita: true }); y += 16;
    if (!d.reportes.length) y = p.parrafo(MX, y, 'Todavía no hay reportes de esta chacra para esta noche.', W, { t: 9.5, c: CUERPO });
    d.reportes.forEach(r => {
      p.texto(MX, y, r.hora, { t: 9, negrita: true });
      p.texto(MX + 122, y, corta(r.texto, W - 122, 9.5, true), { t: 9.5, negrita: true });
      if (r.nota) { y += 11; p.texto(MX + 122, y, corta(r.nota, W - 122, 8), { t: 8, c: TENUE }); }
      y += 6; p.linea(MX, y, p.W - MX, y, [0.90, 0.91, 0.94], 0.4); y += 12;
    });
    if (d.omitidos) y = p.parrafo(MX, y, d.omitidos, W, { t: 8, c: TENUE });
    y = p.parrafo(MX, y + 2, 'Son declaraciones hechas por el agricultor desde la aplicación; la hora es la del registro en Qasa. No están verificadas en campo.', W, { t: 8, c: TENUE });

    /* Quien la presenta: se llena a mano */
    y += 30; const wf = (W - 2 * 16) / 3;
    [['Nombre y apellidos', 0], ['DNI', 1], ['Firma', 2]].forEach(([t, i]) => {
      const x = MX + i * (wf + 16);
      p.linea(x, y, x + wf, y, TENUE, 0.6); p.texto(x, y + 11, t, { t: 8, c: TENUE });
    });
    y += 34;

    /* Para qué sirve y hasta dónde llega */
    p.texto(MX, y, 'Para qué sirve y qué no es', { t: 10, negrita: true }); y += 13;
    d.notas.forEach(nota => { if (y < p.H - 62) y = p.parrafo(MX, y, nota, W, { t: 8, c: TENUE }) + 2; });

    p.linea(MX, p.H - 46, p.W - MX, p.H - 46);
    p.texto(p.W / 2, p.H - 32, PIE_CONSTANCIA, { t: 9.5, negrita: true, alinea: 'c' });
    p.texto(p.W / 2, p.H - 20, `Qasa · equipo ESTADIPROS · ${d.generado}`, { t: 7.5, c: TENUE, alinea: 'c' });
    return armar([p], null, 'Constancia de helada · Qasa');
  }

  /* ------------------------------------------------------------------ archivo PDF */
  const bytes = s => { const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) & 255; return u; };
  function jpeg(url) { const b = atob(url.split(',')[1]); return bytes(b); }

  function armar(paginas, mapa, titulo = 'Informe de heladas · Qasa') {
    const partes = [], desplazamientos = []; let largo = 0;
    const pon = x => { const u = typeof x === 'string' ? bytes(x) : x; partes.push(u); largo += u.length; };
    const objeto = (n, cuerpo, flujo) => {
      desplazamientos[n] = largo; pon(`${n} 0 obj\n${cuerpo}\n`);
      if (flujo) { pon('stream\n'); pon(flujo); pon('\nendstream\n'); }
      pon('endobj\n');
    };
    pon('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
    const nImg = mapa ? 5 : 0, base = mapa ? 6 : 5, ids = paginas.map((_, i) => base + 2 * i);
    objeto(1, '<< /Type /Catalog /Pages 2 0 R /Lang (es-PE) >>');
    objeto(2, `<< /Type /Pages /Count ${paginas.length} /Kids [${ids.map(i => i + ' 0 R').join(' ')}] >>`);
    objeto(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    objeto(4, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    if (mapa) { const j = jpeg(mapa.url); objeto(5, `<< /Type /XObject /Subtype /Image /Width ${mapa.w} /Height ${mapa.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${j.length} >>`, j); }
    paginas.forEach((p, i) => {
      const c = bytes(p.ops.join('\n'));
      objeto(ids[i], `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n2(p.W)} ${n2(p.H)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >>${nImg ? ' /XObject << /Im1 5 0 R >>' : ''} >> /Contents ${ids[i] + 1} 0 R >>`);
      objeto(ids[i] + 1, `<< /Length ${c.length} >>`, c);
    });
    const total = base + 2 * paginas.length, inicio = largo;
    pon(`xref\n0 ${total}\n0000000000 65535 f \n`);
    for (let n = 1; n < total; n++) pon(String(desplazamientos[n]).padStart(10, '0') + ' 00000 n \n');
    pon(`trailer\n<< /Size ${total} /Root 1 0 R /Info << /Title ${lit(titulo)} /Producer ${lit('Qasa (ESTADIPROS)')} >> >>\nstartxref\n${inicio}\n%%EOF\n`);
    return new Blob(partes, { type: 'application/pdf' });
  }

  /* d: lo que arma qasa.js (ver datosInforme). Devuelve un Blob con el PDF. */
  function crear(d) {
    const paginas = [], nueva = () => { const p = Pagina(); paginas.push(p); return p; };
    resumen(nueva(), d);
    tabla(d, nueva);
    paginas.forEach((p, i) => cabecera(p, d, i + 1, paginas.length));
    return armar(paginas, d.mapa);
  }

  /* Comparte el archivo con el menú del sistema si el equipo lo permite. Devuelve 'compartido', 'cancelado' o 'sin-menu'. */
  async function compartir(blob, nombre, texto) {
    const archivo = new File([blob], nombre, { type: 'application/pdf' });
    if (!navigator.canShare || !navigator.canShare({ files: [archivo] })) return 'sin-menu';
    try { await navigator.share({ files: [archivo], title: 'Informe de heladas · Qasa', text: texto }); return 'compartido'; }
    catch (e) { return e && e.name === 'AbortError' ? 'cancelado' : 'sin-menu'; }
  }
  const puedeCompartir = () => { try { return !!navigator.canShare && navigator.canShare({ files: [new File([new Blob(['%PDF'])], 'qasa.pdf', { type: 'application/pdf' })] }); } catch (e) { return false; } };

  function descargar(blob, nombre) {
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = nombre; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return url;
  }

  return { crear, constancia, compartir, puedeCompartir, descargar };
})();
