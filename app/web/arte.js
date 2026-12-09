/* Qasa · Piezas visuales: íconos, viñeta de la alpaca, gráfico hora por hora, humedad de 72 horas y tira de riesgo.
   Aquí no se calcula nada: todo llega evaluado desde app/servidor.py. Los colores están en tema.css.
   Para cambiar un dibujo basta dejar el PNG con su nombre en app/web/assets/ (ver la viñeta más abajo). */
'use strict';

window.QASA_ARTE = (() => {
  const limita = (x, a, b) => Math.max(a, Math.min(b, x));
  const num = (x, d = 1) => { const t = Math.abs(x).toFixed(d); return (x < 0 && +t !== 0 ? '−' : '') + t; };

  /* ------------------------------------------------------------------ íconos */
  /* Una sola familia, en iconos.svg. Se inserta una vez en la página y cada ícono es un <use>. */
  async function cargarIconos() {
    const r = await fetch('iconos.svg');
    document.body.insertAdjacentHTML('afterbegin', await r.text());
  }
  const ico = (nombre, clase = '') => `<svg class="ico ${clase}" aria-hidden="true" focusable="false"><use href="#i-${nombre}"/></svg>`;

  /* ------------------------------------------------------------------ viñeta de la alerta */
  /* La alpaca guía y su cobertizo (arte de Antigravity, en SVG). Sin luna ni cerros: solo acompaña a la respuesta.
     La alpaca se abriga según el semáforo: pañuelo en verde, chullo en ámbar, chullo y poncho en rojo.
     Si están en app/web/assets/ se usan en su lugar los PNG:
       cobertizo.png · alpaca_tranquila.png (verde) · alpaca_cuidado.png (ámbar) · alpaca_helada.png (rojo) */
  const ALPACA = { verde: 'alpaca_tranquila.png', ambar: 'alpaca_cuidado.png', rojo: 'alpaca_helada.png' };

  function alpacaGuia(color, contenta) {
    const chullo = color !== 'verde', poncho = color === 'rojo', feliz = color === 'verde' || contenta;
    return `<ellipse cx="0" cy="84" rx="28" ry="6" fill="rgba(0,0,0,.28)"/>
      <rect x="-16" y="54" width="7" height="28" rx="3.5" fill="var(--alpaca-sombra)"/><rect x="8" y="54" width="7" height="28" rx="3.5" fill="var(--alpaca-sombra)"/>
      <rect x="-17" y="77" width="8" height="6" rx="2" fill="#3a2f2a"/><rect x="7" y="77" width="8" height="6" rx="2" fill="#3a2f2a"/>
      <ellipse cx="0" cy="40" rx="26" ry="24" fill="var(--alpaca-lana)"/>
      <circle cx="-18" cy="36" r="10" fill="var(--alpaca-lana)"/><circle cx="18" cy="36" r="10" fill="var(--alpaca-lana)"/>
      <circle cx="-10" cy="52" r="11" fill="var(--alpaca-sombra)"/><circle cx="10" cy="52" r="11" fill="var(--alpaca-sombra)"/>
      <circle cx="0" cy="44" r="14" fill="var(--alpaca-lana)"/>
      ${poncho ? `<path d="M-27,28 Q0,20 27,28 L33,56 Q0,66 -33,56 Z" fill="var(--alpaca-poncho-a)"/>
        <path d="M-28,39 Q0,47 28,39" fill="none" stroke="var(--alpaca-poncho-b)" stroke-width="4"/>
        <path d="M-30,47 Q0,55 30,47" fill="none" stroke="var(--alpaca-poncho-c)" stroke-width="3.5"/>
        <path d="M-12,24 L0,35 L12,24" fill="none" stroke="#f7efe2" stroke-width="2.2"/>` : ''}
      <rect x="-11" y="0" width="22" height="32" rx="11" fill="var(--alpaca-lana)"/>
      ${color === 'verde' ? '<path d="M-11,22 Q0,28 11,22 L4,32 L-4,32 Z" fill="var(--alpaca-poncho-c)"/>' : ''}
      <ellipse cx="-11" cy="-18" rx="4.5" ry="11" transform="rotate(-14 -11 -18)" fill="var(--alpaca-lana)"/><ellipse cx="11" cy="-18" rx="4.5" ry="11" transform="rotate(14 11 -18)" fill="var(--alpaca-lana)"/>
      <ellipse cx="-11" cy="-17" rx="2.2" ry="6" transform="rotate(-14 -11 -17)" fill="#e7b8b0"/><ellipse cx="11" cy="-17" rx="2.2" ry="6" transform="rotate(14 11 -17)" fill="#e7b8b0"/>
      <ellipse cx="0" cy="-4" rx="18" ry="16" fill="var(--alpaca-lana)"/><ellipse cx="0" cy="1" rx="11.5" ry="9.5" fill="var(--alpaca-cara)"/>
      ${feliz
        ? '<path d="M-9,-6 Q-7,-9 -5,-6M5,-6 Q7,-9 9,-6" fill="none" stroke="#221c18" stroke-width="2.2" stroke-linecap="round"/>'
        : '<circle cx="-7" cy="-6" r="2.4" fill="#221c18"/><circle cx="7" cy="-6" r="2.4" fill="#221c18"/><circle cx="-6.3" cy="-6.8" r=".8" fill="#fff"/><circle cx="7.7" cy="-6.8" r=".8" fill="#fff"/>'}
      ${color === 'rojo' && !contenta ? '<path d="M-11,-10 L-4,-8 M11,-10 L4,-8" stroke="#4a392d" stroke-width="1.8" stroke-linecap="round"/>' : ''}
      <ellipse cx="0" cy="-1" rx="2.4" ry="1.6" fill="#523d32"/>
      <path d="${feliz ? 'M-4,3 Q0,7 4,3' : 'M-3,4 Q0,2 3,4'}" fill="none" stroke="#523d32" stroke-width="1.8" stroke-linecap="round"/>
      <circle cx="-11" cy="-1" r="2.6" fill="#f09a9a" opacity=".45"/><circle cx="11" cy="-1" r="2.6" fill="#f09a9a" opacity=".45"/>
      ${chullo ? `<path d="M-17,-10 Q0,-30 17,-10 Z" fill="var(--alpaca-chullo-a)"/><path d="M-18,-10 L18,-10 L18,-5 L-18,-5 Z" fill="var(--alpaca-chullo-b)"/>
        <path d="M-18,-5 L-22,9 L-14,11 L-12,-5 Z" fill="var(--alpaca-chullo-a)"/><path d="M18,-5 L22,9 L14,11 L12,-5 Z" fill="var(--alpaca-chullo-a)"/>
        <circle cx="-18" cy="12" r="2.5" fill="var(--alpaca-chullo-b)"/><circle cx="18" cy="12" r="2.5" fill="var(--alpaca-chullo-b)"/><circle cx="0" cy="-24" r="4.5" fill="var(--alpaca-chullo-b)"/>` : ''}`;
  }

  const CRIA = `<ellipse cx="0" cy="14" rx="11" ry="3" fill="rgba(0,0,0,.22)"/>
    <rect x="-6" y="4" width="3.2" height="10" rx="1.5" fill="var(--alpaca-sombra)"/><rect x="3" y="4" width="3.2" height="10" rx="1.5" fill="var(--alpaca-sombra)"/>
    <ellipse cx="0" cy="0" rx="11" ry="8" fill="var(--alpaca-lana)"/><rect x="4" y="-12" width="7" height="12" rx="3.5" fill="var(--alpaca-lana)"/>
    <circle cx="8" cy="-14" r="6" fill="var(--alpaca-lana)"/><ellipse cx="6" cy="-20" rx="1.8" ry="4" fill="var(--alpaca-lana)"/><ellipse cx="10" cy="-20" rx="1.8" ry="4" fill="var(--alpaca-lana)"/>
    <circle cx="9.5" cy="-14.5" r="1.1" fill="#221c18"/>`;
  const PLANTA = {
    papa: `<ellipse cx="-8" cy="-4" rx="9" ry="5" transform="rotate(-24 -8 -4)" fill="var(--hoja-oscura)"/><ellipse cx="8" cy="-4" rx="9" ry="5" transform="rotate(24 8 -4)" fill="var(--hoja-oscura)"/>
      <ellipse cx="-5" cy="-10" rx="8" ry="5" transform="rotate(-15 -5 -10)" fill="var(--hoja)"/><ellipse cx="6" cy="-10" rx="8" ry="5" transform="rotate(15 6 -10)" fill="var(--hoja)"/>
      <circle cx="0" cy="-13" r="4.5" fill="var(--hoja)"/><circle cx="1" cy="-16" r="2.3" fill="var(--flor-papa)"/><circle cx="1" cy="-16" r=".8" fill="#ffe169"/>`,
    maiz: `<path d="M0,2 L0,-26" stroke="var(--hoja-oscura)" stroke-width="3.2" stroke-linecap="round"/><path d="M0,-8 Q-14,-15 -16,-6 Q-7,-5 0,-8" fill="var(--hoja)"/>
      <path d="M0,-14 Q14,-21 16,-11 Q7,-10 0,-14" fill="var(--hoja)"/><path d="M0,-20 Q-11,-27 -13,-19 Q-5,-18 0,-20" fill="var(--hoja-oscura)"/>
      <ellipse cx="4.5" cy="-15" rx="2.6" ry="5.5" transform="rotate(18 4.5 -15)" fill="var(--choclo)"/>`,
  };
  /* Unas pocas estrellas: también por encima del dibujo, para cuando la tarjeta es alta y sobra cielo. */
  const ESTRELLAS = [[14, -70, 1.2], [82, -46, 1], [48, -16, 1.1], [97, -98, 1.3], [30, -124, 1], [68, 10, .9], [9, 26, 1.1], [101, -6, .9], [60, -150, 1.1]]
    .map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" opacity=".7"/>`).join('');
  const ESCARCHA = '<path d="M-5,0H5M0,-5V5M-3.5,-3.5 3.5,3.5M3.5,-3.5 -3.5,3.5" fill="none" stroke="#e6f7ff" stroke-width="1.5" stroke-linecap="round"/>';

  const GOTA = '<path d="M0,-6 C3,-1.5 4.4,1 4.4,3.2 A4.4,4.4 0 0 1 -4.4,3.2 C-4.4,1 -3,-1.5 0,-6 Z" fill="#9fd8ff"/>';

  /* tipo: 'cultivo' | 'ganado' · color: el semáforo · cubierto: ya se puso la manta o se guardó a las crías · listo: todo el plan está hecho
     rancha: el riesgo es la rancha de la papa, no la helada: en vez de escarcha hay gotas y, en rojo, manchas en las hojas */
  function vineta({ perfil, tipo, color, assets = [], cubierto = false, listo = false, rancha = false }) {
    const hay = n => assets.includes(n), helando = !rancha && color === 'rojo' && !cubierto, luz = cubierto && tipo === 'ganado';
    const cobertizo = hay('cobertizo.png')
      ? '<image href="assets/cobertizo.png" x="-8" y="88" width="88" height="82" preserveAspectRatio="xMidYMax meet"/>'
      : `<rect x="2" y="120" width="66" height="48" rx="4" fill="var(--cobertizo-pared)"/><polygon points="-7,123 35,94 77,123" fill="var(--cobertizo-techo)" stroke="#7f5b28" stroke-width="1.5"/>
         <rect x="20" y="132" width="29" height="36" rx="4" fill="#2c1d13"/><ellipse cx="34.5" cy="152" rx="13" ry="14" fill="var(--cobertizo-luz)" opacity="${luz ? '.7' : '.16'}"/>`;
    const alpaca = hay(ALPACA[color])
      ? `<image href="assets/${ALPACA[color]}" x="42" y="60" width="66" height="116" preserveAspectRatio="xMidYMax meet"/>`
      : `<g transform="translate(77 95) scale(.95)">${alpacaGuia(color, listo)}</g>`;
    let frente;
    if (tipo === 'ganado') frente = `<g transform="translate(${cubierto ? '31 153) scale(.95' : '26 181) scale(1.2'})">${CRIA}</g>`;
    else {
      const planta = PLANTA[perfil] || PLANTA.papa;
      frente = [[11, 190], [31, 194], [51, 190]].map(([x, y]) => `<g transform="translate(${x} ${y}) scale(.7)">${planta}</g>`).join('')
        + (cubierto ? `<path d="M1,181 Q32,171 63,181 L66,196 Q32,201 -2,196 Z" fill="var(--tejido-1)" stroke="#7b1e2c" stroke-width="1.2"/>
            <path d="M1,185 Q32,176 64,185" fill="none" stroke="var(--tejido-2)" stroke-width="3"/><path d="M0,191 Q32,183 65,191" fill="none" stroke="var(--tejido-3)" stroke-width="2.4"/>` : '');
    }
    let escarcha = helando ? [[20, 44, 1], [56, 20, .7], [93, 40, .85]].concat(tipo === 'ganado' ? [] : [[20, 171, .6], [43, 175, .55]])
      .map(([x, y, s]) => `<g transform="translate(${x} ${y}) scale(${s})">${ESCARCHA}</g>`).join('') : '';
    if (rancha && color !== 'verde') {
      escarcha = [[18, 40, 1], [52, 18, .8], [92, 44, .9], [30, 82, .75]].concat(color === 'rojo' ? [[60, 60, .7], [8, 112, .7]] : [])
        .map(([x, y, s]) => `<g transform="translate(${x} ${y}) scale(${s})">${GOTA}</g>`).join('')
        + (color === 'rojo' && !listo ? [[7, 185], [14, 181], [28, 189], [35, 185], [48, 185], [55, 181]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.7" fill="#5b3a1f"/>`).join('') : '');
    }
    return `<div class="vineta ${color}${helando ? ' helando' : ''}" aria-hidden="true">
      <svg viewBox="0 0 110 200" preserveAspectRatio="xMidYMax meet" focusable="false">
        ${ESTRELLAS}<path d="M-120,170 Q55,155 230,170 V200 H-120 Z" fill="var(--vin-suelo)"/>
        ${cobertizo}${alpaca}${frente}${escarcha}
      </svg>
    </div>`;
  }

  /* ------------------------------------------------------------------ gráfico de la noche */
  const GW = 360, GH = 168, GI = 34, GD = 10, GA = 26, GB = 26;   // ancho, alto y márgenes: izquierdo, derecho, arriba, abajo
  const anchoCol = n => (GW - GI - GD) / n;

  /* e: evaluación del servidor · horas: etiquetas de la noche · k: hora elegida · fuente: 'qasa' | 'gfs'
     conGlobal: dibuja también la línea del pronóstico global (solo tiene sentido cuando la serie es temperatura). */
  function grafico({ e, horas, k, fuente = 'qasa', conGlobal = true, unidad = '°C' }) {
    const n = horas.length, propia = e.serie, global = e.serie_gfs, principal = fuente === 'gfs' ? global : propia;
    const letras = (fuente === 'gfs' ? e.cg : e.cs) || '', todo = conGlobal ? propia.concat(global) : principal.slice();
    let lo = Math.min(...todo, e.umbral) - 1, hi = Math.max(...todo, e.umbral) + 1;
    if (hi - lo < 6) { const m = (hi + lo) / 2; lo = m - 3; hi = m + 3; }
    const w = anchoCol(n), x = i => GI + w * (i + 0.5), y = v => GA + (GH - GA - GB) * (1 - (v - lo) / (hi - lo));
    const linea = s => s.map((v, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1)).join(' ');
    const paso = hi - lo > 14 ? 5 : 2, marcas = [];
    for (let v = Math.ceil(lo / paso) * paso; v <= hi; v += paso) marcas.push(v);
    const cols = letras.split('').map((c, i) =>
      `<rect class="g-col ${c}" x="${(GI + w * i).toFixed(1)}" y="${GA}" width="${w.toFixed(1)}" height="${GH - GA - GB}"/>` +
      `<rect class="g-franja ${c}" x="${(GI + w * i + 1).toFixed(1)}" y="${GH - GB - (c === 'r' ? 9 : c === 'a' ? 6 : 3)}" width="${(w - 2).toFixed(1)}" height="${c === 'r' ? 9 : c === 'a' ? 6 : 3}" rx="1.5"/>`).join('');
    const ejeY = marcas.map(v => `<line class="g-guia" x1="${GI}" x2="${GW - GD}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/><text class="g-eje" x="${GI - 6}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end">${num(v, 0)}°</text>`).join('');
    const ejeX = horas.map((h, i) => i % 3 ? '' : `<text class="g-eje" x="${x(i).toFixed(1)}" y="${GH - 7}" text-anchor="middle">${h.replace(/\s([ap])\.\sm\./, ' $1')}</text>`).join('');
    const yu = y(e.umbral), kk = limita(Math.round(k), 0, n - 1), xs = x(kk), ys = y(principal[kk]);
    const etiquetaIzq = xs > GW - 70;
    /* El rótulo del umbral busca un sitio donde no pise la curva: izquierda o derecha, encima o debajo de la línea. */
    const libre = (izq, arriba) => {
      const a = arriba ? yu - 17 : yu + 3, b = arriba ? yu - 2 : yu + 17;
      if (a < GA - 2 || b > GH - GB - 10) return false;
      return [0, 1, 2, 3, 4].map(i => (izq ? i : n - 1 - i)).every(i => [propia[i], conGlobal ? global[i] : propia[i]].every(v => y(v) < a - 3 || y(v) > b + 3));
    };
    const [rIzq, rArriba] = [[true, true], [true, false], [false, true], [false, false]].find(([i, a]) => libre(i, a)) || [true, true];
    return `<svg class="grafico" viewBox="0 0 ${GW} ${GH}" role="img" aria-label="Temperatura de la noche hora por hora. Hora elegida: ${horas[kk]}, ${num(principal[kk])} ${unidad}.">
      ${cols}${ejeY}
      <line class="g-umbral" x1="${GI}" x2="${GW - GD}" y1="${yu.toFixed(1)}" y2="${yu.toFixed(1)}"/>
      <text class="g-umbral-txt" x="${rIzq ? GI + 4 : GW - GD - 4}" y="${(yu + (rArriba ? -5 : 14)).toFixed(1)}" text-anchor="${rIzq ? 'start' : 'end'}">avisamos desde ${num(e.umbral, e.umbral % 1 ? 1 : 0)} ${unidad}</text>
      ${conGlobal ? `<path class="g-linea secundaria" d="${linea(fuente === 'gfs' ? propia : global)}"/>` : ''}
      <path class="g-linea principal" d="${linea(principal)}"/>
      ${principal.map((v, i) => `<circle class="g-punto" cx="${x(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="2.6"/>`).join('')}
      <line class="g-ahora" x1="${xs.toFixed(1)}" x2="${xs.toFixed(1)}" y1="${GA - 4}" y2="${GH - GB}"/>
      <circle class="g-ahora-punto" cx="${xs.toFixed(1)}" cy="${ys.toFixed(1)}" r="6"/>
      <svg class="g-luna" x="${(xs - 9).toFixed(1)}" y="2" width="18" height="18" viewBox="0 0 24 24"><use href="#i-luna"/></svg>
      <text class="g-valor" x="${(xs + (etiquetaIzq ? -14 : 14)).toFixed(1)}" y="16" text-anchor="${etiquetaIzq ? 'end' : 'start'}">${num(principal[kk])} ${unidad}</text>
      ${ejeX}
    </svg>`;
  }

  /* La hora que corresponde a un punto de la pantalla sobre el gráfico (para arrastrar o tocar). */
  function horaEnGrafico(svg, clientX, n) {
    const r = svg.getBoundingClientRect(), px = (clientX - r.left) / r.width * GW;
    return limita(Math.floor((px - GI) / anchoCol(n)), 0, n - 1);
  }

  /* ------------------------------------------------------------------ rancha: humedad de las próximas horas */
  /* rh: humedad (%) de cada hora · h0: la primera hora, 'AAAA-MM-DDTHH:MM' en hora de Perú · umbral: desde cuánto es "humedad alta".
     Una barra por hora; las de humedad alta van resaltadas. Las rayas verticales son las medianoches. */
  const DIA_CORTO = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
  function graficoHumedad({ rh, h0, umbral = 90 }) {
    const n = rh.length, W = 360, H = 156, I = 34, D = 8, AR = 12, B = 32, w = (W - I - D) / n;
    const lo = Math.max(0, Math.min(50, Math.floor((Math.min(...rh) - 5) / 10) * 10)), y = v => AR + (H - AR - B) * (1 - (limita(v, lo, 100) - lo) / (100 - lo));
    const [f, hm] = h0.split('T'), [a, m, d] = f.split('-').map(Number), base = Date.UTC(a, m - 1, d, +hm.slice(0, 2));
    const hora = i => new Date(base + i * 3600e3);
    const barras = rh.map((v, i) => `<rect class="h-barra${v >= umbral ? ' alta' : ''}" x="${(I + w * i + .4).toFixed(1)}" y="${y(v).toFixed(1)}" width="${Math.max(1, w - .8).toFixed(1)}" height="${(H - B - y(v)).toFixed(1)}"/>`).join('');
    const guias = [lo, (lo + umbral) / 2, 100].map(v => Math.round(v / 10) * 10).filter((v, i, l) => l.indexOf(v) === i && Math.abs(v - umbral) > 6)
      .map(v => `<line class="g-guia" x1="${I}" x2="${W - D}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/><text class="g-eje" x="${I - 6}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end">${v}</text>`).join('');
    let dias = '';
    for (let i = 0; i < n; i++) {
      const t = hora(i), h = t.getUTCHours(), x = I + w * i;
      if (h === 0 && i > 0) dias += `<line class="h-dia" x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${AR - 4}" y2="${H - B + 4}"/>`;
      if (h === 12 && i >= 6 && i <= n - 6) dias += `<text class="g-eje" x="${x.toFixed(1)}" y="${H - 16}" text-anchor="middle">${DIA_CORTO[t.getUTCDay()]} ${t.getUTCDate()}</text><text class="g-eje h-medio" x="${x.toFixed(1)}" y="${H - 4}" text-anchor="middle">mediodía</text>`;
    }
    const altas = rh.filter(v => v >= umbral).length;
    return `<svg class="grafico humedad" viewBox="0 0 ${W} ${H}" role="img" aria-label="Humedad del aire hora por hora en las próximas ${n} horas. ${altas} horas con ${umbral} % o más.">
      ${guias}${barras}${dias}
      <line class="g-umbral" x1="${I}" x2="${W - D}" y1="${y(umbral).toFixed(1)}" y2="${y(umbral).toFixed(1)}"/>
      <text class="g-eje h-umbral" x="${I - 6}" y="${(y(umbral) + 4).toFixed(1)}" text-anchor="end">${umbral} %</text>
    </svg>`;
  }

  /* ------------------------------------------------------------------ tira de riesgo */
  /* Una celda por hora. El riesgo se lee por color y también por altura, para quien no distingue los colores. */
  function tira(letras, k = -1) {
    return `<span class="tira" aria-hidden="true">${(letras || '').split('').map((c, i) => `<i class="${c}${i === k ? ' ahora' : ''}"></i>`).join('')}</span>`;
  }

  return { cargarIconos, ico, vineta, grafico, horaEnGrafico, graficoHumedad, tira };
})();
