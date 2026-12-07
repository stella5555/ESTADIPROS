/* Qasa · Piezas visuales: íconos, escena de la noche, gráfico hora por hora y tira de riesgo.
   Aquí no se calcula nada: todo llega evaluado desde app/servidor.py. Los colores están en tema.css.
   Para cambiar un dibujo basta dejar el PNG con su nombre en app/web/assets/ (ver ASSETS más abajo). */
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

  /* ------------------------------------------------------------------ escena de la noche */
  /* Capas, de atrás hacia adelante. Cada una usa su PNG si existe en app/web/assets/; si no, se dibuja con código.
       fondo_noche.png                                   cielo y cerros (sin luna: la luna la mueve el código)
       <perfil>_sana.png · _escarcha.png · _cubierta.png  la planta (papa, maiz) según la hora y el plan
       cria_afuera.png · cobertizo.png                    la cría y su cobertizo
       alpaca_tranquila.png · alpaca_cuidado.png · alpaca_helada.png   la alpaca guía según el semáforo
       alpaca_alerta.png                                  la alpaca de reserva si falta alguna de las tres */
  const ALPACA = { verde: 'alpaca_tranquila.png', ambar: 'alpaca_cuidado.png', rojo: 'alpaca_helada.png' };

  function escena({ perfil, tipo, color, assets = [], cubierto = false }) {
    const hay = n => assets.includes(n), img = (n, clase) => `<img class="${clase}" src="assets/${n}" alt="" draggable="false">`;
    const alpaca = hay(ALPACA[color]) ? ALPACA[color] : hay('alpaca_alerta.png') ? 'alpaca_alerta.png' : '';
    let objeto = '';
    if (tipo === 'ganado') {
      objeto = (hay('cobertizo.png') ? img('cobertizo.png', 'esc-objeto esc-cobertizo') : '')
             + (hay('cria_afuera.png') ? img('cria_afuera.png', 'esc-objeto esc-cria') : '');
    } else {
      const capas = [[`${perfil}_sana.png`, 'esc-sana'], [`${perfil}_escarcha.png`, 'esc-con-escarcha'], [`${perfil}_cubierta.png`, 'esc-cubierta']];
      objeto = capas.filter(([n]) => hay(n)).map(([n, c]) => img(n, 'esc-objeto ' + c)).join('');
    }
    if (!objeto) {                              // sin PNG todavía: se dibuja con la misma familia de íconos
      const dib = (id, clase) => `<svg class="esc-dibujo ${clase}" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-${id}"/></svg>`;
      objeto = tipo === 'ganado' ? dib('cobertizo', 'd-cobertizo') + dib('cria', 'd-cria')
        : [0, 1, 2].map(i => dib(perfil === 'maiz' ? 'maiz' : 'brote', 'd-planta p' + i)).join('') + '<div class="esc-manta"></div>';
    }
    const estrellas = Array.from({ length: 26 }, (_, k) => {
      const x = (k * 97 + 31) % 400, y = (k * 53 + 11) % 70, r = 0.6 + ((k * 7) % 5) * 0.18;
      return `<circle cx="${x}" cy="${y}" r="${r.toFixed(2)}"/>`;
    }).join('');
    const fondo = hay('fondo_noche.png')
      ? img('fondo_noche.png', 'esc-fondo')
      : `<svg class="esc-cerros" viewBox="0 0 400 140" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
           <g class="esc-estrellas">${estrellas}</g>
           <path class="cerro-lejos" d="M0 104 46 70l30 22 44-48 40 44 34-30 46 40 40-56 44 52 34-26 42 32V140H0z"/>
           <path class="nieve" d="M120 44l-15 16 9-3 6 8 6-9 9 5zM280 46l-14 19 9-4 6 9 5-10 9 5z"/>
           <path class="cerro-cerca" d="M0 122 60 96l52 20 62-30 70 28 58-22 98 30v18H0z"/>
         </svg>`;
    return `<div class="escena ${cubierto ? 'cubierto' : ''}" id="escena" data-color="${color}">
      <div class="esc-cielo"></div>${fondo}
      <button type="button" class="esc-luna" id="luna" role="slider" aria-label="Luna: arrástrala o usa las flechas para recorrer la noche" aria-valuemin="0" aria-valuemax="13" aria-valuenow="0">
        <svg viewBox="0 0 40 40" aria-hidden="true"><circle class="luna-halo" cx="20" cy="20" r="19"/><circle class="luna-disco" cx="20" cy="20" r="12"/><circle class="luna-crater" cx="16" cy="17" r="2.8"/><circle class="luna-crater" cx="24.500" cy="23" r="1.900"/><circle class="luna-crater" cx="22" cy="14" r="1.300"/></svg>
      </button>
      <div class="esc-suelo"></div><div class="esc-escarcha"></div>
      ${objeto}${alpaca ? img(alpaca, 'esc-alpaca') : ''}
      <div class="esc-chip" id="escChip"></div>
    </div>`;
  }

  /* Recorrido de la luna dentro de la escena, en % del ancho: sale por la izquierda y se detiene antes de la alpaca. */
  const LUNA_X0 = 9, LUNA_ANCHO = 58;
  const fraccionEnEscena = x => limita((x * 100 - LUNA_X0) / LUNA_ANCHO, 0, 1);

  /* Mueve la luna, tiñe el cielo y pone la escarcha según la hora (h puede tener decimales mientras se arrastra). */
  function actualizarEscena({ h, total, helando, texto }) {
    const el = document.getElementById('escena'); if (!el) return;
    const H = Math.max(1, total - 1), f = limita(h / H, 0, 1), luna = document.getElementById('luna'), chip = document.getElementById('escChip');
    const osc = limita(Math.min(h / 1.4, (H - h) / 1.5), 0, 1), amanece = h > H / 2;
    const mez = (a, b) => 'rgb(' + a.map((v, i) => Math.round(v + (b[i] - v) * osc)).join(',') + ')';
    el.style.setProperty('--cielo-arriba', mez(amanece ? [44, 56, 118] : [52, 36, 98], [9, 14, 40]));
    el.style.setProperty('--cielo-abajo', mez(amanece ? [226, 150, 128] : [214, 110, 92], [26, 40, 92]));
    el.style.setProperty('--estrellas', (0.15 + 0.85 * osc).toFixed(2));
    el.classList.toggle('helando', !!helando);
    const x = LUNA_X0 + LUNA_ANCHO * f, y = 50 - 150 * f * (1 - f);
    if (luna) {
      luna.style.left = x.toFixed(2) + '%'; luna.style.top = y.toFixed(2) + '%';
      luna.setAttribute('aria-valuenow', Math.round(h)); luna.setAttribute('aria-valuetext', texto || '');
    }
    if (chip) {                                 // la etiqueta acompaña a la luna, por debajo, sin salirse ni tapar a la alpaca
      chip.textContent = texto || '';
      const W = el.clientWidth, a = chip.offsetWidth;
      chip.style.left = limita(x / 100 * W - a / 2, 6, Math.max(6, W * 0.76 - a)).toFixed(1) + 'px';
      chip.style.top = `calc(${y.toFixed(2)}% + 24px)`;
    }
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

  /* ------------------------------------------------------------------ tira de riesgo */
  /* Una celda por hora. El riesgo se lee por color y también por altura, para quien no distingue los colores. */
  function tira(letras, k = -1) {
    return `<span class="tira" aria-hidden="true">${(letras || '').split('').map((c, i) => `<i class="${c}${i === k ? ' ahora' : ''}"></i>`).join('')}</span>`;
  }

  return { cargarIconos, ico, escena, actualizarEscena, fraccionEnEscena, grafico, horaEnGrafico, tira };
})();
