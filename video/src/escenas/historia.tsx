// La historia (Dramatización): gancho, llega a la familia, la vida cambia, al municipio y la ayuda llega.
// Cada plano usa el clip de Higgsfield si está en public/clips_ia/ y, si no, la imagen más parecida con parallax
// (escena_f, i, j, k y l pueden llegar después: al copiarlas y volver a renderizar, entran solas).
import React from 'react';
import { AbsoluteFill, Freeze, OffthreadVideo, interpolate, staticFile, useCurrentFrame } from 'remotion';
import { tiene } from '../comp/assets';
import { Comic, Grado, Nieve } from '../comp/efectos';
import { Dramatizacion } from '../comp/ui';
import { C, FondoBorroso, Paja, Planos, Rejilla, Tarjeta, Titulo, Toma } from '../comp/trans';
import { Dispositivo, medidas } from '../comp/dispositivos';

type P = { dur: number };
const CL = (x: string) => `clips_ia/escena_${x}.mp4`;
const IM = (x: string) => `fondos/${x}.jpg`;

const Chispas: React.FC = () => (
  <AbsoluteFill style={{ filter: 'sepia(1) saturate(6) hue-rotate(-15deg)', mixBlendMode: 'screen', opacity: 0.7 }}>
    <Nieve capa={0} cantidad={50} viento={-0.4} semilla="chispa" />
  </AbsoluteFill>
);

// ---------- Gancho (0:00 a 0:10): nevada → la puerta de golpe → chacra quemada → la mamá abatida ----------
export const Gancho: React.FC<P> = () => {
  const f = useCurrentFrame();
  const pum = 78;
  const golpe = interpolate(f, [pum, pum + 2, pum + 20], [0, 1, 0], C);
  const sx = golpe * 22 * Math.sin(f * 2.3), sy = golpe * 12 * Math.cos(f * 3.1);
  const ventisca = f >= pum && f < 150;
  return (
    <AbsoluteFill style={{ background: '#050b18' }}>
      <AbsoluteFill style={{ transform: `translate(${sx}px, ${sy}px) scale(${1 + golpe * 0.05})` }}>
        <Planos planos={[
          { dur: pum, nodo: <Toma clip={CL('a')} desde={0.4} ck0={1.0} ck1={1.12} img={IM('a')} dur={pum} /> },
          { dur: 72, entra: 'zoom', nodo: <Toma clip={CL('b')} desde={0} ck0={1.08} ck1={1.02} img={IM('b')} dur={72} /> },
          { dur: 75, entra: 'nieve', nodo: <Toma clip={CL('c')} desde={0.2} vel={0.9} ck0={1.0} ck1={1.1} img={IM('c')} dur={75} /> },
          { dur: 75, entra: 'zoom', nodo: <Toma clip={CL('c')} desde={2.6} vel={0.9} ck0={1.75} ck1={1.95} corigen="60% 80%" img={IM('c')} k0={1.75} k1={1.95} origen="60% 80%" dur={75} /> },
        ]} />
        <Nieve capa={0} semilla="a0" viento={ventisca ? 2.2 : 1} brillo={0.6} />
        <Nieve capa={1} semilla="a1" viento={ventisca ? 2.6 : 1.1} />
        <Nieve capa={2} semilla="a2" viento={ventisca ? 2.8 : 1.2} />
      </AbsoluteFill>
      <Comic fuerza={golpe} />
      <Grado de="frio" grano={false} />
      <Titulo texto="Otra vez, la helada" sub="Cordillera Blanca, Áncash · 4,000 m" desde={8} />
      <Dramatizacion />
    </AbsoluteFill>
  );
};

// ---------- Llega a la familia (1:25 a 1:30): radio → la niña con el celular → zoom dentro de la pantalla ----------
export const Familia: React.FC<P> = ({ dur }) => {
  const f = useCurrentFrame();
  const eDesde = 48, zoomDesde = 116;
  const p = interpolate(f, [zoomDesde, dur - 1], [0, 1], C);
  const e = p * p * p;
  const estilo: React.CSSProperties = { width: '100%', height: '100%', objectFit: 'cover' };
  const hayE = tiene(CL('e'));
  return (
    <AbsoluteFill style={{ background: '#0a0d16' }}>
      <Planos planos={[
        { dur: eDesde, nodo: <><Toma img={IM('d')} k0={1.55} k1={1.8} origen="46% 52%" dur={eDesde} /><Chispas /></> },
        { dur: zoomDesde - eDesde, entra: 'whip', nodo: <Toma clip={CL('e')} desde={3.55} ck0={1.0} ck1={1.06} img={IM('e')} k0={1.0} k1={1.06} dx={0} dur={zoomDesde - eDesde} /> },
        // Match cut: la cámara entra a la pantalla del celular (último cuadro del clip e: pantalla en ~53 %, 57 %)
        { dur: dur - zoomDesde, nodo: (
          <AbsoluteFill style={{ transform: `scale(${1.06 + e * 9})`, transformOrigin: '53% 57%' }}>
            {hayE ? <Freeze frame={0}><OffthreadVideo src={staticFile(CL('e'))} muted trimBefore={Math.round(5.86 * 30)} style={estilo} /></Freeze> : <Toma img={IM('e')} k0={1} k1={1} dx={0} dur={1} />}
          </AbsoluteFill>
        ) },
      ]} />
      <Grado de="calido" grano={false} />
      <AbsoluteFill style={{ background: '#fff7ea', opacity: interpolate(p, [0.45, 1], [0, 1], C) }} />
      {p < 0.3 && <Titulo texto="6:00 p. m. · Chavín de Huántar" sub="Llega el aviso a la familia" desde={5} />}
      {p < 0.5 && <Dramatizacion />}
    </AbsoluteFill>
  );
};

// ---------- La vida cambia (2:25 a 2:40): salida del teléfono → tapan la papa → amanecer, papa sana → vecinos ----------
export const VidaCambia: React.FC<P> = ({ dur }) => {
  const f = useCurrentFrame();
  const noche = interpolate(f, [120, 163, 168, 200], [0, 0.72, 0.72, 0], C);
  // El celular con la alerta se aleja y queda la historia a pantalla completa
  const ps = interpolate(f, [0, 30], [0, 1], C), es = ps * ps;
  const m = medidas('celular', 900);
  return (
    <AbsoluteFill style={{ background: '#1a1208' }}>
      <Planos planos={[
        { dur: 85, nodo: <><Toma clip={CL('f')} desde={0} img={IM('f')} k0={1.04} k1={1.14} dur={85} /><Paja /></> },
        { dur: 80, entra: 'zoom', nodo: <><Toma clip={CL('f')} desde={3} ck0={1.3} ck1={1.4} corigen="60% 55%" img={IM('f')} k0={1.6} k1={1.78} origen="66% 58%" dur={80} /><Paja cantidad={60} /></> },
        { dur: 85, entra: 'nieve', nodo: <Toma clip={CL('g')} desde={0.1} ck0={1.0} ck1={1.1} img={IM('g')} dur={85} /> },
        { dur: 80, entra: 'zoom', nodo: <Toma clip={CL('g')} desde={2.95} ck0={1.5} ck1={1.62} corigen="46% 66%" img={IM('g')} k0={1.5} k1={1.62} origen="46% 66%" dur={80} /> },
        { dur: 60, entra: 'whip', nodo: <Toma clip={CL('i')} desde={0.2} img={IM('h')} k0={1.5} k1={1.66} origen="78% 30%" dx={70} dur={60} /> },
        { dur: dur - 390, entra: 'zoom', nodo: <Toma clip={CL('i')} desde={3} img={IM('g')} espejo k0={1.25} k1={1.4} origen="70% 45%" dur={dur - 390} /> },
      ]} />
      <AbsoluteFill style={{ background: 'linear-gradient(180deg, rgba(8,14,40,.9), rgba(10,20,50,.7))', opacity: noche }} />
      {noche > 0.25 && <Nieve capa={1} semilla="vn" brillo={noche} viento={0.5} />}
      <Grado de="dorado" grano={false} />
      {f < 32 && (
        <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', opacity: 1 - es }}>
          <div style={{ transform: `translate(${es * 520}px, ${es * 260}px) scale(${1.5 - es * 1.0}) rotate(${es * 14}deg)`, width: m.anchoTotal }}>
            <Dispositivo tipo="celular" ruta="demo/caso_chacra.mp4" alto={900} desde={8.6} congelar sinToques />
          </div>
        </AbsoluteFill>
      )}
      {f < 165 && <Titulo texto="Protegieron a tiempo" sub="Paja sobre la papa, antes de las 9 p. m." desde={22} />}
      {f >= 172 && f < 330 && <Titulo texto="Amanece: la papa está sana" desde={176} />}
      {f >= 330 && <Titulo texto="Los vecinos también protegieron" desde={334} />}
      <Dramatizacion />
    </AbsoluteFill>
  );
};

// ---------- Al municipio (2:50 a 3:00): oficina → laptop en blanco → zoom dentro de la pantalla ----------
export const ALTO_LAPTOP = 640; // alto de la pantalla de la laptop en el bloque del municipio (el match cut lo necesita)
export const AlMunicipio: React.FC<P> = ({ dur }) => {
  const f = useCurrentFrame();
  const lap = 160;
  const m = medidas('laptop', ALTO_LAPTOP);
  const K = 1920 / m.w; // la pantalla llena el cuadro
  const p = interpolate(f, [dur - 20, dur - 1], [0, 1], C), e = p * p * p;
  const entra = interpolate(f, [lap, lap + 12], [0, 1], C), ee = 1 - Math.pow(1 - entra, 3);
  return (
    <AbsoluteFill style={{ background: '#1a1208' }}>
      <Planos planos={[
        { dur: 80, nodo: <Toma clip={CL('j')} desde={0.1} img={IM('h')} k0={1.04} k1={1.14} dur={80} /> },
        { dur: 80, entra: 'zoom', nodo: <Toma clip={CL('j')} desde={2.9} ck0={1.25} ck1={1.35} img={IM('h')} k0={1.75} k1={1.9} origen="20% 50%" dur={80} /> },
        { dur: dur - lap, entra: 'whip', nodo: <><FondoBorroso clip={CL('j')} desde={3} img={IM('h')} oscuro={0.55} /><Rejilla /></> },
      ]} />
      {f < lap && <Grado de="dorado" grano={false} />}
      {f >= lap && (
        <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center' }}>
          <div style={{ transform: `translateY(${(1 - ee) * 500 + e * m.base * K * 0.3}px) scale(${(0.8 + 0.2 * ee) * (1 + (K * 1.02 - 1) * e)})` }}>
            <Dispositivo tipo="laptop" ruta="demo/caso_municipio.mp4" alto={ALTO_LAPTOP} desde={0} congelar sinToques velo={interpolate(f, [lap + 40, lap + 70], [1, 0], C)} />
          </div>
        </AbsoluteFill>
      )}
      {f < lap && <Titulo texto="7:00 a. m. · Municipalidad distrital" sub="A la mañana siguiente" desde={6} />}
      {f >= lap && p < 0.2 && <Titulo texto="Abren la misma predicción" desde={lap + 8} />}
      {f < lap && <Dramatizacion />}
    </AbsoluteFill>
  );
};

// ---------- La ayuda llega (3:45 a 4:00): cargan el camión → llega a la puna → reciben frazadas y heno ----------
export const AyudaLlega: React.FC<P> = ({ dur }) => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: '#1a1208' }}>
      <Planos planos={[
        { dur: 85, nodo: <Toma clip={CL('k')} desde={0.1} img={IM('h')} k0={2.0} k1={2.2} origen="84% 78%" dur={85} /> },
        { dur: 80, entra: 'zoom', nodo: <Toma clip={CL('k')} desde={3} ck0={1.2} ck1={1.3} img={IM('h')} k0={1.45} k1={1.6} origen="95% 62%" dur={80} /> },
        { dur: 85, entra: 'whip', nodo: <Toma clip={CL('l')} desde={0.1} img={IM('h')} k0={1.25} k1={1.4} origen="72% 30%" dx={90} dur={85} /> },
        { dur: 75, entra: 'nieve', nodo: <Toma clip={CL('l')} desde={2.4} ck0={1.15} ck1={1.25} img={IM('g')} k0={1.06} k1={1.18} dur={75} /> },
        { dur: 62, entra: 'zoom', nodo: <Toma clip={CL('l')} desde={4.0} vel={0.9} ck0={1.35} ck1={1.45} img={IM('g')} k0={1.6} k1={1.75} origen="42% 66%" dur={62} /> },
        { dur: dur - 387, entra: 'whip', nodo: <Toma clip={CL('l')} desde={4.6} vel={0.6} img={IM('g')} k0={1.7} k1={1.85} origen="64% 62%" dur={dur - 387} /> },
      ]} />
      <Grado de="dorado" grano={false} />
      {f < 250 && <Titulo texto="La ayuda sale primero" sub="Frazadas, heno y kit veterinario" desde={10} />}
      {f >= 258 && <Titulo texto="Llega a quien más la necesita" desde={262} />}
      {f >= 110 && f < 250 && <div style={{ position: 'absolute', left: 70, bottom: 90 }}><Tarjeta texto="Primero la puna" sub="Así lo ordenó la app" desde={110} hasta={250} /></div>}
      <Dramatizacion />
    </AbsoluteFill>
  );
};
