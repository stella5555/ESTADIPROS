// Gráficos del video (motion): problema, costo, solución, prueba, fases, quién paga, lo que sabemos y cierre.
// Cifras: solo las de docs/TABLA_HELADAS.md, la app y el score de Kaggle (SCORE_PUBLICO). Sin audio (va en la banda).
import React from 'react';
import { AbsoluteFill, Img, Sequence, interpolate, spring, staticFile, useCurrentFrame } from 'remotion';
import { Imagen, tiene } from '../comp/assets';
import { Nieve } from '../comp/efectos';
import { Dramatizacion } from '../comp/ui';
import { INTEGRANTES, REPO_URL, SCORE_PUBLICO } from '../datos';

type P = { dur: number };
const F = '"Segoe UI", system-ui, sans-serif';
const AMBAR = '#f0a23a';
const CAFE = '#3a2410';
const NOCHE = 'radial-gradient(120% 100% at 30% 15%, #14325c 0%, #0b1a33 45%, #07131d 100%)';
const DORADO = 'radial-gradient(130% 100% at 50% 0%, #f6e2b5 0%, #e2b672 55%, #c48a3e 100%)';
const C = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

// Spring con rebote (función pura: se puede usar dentro de un map).
const sp = (f: number, retraso = 0, damping = 10) => spring({ frame: f - retraso, fps: 30, config: { damping, mass: 0.8, stiffness: 150 } });
const suave = (x: number) => x * x * (3 - 2 * x);
const sale = (x: number) => 1 - Math.pow(1 - x, 3);

// ---------- piezas comunes ----------
// Cuadrícula apenas visible que deriva (la malla de 3 km).
const Cuadricula: React.FC<{ paso?: number; rgb?: string; op?: number; vel?: number }> = ({ paso = 54, rgb = '255,255,255', op = 0.06, vel = 1 }) => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill
      style={{
        backgroundImage: `linear-gradient(rgba(${rgb},${op}) 1.5px, transparent 1.5px), linear-gradient(90deg, rgba(${rgb},${op}) 1.5px, transparent 1.5px)`,
        backgroundSize: `${paso}px ${paso}px`,
        backgroundPosition: `${f * 0.3 * vel}px ${f * 0.14 * vel}px`,
      }}
    />
  );
};

const FondoNoche: React.FC<{ children?: React.ReactNode }> = ({ children }) => (
  <AbsoluteFill style={{ background: NOCHE, fontFamily: F }}>
    <Cuadricula />
    <Nieve capa={0} cantidad={70} semilla="gn" brillo={0.35} viento={0.5} />
    {children}
    <Nieve capa={2} cantidad={7} semilla="gn2" brillo={0.22} viento={0.7} />
  </AbsoluteFill>
);

const FondoDorado: React.FC<{ children?: React.ReactNode }> = ({ children }) => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: DORADO, fontFamily: F }}>
      <AbsoluteFill style={{ background: `radial-gradient(40% 50% at ${50 + 18 * Math.sin(f / 70)}% ${18 + 6 * Math.cos(f / 55)}%, rgba(255,255,255,.35), transparent)` }} />
      <Cuadricula rgb="90,53,16" op={0.07} />
      <Nieve capa={0} cantidad={50} semilla="gd" brillo={0.4} viento={0.3} />
      {children}
    </AbsoluteFill>
  );
};

const Titulo: React.FC<{ texto: string; color?: string; sombra?: boolean }> = ({ texto, color = '#fff', sombra }) => {
  const f = useCurrentFrame();
  const e = sp(f, 2, 12);
  return (
    <div style={{ position: 'absolute', left: 90, top: 52, transform: `translateY(${(1 - e) * -40}px)`, opacity: Math.min(1, e * 1.4) }}>
      <div style={{ font: `800 68px/1.1 ${F}`, color, textShadow: sombra ? '0 3px 16px rgba(0,0,0,.85)' : undefined, letterSpacing: -0.5 }}>{texto}</div>
      <div style={{ height: 7, width: 150 * e + 22 * Math.sin(f / 18), marginTop: 12, borderRadius: 4, background: AMBAR }} />
    </div>
  );
};

const Plano: React.FC<{ desde: number; hasta: number; children: React.ReactNode }> = ({ desde, hasta, children }) => (
  <Sequence from={desde} durationInFrames={hasta - desde}>{children}</Sequence>
);

// Foto a pantalla completa con empuje constante y un golpe de zoom al entrar.
const Foto: React.FC<{ ruta: string; dur: number; de?: number; a?: number; origen?: string; dx?: number; oscuro?: number; tono?: 'frio' | 'dorado' }> = ({
  ruta, dur, de = 1.06, a = 1.16, origen = '50% 50%', dx = 30, oscuro = 0.25, tono = 'frio',
}) => {
  const f = useCurrentFrame();
  const k = interpolate(f, [0, dur], [de, a]) + interpolate(f, [0, 7], [0.14, 0], { ...C, easing: sale });
  const x = interpolate(f, [0, dur], [dx / 2, -dx / 2]);
  return (
    <AbsoluteFill style={{ overflow: 'hidden', background: '#050b18' }}>
      <AbsoluteFill style={{ transform: `translateX(${x}px) scale(${k})`, transformOrigin: origen }}>
        <Imagen ruta={ruta} tono={tono} />
      </AbsoluteFill>
      <AbsoluteFill style={{ background: `linear-gradient(180deg, rgba(4,10,24,${oscuro + 0.25}) 0%, rgba(4,10,24,${oscuro * 0.4}) 35%, rgba(4,10,24,${oscuro + 0.45}) 100%)` }} />
    </AbsoluteFill>
  );
};

// Rótulo grande sobre una foto.
const RotuloFoto: React.FC<{ texto: string; sub?: string; retraso?: number; y?: number; centro?: boolean }> = ({ texto, sub, retraso = 4, y = 690, centro }) => {
  const f = useCurrentFrame();
  const e = sp(f, retraso, 11);
  return (
    <div style={{ position: 'absolute', left: centro ? 0 : 100, right: centro ? 0 : undefined, top: y, textAlign: centro ? 'center' : 'left', transform: `translateY(${(1 - e) * 50}px) scale(${0.92 + 0.08 * e})`, transformOrigin: centro ? '50% 50%' : '0% 50%', opacity: Math.min(1, e * 1.5), color: '#fff', textShadow: '0 4px 22px rgba(0,0,0,.9), 0 0 4px rgba(0,0,0,.8)' }}>
      <div style={{ font: `800 92px/1.08 ${F}`, letterSpacing: -1 }}>{texto}</div>
      {sub && <div style={{ font: `600 40px/1.3 ${F}`, marginTop: 12, color: '#ffe2a8' }}>{sub}</div>}
    </div>
  );
};

const Pastilla: React.FC<{ children: React.ReactNode; fondo?: string; color?: string; tam?: number; estilo?: React.CSSProperties }> = ({ children, fondo = AMBAR, color = '#fff', tam = 30, estilo }) => (
  <span style={{ display: 'inline-block', padding: `${tam * 0.3}px ${tam * 0.75}px`, borderRadius: 999, background: fondo, color, font: `700 ${tam}px/1.15 ${F}`, ...estilo }}>{children}</span>
);

// =====================================================================================================
// 1 · EL PROBLEMA (20 s): Perú → Cordillera Blanca → 1 cuadro de 27 km con valle, puna y nevado
// =====================================================================================================
// Contorno simplificado del Perú, dibujado a mano con ~45 puntos [longitud, latitud].
const PERU: [number, number][] = [
  [-80.3, -3.4], [-81.0, -4.2], [-81.3, -4.7], [-81.1, -5.1], [-80.9, -5.8], [-81.1, -6.0], [-79.9, -6.9], [-79.0, -8.2], [-78.6, -9.1],
  [-78.2, -10.1], [-77.2, -12.0], [-76.3, -13.6], [-76.4, -13.9], [-75.2, -15.4], [-72.7, -16.6], [-71.3, -17.6], [-70.4, -18.35],
  [-69.5, -17.5], [-69.0, -16.5], [-69.2, -15.4], [-68.9, -14.3], [-68.7, -12.6], [-69.6, -10.95], [-70.6, -11.0], [-70.6, -9.6],
  [-72.2, -10.0], [-73.2, -9.4], [-73.99, -7.4], [-73.1, -6.5], [-72.9, -5.2], [-71.9, -4.5], [-70.0, -4.3], [-70.7, -3.8], [-70.1, -2.7],
  [-71.4, -2.3], [-72.9, -2.4], [-74.3, -1.0], [-75.2, -0.1], [-75.6, -1.5], [-76.7, -2.6], [-78.3, -3.4], [-78.7, -4.6], [-79.0, -5.0],
  [-79.5, -4.5], [-80.1, -4.3], [-80.2, -3.7],
];
const GR = 62; // unidades del SVG por grado
const px = (lon: number) => (lon + 82) * GR;
const py = (lat: number) => (0.3 - lat) * GR;
const PERU_W = 14 * GR, PERU_H = 18.9 * GR;
const PERU_PTS = PERU.map(([lo, la]) => `${px(lo).toFixed(1)},${py(la).toFixed(1)}`).join(' ');
const ANCASH = { x: px(-77.5), y: py(-9.3) };

const MapaPeru: React.FC<{ alto: number; celda?: boolean }> = ({ alto, celda }) => {
  const f = useCurrentFrame();
  const late = 0.5 + 0.5 * Math.sin(f / 5);
  const c = GR * 0.25; // 27 km ≈ 0.25°
  return (
    <svg width={(alto * PERU_W) / PERU_H} height={alto} viewBox={`0 0 ${PERU_W} ${PERU_H}`} style={{ overflow: 'visible' }}>
      <defs>
        <pattern id="malla27" width={c} height={c} patternUnits="userSpaceOnUse">
          <path d={`M ${c} 0 L 0 0 0 ${c}`} fill="none" stroke="rgba(190,220,255,.55)" strokeWidth={0.9} />
        </pattern>
        <clipPath id="recortePeru"><polygon points={PERU_PTS} /></clipPath>
        <linearGradient id="rellenoPeru" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2a5a94" /><stop offset="1" stopColor="#173a68" />
        </linearGradient>
      </defs>
      <polygon points={PERU_PTS} fill="url(#rellenoPeru)" stroke="#cfe3ff" strokeWidth={5} strokeLinejoin="round" style={{ filter: 'drop-shadow(0 18px 40px rgba(0,0,0,.55))' }} />
      <rect width={PERU_W} height={PERU_H} fill="url(#malla27)" clipPath="url(#recortePeru)" />
      {celda && <rect x={Math.floor(ANCASH.x / c) * c} y={Math.floor(ANCASH.y / c) * c} width={c} height={c} fill="rgba(240,162,58,.55)" stroke={AMBAR} strokeWidth={1.6} />}
      <circle cx={ANCASH.x} cy={ANCASH.y} r={celda ? 4 + 5 * late : 14 + 26 * late} fill="none" stroke={AMBAR} strokeWidth={celda ? 1.2 : 4} opacity={1 - late * 0.7} />
      <circle cx={ANCASH.x} cy={ANCASH.y} r={celda ? 2.2 : 11} fill={AMBAR} stroke="#fff" strokeWidth={celda ? 0.6 : 3} />
    </svg>
  );
};

// Plano a y b: el mapa del país y el zoom de golpe a Áncash.
const PlanoPeru: React.FC<{ dur: number }> = ({ dur }) => {
  const f = useCurrentFrame();
  const corte = 90;
  const golpe = sp(f, corte, 13);
  const zoom = 1 + interpolate(f, [0, corte], [0, 0.06]) + golpe * 4.6 + (f > corte ? interpolate(f, [corte, dur], [0, 0.9]) : 0);
  const alto = 900;
  const ancho = (alto * PERU_W) / PERU_H;
  const izq = 1060 - golpe * 420, arriba = 130;
  const txt = sp(f, 8, 12), txt2 = sp(f, corte + 6, 12);
  return (
    <AbsoluteFill>
      <div style={{ position: 'absolute', left: izq, top: arriba - golpe * 30, width: ancho, height: alto, transform: `scale(${zoom}) rotate(${-2 + golpe * 2}deg)`, transformOrigin: `${(ANCASH.x / PERU_W) * 100}% ${(ANCASH.y / PERU_H) * 100}%` }}>
        <MapaPeru alto={alto} celda={f >= corte} />
      </div>
      {f < corte ? (
        <div style={{ position: 'absolute', left: 100, top: 330, color: '#fff', opacity: Math.min(1, txt * 1.4), transform: `translateX(${(1 - txt) * -60}px)` }}>
          <div style={{ font: `800 120px/1 ${F}`, letterSpacing: -2 }}>Perú</div>
          <div style={{ font: `600 44px/1.3 ${F}`, marginTop: 22, color: '#cfe3ff' }}>Pronóstico global (GFS)</div>
          <div style={{ marginTop: 26 }}><Pastilla tam={40}>celdas de 27 km</Pastilla></div>
          <div style={{ font: `600 36px/1.3 ${F}`, marginTop: 44, color: AMBAR, opacity: sp(f, 30, 12) }}>● Áncash</div>
        </div>
      ) : (
        <div style={{ position: 'absolute', left: 1060, top: 380, color: '#fff', opacity: Math.min(1, txt2 * 1.4), transform: `translateX(${(1 - txt2) * 80}px)`, textShadow: '0 3px 18px rgba(0,0,0,.8)' }}>
          <div style={{ font: `800 84px/1.05 ${F}`, letterSpacing: -1 }}>Cordillera<br />Blanca</div>
          <div style={{ font: `600 40px/1.3 ${F}`, marginTop: 18, color: '#cfe3ff' }}>Áncash</div>
          <div style={{ marginTop: 26, transform: `scale(${sp(f, corte + 24, 9)})`, transformOrigin: '0 50%' }}><Pastilla tam={38}>1 celda = 27 km</Pastilla></div>
        </div>
      )}
    </AbsoluteFill>
  );
};

// Malla de 27 km sobre una foto: celdas grandes que derivan, una resaltada.
const Malla27: React.FC<{ resalta?: boolean }> = ({ resalta }) => {
  const f = useCurrentFrame();
  const paso = 640;
  const dx = -f * 0.6, dy = -f * 0.25;
  const e = sp(f, 10, 11);
  const perim = 2 * (paso + paso);
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ backgroundImage: 'linear-gradient(rgba(255,255,255,.5) 3px, transparent 3px), linear-gradient(90deg, rgba(255,255,255,.5) 3px, transparent 3px)', backgroundSize: `${paso}px ${paso}px`, backgroundPosition: `${dx}px ${dy + 200}px` }} />
      {resalta && (
        <svg width={1920} height={1080} style={{ position: 'absolute' }}>
          <rect x={640 + dx} y={200 + dy} width={paso} height={paso} fill="rgba(240,162,58,.16)" stroke={AMBAR} strokeWidth={9} strokeDasharray={perim} strokeDashoffset={perim * (1 - Math.min(1, e))} />
        </svg>
      )}
    </AbsoluteFill>
  );
};

// Plano e y f: el cuadro de 27 km con valle, puna y nevado y una sola cifra.
const ZONAS = [
  { nombre: 'Valle', m: '3,000 m', x: 190, y: 590, color: '#7fd38a' },
  { nombre: 'Puna', m: '4,200 m', x: 430, y: 400, color: '#f3c56b' },
  { nombre: 'Nevado', m: '5,500 m', x: 640, y: 190, color: '#e8f3ff' },
];
const Cuadro27: React.FC<{ dur: number }> = ({ dur }) => {
  const f = useCurrentFrame();
  const L = 820; // lado del cuadro en px
  const corte = 90;
  const entra = sp(f, 0, 12);
  const golpe = sp(f, corte, 13);
  const k = (0.82 + 0.18 * entra) * (1 + golpe * 0.12) + interpolate(f, [0, dur], [0, 0.04]);
  const cifra = sp(f, 34, 8);
  return (
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center' }}>
      <div style={{ position: 'relative', width: L, height: L, marginTop: 110, marginLeft: -golpe * 220, transform: `scale(${k * 0.98}) rotate(${(1 - entra) * -4}deg)` }}>
        {/* cota de 27 km */}
        <div style={{ position: 'absolute', left: 0, right: 0, top: -64, textAlign: 'center', color: '#fff', font: `800 46px ${F}` }}>
          <span style={{ color: AMBAR }}>◄──────────</span>&nbsp; 27 km &nbsp;<span style={{ color: AMBAR }}>──────────►</span>
        </div>
        <svg width={L} height={L} viewBox="0 0 820 820" style={{ position: 'absolute', borderRadius: 26, boxShadow: '0 40px 90px rgba(0,0,0,.6)', background: 'linear-gradient(180deg,#16305a,#2b4f86 60%,#3d6aa0)' }}>
          <defs><clipPath id="cuadro"><rect width="820" height="820" rx="26" /></clipPath></defs>
          <g clipPath="url(#cuadro)">
            {/* cordillera del fondo, con parallax */}
            <path transform={`translate(${-10 + 10 * Math.sin(f / 40)} 0)`} d="M -40 520 L 120 380 L 230 450 L 380 250 L 500 360 L 640 160 L 760 300 L 880 220 L 880 820 L -40 820 Z" fill="#24487c" opacity={0.75} />
            {/* nevado */}
            <path d="M 380 820 L 520 330 L 600 250 L 660 150 L 720 240 L 790 300 L 860 420 L 860 820 Z" fill="#8fa9c9" />
            <path d="M 600 250 L 660 150 L 720 240 L 790 300 L 745 330 L 700 290 L 660 330 L 625 290 L 575 320 Z" fill="#f4f9ff" />
            {/* puna */}
            <path d="M 120 820 L 250 560 L 340 500 L 470 440 L 560 470 L 640 560 L 700 820 Z" fill="#b38a4a" />
            <path d="M 250 560 L 340 500 L 470 440 L 560 470 L 520 500 L 430 480 L 340 530 Z" fill="#d2ab63" />
            {/* valle */}
            <path d="M -20 820 L -20 700 L 90 640 L 220 660 L 330 720 L 430 820 Z" fill="#3f8a52" />
            <path d="M -20 700 L 90 640 L 220 660 L 300 700 L 180 690 L 80 680 Z" fill="#5fb06f" />
            {/* río */}
            <path d="M 60 820 C 110 760 150 740 210 700" stroke="#9fd4ff" strokeWidth={9} fill="none" strokeLinecap="round" strokeDasharray="26 18" strokeDashoffset={-f * 1.2} />
          </g>
          <rect x={4.5} y={4.5} width={811} height={811} rx={22} fill="none" stroke={AMBAR} strokeWidth={9} />
        </svg>
        {/* rótulos de cada franja */}
        {ZONAS.map((z, i) => {
          const e = sp(f, 8 + i * 8, 10);
          const igual = sp(f, corte + 8 + i * 12, 9);
          return (
            <div key={z.nombre} style={{ position: 'absolute', left: z.x - 110, top: z.y + 4 * Math.sin(f / 14 + i), width: 220, textAlign: 'center', transform: `scale(${e})` }}>
              <div style={{ display: 'inline-block', padding: '8px 20px', borderRadius: 16, background: 'rgba(5,12,28,.78)', border: `3px solid ${z.color}`, color: '#fff' }}>
                <div style={{ font: `800 36px/1.1 ${F}` }}>{z.nombre}</div>
                <div style={{ font: `600 28px/1.2 ${F}`, color: z.color }}>{z.m}</div>
              </div>
              {f >= corte && (
                <div style={{ marginTop: 8, transform: `scale(${igual})` }}>
                  <Pastilla tam={26} fondo="#d9483b">misma cifra</Pastilla>
                </div>
              )}
            </div>
          );
        })}
        {/* la única cifra */}
        <div style={{ position: 'absolute', left: L / 2 - 170, top: L / 2 + 150, width: 340, textAlign: 'center', transform: `scale(${cifra * (1 + 0.04 * Math.sin(f / 6))}) rotate(-4deg)` }}>
          <div style={{ display: 'inline-block', padding: '14px 40px', borderRadius: 24, background: AMBAR, color: '#2a1608', font: `900 84px/1 ${F}`, boxShadow: '0 14px 40px rgba(0,0,0,.55), 0 0 0 6px #fff' }}>1 cifra</div>
        </div>
      </div>
      {f >= corte && (
        <div style={{ position: 'absolute', left: 1450, top: 400, width: 440, color: '#fff', opacity: Math.min(1, golpe * 1.4), transform: `translateX(${(1 - golpe) * 90}px)` }}>
          <div style={{ font: `800 54px/1.1 ${F}`, letterSpacing: -1 }}>Valle, puna<br />y nevado:</div>
          <div style={{ font: `800 54px/1.15 ${F}`, color: AMBAR, marginTop: 10 }}>un solo dato</div>
        </div>
      )}
    </AbsoluteFill>
  );
};

export const Problema: React.FC<P> = ({ dur }) => {
  const f = useCurrentFrame();
  const fin = Math.max(541, dur);
  return (
    <AbsoluteFill style={{ background: '#07131d', fontFamily: F }}>
      <Plano desde={0} hasta={180}><FondoNoche><PlanoPeru dur={180} /></FondoNoche></Plano>
      <Plano desde={180} hasta={270}>
        <Foto ruta="fondos/a.jpg" dur={90} origen="35% 35%" oscuro={0.12} />
        <Malla27 />
        <RotuloFoto texto="Cordillera Blanca" sub="Áncash · 3,000 a 6,000 m" />
      </Plano>
      <Plano desde={270} hasta={360}>
        <Foto ruta="fondos/h.jpg" dur={90} origen="60% 45%" de={1.1} a={1.22} oscuro={0.1} tono="dorado" />
        <Malla27 resalta />
        <RotuloFoto texto="Un cuadro de 27 km" sub="todo esto es una sola celda" retraso={10} />
      </Plano>
      <Plano desde={360} hasta={540}><FondoNoche><Cuadro27 dur={180} /></FondoNoche></Plano>
      <Plano desde={540} hasta={fin}>
        <Foto ruta="fondos/c.jpg" dur={fin - 540} origen="55% 65%" de={1.12} a={1.22} oscuro={0.4} />
        <Nieve capa={1} cantidad={70} semilla="pf" brillo={0.7} viento={1.4} />
        <RotuloFoto texto="Las heladas no se ven" centro y={440} retraso={3} />
      </Plano>
      {/* destello blanco en cada corte */}
      {[180, 270, 360, 540].map((c) => (
        <AbsoluteFill key={c} style={{ background: '#fff', opacity: interpolate(f, [c - 2, c, c + 5], [0, 0.55, 0], C), pointerEvents: 'none' }} />
      ))}
      <Titulo texto="Una sola cifra para 27 km" sombra />
    </AbsoluteFill>
  );
};

// =====================================================================================================
// 2 · EL COSTO (20 s): papa, maíz y crías en riesgo · la mamá sin hora · el municipio sin ruta
// =====================================================================================================
const IcoPapa = () => (
  <svg width={210} height={210} viewBox="0 0 200 200">
    <path d="M100 96 C 92 60 70 44 48 44 C 56 70 74 90 100 96 Z" fill="#4f9d58" />
    <path d="M102 96 C 108 56 132 36 158 38 C 150 68 130 90 102 96 Z" fill="#6cbf73" />
    <ellipse cx="100" cy="140" rx="64" ry="46" fill="#c79a5b" stroke="#8a6230" strokeWidth={6} />
    {[[76, 128], [112, 150], [128, 124], [88, 160]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={5} fill="#8a6230" />)}
  </svg>
);
const IcoMaiz = () => (
  <svg width={210} height={210} viewBox="0 0 200 200">
    <ellipse cx="100" cy="92" rx="34" ry="74" fill="#f2c443" stroke="#b78a1c" strokeWidth={6} />
    {[40, 62, 84, 106, 128].map((y) => [84, 100, 116].map((x) => <circle key={`${x}${y}`} cx={x} cy={y} r={6.5} fill="#d99f1f" />))}
    <path d="M100 190 C 58 170 48 120 62 84 C 78 120 92 150 100 190 Z" fill="#4f9d58" />
    <path d="M100 190 C 142 170 152 120 138 84 C 122 120 108 150 100 190 Z" fill="#6cbf73" />
  </svg>
);
const IcoAlpaca = () => (
  <svg width={210} height={210} viewBox="0 0 200 200">
    <rect x="62" y="128" width="13" height="56" rx="6" fill="#d9c7a6" />
    <rect x="88" y="128" width="13" height="56" rx="6" fill="#cdb993" />
    <rect x="122" y="128" width="13" height="56" rx="6" fill="#d9c7a6" />
    <rect x="146" y="128" width="13" height="56" rx="6" fill="#cdb993" />
    <ellipse cx="110" cy="118" rx="58" ry="34" fill="#f1e4cb" stroke="#b79c6e" strokeWidth={5} />
    <rect x="44" y="44" width="30" height="84" rx="15" fill="#f1e4cb" stroke="#b79c6e" strokeWidth={5} />
    <ellipse cx="54" cy="42" rx="24" ry="20" fill="#f1e4cb" stroke="#b79c6e" strokeWidth={5} />
    <path d="M40 26 L 36 6 L 50 22 Z M62 24 L 70 6 L 72 26 Z" fill="#f1e4cb" stroke="#b79c6e" strokeWidth={4} strokeLinejoin="round" />
    <circle cx="46" cy="40" r={4} fill="#3a2410" />
  </svg>
);
const TARJETAS: { nombre: string; ico: React.FC }[] = [
  { nombre: 'Papa', ico: IcoPapa },
  { nombre: 'Maíz', ico: IcoMaiz },
  { nombre: 'Crías de alpaca', ico: IcoAlpaca },
];

const PlanoTarjetas: React.FC<{ dur: number }> = ({ dur }) => {
  const f = useCurrentFrame();
  const corte = 90;
  const golpe = sp(f, corte, 13);
  const k = 1 + golpe * 0.07 + interpolate(f, [0, dur], [0, 0.04]);
  const hielo = interpolate(f, [corte, corte + 60], [0, 1], { ...C, easing: suave });
  return (
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center' }}>
      <div style={{ display: 'flex', gap: 56, marginTop: 110, transform: `scale(${k})` }}>
        {TARJETAS.map((t, i) => {
          const e = sp(f, 8 + i * 9, 8);
          const tiembla = f >= corte ? Math.sin(f * 1.9 + i * 2) * 3 * (1 - hielo * 0.6) : 0;
          const Ico = t.ico;
          return (
            <div key={t.nombre} style={{ position: 'relative', width: 470, height: 600, borderRadius: 36, overflow: 'hidden', background: 'linear-gradient(180deg,#fff7e6,#f0d9aa)', boxShadow: '0 34px 80px rgba(0,0,0,.55)', transform: `translate(${tiembla}px, ${(1 - e) * 320 + 6 * Math.sin(f / 16 + i * 1.7)}px) scale(${0.6 + 0.4 * e}) rotate(${(1 - e) * (i - 1) * 10 + (i - 1) * 1.5}deg)`, opacity: Math.min(1, e * 1.6) }}>
              <div style={{ height: 330, display: 'flex', alignItems: 'center', justifyContent: 'center', transform: `scale(${1 + 0.04 * Math.sin(f / 10 + i)})`, filter: `saturate(${1 - hielo * 0.55})` }}><Ico /></div>
              <div style={{ textAlign: 'center', font: `800 54px/1.1 ${F}`, color: CAFE }}>{t.nombre}</div>
              <div style={{ textAlign: 'center', marginTop: 26, transform: `scale(${sp(f, 34 + i * 9, 8) * (1 + 0.05 * Math.sin(f / 5 + i))})` }}>
                <Pastilla tam={38} fondo="#d9483b">en riesgo</Pastilla>
              </div>
              {/* escarcha que sube */}
              <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: `${hielo * 100}%`, background: 'linear-gradient(0deg, rgba(190,225,255,.7), rgba(225,240,255,.32) 70%, rgba(255,255,255,0))', mixBlendMode: 'screen' }} />
              <div style={{ position: 'absolute', inset: 0, boxShadow: `inset 0 0 ${70 * hielo}px ${22 * hielo}px rgba(215,236,255,.95)`, borderRadius: 36 }} />
            </div>
          );
        })}
      </div>
      {f >= corte && (
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 70, textAlign: 'center', transform: `scale(${golpe})` }}>
          <Pastilla tam={44} fondo="rgba(5,12,28,.82)" estilo={{ border: `3px solid ${AMBAR}` }}>Una noche de helada basta</Pastilla>
        </div>
      )}
    </AbsoluteFill>
  );
};

export const Costo: React.FC<P> = ({ dur }) => {
  const f = useCurrentFrame();
  const fin = Math.max(541, dur);
  return (
    <AbsoluteFill style={{ background: '#07131d', fontFamily: F }}>
      <Plano desde={0} hasta={180}><FondoNoche><PlanoTarjetas dur={180} /></FondoNoche></Plano>
      <Plano desde={180} hasta={270}>
        <Foto ruta="fondos/c.jpg" dur={90} origen="50% 55%" de={1.05} a={1.13} oscuro={0.18} />
        <Nieve capa={1} cantidad={60} semilla="c1" brillo={0.7} viento={1.2} />
        <RotuloFoto texto="¿Hiela esta noche?" y={640} />
        <Dramatizacion />
      </Plano>
      <Plano desde={270} hasta={360}>
        <Foto ruta="fondos/c.jpg" dur={90} origen="58% 78%" de={1.75} a={1.9} dx={16} oscuro={0.2} />
        <Nieve capa={2} cantidad={14} semilla="c2" brillo={0.6} viento={1.5} />
        <RotuloFoto texto="¿A qué hora?" sub="El agricultor no lo sabe" y={170} />
        <Dramatizacion />
      </Plano>
      <Plano desde={360} hasta={450}>
        <Foto ruta="fondos/h.jpg" dur={90} origen="45% 50%" de={1.05} a={1.13} oscuro={0.12} tono="dorado" />
        <RotuloFoto texto="¿A dónde vamos primero?" y={660} />
        <Dramatizacion />
      </Plano>
      <Plano desde={450} hasta={540}>
        <Foto ruta="fondos/h.jpg" dur={90} origen="82% 74%" de={1.7} a={1.86} dx={16} oscuro={0.16} tono="dorado" />
        <RotuloFoto texto="La ayuda llega tarde" sub="El municipio no sabe qué sector atender" y={150} />
        <Dramatizacion />
      </Plano>
      <Plano desde={540} hasta={fin}>
        <FondoNoche>
          <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', flexDirection: 'row', gap: 60 }}>
            {['¿Hiela esta noche?', '¿A qué hora?', '¿A dónde vamos?'].map((q, i) => (
              <QPregunta key={q} texto={q} i={i} />
            ))}
          </AbsoluteFill>
        </FondoNoche>
      </Plano>
      {[180, 270, 360, 450, 540].map((c) => (
        <AbsoluteFill key={c} style={{ background: '#fff', opacity: interpolate(f, [c - 2, c, c + 5], [0, 0.5, 0], C), pointerEvents: 'none' }} />
      ))}
      <Titulo texto="Sin aviso, se pierde todo" sombra />
    </AbsoluteFill>
  );
};
const QPregunta: React.FC<{ texto: string; i: number }> = ({ texto, i }) => {
  const f = useCurrentFrame();
  const e = sp(f, 3 + i * 7, 8);
  return (
    <div style={{ transform: `translateY(${6 * Math.sin(f / 9 + i * 2)}px) scale(${e}) rotate(${(i - 1) * 3}deg)`, padding: '34px 44px', borderRadius: 30, background: 'rgba(255,255,255,.08)', border: `4px solid ${AMBAR}`, color: '#fff', font: `800 58px/1.15 ${F}` }}>{texto}</div>
  );
};

// =====================================================================================================
// 3 · LA SOLUCIÓN (20 s): GFS 27 km → nuestro modelo → mapa de 3 km que se enfoca · contador de 23 s
// =====================================================================================================
const PASOS_SOL = [
  { t: 'Pronóstico global GFS', sub: 'celdas de 27 km', en: 10 },
  { t: 'Nuestro modelo', sub: 'redes + regresiones · entrenado con la data oficial', en: 150 },
  { t: 'Mapa de 3 km', sub: 'temperatura, humedad y viento', en: 300 },
];
const MAPA_W = 420, MAPA_H = Math.round((420 * 1296) / 658);

const PanelMapa: React.FC<{ etiqueta: string; activo?: boolean; children: React.ReactNode; estilo?: React.CSSProperties }> = ({ etiqueta, activo, children, estilo }) => (
  <div style={{ position: 'absolute', width: MAPA_W, ...estilo }}>
    <div style={{ textAlign: 'center', marginBottom: 14 }}>
      <Pastilla tam={30} fondo={activo ? AMBAR : '#4a5563'}>{etiqueta}</Pastilla>
    </div>
    <div style={{ position: 'relative', width: MAPA_W, height: MAPA_H, borderRadius: 22, overflow: 'hidden', background: '#0d1117', boxShadow: `0 30px 80px rgba(0,0,0,.6), 0 0 0 ${activo ? 5 : 2}px ${activo ? AMBAR : 'rgba(255,255,255,.25)'}` }}>{children}</div>
  </div>
);

export const Solucion: React.FC<P> = ({ dur }) => {
  const f = useCurrentFrame();
  // enfoque del panel de la derecha: de 27 km borroso al de 3 km nítido
  const enfoque = interpolate(f, [170, 300], [0, 1], { ...C, easing: suave });
  const desenfoque = (1 - enfoque) * 16;
  const barrido = interpolate(f, [170, 300], [-4, 104], C);
  const panelB = sp(f, 150, 11);
  const golpe = sp(f, 300, 9);
  const n = Math.round(interpolate(f, [345, 430], [0, 23], { ...C, easing: sale }));
  const cont = sp(f, 332, 9);
  const yMapa = 150;
  return (
    <FondoNoche>
      <Titulo texto="IA: de 27 km a 3 km" />
      {/* cadena de pasos */}
      {PASOS_SOL.map((p, i) => {
        const e = sp(f, p.en, 9);
        const actual = f >= p.en && (i === 2 || f < PASOS_SOL[i + 1].en);
        const medio = i === 1;
        return (
          <React.Fragment key={p.t}>
            {i > 0 && (
              <div style={{ position: 'absolute', left: 400, top: 205 + i * 205 - 54, opacity: Math.min(1, e), color: AMBAR, font: `900 44px/1 ${F}`, transform: `translateY(${6 * Math.sin(f / 5)}px)` }}>▼</div>
            )}
            <div style={{ position: 'absolute', left: 90, top: 205 + i * 205, width: 700, minHeight: 138, boxSizing: 'border-box', padding: '22px 30px', borderRadius: 26, background: medio ? 'linear-gradient(135deg,#f0a23a,#d97a1e)' : 'rgba(255,255,255,.1)', border: `3px solid ${actual ? '#fff' : 'rgba(255,255,255,.22)'}`, color: '#fff', boxShadow: actual ? `0 0 ${26 + 12 * Math.sin(f / 6)}px rgba(240,162,58,.55)` : '0 16px 40px rgba(0,0,0,.35)', transform: `translateX(${(1 - e) * -160}px) scale(${0.85 + 0.15 * e})`, opacity: Math.min(1, e * 1.5) }}>
              <div style={{ font: `800 44px/1.1 ${F}` }}>{p.t}</div>
              <div style={{ font: `600 29px/1.25 ${F}`, marginTop: 8, opacity: 0.92 }}>{p.sub}</div>
              {medio && (
                <svg width={120} height={70} style={{ position: 'absolute', right: 22, top: 16 }}>
                  {[0, 1, 2].map((c) => [0, 1, 2].map((r) => (
                    <circle key={`${c}${r}`} cx={16 + c * 44} cy={12 + r * 23} r={6 + 2.5 * Math.sin(f / 4 + c * 1.3 + r)} fill="#fff" opacity={0.6 + 0.4 * Math.sin(f / 5 + c + r * 2)} />
                  )))}
                </svg>
              )}
            </div>
          </React.Fragment>
        );
      })}
      {/* contador */}
      <div style={{ position: 'absolute', left: 90, top: 840, width: 760, transform: `scale(${cont})`, transformOrigin: '0 50%', display: 'flex', alignItems: 'center', gap: 24 }}>
        <div style={{ font: `900 150px/1 ${F}`, color: AMBAR, minWidth: 190, textAlign: 'right', fontVariantNumeric: 'tabular-nums', transform: `scale(${1 + (n < 23 ? 0.03 * Math.sin(f) : 0.04 * Math.sin(f / 7))})` }}>{n}</div>
        <div style={{ color: '#fff', font: `700 40px/1.2 ${F}` }}>
          24 h de pronóstico en <b style={{ color: AMBAR }}>{n} s</b><br />en una laptop
        </div>
      </div>
      {/* mapas reales del modelo */}
      <PanelMapa etiqueta="GFS · 27 km" estilo={{ left: 920, top: yMapa, transform: `translateY(${5 * Math.sin(f / 22)}px)` }}>
        <AbsoluteFill style={{ transform: `scale(${1.02 + interpolate(f, [0, dur], [0, 0.1])})`, transformOrigin: '50% 45%' }}>
          <Imagen ruta="demo/mapa_gfs27.png" tono="neutro" />
        </AbsoluteFill>
      </PanelMapa>
      <div style={{ position: 'absolute', left: 920 + MAPA_W + 6, top: yMapa + MAPA_H / 2 + 20, width: 84, textAlign: 'center', opacity: Math.min(1, panelB), color: AMBAR, font: `900 64px/1 ${F}`, transform: `translateX(${8 * Math.sin(f / 5)}px)` }}>➜</div>
      <PanelMapa etiqueta={enfoque > 0.9 ? 'Qasa · 3 km' : 'Afinando…'} activo={enfoque > 0.9} estilo={{ left: 920 + MAPA_W + 96, top: yMapa, opacity: Math.min(1, panelB * 1.4), transform: `translateY(${(1 - panelB) * 80 + 5 * Math.sin(f / 22 + 2)}px) scale(${(0.9 + 0.1 * panelB) * (1 + golpe * 0.04)})` }}>
        <AbsoluteFill style={{ transform: `scale(${1.04 + (f > 300 ? interpolate(f, [300, dur], [0, 0.22]) : 0)})`, transformOrigin: '50% 42%' }}>
          <AbsoluteFill style={{ filter: desenfoque > 0.2 ? `blur(${desenfoque}px)` : undefined }}>
            <Imagen ruta="demo/mapa_gfs27.png" tono="neutro" />
          </AbsoluteFill>
          <AbsoluteFill style={{ opacity: enfoque, clipPath: `inset(0 0 ${Math.max(0, 100 - barrido)}% 0)`, filter: desenfoque > 0.2 ? `blur(${desenfoque * 0.4}px)` : undefined }}>
            <Imagen ruta="demo/mapa_qasa3.png" tono="neutro" />
          </AbsoluteFill>
        </AbsoluteFill>
        {/* línea de barrido */}
        {barrido > 0 && barrido < 100 && (
          <div style={{ position: 'absolute', left: 0, right: 0, top: `${barrido}%`, height: 6, background: '#fff', boxShadow: `0 0 30px 10px ${AMBAR}` }} />
        )}
        {/* malla de 3 km apenas visible */}
        <AbsoluteFill style={{ opacity: enfoque * 0.5, backgroundImage: 'linear-gradient(rgba(255,255,255,.22) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.22) 1px, transparent 1px)', backgroundSize: '14px 14px' }} />
      </PanelMapa>
      <div style={{ position: 'absolute', left: 920, top: yMapa + MAPA_H + 76, width: MAPA_W * 2 + 96, textAlign: 'center', color: 'rgba(255,255,255,.7)', font: `500 22px/1.3 ${F}` }}>
        Mapas reales de la app · noche del 28 de julio de 2024
      </div>
    </FondoNoche>
  );
};

// =====================================================================================================
// 4 · LA PRUEBA (15 s): tres pares de barras con docs/TABLA_HELADAS.md
// =====================================================================================================
const BARRAS = [
  { titulo: 'Heladas detectadas', nota: 'más es mejor', gfs: 36, qasa: 65, max: 100, dec: 0, suf: ' %', en: 18 },
  { titulo: 'Falsas alarmas', nota: 'de cada 100 avisos · menos es mejor', gfs: 70, qasa: 19, max: 100, dec: 0, suf: '', en: 70 },
  { titulo: 'Error de la mínima', nota: 'menos es mejor', gfs: 3.2, qasa: 0.8, max: 4.4, dec: 1, suf: ' °C', en: 122 },
];
const ALTO_BARRA = 400;

export const Prueba: React.FC<P> = ({ dur }) => {
  const f = useCurrentFrame();
  const k = 1 + interpolate(f, [0, dur], [0, 0.035]);
  const banda = sp(f, 215, 9);
  return (
    <FondoNoche>
      <Titulo texto="Medido en 14 noches" />
      {/* leyenda */}
      <div style={{ position: 'absolute', right: 90, top: 70, display: 'flex', gap: 34, color: '#fff', font: `700 32px ${F}`, opacity: sp(f, 6, 14) }}>
        <span><i style={{ display: 'inline-block', width: 30, height: 30, borderRadius: 8, background: '#8794a8', verticalAlign: -5, marginRight: 12 }} />GFS solo</span>
        <span><i style={{ display: 'inline-block', width: 30, height: 30, borderRadius: 8, background: AMBAR, verticalAlign: -5, marginRight: 12 }} />Qasa</span>
      </div>
      <AbsoluteFill style={{ transform: `scale(${k})`, transformOrigin: '50% 60%' }}>
        {BARRAS.map((b, i) => {
          const cx = 370 + i * 590;
          const base = 720;
          const e1 = sp(f, b.en, 8), e2 = sp(f, b.en + 12, 7);
          const c1 = interpolate(f, [b.en, b.en + 16], [0, 1], C), c2 = interpolate(f, [b.en + 12, b.en + 30], [0, 1], C);
          const h1 = (b.gfs / b.max) * ALTO_BARRA * e1, h2 = (b.qasa / b.max) * ALTO_BARRA * e2;
          const tit = sp(f, b.en - 6, 12);
          const pulso = 1 + 0.05 * Math.max(0, Math.sin((f - b.en) / 9)) * (f > b.en + 40 ? 1 : 0);
          return (
            <React.Fragment key={b.titulo}>
              {/* línea de base */}
              <div style={{ position: 'absolute', left: cx - 230, top: base, width: 460, height: 5, borderRadius: 3, background: 'rgba(255,255,255,.35)', transform: `scaleX(${Math.min(1, tit)})` }} />
              {/* GFS */}
              <div style={{ position: 'absolute', left: cx - 170, top: base - h1, width: 150, height: Math.max(0, h1), borderRadius: '16px 16px 0 0', background: 'linear-gradient(180deg,#a3afc2,#6f7c90)' }} />
              <div style={{ position: 'absolute', left: cx - 220, width: 250, top: base - h1 - 86, textAlign: 'center', color: '#d5dcea', font: `800 62px/1 ${F}`, fontVariantNumeric: 'tabular-nums', opacity: Math.min(1, e1 * 2) }}>{(b.gfs * c1).toFixed(b.dec)}{b.suf}</div>
              {/* Qasa */}
              <div style={{ position: 'absolute', left: cx + 20, top: base - h2, width: 150, height: Math.max(0, h2), borderRadius: '16px 16px 0 0', background: `linear-gradient(180deg,#ffc46b,${AMBAR})`, boxShadow: `0 0 ${30 + 16 * Math.sin(f / 7 + i)}px rgba(240,162,58,.6)`, overflow: 'hidden' }}>
                <div style={{ position: 'absolute', left: -60, right: -60, height: 50, top: `${100 - (((f + i * 30) * 1.6) % 190)}%`, background: 'linear-gradient(180deg, transparent, rgba(255,255,255,.5), transparent)', transform: 'rotate(-12deg)' }} />
              </div>
              <div style={{ position: 'absolute', left: cx - 30, width: 250, top: base - h2 - 96, textAlign: 'center', color: '#ffd28a', font: `900 76px/1 ${F}`, fontVariantNumeric: 'tabular-nums', opacity: Math.min(1, e2 * 2), transform: `scale(${pulso})` }}>{(b.qasa * c2).toFixed(b.dec)}{b.suf}</div>
              {/* flecha GFS → Qasa */}
              <div style={{ position: 'absolute', left: cx - 22, top: base - 60, width: 44, textAlign: 'center', color: '#fff', font: `900 40px/1 ${F}`, opacity: Math.min(1, e2), transform: `translateX(${4 * Math.sin(f / 6 + i)}px)` }}>→</div>
              {/* rótulos */}
              <div style={{ position: 'absolute', left: cx - 170, width: 150, top: base + 14, textAlign: 'center', color: '#b9c3d4', font: `700 28px ${F}` }}>GFS</div>
              <div style={{ position: 'absolute', left: cx + 20, width: 150, top: base + 14, textAlign: 'center', color: '#ffd28a', font: `700 28px ${F}` }}>Qasa</div>
              <div style={{ position: 'absolute', left: cx - 280, width: 560, top: base + 62, textAlign: 'center', color: '#fff', opacity: Math.min(1, tit * 1.4), transform: `translateY(${(1 - tit) * 20}px)` }}>
                <div style={{ font: `800 42px/1.15 ${F}` }}>{b.titulo}</div>
                <div style={{ font: `500 26px/1.3 ${F}`, opacity: 0.75, marginTop: 4 }}>{b.nota}</div>
              </div>
            </React.Fragment>
          );
        })}
      </AbsoluteFill>
      {/* Kaggle */}
      <div style={{ position: 'absolute', left: 0, right: 0, top: 905, textAlign: 'center', transform: `scale(${banda * (1 + 0.015 * Math.sin(f / 8))})` }}>
        <span style={{ display: 'inline-block', padding: '14px 44px', borderRadius: 999, background: 'rgba(240,162,58,.16)', border: `3px solid ${AMBAR}`, color: '#fff', font: `800 40px/1.2 ${F}` }}>
          Kaggle <b style={{ color: '#ffd28a' }}>{SCORE_PUBLICO}</b> · el mismo modelo de la app
        </span>
      </div>
      {/* fuente */}
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 28, textAlign: 'center', color: 'rgba(255,255,255,.72)', font: `500 22px/1.3 ${F}`, opacity: interpolate(f, [10, 30], [0, 1], C) }}>
        Fuente: docs/TABLA_HELADAS.md · 14 noches de validación (15 al 29 jun 2024) que el modelo no vio · referencia: WRF de 3 km (data oficial)
      </div>
    </FondoNoche>
  );
};

// =====================================================================================================
// 5 · CÓMO CRECE QASA (20 s): línea de tiempo de 3 fases
// =====================================================================================================
const FASES = [
  { fase: 'Fase 1 · Hoy', t: 'Cordillera Blanca', sub: '49 sectores', en: 15 },
  { fase: 'Fase 2 · Piloto con municipios', t: 'SMS', sub: 'y los reportes calibran los umbrales', en: 165 },
  { fase: 'Fase 3 · Nuevas regiones', t: 'Otras cordilleras', sub: 'cada una con su modelo de 3 km', en: 315 },
];

export const Fases: React.FC<P> = ({ dur }) => {
  const f = useCurrentFrame();
  const X = [330, 960, 1590], Y = 370;
  const avance = interpolate(f, [40, 165, 200, 315], [0, 0.5, 0.5, 1], { ...C, easing: suave });
  const finEn = Math.min(480, dur - 100);
  const fin = sp(f, finEn, 9);
  const sube = Math.min(1, fin) * 40;
  return (
    <FondoDorado>
      <Titulo texto="Cómo crece Qasa" color={CAFE} />
      <AbsoluteFill style={{ transform: `translateY(${-sube}px) scale(${1 + interpolate(f, [0, dur], [0, 0.02])})` }}>
        {/* línea */}
        <div style={{ position: 'absolute', left: X[0], top: Y - 6, width: X[2] - X[0], height: 12, borderRadius: 6, background: 'rgba(90,53,16,.2)' }} />
        <div style={{ position: 'absolute', left: X[0], top: Y - 6, width: (X[2] - X[0]) * avance, height: 12, borderRadius: 6, background: '#5a3510' }} />
        {avance > 0 && avance < 1 && <div style={{ position: 'absolute', left: X[0] + (X[2] - X[0]) * avance - 12, top: Y - 12, width: 24, height: 24, borderRadius: 12, background: AMBAR, boxShadow: `0 0 20px 6px ${AMBAR}` }} />}
        {FASES.map((p, i) => {
          const e = sp(f, p.en, 7);
          const actual = f >= p.en && (i === 2 || f < FASES[i + 1].en);
          const late = actual ? 0.5 + 0.5 * Math.sin(f / 6) : 0;
          return (
            <React.Fragment key={p.fase}>
              <div style={{ position: 'absolute', left: X[i] - 46, top: Y - 46, width: 92, height: 92, borderRadius: 46, background: actual ? AMBAR : '#5a3510', color: '#fff', font: `900 50px/92px ${F}`, textAlign: 'center', transform: `scale(${e * (1 + late * 0.08)})`, boxShadow: `0 0 0 ${8 + late * 14}px rgba(240,162,58,${0.35 - late * 0.2}), 0 14px 30px rgba(90,50,10,.4)` }}>{i + 1}</div>
              <div style={{ position: 'absolute', left: X[i] - 265, top: Y + 86, width: 530, boxSizing: 'border-box', padding: '28px 26px 32px', borderRadius: 30, textAlign: 'center', background: actual ? '#5a3510' : 'rgba(255,255,255,.8)', color: actual ? '#fff' : CAFE, boxShadow: '0 24px 50px rgba(90,50,10,.3)', transform: `translateY(${(1 - e) * 120 + 5 * Math.sin(f / 15 + i * 2)}px) scale(${0.7 + 0.3 * e})`, opacity: Math.min(1, e * 1.6) }}>
                <div style={{ font: `700 30px/1.2 ${F}`, color: actual ? '#ffd28a' : '#8a5a24', letterSpacing: 0.5 }}>{p.fase}</div>
                <div style={{ font: `800 50px/1.1 ${F}`, marginTop: 12 }}>{p.t}</div>
                <div style={{ font: `600 32px/1.25 ${F}`, marginTop: 10, opacity: 0.92 }}>{p.sub}</div>
              </div>
            </React.Fragment>
          );
        })}
      </AbsoluteFill>
      {/* frase final */}
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 70, textAlign: 'center', transform: `scale(${fin * (1 + 0.012 * Math.sin(f / 7))})` }}>
        <span style={{ display: 'inline-block', padding: '22px 50px', borderRadius: 28, background: '#3a2410', color: '#fff', font: `800 42px/1.25 ${F}`, boxShadow: '0 20px 50px rgba(60,30,5,.45)' }}>
          Mismo modelo, nuevo cultivo o nueva zona = <span style={{ color: '#ffd28a' }}>una nueva tabla de umbrales</span>
        </span>
      </div>
    </FondoDorado>
  );
};

// =====================================================================================================
// 6 · QUIÉN PAGA (10 s)
// =====================================================================================================
const T = '#5a3510';
const IcoMuni = () => (
  <svg width={150} height={150} viewBox="0 0 100 100" fill="none" stroke={T} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round">
    <path d="M10 38 L50 14 L90 38 Z" fill="#ffd28a" /><path d="M22 46 V78 M40 46 V78 M60 46 V78 M78 46 V78 M10 86 H90" />
  </svg>
);
const IcoRegion = () => (
  <svg width={150} height={150} viewBox="0 0 100 100" fill="none" stroke={T} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round">
    <path d="M50 90 C 30 64 20 52 20 38 A 30 30 0 0 1 80 38 C 80 52 70 64 50 90 Z" fill="#ffd28a" /><circle cx="50" cy="38" r="11" fill="#fff" />
  </svg>
);
const IcoCoop = () => (
  <svg width={150} height={150} viewBox="0 0 100 100" fill="none" stroke={T} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round">
    <circle cx="26" cy="36" r="11" fill="#ffd28a" /><circle cx="74" cy="36" r="11" fill="#ffd28a" /><circle cx="50" cy="28" r="13" fill="#fff" />
    <path d="M8 82 C 8 62 20 56 26 56 M92 82 C 92 62 80 56 74 56 M28 86 C 28 60 40 52 50 52 C 60 52 72 60 72 86" />
  </svg>
);
const IcoSeguro = () => (
  <svg width={150} height={150} viewBox="0 0 100 100" fill="none" stroke={T} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round">
    <path d="M50 10 L84 22 V48 C 84 70 68 84 50 92 C 32 84 16 70 16 48 V22 Z" fill="#ffd28a" /><path d="M34 50 L46 62 L68 38" stroke="#fff" strokeWidth={9} />
  </svg>
);
const PAGAN: { t: string; sub?: string; ico: React.FC }[] = [
  { t: 'Municipios', sub: 'PP 0068', ico: IcoMuni },
  { t: 'Gobiernos regionales', ico: IcoRegion },
  { t: 'Cooperativas', ico: IcoCoop },
  { t: 'Aseguradoras agrícolas', ico: IcoSeguro },
];

export const QuienPaga: React.FC<P> = ({ dur }) => {
  const f = useCurrentFrame();
  const g = sp(f, 3, 8);
  const subt = sp(f, 110, 10);
  return (
    <FondoDorado>
      <AbsoluteFill style={{ transform: `scale(${1 + interpolate(f, [0, dur], [0, 0.03])})` }}>
        <div style={{ position: 'absolute', left: 0, right: 0, top: 96, textAlign: 'center', transform: `scale(${g * (1 + 0.012 * Math.sin(f / 8))})` }}>
          <div style={{ font: `900 124px/1.05 ${F}`, color: CAFE, letterSpacing: -2 }}>Gratis para el <span style={{ color: '#b4560f' }}>agricultor</span></div>
        </div>
        <div style={{ position: 'absolute', left: 120, right: 120, top: 380, display: 'flex', gap: 40 }}>
          {PAGAN.map((p, i) => {
            const e = sp(f, 36 + i * 13, 7);
            const Ico = p.ico;
            return (
              <div key={p.t} style={{ flex: 1, height: 400, borderRadius: 34, background: 'rgba(255,255,255,.82)', boxShadow: '0 26px 54px rgba(90,50,10,.3)', textAlign: 'center', paddingTop: 44, boxSizing: 'border-box', transform: `translateY(${(1 - e) * 200 + 7 * Math.sin(f / 13 + i * 1.6)}px) scale(${0.5 + 0.5 * e}) rotate(${(1 - e) * (i - 1.5) * 8}deg)`, opacity: Math.min(1, e * 1.6) }}>
                <div style={{ transform: `scale(${1 + 0.05 * Math.sin(f / 9 + i)})` }}><Ico /></div>
                <div style={{ font: `800 40px/1.12 ${F}`, color: CAFE, marginTop: 20, padding: '0 16px' }}>{p.t}</div>
                {p.sub && <div style={{ marginTop: 12 }}><Pastilla tam={28} fondo="#5a3510">{p.sub}</Pastilla></div>}
              </div>
            );
          })}
        </div>
        <div style={{ position: 'absolute', left: 0, right: 0, top: 850, textAlign: 'center', color: CAFE, font: `700 50px/1.2 ${F}`, opacity: Math.min(1, subt * 1.4), transform: `translateY(${(1 - subt) * 40}px)` }}>
          Lo financian quienes gestionan el riesgo
        </div>
      </AbsoluteFill>
    </FondoDorado>
  );
};

// =====================================================================================================
// 7 · LO QUE SABEMOS (7 s)
// =====================================================================================================
export const LoQueSabemos: React.FC<P> = ({ dur }) => {
  const f = useCurrentFrame();
  const a = sp(f, 10, 9), b = sp(f, 62, 9), c = sp(f, 112, 11);
  const caja = (e: number, i: number): React.CSSProperties => ({
    position: 'absolute', left: 120, right: 120, boxSizing: 'border-box', padding: '34px 44px', borderRadius: 30, background: 'rgba(255,255,255,.08)', borderLeft: `12px solid ${AMBAR}`,
    color: '#fff', transform: `translateX(${(1 - e) * (i % 2 ? 260 : -260) + 5 * Math.sin(f / 12 + i * 2)}px) scale(${0.85 + 0.15 * e})`, opacity: Math.min(1, e * 1.5),
  });
  return (
    <FondoNoche>
      <Titulo texto="Lo que sabemos" />
      <AbsoluteFill style={{ transform: `scale(${1 + interpolate(f, [0, dur], [0, 0.03])})` }}>
        <div style={{ ...caja(a, 0), top: 250 }}>
          <div style={{ font: `800 56px/1.15 ${F}` }}>Temperatura del aire, no de la hoja</div>
          <div style={{ font: `700 46px/1.2 ${F}`, color: '#ffd28a', marginTop: 12 }}>→ por eso avisamos con margen</div>
        </div>
        <div style={{ ...caja(b, 1), top: 560 }}>
          <div style={{ font: `800 56px/1.15 ${F}` }}>Umbrales: FAO + guía orientativa</div>
        </div>
        <div style={{ position: 'absolute', left: 0, right: 0, top: 820, textAlign: 'center', color: 'rgba(255,255,255,.85)', font: `600 36px/1.3 ${F}`, opacity: Math.min(1, c * 1.4), transform: `translateY(${(1 - c) * 30}px)` }}>
          Entrenado con febrero a junio de 2024
        </div>
      </AbsoluteFill>
    </FondoNoche>
  );
};

// =====================================================================================================
// 8 · CIERRE (8 s)
// =====================================================================================================
export const Cierre: React.FC<P> = ({ dur }) => {
  const f = useCurrentFrame();
  const logo = sp(f, 4, 8), lema = sp(f, 26, 10), eq = sp(f, 52, 11), repo = sp(f, 76, 12);
  return (
    <FondoDorado>
      <Nieve capa={1} cantidad={50} semilla="cierre" brillo={0.55} viento={0.4} />
      <AbsoluteFill style={{ alignItems: 'center', transform: `scale(${1 + interpolate(f, [0, dur], [0, 0.04])})` }}>
        <div style={{ marginTop: 90, height: 300, display: 'flex', alignItems: 'center', transform: `scale(${logo}) rotate(${(1 - logo) * -8}deg) translateY(${5 * Math.sin(f / 14)}px)` }}>
          {tiene('logo.svg') ? (
            <Img src={staticFile('logo.svg')} style={{ height: 300, filter: 'drop-shadow(0 18px 30px rgba(90,50,10,.35))' }} />
          ) : (
            <div style={{ font: `900 220px/1 ${F}`, color: CAFE, letterSpacing: -6 }}>Qasa</div>
          )}
        </div>
        <div style={{ marginTop: 34, font: `800 70px/1.12 ${F}`, color: CAFE, textAlign: 'center', letterSpacing: -1, opacity: Math.min(1, lema * 1.4), transform: `translateY(${(1 - lema) * 50}px) scale(${0.9 + 0.1 * lema})` }}>
          Que la helada no nos tome por sorpresa
        </div>
        <div style={{ marginTop: 44, transform: `scale(${eq})` }}>
          <span style={{ display: 'inline-block', padding: '12px 46px', borderRadius: 999, background: CAFE, color: '#ffd28a', font: `800 46px/1.2 ${F}`, letterSpacing: 8 }}>ESTADIPROS</span>
        </div>
        <div style={{ marginTop: 30, font: `700 38px/1.35 ${F}`, color: CAFE, textAlign: 'center', opacity: Math.min(1, eq * 1.4), transform: `translateY(${(1 - eq) * 30}px)` }}>
          {INTEGRANTES.join('  ·  ')}
        </div>
        <div style={{ marginTop: 22, font: `600 32px/1.3 ${F}`, color: '#5a3510', opacity: Math.min(1, repo * 1.4), transform: `translateY(${(1 - repo) * 20}px)` }}>
          {REPO_URL}
        </div>
      </AbsoluteFill>
    </FondoDorado>
  );
};
