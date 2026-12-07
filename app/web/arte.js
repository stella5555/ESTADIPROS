/* Qasa · Dibujos SVG de la Chacra Viva y la Alpaca Guía.
   Los colores usan variables de tema.css para poder cambiar el estilo visual sin tocar la lógica. */
'use strict';

window.QASA_ARTE = (() => {
  const ESTRELLAS_SVG = [
    [34, 24, 1.2], [72, 16, 0.9], [116, 36, 1.4], [154, 18, 1.0], [198, 28, 1.3],
    [244, 15, 0.9], [286, 34, 1.2], [332, 20, 1.4], [374, 30, 1.0], [418, 18, 1.2],
    [54, 48, 0.8], [140, 54, 1.0], [225, 44, 1.1], [310, 50, 0.9], [398, 46, 1.0],
  ].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" class="estrella-svg"/>`).join('');

  function plantasPapa() {
    const pos = [[126, 178], [164, 184], [202, 178], [240, 184], [146, 198], [186, 202], [224, 198]];
    return pos.map(([x, y], i) => `
      <g class="planta" transform="translate(${x},${y})">
        <ellipse cx="-8" cy="-4" rx="9" ry="5" transform="rotate(-24 -8 -4)" fill="var(--escena-hoja-oscura)"/>
        <ellipse cx="8" cy="-4" rx="9" ry="5" transform="rotate(24 8 -4)" fill="var(--escena-hoja-oscura)"/>
        <ellipse cx="-5" cy="-10" rx="8" ry="5" transform="rotate(-15 -5 -10)" fill="var(--escena-hoja)"/>
        <ellipse cx="6" cy="-10" rx="8" ry="5" transform="rotate(15 6 -10)" fill="var(--escena-hoja)"/>
        <circle cx="0" cy="-13" r="4.5" fill="var(--escena-hoja)"/>
        ${i % 2 === 0 ? '<circle cx="1" cy="-16" r="2.3" fill="var(--escena-flor-papa)"/><circle cx="1" cy="-16" r="0.8" fill="#ffe169"/>' : ''}
      </g>`).join('');
  }

  function plantasMaiz() {
    const pos = [[130, 182], [166, 186], [202, 182], [238, 186], [150, 202], [188, 204], [224, 200]];
    return pos.map(([x, y]) => `
      <g class="planta" transform="translate(${x},${y})">
        <path d="M0,2 L0,-26" stroke="var(--escena-hoja-oscura)" stroke-width="3.2" stroke-linecap="round"/>
        <path d="M0,-8 Q-14,-15 -16,-6 Q-7,-5 0,-8" fill="var(--escena-hoja)"/>
        <path d="M0,-14 Q14,-21 16,-11 Q7,-10 0,-14" fill="var(--escena-hoja)"/>
        <path d="M0,-20 Q-11,-27 -13,-19 Q-5,-18 0,-20" fill="var(--escena-hoja-oscura)"/>
        <ellipse cx="4.5" cy="-15" rx="2.6" ry="5.5" transform="rotate(18 4.5 -15)" fill="var(--escena-choclo)"/>
        <path d="M-2,-26 L0,-31 L2,-26" fill="#d4a259"/>
      </g>`).join('');
  }

  function capaEscarcha() {
    const pos = [[126, 168], [164, 174], [202, 168], [240, 174], [146, 188], [186, 192], [224, 188]];
    const cristales = pos.map(([x, y]) => `
      <g transform="translate(${x},${y})">
        <ellipse cx="0" cy="4" rx="14" ry="8" fill="var(--escena-escarcha)" opacity="0.58"/>
        <path d="M-6,-2 L6,-2 M0,-8 L0,4 M-4,-6 L4,2 M4,-6 L-4,2" stroke="#ffffff" stroke-width="1.3" stroke-linecap="round"/>
      </g>`).join('');
    return `
      <g id="capa-escarcha" class="capa-escarcha">
        <ellipse cx="184" cy="188" rx="76" ry="26" fill="var(--escena-escarcha)" opacity="0.22"/>
        ${cristales}
      </g>`;
  }

  function mantaPuesta(esGanado) {
    if (esGanado) {
      /* Cortina abrigadora y cama seca en la entrada del cobertizo */
      return `
        <g id="manta-puesta" class="manta-puesta oculto">
          <path d="M40,145 L72,145 L72,181 L40,181 Z" fill="var(--manta-fondo)" opacity="0.92" rx="3"/>
          <rect x="40" y="152" width="32" height="4" fill="var(--manta-franja-a)"/>
          <rect x="40" y="162" width="32" height="4" fill="var(--manta-franja-b)"/>
          <rect x="40" y="172" width="32" height="3" fill="var(--manta-franja-c)"/>
          <path d="M41,146 Q56,154 71,146" fill="none" stroke="#fff3d6" stroke-width="1.5"/>
        </g>`;
    }
    return `
      <g id="manta-puesta" class="manta-puesta oculto">
        <path d="M112,174 Q184,158 256,174 L264,207 Q184,216 106,207 Z" fill="var(--manta-fondo)" stroke="#7b1e2c" stroke-width="1.4"/>
        <path d="M110,183 Q184,168 258,183" fill="none" stroke="var(--manta-franja-a)" stroke-width="4"/>
        <path d="M108,192 Q184,178 260,192" fill="none" stroke="var(--manta-franja-b)" stroke-width="4"/>
        <path d="M107,200 Q184,188 262,200" fill="none" stroke="var(--manta-franja-c)" stroke-width="2.2" stroke-dasharray="5 4"/>
      </g>`;
  }

  function alpacaGuia(riesgo, protegido) {
    const conChullo = riesgo === 'ambar' || riesgo === 'rojo';
    const conPoncho = riesgo === 'rojo';
    const feliz = riesgo === 'verde' || protegido;
    return `
      <g id="alpaca-guia" class="alpaca-guia ${riesgo} ${protegido ? 'protegida' : ''}" transform="translate(362, 132)">
        <!-- Sombra -->
        <ellipse cx="0" cy="84" rx="28" ry="6" fill="rgba(0,0,0,0.28)"/>
        <!-- Patas -->
        <rect x="-16" y="54" width="7" height="28" rx="3.5" fill="var(--alpaca-sombra)"/>
        <rect x="8" y="54" width="7" height="28" rx="3.5" fill="var(--alpaca-sombra)"/>
        <rect x="-17" y="77" width="8" height="6" rx="2" fill="#3a2f2a"/>
        <rect x="7" y="77" width="8" height="6" rx="2" fill="#3a2f2a"/>
        <!-- Cuerpo esponjoso -->
        <ellipse cx="0" cy="40" rx="26" ry="24" fill="var(--alpaca-lana)"/>
        <circle cx="-18" cy="36" r="10" fill="var(--alpaca-lana)"/>
        <circle cx="18" cy="36" r="10" fill="var(--alpaca-lana)"/>
        <circle cx="-10" cy="52" r="11" fill="var(--alpaca-sombra)"/>
        <circle cx="10" cy="52" r="11" fill="var(--alpaca-sombra)"/>
        <circle cx="0" cy="44" r="14" fill="var(--alpaca-lana)"/>

        ${conPoncho ? `
        <!-- Poncho abrigador cuando hay riesgo rojo -->
        <g id="alpaca-poncho">
          <path d="M-27,28 Q0,20 27,28 L33,56 Q0,66 -33,56 Z" fill="var(--alpaca-poncho-a)"/>
          <path d="M-28,39 Q0,47 28,39" fill="none" stroke="var(--alpaca-poncho-b)" stroke-width="4"/>
          <path d="M-30,47 Q0,55 30,47" fill="none" stroke="var(--alpaca-poncho-c)" stroke-width="3.5"/>
          <path d="M-12,24 L0,35 L12,24" fill="none" stroke="#f7efe2" stroke-width="2.2"/>
        </g>` : ''}

        <!-- Cuello y cabeza -->
        <rect x="-11" y="0" width="22" height="32" rx="11" fill="var(--alpaca-lana)"/>
        ${!conPoncho && riesgo === 'verde' ? `
        <!-- Pañuelo ligero cuando está tranquila -->
        <path d="M-11,22 Q0,28 11,22 L4,32 L-4,32 Z" fill="#2c9c8c"/>` : ''}
        <!-- Orejas -->
        <ellipse cx="-11" cy="-18" rx="4.5" ry="11" transform="rotate(-14 -11 -18)" fill="var(--alpaca-lana)"/>
        <ellipse cx="11" cy="-18" rx="4.5" ry="11" transform="rotate(14 11 -18)" fill="var(--alpaca-lana)"/>
        <ellipse cx="-11" cy="-17" rx="2.2" ry="6" transform="rotate(-14 -11 -17)" fill="#e7b8b0"/>
        <ellipse cx="11" cy="-17" rx="2.2" ry="6" transform="rotate(14 11 -17)" fill="#e7b8b0"/>

        <!-- Cabeza -->
        <ellipse cx="0" cy="-4" rx="18" ry="16" fill="var(--alpaca-lana)"/>
        <ellipse cx="0" cy="1" rx="11.5" ry="9.5" fill="var(--alpaca-cara)"/>
        <!-- Ojos -->
        ${feliz
          ? '<path d="M-9,-6 Q-7,-9 -5,-6" fill="none" stroke="#221c18" stroke-width="2.2" stroke-linecap="round"/><path d="M5,-6 Q7,-9 9,-6" fill="none" stroke="#221c18" stroke-width="2.2" stroke-linecap="round"/>'
          : '<circle cx="-7" cy="-6" r="2.4" fill="#221c18"/><circle cx="7" cy="-6" r="2.4" fill="#221c18"/><circle cx="-6.3" cy="-6.8" r="0.8" fill="#fff"/><circle cx="7.7" cy="-6.8" r="0.8" fill="#fff"/>'}
        ${riesgo === 'rojo' && !protegido
          ? '<path d="M-11,-10 L-4,-8 M11,-10 L4,-8" stroke="#4a392d" stroke-width="1.8" stroke-linecap="round"/>' : ''}
        <!-- Nariz y boca -->
        <ellipse cx="0" cy="-1" rx="2.4" ry="1.6" fill="#523d32"/>
        ${feliz
          ? '<path d="M-4,3 Q0,7 4,3" fill="none" stroke="#523d32" stroke-width="1.8" stroke-linecap="round"/>'
          : '<path d="M-3,4 Q0,2 3,4" fill="none" stroke="#523d32" stroke-width="1.8" stroke-linecap="round"/>'}
        <!-- Mejillas -->
        <circle cx="-11" cy="-1" r="2.6" fill="#f09a9a" opacity="0.45"/>
        <circle cx="11" cy="-1" r="2.6" fill="#f09a9a" opacity="0.45"/>

        ${conChullo ? `
        <!-- Chullo andino con orejeras cuando hay ámbar o rojo -->
        <g id="alpaca-chullo">
          <path d="M-17,-10 Q0,-30 17,-10 Z" fill="var(--alpaca-chullo-a)"/>
          <path d="M-18,-10 L18,-10 L18,-5 L-18,-5 Z" fill="var(--alpaca-chullo-b)"/>
          <path d="M-18,-5 L-22,9 L-14,11 L-12,-5 Z" fill="var(--alpaca-chullo-a)"/>
          <path d="M18,-5 L22,9 L14,11 L12,-5 Z" fill="var(--alpaca-chullo-a)"/>
          <circle cx="-18" cy="12" r="2.5" fill="var(--alpaca-chullo-b)"/>
          <circle cx="18" cy="12" r="2.5" fill="var(--alpaca-chullo-b)"/>
          <circle cx="0" cy="-24" r="4.5" fill="var(--alpaca-chullo-b)"/>
        </g>` : ''}
      </g>`;
  }

  function escenaChacra({ perfil, riesgo, protegido }) {
    const esGanado = perfil === 'crias';
    const cultivos = perfil === 'maiz' ? plantasMaiz() : plantasPapa();
    const zonaLabel = esGanado ? 'Proteger cobertizo' : 'Cubrir la chacra';

    return `
      <svg id="chacra-svg" class="chacra-svg" viewBox="0 0 460 245" role="img" aria-label="Dibujo vivo de tu chacra con la luna, el cultivo, la cría y la alpaca guía">
        <defs>
          <linearGradient id="cielo-escena-grad" x1="0" y1="0" x2="0" y2="1">
            <stop id="cielo-stop-a" offset="0%" stop-color="var(--escena-cielo-arriba)"/>
            <stop id="cielo-stop-b" offset="100%" stop-color="var(--escena-cielo-abajo)"/>
          </linearGradient>
          <radialGradient id="halo-luna" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="rgba(255, 248, 212, 0.72)"/>
            <stop offset="100%" stop-color="rgba(255, 248, 212, 0)"/>
          </radialGradient>
        </defs>

        <!-- Cielo y estrellas -->
        <rect x="0" y="0" width="460" height="175" fill="url(#cielo-escena-grad)"/>
        <g id="estrellas-escena">${ESTRELLAS_SVG}</g>

        <!-- Camino de la luna de 6 p.m. a 6 a.m. -->
        <path id="luna-arco" d="M 46 88 Q 230 14 414 88" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="1.6" stroke-dasharray="4 5"/>
        <text x="46" y="75" text-anchor="middle" fill="rgba(255,255,255,0.62)" font-size="9" font-weight="600">6 p. m.</text>
        <text x="230" y="24" text-anchor="middle" fill="rgba(255,255,255,0.55)" font-size="9">medianoche</text>
        <text x="414" y="75" text-anchor="middle" fill="rgba(255,255,255,0.62)" font-size="9" font-weight="600">6 a. m.</text>

        <!-- Nevados y cerros de la Cordillera Blanca -->
        <path d="M0,145 L58,86 L108,118 L172,72 L238,116 L296,80 L362,115 L418,88 L460,122 L460,175 L0,175 Z" fill="var(--escena-cerro-lejano)"/>
        <path d="M148,91 L172,72 L195,90 L182,88 L172,96 L160,89 Z" fill="#dbe9ff" opacity="0.6"/>
        <path d="M276,96 L296,80 L316,95 L303,94 L296,100 L287,94 Z" fill="#dbe9ff" opacity="0.55"/>
        <path d="M0,152 Q120,126 245,146 T460,138 L460,180 L0,180 Z" fill="var(--escena-cerro-cerca)"/>

        <!-- Ráfagas de viento según la velocidad del modelo -->
        <g id="viento-grupo" opacity="0">
          <path d="M35,108 Q80,101 122,108 T175,105" fill="none" stroke="rgba(195,235,255,0.7)" stroke-width="2" stroke-linecap="round"/>
          <path d="M210,122 Q265,115 315,122 T370,118" fill="none" stroke="rgba(195,235,255,0.65)" stroke-width="1.8" stroke-linecap="round"/>
        </g>

        <!-- Suelo de la chacra -->
        <path d="M0,162 Q230,148 460,164 L460,245 L0,245 Z" fill="var(--escena-pasto)"/>

        <!-- Cobertizo para crías -->
        <g id="cobertizo-grupo" transform="translate(0, 0)">
          <rect x="24" y="134" width="66" height="48" rx="4" fill="var(--cobertizo-pared)"/>
          <polygon points="15,137 57,108 99,137" fill="var(--cobertizo-techo)" stroke="#7f5b28" stroke-width="1.5"/>
          <rect id="cobertizo-puerta" x="42" y="146" width="29" height="36" rx="4" fill="#2c1d13"/>
          <ellipse id="cobertizo-luz" cx="56" cy="166" rx="13" ry="14" fill="var(--cobertizo-luz)" opacity="0.16"/>
        </g>

        <!-- Parcela con surcos (papa o maíz) -->
        <g id="parcela-grupo">
          <path d="M104,174 Q184,160 264,174 L274,214 Q184,225 94,214 Z" fill="var(--escena-tierra)" stroke="#352216" stroke-width="1.5"/>
          <path d="M106,186 Q184,175 262,186" fill="none" stroke="var(--escena-surco)" stroke-width="4" stroke-linecap="round"/>
          <path d="M101,201 Q184,191 267,201" fill="none" stroke="var(--escena-surco)" stroke-width="4" stroke-linecap="round"/>
          ${!esGanado ? cultivos : '<text x="184" y="196" text-anchor="middle" fill="rgba(255,255,255,0.45)" font-size="10.5" font-weight="600">Zona de pastoreo</text>'}
          ${!esGanado ? capaEscarcha() : ''}
        </g>

        <!-- Zona destino al arrastrar la manta -->
        <rect id="zona-drop" x="${esGanado ? 22 : 98}" y="${esGanado ? 124 : 158}" width="${esGanado ? 80 : 172}" height="${esGanado ? 66 : 62}" rx="14"
              fill="rgba(159, 232, 255, 0.16)" stroke="var(--hielo)" stroke-width="2" stroke-dasharray="5 4" class="oculto"/>
        <text id="zona-drop-txt" x="${esGanado ? 62 : 184}" y="${esGanado ? 120 : 152}" text-anchor="middle" fill="#fff" font-size="10.5" font-weight="700" class="oculto">${zonaLabel}</text>

        <!-- Cría de alpaca / ovino (entra al cobertizo cuando hace frío o hay riesgo) -->
        <g id="cria-grupo" class="cria-grupo" transform="translate(86, 174)">
          <ellipse cx="0" cy="14" rx="11" ry="3" fill="rgba(0,0,0,0.22)"/>
          <rect x="-6" y="4" width="3.2" height="10" rx="1.5" fill="#d8cbb8"/>
          <rect x="3" y="4" width="3.2" height="10" rx="1.5" fill="#d8cbb8"/>
          <ellipse cx="0" cy="0" rx="11" ry="8" fill="#fbf6ee"/>
          <rect x="4" y="-12" width="7" height="12" rx="3.5" fill="#fbf6ee"/>
          <circle cx="8" cy="-14" r="6" fill="#fbf6ee"/>
          <ellipse cx="6" cy="-20" rx="1.8" ry="4" fill="#fbf6ee"/>
          <ellipse cx="10" cy="-20" rx="1.8" ry="4" fill="#fbf6ee"/>
          <circle cx="9.5" cy="-14.5" r="1.1" fill="#221c18"/>
        </g>

        <!-- Manta ya puesta sobre la chacra o cobertizo -->
        ${mantaPuesta(esGanado)}

        <!-- Manta doblada lista para arrastrar -->
        <g id="manta-drag" class="manta-drag ${protegido ? 'oculto' : ''}" transform="translate(292, 198)" role="button" tabindex="0" aria-label="Arrastra la manta sobre la chacra para protegerla">
          <ellipse cx="18" cy="18" rx="22" ry="6" fill="rgba(0,0,0,0.25)"/>
          <rect x="0" y="2" width="36" height="16" rx="5" fill="var(--manta-fondo)" stroke="#f7efe2" stroke-width="1.2"/>
          <rect x="0" y="6" width="36" height="3.2" fill="var(--manta-franja-a)"/>
          <rect x="0" y="11.5" width="36" height="2.8" fill="var(--manta-franja-b)"/>
          <text x="18" y="29" text-anchor="middle" fill="#fff" font-size="8.8" font-weight="700">Arrastra manta</text>
        </g>

        <!-- Alpaca guía (cambia ropa según riesgo) -->
        ${alpacaGuia(riesgo, protegido)}

        <!-- Luna arrastrable (al final para quedar encima de todo y ser fácil de agarrar) -->
        <g id="luna-grupo" class="luna-grupo" transform="translate(230, 51)" role="slider" tabindex="0" aria-label="Luna de la noche: arrastra de izquierda a derecha para ver cada hora">
          <circle cx="0" cy="0" r="28" fill="transparent"/>
          <circle cx="0" cy="0" r="24" fill="url(#halo-luna)"/>
          <circle cx="0" cy="0" r="11" fill="#fff7d1" stroke="#ffe58f" stroke-width="1.2"/>
          <circle cx="-3" cy="-2" r="2" fill="rgba(220, 195, 130, 0.45)"/>
          <circle cx="3" cy="3" r="1.5" fill="rgba(220, 195, 130, 0.45)"/>
        </g>

        <!-- Manito del tutorial de primer uso -->
        <g id="tutorial-mano" class="tutorial-mano oculto" transform="translate(230, 51)" pointer-events="none">
          <circle id="tutorial-pulso" cx="0" cy="0" r="12" fill="none" stroke="#9fe8ff" stroke-width="2.2" opacity="0"/>
          <g transform="translate(-6, 0)">
            <path d="M4,2 C4,-1 8,-1 8,2 L8,11 C9,9.5 12,10 12,12.5 L12,13.5 C13,12 16,12.5 16,15 L16,16 C17,15 19.5,15.5 19.5,18 L19.5,24 C19.5,29.5 15.5,33 10.5,33 L7.5,33 C4,33 1.5,30.5 0,27 L-4,20 C-5,18 -3,16 -1,17 L3,20 L3,2 Z"
                  fill="#ffffff" stroke="#0d1330" stroke-width="1.6" stroke-linejoin="round"/>
          </g>
        </g>
      </svg>`;
  }

  return { escenaChacra, alpacaGuia };
})();
