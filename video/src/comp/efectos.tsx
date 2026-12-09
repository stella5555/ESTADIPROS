import React, { useMemo } from 'react';
import { AbsoluteFill, interpolate, random, spring, useCurrentFrame, useVideoConfig } from 'remotion';

// ---------- Nieve en capas con glow ----------
// capa 0 = lejos (chica, lenta, borrosa) · 2 = delante del personaje (grande, rápida, desenfocada)
export const Nieve: React.FC<{ capa?: 0 | 1 | 2; cantidad?: number; viento?: number; semilla?: string; brillo?: number }> = ({
  capa = 1, cantidad, viento = 1, semilla = 'n', brillo = 1,
}) => {
  const f = useCurrentFrame();
  const { width: W, height: H } = useVideoConfig();
  const n = cantidad ?? [220, 120, 26][capa];
  const tam = [2.2, 4.5, 14][capa];
  const vel = [1.2, 2.4, 5.5][capa];
  const blur = [0.6, 0.4, 5][capa];
  const copos = useMemo(
    () => Array.from({ length: n }, (_, i) => ({
      x: random(`${semilla}x${capa}${i}`) * W,
      y: random(`${semilla}y${capa}${i}`) * H,
      r: tam * (0.5 + random(`${semilla}r${capa}${i}`)),
      fase: random(`${semilla}f${capa}${i}`) * Math.PI * 2,
      v: vel * (0.7 + 0.6 * random(`${semilla}v${capa}${i}`)),
    })),
    [n, capa, semilla, W, H, tam, vel],
  );
  return (
    <AbsoluteFill style={{ pointerEvents: 'none', filter: `blur(${blur}px)` }}>
      <svg width={W} height={H}>
        {copos.map((c, i) => {
          const y = (c.y + f * c.v) % (H + 40) - 20;
          const x = ((c.x + f * c.v * 0.6 * viento + Math.sin(f / 30 + c.fase) * 18) % (W + 40) + W + 40) % (W + 40) - 20;
          return <circle key={i} cx={x} cy={y} r={c.r} fill="#fff" opacity={0.85 * brillo} style={{ filter: 'drop-shadow(0 0 6px rgba(220,235,255,.9))' }} />;
        })}
      </svg>
    </AbsoluteFill>
  );
};

// ---------- Parallax 2.5D con empuje lento de cámara ----------
export type Capa = { prof: number; nodo: React.ReactNode; desenfoque?: number };
export const Parallax: React.FC<{ capas: Capa[]; empuje?: number; deriva?: number; duracion: number }> = ({ capas, empuje = 0.08, deriva = 40, duracion }) => {
  const f = useCurrentFrame();
  const t = interpolate(f, [0, duracion], [0, 1], { extrapolateRight: 'clamp', easing: (x) => 1 - Math.pow(1 - x, 2) });
  return (
    <AbsoluteFill style={{ overflow: 'hidden' }}>
      {capas.map((c, i) => (
        <AbsoluteFill
          key={i}
          style={{
            transform: `translateX(${-deriva * t * c.prof}px) scale(${1.06 + empuje * t * c.prof})`,
            filter: c.desenfoque ? `blur(${c.desenfoque}px)` : undefined,
          }}
        >
          {c.nodo}
        </AbsoluteFill>
      ))}
    </AbsoluteFill>
  );
};

// ---------- Gradación de color + viñeta + grano (solo escenas animadas) ----------
const GRADOS = {
  frio: 'linear-gradient(180deg, rgba(20,50,110,.35), rgba(5,15,40,.45))',
  calido: 'linear-gradient(180deg, rgba(255,170,80,.18), rgba(90,40,10,.25))',
  dorado: 'linear-gradient(180deg, rgba(255,210,120,.25), rgba(200,120,40,.15))',
  ninguno: 'transparent',
};
export type Tono = keyof typeof GRADOS;

export const Grado: React.FC<{ de: Tono; a?: Tono; progreso?: number; grano?: boolean }> = ({ de, a, progreso = 0, grano = true }) => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      <AbsoluteFill style={{ background: GRADOS[de], mixBlendMode: 'soft-light', opacity: 1 - (a ? progreso : 0) }} />
      {a && <AbsoluteFill style={{ background: GRADOS[a], mixBlendMode: 'soft-light', opacity: progreso }} />}
      <AbsoluteFill style={{ background: 'radial-gradient(ellipse at center, transparent 55%, rgba(0,0,0,.55) 100%)' }} />
      {grano && (
        <AbsoluteFill style={{ opacity: 0.09, mixBlendMode: 'overlay' }}>
          <svg width="100%" height="100%">
            <filter id={`g${f % 6}`}>
              <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed={f % 6} />
            </filter>
            <rect width="100%" height="100%" filter={`url(#g${f % 6})`} />
          </svg>
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
};

// ---------- Trama de puntos (halftone) + desfase de color para momentos de acción ----------
export const Comic: React.FC<{ fuerza: number }> = ({ fuerza }) =>
  fuerza <= 0 ? null : (
    <AbsoluteFill style={{ pointerEvents: 'none', opacity: fuerza }}>
      <AbsoluteFill style={{ backgroundImage: 'radial-gradient(rgba(0,0,0,.55) 28%, transparent 30%)', backgroundSize: '9px 9px', mixBlendMode: 'multiply' }} />
      <AbsoluteFill style={{ boxShadow: `inset ${14 * fuerza}px 0 0 rgba(255,40,90,.25), inset ${-14 * fuerza}px 0 0 rgba(0,200,255,.25)` }} />
    </AbsoluteFill>
  );

// ---------- Ráfaga de viento con nieve: transición que barre de izquierda a derecha ----------
// p de 0 a 1. Devuelve el % de pantalla revelado para usarlo como máscara de la escena entrante.
export const Rafaga: React.FC<{ p: number }> = ({ p }) => {
  const { width: W, height: H } = useVideoConfig();
  const frente = interpolate(p, [0, 1], [-0.3, 1.3]) * W;
  const copos = useMemo(() => Array.from({ length: 260 }, (_, i) => ({ y: random(`ry${i}`) * H, d: random(`rd${i}`) * 420, l: 30 + random(`rl${i}`) * 140, a: random(`ra${i}`) })), [H]);
  if (p <= 0 || p >= 1) return null;
  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      <AbsoluteFill style={{ background: `linear-gradient(90deg, transparent ${frente - 520}px, rgba(235,245,255,.75) ${frente - 120}px, rgba(255,255,255,.95) ${frente}px, transparent ${frente + 140}px)` }} />
      <svg width={W} height={H} style={{ position: 'absolute', filter: 'blur(1.5px)' }}>
        {copos.map((c, i) => (
          <line key={i} x1={frente - c.d} y1={c.y} x2={frente - c.d + c.l} y2={c.y - c.l * 0.12} stroke="#fff" strokeWidth={2 + c.a * 3} strokeLinecap="round" opacity={0.5 + c.a * 0.5} style={{ filter: 'drop-shadow(0 0 8px #dff)' }} />
        ))}
      </svg>
    </AbsoluteFill>
  );
};

// Spring de entrada reutilizable (nunca lineal).
export const useEntrada = (retraso = 0, damping = 18) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: f - retraso, fps, config: { damping, mass: 0.9 } });
};
