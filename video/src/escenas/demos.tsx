// La demo REAL de la app (grabada con video/grabar_demo.py).
// Dos bloques "app adelante, vida atrás": el dispositivo en primer plano y, detrás, nítida y a pantalla completa, la historia,
// que cambia en el mismo cuadro de cada toque. Fuera de los bloques, la app va sola sobre fondo desenfocado con tarjetas.
import React from 'react';
import { AbsoluteFill, Sequence, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { Nieve } from '../comp/efectos';
import { Dramatizacion } from '../comp/ui';
import { C, Corte, F, FondoBorroso, Paja, Rejilla, Sello, Tarjeta, Titulo, Toma, TomaP, Vineta } from '../comp/trans';
import { Dispositivo, Tipo, ZoomV, golpeDe, medidas, toquesDe } from '../comp/dispositivos';
import { ALTO_LAPTOP } from './historia';
import { SCORE_PUBLICO } from '../datos';
import type { Trans } from '../datos';

type P = { dur: number };
const CL = (x: string) => `clips_ia/escena_${x}.mp4`;
const IM = (x: string) => `fondos/${x}.jpg`;

// Un momento del bloque: desde el segundo `t` (el del toque), este plano de la historia y esta tarjeta.
type Momento = { t: number; toma: Omit<TomaP, 'dur'>; chip?: string; sub?: string; entra?: Trans; paja?: boolean };

const Bloque: React.FC<{
  dur: number; tipo: Tipo; ruta: string; alto: number; x: number; momentos: Momento[]; zooms: ZoomV[]; fuertes: number[];
  entrada: 'match' | 'sube'; chipEstilo: React.CSSProperties; sello: string; vineta?: [number, number];
}> = ({ dur, tipo, ruta, alto, x, momentos, zooms, fuertes, entrada, chipEstilo, sello, vineta = [560, 700] }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = f / 30;
  const tq = toquesDe(ruta.replace(/^demo\//, '').replace(/\.mp4$/, ''));
  const cortes = momentos.map((m, i) => (i === 0 ? 0 : Math.round(m.t * 30)));
  let idx = 0;
  cortes.forEach((c, i) => { if (f >= c) idx = i; });
  const m = medidas(tipo, alto);
  // Entrada: match cut (la pantalla llena el cuadro y se aleja hasta su sitio) o sube desde abajo con rebote
  const pin = interpolate(f, [0, 16], [0, 1], C), ein = entrada === 'match' ? 1 - Math.pow(1 - pin, 3) : 1;
  const sube = entrada === 'sube' ? spring({ frame: f - 3, fps, config: { damping: 13, mass: 0.8 } }) : 1;
  // Salida: el dispositivo se aleja y la historia queda a pantalla completa
  const pout = interpolate(f, [dur - 20, dur - 1], [0, 1], C), eout = pout * pout;
  const K = (1920 / m.w) * 1.02;
  const ang = (i: number) => (i % 2 ? 2.4 : -2.4);
  const giro = spring({ frame: f - cortes[idx], fps, config: { damping: 14, mass: 0.8 } });
  const rot = (idx === 0 ? ang(0) : ang(idx - 1) + (ang(idx) - ang(idx - 1)) * giro) * ein * (1 - eout);
  const esc = (1 + (K - 1) * (1 - ein)) * golpeDe(t, tq, fuertes) * (1 - 0.55 * eout) * (0.7 + 0.3 * sube);
  const dx = (960 - x) * (1 - ein) - eout * 700;
  const dy = Math.sin(f / 38) * 7 * ein + eout * 160 + (1 - sube) * 900;
  return (
    <AbsoluteFill style={{ background: '#0b0f18' }}>
      {momentos.map((mo, i) => {
        const from = cortes[i], d = (i < momentos.length - 1 ? cortes[i + 1] : dur) - from;
        return (
          <Sequence key={i} from={from} durationInFrames={d} name={`historia ${i + 1}`}>
            <Corte dur={d} entra={i === 0 ? 'corte' : mo.entra ?? (i % 2 ? 'zoom' : 'whip')}>
              <Toma {...mo.toma} dur={d} />
              {mo.paja && <Paja />}
            </Corte>
          </Sequence>
        );
      })}
      <AbsoluteFill style={{ opacity: 1 - eout }}>
        <Vineta x={x} rx={vineta[0]} ry={vineta[1]} />
        <AbsoluteFill style={{ background: 'linear-gradient(180deg, rgba(0,0,0,.28) 0%, transparent 16%, transparent 78%, rgba(0,0,0,.4) 100%)' }} />
      </AbsoluteFill>
      <Dramatizacion />
      <div style={{ position: 'absolute', left: x - m.anchoTotal / 2, top: 540 - m.altoTotal / 2, width: m.anchoTotal, transform: `translate(${dx}px, ${dy}px) rotate(${rot}deg) scale(${esc})`, opacity: 1 - eout * eout }}>
        <Dispositivo tipo={tipo} ruta={ruta} alto={alto} zooms={zooms} />
      </div>
      {entrada === 'match' && f < 7 && <AbsoluteFill style={{ background: '#ffffff', opacity: interpolate(f, [0, 6], [1, 0], C) }} />}
      {pout < 0.3 && <Sello texto={sello} style={{ left: 60, top: 34 }} />}
      {/* Tarjeta con lo que hace la app en ese toque */}
      {momentos.map((mo, i) => {
        if (!mo.chip || i !== idx || pout > 0) return null;
        return (
          <div key={i} style={{ position: 'absolute', ...chipEstilo }}>
            <Tarjeta texto={mo.chip} sub={mo.sub} desde={cortes[i] + 2} tam={chipEstilo.fontSize as number | undefined} />
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

// ---------- Bloque 1 · Agricultor (1:30 a 2:15) · celular ----------
// Los segundos son los de video/grabar_demo.py (toma `chacra`), iguales a los de src/toques.json.
const Z_CHACRA: ZoomV[] = [
  { t0: 6.9, t1: 10.3, x: 40, y: 350, k: 1.45 },    // "…antes de las 9 p. m."
  { t0: 10.4, t1: 12.8, x: 250, y: 545, k: 1.15 },   // cada cosa con su hora
  { t0: 21.5, t1: 24.9, x: 195, y: 470, k: 1.1 },  // el mensaje y Enviar por WhatsApp
  { t0: 27.2, t1: 30.3, x: 120, y: 620, k: 1.25 },  // próximas noches
];
const M_CHACRA: Momento[] = [
  { t: 0, chip: 'Elige su chacra', sub: 'Chavín de Huántar · 3,703 m', toma: { clip: CL('e'), desde: 2.6, vel: 0.5, ck0: 1.28, ck1: 1.36, ctx: 10, img: IM('e'), k0: 1.28, k1: 1.36, tx: 10 } },
  { t: 2.34, chip: 'Papa, maíz y alpacas', sub: 'Lo que quiere proteger', toma: { clip: CL('e'), desde: 3.7, vel: 0.3, ck0: 1.3, ck1: 1.4, ctx: 10, img: IM('d'), k0: 1.5, k1: 1.66, origen: '70% 62%', tx: 9 } },
  { t: 6.31, chip: 'Alerta: antes de las 9 p. m.', sub: 'Helada · mínima −1.2 °C a las 6 a. m.', toma: { clip: CL('i'), desde: 0.1, vel: 0.7, ck0: 1.26, ck1: 1.34, ctx: 10, img: IM('f'), k0: 1.3, k1: 1.42, origen: '70% 55%', tx: 6 } },
  { t: 10.4, chip: 'Cada cosa con su hora', sub: 'Paja · riego · cobertizo', toma: { clip: CL('i'), desde: 3.0, vel: 0.9, ck0: 1.45, ck1: 1.55, corigen: '55% 60%', ctx: 12, img: IM('f'), k0: 1.75, k1: 1.92, origen: '52% 62%', tx: 10 } },
  { t: 13.02, chip: 'En quechua', sub: 'Borrador, por revisar con un hablante', toma: { clip: CL('e'), desde: 1.4, vel: 0.5, ck0: 1.3, ck1: 1.38, ctx: 10, img: IM('e'), k0: 1.3, k1: 1.38, tx: 10 } },
  { t: 16.02, chip: 'Lo escuchan en voz alta', toma: { clip: CL('e'), desde: 2.9, vel: 0.5, ck0: 1.6, ck1: 1.72, corigen: '50% 52%', ctx: 12, img: IM('e'), k0: 1.6, k1: 1.72, tx: 12 } },
  { t: 19.5, chip: 'Avisa a sus vecinos', sub: 'Aunque no tengan la app', toma: { clip: CL('i'), desde: 0.1, vel: 0.6, ck0: 1.4, ck1: 1.5, corigen: '60% 42%', ctx: 10, img: IM('f'), k0: 1.12, k1: 1.24, origen: '60% 55%', tx: 10 } },
  { t: 23.06, chip: 'Compartido por WhatsApp', toma: { clip: CL('i'), desde: 2.2, vel: 0.9, ck0: 1.3, ck1: 1.4, ctx: 10, img: IM('h'), k0: 1.3, k1: 1.42, origen: '70% 50%' } },
  { t: 26.27, chip: 'Próximas noches', sub: 'Lun −0.6 °C · mar 0.2 °C · mié 0.3 °C', toma: { clip: CL('g'), desde: 0.1, vel: 0.4, ck0: 1.26, ck1: 1.34, ctx: 10, img: IM('g'), k0: 1.26, k1: 1.34, tx: 8 } },
  { t: 30.52, chip: 'Planifica su semana', sub: 'Con el mismo modelo', toma: { clip: CL('g'), desde: 2.6, vel: 0.45, ck0: 1.46, ck1: 1.56, corigen: '46% 62%', ctx: 12, img: IM('g'), k0: 1.5, k1: 1.6, origen: '46% 62%', tx: 10 } },
  { t: 32.56, chip: '¿Buena noche para chuño?', sub: 'A medias', toma: { clip: CL('g'), desde: 3.5, vel: 0.4, ck0: 1.3, ck1: 1.38, ctx: 10, img: IM('g'), k0: 1.3, k1: 1.38, origen: '60% 60%', tx: 8 } },
  { t: 34.55, chip: '¿Cuándo fumigar?', sub: 'De 6 a 11 a. m.', toma: { clip: CL('g'), desde: 1.0, vel: 0.4, ck0: 1.3, ck1: 1.38, ctx: 8, img: IM('g'), k0: 1.7, k1: 1.82, origen: '62% 60%', tx: 8 } },
  { t: 36.61, chip: '¿Puedo quemar rastrojo?', sub: 'No quemes hoy', toma: { clip: CL('g'), desde: 4.3, vel: 0.4, ck0: 1.6, ck1: 1.7, corigen: '40% 55%', ctx: 14, img: IM('g'), k0: 1.6, k1: 1.7, origen: '40% 55%', tx: 14 } },
  { t: 38.56, chip: '¿Hielo en la carretera?', sub: 'Sí, puede haber', toma: { clip: CL('a'), desde: 0.5, vel: 0.5, ck0: 1.2, ck1: 1.3, ctx: 8, img: IM('a'), k0: 1.5, k1: 1.62, tx: 10 } },
  { t: 40.56, chip: '¿Salir a pastear?', sub: 'Abrígate bien', toma: { clip: CL('g'), desde: 4.5, vel: 0.3, ck0: 1.3, ck1: 1.38, ctx: 10, img: IM('g'), k0: 1.3, k1: 1.38, tx: 8 } },
  { t: 43.0, toma: { clip: CL('g'), desde: 3.6, vel: 0.5, img: IM('g'), k0: 1.1, k1: 1.2, tx: 0 }, entra: 'zoom' },
];
export const DemoAgricultor: React.FC<P> = ({ dur }) => (
  <Bloque dur={dur} tipo="celular" ruta="demo/caso_chacra.mp4" alto={930} x={540} momentos={M_CHACRA} zooms={Z_CHACRA}
    fuertes={[6.31, 13.02, 16.02, 23.06, 30.52]} entrada="match" sello="App real · caso del 28 jul 2024"
    chipEstilo={{ right: 80, bottom: 96, fontSize: 40 }} />
);

// ---------- El reporte (2:40 a 2:50) · celular ----------
const M_REPORTE: Momento[] = [
  { t: 0, chip: '¿Hubo helada?', sub: 'A la mañana siguiente', toma: { clip: CL('g'), desde: 3.6, vel: 0.4, ck0: 1.3, ck1: 1.4, ctx: 10, img: IM('g'), k0: 1.6, k1: 1.72, origen: '62% 60%', tx: 8 } },
  { t: 2.22, chip: 'Papa: la mitad · 3 crías', sub: 'Daño por cultivo y por animal', toma: { clip: CL('e'), desde: 3.0, vel: 0.5, ck0: 1.4, ck1: 1.5, ctx: 12, img: IM('e'), k0: 1.4, k1: 1.5, tx: 12 } },
  { t: 5.12, toma: { clip: CL('e'), desde: 4.5, vel: 0.4, ck0: 1.2, ck1: 1.3, ctx: 12, img: IM('e'), k0: 1.75, k1: 1.85, tx: 12 }, chip: 'Papa: la mitad · 3 crías', sub: 'Daño por cultivo y por animal' },
  { t: 7.03, chip: 'Enviado al municipio', sub: 'En 10 segundos', toma: { clip: CL('g'), desde: 3.9, vel: 0.3, ck0: 1.4, ck1: 1.5, corigen: '60% 60%', ctx: 8, img: IM('g'), k0: 1.9, k1: 2.05, origen: '60% 56%', tx: 6 } },
];
export const Reporte: React.FC<P> = ({ dur }) => (
  <Bloque dur={dur} tipo="celular" ruta="demo/caso_reporte.mp4" alto={930} x={540} momentos={M_REPORTE}
    zooms={[{ t0: 7.4, t1: 9.6, x: 195, y: 420, k: 1.15 }]} fuertes={[7.03]} entrada="sube" sello="App real · el reporte"
    chipEstilo={{ right: 80, bottom: 96, fontSize: 40 }} />
);

// ---------- Bloque 2 · Municipio (3:00 a 3:45) · laptop ----------
const Z_MUNI: ZoomV[] = [
  { t0: 0.5, t1: 2.5, x: 40, y: 150, k: 1.45 },     // "17 sectores en peligro esta noche"
  { t0: 4.85, t1: 6.5, x: 720, y: 330, k: 1.22 },   // ¿Enviar la alerta? 17 sectores
  { t0: 6.9, t1: 9.5, x: 700, y: 170, k: 1.5 },     // "Alerta registrada… Demostración: no se envió ningún SMS"
  { t0: 10.0, t1: 11.9, x: 560, y: 400, k: 1.45 },  // marco legal: Ley 29664
  { t0: 13.3, t1: 14.5, x: 420, y: 430, k: 1.35 },  // zonas en peligro
  { t0: 14.8, t1: 15.95, x: 720, y: 460, k: 1.2 },  // ¿Despachar heno y kit veterinario?
  { t0: 16.3, t1: 19.3, x: 640, y: 260, k: 1.4 },   // "Despachado: heno y kit veterinario a 10 sectores"
  { t0: 24.4, t1: 26.9, x: 60, y: 520, k: 1.5 },   // el aviso "Nuevo" de Chavín de Huántar
  { t0: 27.4, t1: 31.6, x: 60, y: 560, k: 1.4 },   // avisos con la etiqueta "ejemplo"
  { t0: 32.5, t1: 37.6, x: 40, y: 600, k: 1.4 },   // distritos con población del INEI
  { t0: 38.3, t1: 41.5, x: 200, y: 260, k: 1.55 },  // Informe PDF
];
const H = IM('h'), G = IM('g');
const M_MUNI: Momento[] = [
  { t: 0, chip: '17 sectores en peligro', sub: 'Plan de esta noche', toma: { clip: CL('j'), desde: 0.1, vel: 0.4, ck0: 1.36, ck1: 1.44, ctx: 16, img: H, espejo: true, k0: 1.15, k1: 1.25 } },
  { t: 2.66, chip: 'Convoca al COE distrital', toma: { clip: CL('j'), desde: 1.2, vel: 0.6, ck0: 1.5, ck1: 1.6, ctx: 18, img: H, espejo: true, k0: 1.5, k1: 1.62, tx: -8 } },
  { t: 4.62, chip: 'Alerta a 17 sectores', sub: 'Demostración: no sale ningún SMS', entra: 'whip', toma: { clip: CL('e'), desde: 0.8, vel: 0.6, ck0: 1.4, ck1: 1.48, ctx: 16, img: IM('e'), k0: 1.4, k1: 1.48, tx: 16 } },
  { t: 6.64, chip: 'El aviso llega a la chacra', sub: 'Demostración: no sale ningún SMS', entra: 'zoom', toma: { clip: CL('e'), desde: 2.4, vel: 0.6, ck0: 1.6, ck1: 1.7, corigen: '50% 55%', ctx: 18, img: IM('e'), k0: 1.9, k1: 2.0, tx: 18 } },
  { t: 9.66, chip: 'Marco legal: Ley 29664', sub: 'SINAGERD · COE · EDAN', entra: 'whip', toma: { clip: CL('j'), desde: 1.6, vel: 0.5, ck0: 1.36, ck1: 1.46, ctx: 16, img: H, espejo: true, k0: 1.2, k1: 1.32, tx: -4 } },
  { t: 12.0, chip: 'Zonas: puna y valle', sub: 'Por qué cada una está en peligro', entra: 'zoom', toma: { clip: CL('g'), desde: 3.7, vel: 0.3, ck0: 1.36, ck1: 1.46, ctx: 16, img: H, k0: 1.3, k1: 1.42, origen: '90% 35%' } },
  { t: 14.56, chip: 'Despacha heno y kit veterinario', entra: 'whip', toma: { clip: CL('k'), desde: 0.1, ck0: 1.36, ck1: 1.44, ctx: 16, img: H, k0: 1.7, k1: 1.82, origen: '100% 80%', tx: 6 } },
  { t: 16.06, chip: '10 ayudas despachadas', sub: 'A los sectores de la puna', entra: 'zoom', toma: { clip: CL('k'), desde: 1.2, vel: 0.7, ck0: 1.5, ck1: 1.6, ctx: 18, img: H, k0: 2.1, k1: 2.28, origen: '100% 86%', tx: 4 } },
  { t: 19.5, chip: '10 ayudas despachadas', sub: 'A los sectores de la puna', entra: 'whip', toma: { clip: CL('k'), desde: 3.7, ck0: 1.36, ck1: 1.46, ctx: 16, img: H, k0: 1.5, k1: 1.64, origen: '100% 60%' } },
  { t: 24.01, chip: 'Aviso nuevo de Chavín', sub: 'Llegó del reporte del agricultor', entra: 'whip', toma: { clip: CL('e'), desde: 4.2, vel: 0.3, ck0: 1.2, ck1: 1.3, ctx: 16, img: IM('e'), k0: 1.4, k1: 1.5, tx: 16 } },
  { t: 27.06, chip: 'Avisos clasificados por daño', sub: 'Los «ejemplo» son de demostración', entra: 'zoom', toma: { clip: CL('c'), desde: 3.4, vel: 0.5, ck0: 1.36, ck1: 1.44, ctx: 16, img: IM('c'), k0: 1.3, k1: 1.4, tx: 13 } },
  { t: 29.6, chip: 'Avisos clasificados por daño', sub: 'Los «ejemplo» son de demostración', entra: 'whip', toma: { clip: CL('c'), desde: 4.6, vel: 0.4, ck0: 1.55, ck1: 1.65, corigen: '60% 70%', ctx: 18, img: IM('c'), k0: 1.55, k1: 1.66, origen: '60% 70%', tx: 16 } },
  { t: 32.01, chip: 'Distritos con población (INEI)', sub: 'Habitantes y alpacas por distrito', entra: 'zoom', toma: { clip: CL('l'), desde: 2.6, vel: 0.6, ck0: 1.36, ck1: 1.46, ctx: 16, img: G, k0: 1.3, k1: 1.42, tx: 12 } },
  { t: 35.0, chip: 'Distritos con población (INEI)', sub: 'Habitantes y alpacas por distrito', entra: 'whip', toma: { clip: CL('l'), desde: 4.0, vel: 0.4, ck0: 1.6, ck1: 1.7, corigen: '60% 75%', ctx: 18, img: G, k0: 1.75, k1: 1.88, origen: '62% 60%', tx: 14 } },
  { t: 38.06, chip: 'Informe PDF · Ley 29664', sub: 'Listo para imprimir', entra: 'zoom', toma: { clip: CL('j'), desde: 2.0, vel: 0.4, ck0: 1.36, ck1: 1.46, ctx: 16, img: H, espejo: true, k0: 1.4, k1: 1.52, tx: 14 } },
  { t: 41.8, entra: 'whip', toma: { clip: CL('k'), desde: 0.1, vel: 0.8, img: H, k0: 1.1, k1: 1.22 } },
];
export const DemoMunicipio: React.FC<P> = ({ dur }) => (
  <Bloque dur={dur} tipo="laptop" ruta="demo/caso_municipio.mp4" alto={ALTO_LAPTOP} x={690} momentos={M_MUNI} zooms={Z_MUNI}
    fuertes={[4.62, 6.64, 16.06, 24.01, 38.06]} entrada="match" sello="App real · vista Municipio" vineta={[900, 620]}
    chipEstilo={{ left: 80, bottom: 44, fontSize: 36 }} />
);

// ---------- Cualquier dispositivo (2:15 a 2:25): celular, tablet y laptop con la misma alerta ----------
const Flota: React.FC<{ x: number; y: number; desde: number; fase: number; giro: number; children: React.ReactNode; ancho: number }> = ({ x, y, desde, fase, giro, children, ancho }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const e = spring({ frame: f - desde, fps, config: { damping: 11, mass: 0.8 } });
  return (
    <div style={{ position: 'absolute', left: x - ancho / 2, top: y, width: ancho, opacity: Math.min(1, e * 2), transform: `translateY(${(1 - e) * 700 + Math.sin(f / 30 + fase) * 8}px) rotate(${giro * (2 - e) + Math.sin(f / 45 + fase) * 0.6}deg) scale(${0.8 + 0.2 * e + f * 0.00012})` }}>{children}</div>
  );
};
export const Dispositivos: React.FC<P> = () => {
  const lap = medidas('laptop', 520), tab = medidas('tablet', 600), cel = medidas('celular', 640);
  return (
    <AbsoluteFill>
      <FondoBorroso clip={CL('g')} desde={0.5} vel={0.4} img={IM('g')} oscuro={0.6} />
      <Rejilla />
      <Nieve capa={0} semilla="d0" brillo={0.35} viento={0.5} />
      <Nieve capa={2} semilla="d2" brillo={0.25} cantidad={12} viento={0.6} />
      <Flota x={980} y={170} desde={4} fase={0} giro={0} ancho={lap.anchoTotal}><Dispositivo tipo="laptop" ruta="demo/laptop_chacra.mp4" alto={520} desde={0.3} vel={0.9} /></Flota>
      <Flota x={330} y={330} desde={12} fase={2} giro={-3} ancho={tab.anchoTotal}><Dispositivo tipo="tablet" ruta="demo/tablet_chacra.mp4" alto={600} desde={0.3} vel={0.9} /></Flota>
      <Flota x={1640} y={330} desde={20} fase={4} giro={3} ancho={cel.anchoTotal}><Dispositivo tipo="celular" ruta="demo/caso_chacra.mp4" alto={640} desde={7.0} vel={0.33} sinToques /></Flota>
      <Titulo texto="En cualquier dispositivo" sub="La misma alerta, la misma hora" desde={6} />
      <div style={{ position: 'absolute', left: 640, top: 950, display: 'flex', gap: 22 }}>
        <Tarjeta texto="Celular" sub="En la chacra" desde={40} tam={28} />
        <Tarjeta texto="Tablet" sub="En la comunidad" desde={52} tam={28} />
        <Tarjeta texto="Laptop" sub="En la oficina" desde={64} tam={28} />
      </div>
      <Sello texto="App real · caso del 28 jul 2024" style={{ right: 60, top: 40 }} />
    </AbsoluteFill>
  );
};

// ---------- En vivo hoy (4:00 a 4:15): la app con el GFS de hoy ----------
export const EnVivo: React.FC<P> = ({ dur }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const e = spring({ frame: f - 4, fps, config: { damping: 12, mass: 0.8 } });
  const m = medidas('celular', 900);
  const tq = toquesDe('vivo');
  const tv = 0.5 + (f / 30) * 1.15;
  const n = interpolate(f, [70, 110], [0, 1], C);
  return (
    <AbsoluteFill>
      <FondoBorroso clip={CL('a')} desde={0.3} vel={0.3} img={IM('a')} oscuro={0.58} />
      <Rejilla />
      <Nieve capa={0} semilla="v0" brillo={0.45} />
      <Nieve capa={1} semilla="v1" brillo={0.3} cantidad={50} />
      <div style={{ position: 'absolute', left: 960 - m.anchoTotal / 2, top: 540 - m.altoTotal / 2, width: m.anchoTotal, transform: `translateY(${(1 - e) * 900 + Math.sin(f / 36) * 7}px) rotate(${Math.sin(f / 50) * 1.2}deg) scale(${(0.8 + 0.2 * e) * golpeDe(tv, tq, [8.01])})` }}>
        <Dispositivo tipo="celular" ruta="demo/vivo.mp4" alto={900} desde={0.5} vel={1.15} zooms={[{ t0: 2.2, t1: 7.4, x: 195, y: 300, k: 1.3 }]} />
      </div>
      <Sello vivo texto="En vivo · Open-Meteo" style={{ left: 960 + m.anchoTotal / 2 - 40, top: 70, fontSize: 26, padding: '12px 22px' }} />
      <Titulo texto="Funciona hoy, en vivo" sub="Con el pronóstico de esta noche" desde={8} />
      <div style={{ position: 'absolute', left: 80, top: 330, width: 560, display: 'flex', flexDirection: 'column', gap: 22 }}>
        <Tarjeta texto="GFS de hoy" sub="Descargado de Open-Meteo" desde={30} />
        <Tarjeta texto="El mismo modelo de Kaggle" sub="Con los mismos pesos" desde={60} />
        <Tarjeta texto="Mapa de 3 km en segundos" sub="Temperatura, humedad y viento" desde={90} />
        <Tarjeta texto="Diciembre: casi no hiela" sub="Por eso el caso es de julio de 2024" desde={200} color="#8fd0ff" />
      </div>
      <div style={{ position: 'absolute', right: 90, top: 380, width: 470, padding: '30px 34px', borderRadius: 26, background: 'rgba(8,16,32,.78)', border: '2px solid #f0a23a', boxShadow: '0 18px 44px rgba(0,0,0,.5)', color: '#fff', opacity: interpolate(f, [60, 72], [0, 1], C), transform: `scale(${0.9 + 0.1 * interpolate(f, [60, 74], [0, 1], C)})` }}>
        <div style={{ font: `600 30px/1.2 ${F}`, opacity: 0.85 }}>Kaggle · score público</div>
        <div style={{ font: `800 104px/1.05 ${F}`, color: '#ffd28a', letterSpacing: -2 }}>{(Number(SCORE_PUBLICO) * n).toFixed(5)}</div>
        <div style={{ font: `500 26px/1.3 ${F}`, opacity: 0.85, marginTop: 8 }}>El mismo modelo que carga la app</div>
        <div style={{ marginTop: 18, height: 14, borderRadius: 7, background: 'rgba(255,255,255,.16)', overflow: 'hidden' }}>
          <div style={{ width: `${Number(SCORE_PUBLICO) * 100 * n}%`, height: '100%', background: 'linear-gradient(90deg,#f0a23a,#ffd28a)' }} />
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', font: `500 20px ${F}`, opacity: 0.7, marginTop: 6 }}><span>0 · climatología</span><span>1 · perfecto</span></div>
      </div>
      {f > dur - 1 && null}
    </AbsoluteFill>
  );
};
