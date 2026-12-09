// Marcos de dispositivo (celular, tablet, laptop) con la grabación real de la app: sombra, reflejo, círculo en cada toque
// y zoom a lo importante. Los toques salen de src/toques.json (los escribe grabar_demo.py, en px del viewport).
import React from 'react';
import { Freeze, OffthreadVideo, interpolate, staticFile, useCurrentFrame } from 'remotion';
import { Placeholder, tiene } from './assets';
import toquesJson from '../toques.json';

export type Tipo = 'celular' | 'tablet' | 'laptop';
export const VP: Record<Tipo, { w: number; h: number }> = { celular: { w: 390, h: 844 }, tablet: { w: 820, h: 1180 }, laptop: { w: 1440, h: 900 } };
export type Toque = { t: number; x: number; y: number };
export const TOQUES = toquesJson as Record<string, Toque[]>;
export const toquesDe = (clave: string): Toque[] => TOQUES[clave] ?? [];
// Zoom a una zona de la pantalla (x, y en px del viewport; k = aumento) entre t0 y t1 (segundos de la grabación).
export type ZoomV = { t0: number; t1: number; x: number; y: number; k: number };
const C = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

export const medidas = (tipo: Tipo, alto: number) => {
  const w = (alto * VP[tipo].w) / VP[tipo].h;
  const b = tipo === 'celular' ? alto * 0.017 : tipo === 'tablet' ? alto * 0.03 : alto * 0.028;
  const base = tipo === 'laptop' ? alto * 0.055 : 0;
  return { w, b, base, anchoTotal: w + 2 * b + (tipo === 'laptop' ? w * 0.16 : 0), altoTotal: alto + 2 * b + base };
};

export const Dispositivo: React.FC<{
  tipo: Tipo; ruta: string; alto: number; desde?: number; vel?: number; clave?: string; zooms?: ZoomV[]; congelar?: boolean; velo?: number; sinToques?: boolean;
}> = ({ tipo, ruta, alto, desde = 0, vel = 1, clave, zooms = [], congelar, velo = 0, sinToques }) => {
  const f = useCurrentFrame();
  const t = congelar ? desde : desde + (f / 30) * vel;
  const { w, b, base } = medidas(tipo, alto);
  const k = w / VP[tipo].w;
  const lista = sinToques ? [] : toquesDe(clave ?? ruta.replace(/^demo\//, '').replace(/\.mp4$/, ''));
  // Zoom a lo importante
  let z = 1, zx = 50, zy = 50;
  for (const q of zooms) {
    const p = interpolate(t, [q.t0, q.t0 + 0.3, q.t1 - 0.3, q.t1], [0, 1, 1, 0], C);
    if (p > 0) { const e = p * p * (3 - 2 * p); z = 1 + (q.k - 1) * e; zx = (q.x / VP[tipo].w) * 100; zy = (q.y / VP[tipo].h) * 100; }
  }
  const video = tiene(ruta)
    ? <OffthreadVideo src={staticFile(ruta)} muted trimBefore={Math.round(desde * 30)} playbackRate={vel} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
    : <Placeholder etiqueta={ruta} tono="neutro" />;
  const radio = tipo === 'celular' ? alto * 0.052 : tipo === 'tablet' ? alto * 0.026 : 10;
  const pantalla = (
    <div style={{ position: 'relative', width: w, height: alto, borderRadius: radio, overflow: 'hidden', background: '#000' }}>
      <div style={{ position: 'absolute', inset: 0, transform: `scale(${z})`, transformOrigin: `${zx}% ${zy}%` }}>
        {congelar ? <Freeze frame={0}>{video}</Freeze> : video}
        {lista.map((q, i) => {
          const d = t - q.t;
          if (d < -0.07 || d > 0.6) return null;
          const p = interpolate(d, [-0.07, 0.6], [0, 1], C);
          const r = (tipo === 'laptop' ? 30 : 36) * (w / (tipo === 'celular' ? 440 : tipo === 'tablet' ? 560 : 1100));
          return (
            <React.Fragment key={i}>
              <div style={{ position: 'absolute', left: q.x * k - r, top: q.y * k - r, width: 2 * r, height: 2 * r, borderRadius: '50%', border: `${Math.max(2, r * 0.09)}px solid rgba(255,255,255,.95)`, background: 'rgba(255,196,110,.28)', transform: `scale(${0.45 + p * 1.15})`, opacity: interpolate(p, [0, 0.12, 1], [0, 1, 0]), boxShadow: '0 0 26px rgba(255,180,80,.75), inset 0 0 12px rgba(255,255,255,.4)' }} />
              <div style={{ position: 'absolute', left: q.x * k - r * 0.3, top: q.y * k - r * 0.3, width: r * 0.6, height: r * 0.6, borderRadius: '50%', background: 'rgba(255,255,255,.92)', opacity: interpolate(p, [0, 0.1, 0.5], [0, 0.9, 0], C), boxShadow: '0 0 10px rgba(0,0,0,.35)' }} />
            </React.Fragment>
          );
        })}
      </div>
      {velo > 0 && <div style={{ position: 'absolute', inset: 0, background: '#fff7ea', opacity: velo }} />}
      {/* Reflejo del vidrio */}
      <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(118deg, rgba(255,255,255,.17) 0%, rgba(255,255,255,.05) 22%, rgba(255,255,255,0) 38%, rgba(255,255,255,0) 82%, rgba(255,255,255,.06) 100%)', pointerEvents: 'none' }} />
    </div>
  );
  const sombra = '0 70px 130px rgba(0,0,0,.62), 0 24px 50px rgba(0,0,0,.5)';
  if (tipo === 'laptop') {
    const wb = w + 2 * b;
    return (
      <div style={{ width: wb * 1.16, display: 'flex', flexDirection: 'column', alignItems: 'center', filter: 'drop-shadow(0 60px 70px rgba(0,0,0,.6))' }}>
        <div style={{ position: 'relative', padding: b, paddingBottom: b * 1.15, borderRadius: `${b * 1.1}px ${b * 1.1}px 4px 4px`, background: 'linear-gradient(160deg,#2d3138,#101216)', boxShadow: 'inset 0 0 0 2px rgba(255,255,255,.1)' }}>
          {pantalla}
          <div style={{ position: 'absolute', top: b * 0.36, left: '50%', width: b * 0.28, height: b * 0.28, marginLeft: -b * 0.14, borderRadius: '50%', background: '#3b4250' }} />
        </div>
        <div style={{ position: 'relative', width: wb * 1.16, height: base * 0.62, background: 'linear-gradient(180deg,#d9dde3 0%,#aab0b9 55%,#7d838d 100%)', borderRadius: `3px 3px ${base * 0.5}px ${base * 0.5}px`, boxShadow: 'inset 0 2px 0 rgba(255,255,255,.7)' }}>
          <div style={{ position: 'absolute', left: '50%', top: 0, width: wb * 0.16, height: base * 0.2, marginLeft: -wb * 0.08, borderRadius: `0 0 ${base * 0.2}px ${base * 0.2}px`, background: '#8b919b' }} />
        </div>
      </div>
    );
  }
  return (
    <div style={{ position: 'relative', padding: b, borderRadius: radio + b, background: 'linear-gradient(150deg,#3a3f48 0%,#15181d 45%,#0a0b0e 100%)', boxShadow: `${sombra}, inset 0 0 0 2px rgba(255,255,255,.14), inset 0 0 0 ${b * 0.35}px rgba(0,0,0,.6)` }}>
      {pantalla}
      {tipo === 'celular'
        ? <div style={{ position: 'absolute', top: b + alto * 0.012, left: '50%', width: w * 0.27, height: alto * 0.03, marginLeft: -w * 0.135, borderRadius: 99, background: '#000' }} />
        : <div style={{ position: 'absolute', top: b * 0.36, left: '50%', width: b * 0.3, height: b * 0.3, marginLeft: -b * 0.15, borderRadius: '50%', background: '#39404c' }} />}
      {tipo === 'celular' && <div style={{ position: 'absolute', right: -b * 0.22, top: alto * 0.22, width: b * 0.25, height: alto * 0.09, borderRadius: 3, background: '#23272e' }} />}
    </div>
  );
};

// Zoom de golpe (punch-in) en cada toque: `fuerte` 110 % en los toques importantes, leve en los demás.
export const golpeDe = (t: number, toques: Toque[], fuertes: number[]) => {
  let g = 0;
  for (const q of toques) {
    const d = t - q.t;
    if (d < 0 || d > 0.9) continue;
    const fuerte = fuertes.some((x) => Math.abs(x - q.t) < 0.5);
    const v = (fuerte ? 0.1 : 0.025) * Math.exp(-d * 5.5) * Math.min(1, d * 30 + 0.5);
    if (v > g) g = v;
  }
  return 1 + g;
};
