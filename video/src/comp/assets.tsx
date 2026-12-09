import React from 'react';
import { Img, OffthreadVideo, Audio, staticFile, AbsoluteFill } from 'remotion';
import lista from '../assets.json';

const hay = new Set<string>(lista as string[]);
export const tiene = (ruta: string) => hay.has(ruta);

// Primera ruta que exista (permite .png/.webp/.jpg indistintamente).
export const primera = (...rutas: string[]) => rutas.find(tiene);

type Ph = { etiqueta: string; tono?: 'frio' | 'calido' | 'dorado' | 'neutro' };
const TONOS = {
  frio: ['#0b1a33', '#1d3b66'],
  calido: ['#2a1708', '#7a3f12'],
  dorado: ['#3b2a10', '#c98b2e'],
  neutro: ['#14171c', '#2a3038'],
};

// Placeholder elegante: degradado del tono de la escena + rótulo discreto.
export const Placeholder: React.FC<Ph & { style?: React.CSSProperties }> = ({ etiqueta, tono = 'frio', style }) => {
  const [a, b] = TONOS[tono];
  return (
    <AbsoluteFill style={{ background: `radial-gradient(120% 90% at 50% 35%, ${b}, ${a})`, ...style }}>
      <div
        style={{
          position: 'absolute', left: 40, bottom: 36, padding: '8px 16px', borderRadius: 999,
          border: '1px dashed rgba(255,255,255,.35)', color: 'rgba(255,255,255,.6)',
          font: '500 20px/1.2 "Segoe UI", system-ui, sans-serif', letterSpacing: 0.5,
        }}
      >
        Falta: {etiqueta}
      </div>
    </AbsoluteFill>
  );
};

export const Imagen: React.FC<{ ruta: string; tono?: Ph['tono']; style?: React.CSSProperties; fit?: 'cover' | 'contain' }> = ({ ruta, tono, style, fit = 'cover' }) =>
  tiene(ruta) ? (
    <Img src={staticFile(ruta)} style={{ width: '100%', height: '100%', objectFit: fit, ...style }} />
  ) : (
    <Placeholder etiqueta={ruta} tono={tono} style={style} />
  );

export const Video: React.FC<{ ruta: string; tono?: Ph['tono']; style?: React.CSSProperties; muted?: boolean; volume?: number }> = ({ ruta, tono, style, muted, volume }) =>
  tiene(ruta) ? (
    <OffthreadVideo src={staticFile(ruta)} muted={muted} volume={volume} style={{ width: '100%', height: '100%', objectFit: 'cover', ...style }} />
  ) : (
    <Placeholder etiqueta={ruta} tono={tono} style={style} />
  );

export const Sonido: React.FC<{ ruta: string; volume?: number; loop?: boolean }> = ({ ruta, volume = 1, loop }) =>
  tiene(ruta) ? <Audio src={staticFile(ruta)} volume={volume} loop={loop} /> : null;
