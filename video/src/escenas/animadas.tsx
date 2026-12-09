// Escenas animadas (Dramatización): 1, 2 y 5.
// Clips de Seedance en public/clips_ia/escena_X.mp4 (720p, se escalan a 1080p con grano encima)
// e imágenes pintadas en public/personajes/escena_X_completa.png (proyecto "Qasa" de Higgsfield).
import React from 'react';
import { AbsoluteFill, Freeze, OffthreadVideo, Sequence, interpolate, staticFile, useCurrentFrame } from 'remotion';
import { Imagen, Placeholder, tiene } from '../comp/assets';
import { Comic, Grado, Nieve, Parallax, Rafaga, Tono } from '../comp/efectos';
import { Dramatizacion, Rotulo, Celular } from '../comp/ui';
import { s } from '../datos';

type P = { dur: number };
const CLIP_FPS = 24; // Seedance entrega 24 fps, 6.04 s

// Clip de IA escalado a pantalla completa. `vel` < 1 lo hace más lento; al acabar se congela en su último cuadro.
// `hasta` corta el clip en ese segundo (p. ej. b solo usa los primeros 3.5 s).
const Clip: React.FC<{ ruta: string; dur: number; vel?: number; hasta?: number; tono?: Tono; empuje?: number }> = ({ ruta, dur, vel = 1, hasta = 6, tono = 'frio', empuje = 0.04 }) => {
  const f = useCurrentFrame();
  if (!tiene(ruta)) return <Placeholder etiqueta={ruta} tono={tono === 'ninguno' ? 'neutro' : tono} />;
  const usable = s(hasta / vel); // frames de composición que dura el clip a esa velocidad
  const ultimo = Math.floor((hasta - 0.08) * CLIP_FPS);
  // Empuje suave extra (spring-like ease-out) para que el congelado final no se sienta quieto
  const k = interpolate(f, [0, dur], [1, 1 + empuje], { extrapolateRight: 'clamp', easing: (x) => 1 - Math.pow(1 - x, 2) });
  const estilo: React.CSSProperties = { width: '100%', height: '100%', objectFit: 'cover' };
  return (
    <AbsoluteFill style={{ transform: `scale(${k})` }}>
      {f < usable ? (
        <OffthreadVideo src={staticFile(ruta)} muted playbackRate={vel} style={estilo} />
      ) : (
        <Freeze frame={Math.floor(ultimo / vel * (30 / CLIP_FPS))}>
          <OffthreadVideo src={staticFile(ruta)} muted playbackRate={vel} style={estilo} />
        </Freeze>
      )}
    </AbsoluteFill>
  );
};

// Imagen pintada completa con parallax falso (dos capas de la misma imagen: fondo desenfocado y nítida al frente).
export const Pintada: React.FC<{ ruta: string; dur: number; tono?: Tono; origen?: string }> = ({ ruta, dur, tono = 'frio', origen = '50% 50%' }) => (
  <Parallax duracion={dur} empuje={0.09} deriva={30} capas={[
    { prof: 0.4, desenfoque: 6, nodo: <Imagen ruta={ruta} tono={tono === 'ninguno' ? 'neutro' : tono} style={{ transformOrigin: origen }} /> },
    { prof: 0.8, nodo: <Imagen ruta={ruta} tono={tono === 'ninguno' ? 'neutro' : tono} style={{ transformOrigin: origen, WebkitMaskImage: 'radial-gradient(70% 75% at 50% 60%, #000 55%, transparent 80%)', maskImage: 'radial-gradient(70% 75% at 50% 60%, #000 55%, transparent 80%)' }} /> },
  ]} />
);

// Chispas cálidas del fogón (misma técnica que la nieve, en ámbar)
const Chispas: React.FC = () => (
  <AbsoluteFill style={{ filter: 'sepia(1) saturate(6) hue-rotate(-15deg)', mixBlendMode: 'screen', opacity: 0.7 }}>
    <Nieve capa={0} cantidad={60} viento={-0.4} semilla="chispa" />
  </AbsoluteFill>
);

// ---------- 1 · La noche que hiela (0:00 a 0:30) ----------
// a (casa en la nevada) → ¡pum! b (la puerta, primeros 3.5 s) → c (la mamá frente a la chacra helada)
const A_FIN = 8, B_FIN = 11.5;
export const E1: React.FC<P> = ({ dur }) => {
  const f = useCurrentFrame();
  const pum = s(A_FIN);
  const golpe = interpolate(f, [pum, pum + 3, pum + 18], [0, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const sacudida = golpe * 14 * Math.sin(f * 2.3);
  const cDesde = s(B_FIN);
  return (
    <AbsoluteFill style={{ background: '#050b18' }}>
      <AbsoluteFill style={{ transform: `translate(${sacudida}px, ${sacudida * 0.4}px)` }}>
        <Sequence durationInFrames={pum} name="a">
          <Clip ruta="clips_ia/escena_a.mp4" dur={pum} vel={0.75} />
        </Sequence>
        <Sequence from={pum} durationInFrames={cDesde - pum} name="b">
          <Clip ruta="clips_ia/escena_b.mp4" dur={cDesde - pum} hasta={3.5} empuje={0.02} />
        </Sequence>
        <Sequence from={cDesde} name="c">
          <Clip ruta="clips_ia/escena_c.mp4" dur={dur - cDesde} vel={0.5} empuje={0.06} />
        </Sequence>
        <Nieve capa={0} semilla="a0" viento={f >= pum ? 2 : 1} brillo={0.6} />
        <Nieve capa={1} semilla="a1" viento={f >= pum && f < cDesde ? 2.4 : 1.1} />
        <Nieve capa={2} semilla="a2" viento={f >= pum && f < cDesde ? 2.6 : 1.2} />
      </AbsoluteFill>
      <Comic fuerza={golpe} />
      <Grado de="frio" />
      <Rafaga p={interpolate(f, [cDesde - s(0.5), cDesde + s(0.5)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })} />
      <Rotulo texto="Cordillera Blanca, Áncash" sub="4,000 m · de noche" op={interpolate(f, [s(1.5), s(2.5), s(6.5), s(7.5)], [0, 1, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })} />
      <Dramatizacion />
    </AbsoluteFill>
  );
};

// ---------- 2 · La radio y el aplicativo (0:30 a 0:45) → match cut al celular ----------
// d (cocina, la radio) → e (la niña muestra el celular; el clip termina con el celular en blanco) → zoom a la pantalla
const D_FIN = 7;
export const E2: React.FC<P> = ({ dur }) => {
  const f = useCurrentFrame();
  const eDesde = s(D_FIN);
  const cut = eDesde + s(6 / 0.8); // fin del clip e a 0.8x
  const calor = interpolate(f, [eDesde, cut], [0.2, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  // Match cut: entrar a la pantalla del celular (en el último cuadro de e está en ~53 %, 57 %)
  const p = interpolate(f, [cut, dur], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const e = p * p * (3 - 2 * p);
  return (
    <AbsoluteFill style={{ background: '#0a0d16' }}>
      <Sequence durationInFrames={eDesde} name="d">
        <Pintada ruta="personajes/escena_d_completa.png" dur={eDesde} tono="calido" origen="55% 60%" />
        <Chispas />
      </Sequence>
      <Sequence from={eDesde} name="e">
        <AbsoluteFill style={{ transform: `scale(${1 + e * 7})`, transformOrigin: '53% 57%' }}>
          <Clip ruta="clips_ia/escena_e.mp4" dur={dur - eDesde} vel={0.8} tono="calido" empuje={0} />
          {/* Resplandor de la pantalla */}
          <AbsoluteFill style={{ background: `radial-gradient(14% 20% at 53% 57%, rgba(255,215,150,${0.35 * calor}), transparent)`, mixBlendMode: 'screen' }} />
        </AbsoluteFill>
      </Sequence>
      <Grado de="frio" a="calido" progreso={calor} grano={p < 0.7} />
      <Rafaga p={interpolate(f, [eDesde - s(0.5), eDesde + s(0.5)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })} />
      {/* La pantalla en blanco llena el cuadro y se convierte en la app */}
      <AbsoluteFill style={{ background: '#fff7ea', opacity: interpolate(p, [0.55, 1], [0, 1], { extrapolateLeft: 'clamp' }) }} />
      {p < 0.6 && <Dramatizacion />}
    </AbsoluteFill>
  );
};

// ---------- 5 · Tapan la papa, la noche y el amanecer (2:25 a 2:40) ----------
// f (atardecer, tapan con paja) → el cielo se vuelve noche → g (amanecer dorado, papa sana) → toma real del reporte
const F_FIN = 6.5, G_FIN = 11;
export const E5: React.FC<P> = ({ dur }) => {
  const f = useCurrentFrame();
  const gDesde = s(F_FIN), fin = s(G_FIN);
  // Noche que cae sobre f y amanecer que entra con g
  const noche = interpolate(f, [s(3), gDesde], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const dia = interpolate(f, [gDesde, gDesde + s(1.5)], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const oscuro = f < gDesde ? noche : dia;
  return (
    <AbsoluteFill style={{ background: '#1a1208' }}>
      <Sequence durationInFrames={gDesde} name="f">
        <Pintada ruta="personajes/escena_f_completa.png" dur={gDesde} tono="frio" origen="40% 60%" />
      </Sequence>
      <Sequence from={gDesde} durationInFrames={fin - gDesde} name="g">
        <Clip ruta="clips_ia/escena_g.mp4" dur={fin - gDesde} vel={1.2} tono="dorado" empuje={0.02} />
      </Sequence>
      {f < fin && (
        <>
          <AbsoluteFill style={{ background: 'linear-gradient(180deg, rgba(8,14,40,.85), rgba(10,20,50,.6))', opacity: oscuro * 0.8 }} />
          {oscuro > 0.3 && <Nieve capa={0} semilla="f" brillo={oscuro} viento={0.4} />}
          {oscuro > 0.3 && <Nieve capa={1} semilla="f1" brillo={oscuro * 0.8} viento={0.4} />}
          <Grado de="frio" a="dorado" progreso={f < gDesde ? 0 : 1 - dia} />
          <Dramatizacion />
        </>
      )}
      {f >= fin && (
        <AbsoluteFill style={{ background: 'radial-gradient(circle at 50% 40%, #f3d9a4, #b9853f)' }}>
          <Sequence from={fin}>
            <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center' }}>
              <Celular ruta="demo/caso_reporte.mp4" escala={0.95} />
            </AbsoluteFill>
          </Sequence>
        </AbsoluteFill>
      )}
      <Rafaga p={interpolate(f, [0, s(0.8)], [0.4, 1], { extrapolateRight: 'clamp' })} />
      <Rafaga p={interpolate(f, [fin - s(0.4), fin + s(0.4)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })} />
    </AbsoluteFill>
  );
};
