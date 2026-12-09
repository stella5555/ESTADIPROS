import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { Linea } from '../datos';
import { Video } from './assets';
import toques from '../toques.json';

const FUENTE = '"Segoe UI", "Noto Sans", system-ui, sans-serif';

// ---------- Subtítulos: quechua arriba en cursiva, español abajo ----------
export const Subtitulos: React.FC<{ lineas?: Linea[] }> = ({ lineas = [] }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = f / fps;
  const l = lineas.find((x) => t >= x.desde && t < x.hasta);
  if (!l) return null;
  const op = interpolate(t, [l.desde, l.desde + 0.25, l.hasta - 0.25, l.hasta], [0, 1, 1, 0]);
  const sombra = '0 2px 4px rgba(0,0,0,.9), 0 0 18px rgba(0,0,0,.7)';
  return (
    <AbsoluteFill style={{ justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 70, opacity: op }}>
      <div style={{ background: 'rgba(5,10,20,.42)', borderRadius: 18, padding: '14px 34px', maxWidth: 1500, textAlign: 'center', backdropFilter: 'blur(6px)' }}>
        {l.qu && <div style={{ font: `italic 500 44px/1.25 ${FUENTE}`, color: '#ffe2a8', textShadow: sombra }}>{l.qu}</div>}
        <div style={{ font: `600 ${l.qu ? 38 : 42}px/1.25 ${FUENTE}`, color: '#fff', textShadow: sombra, marginTop: l.qu ? 6 : 0 }}>{l.es}</div>
      </div>
    </AbsoluteFill>
  );
};

export const Dramatizacion: React.FC = () => (
  <div style={{ position: 'absolute', right: 40, top: 34, font: `600 22px ${FUENTE}`, color: 'rgba(255,255,255,.8)', letterSpacing: 2, textTransform: 'uppercase', textShadow: '0 1px 6px #000' }}>
    Dramatización
  </div>
);

export const Rotulo: React.FC<{ texto: string; sub?: string; x?: number; y?: number; op?: number }> = ({ texto, sub, x = 80, y = 80, op = 1 }) => (
  <div style={{ position: 'absolute', left: x, top: y, opacity: op, color: '#fff', textShadow: '0 2px 10px rgba(0,0,0,.8)' }}>
    <div style={{ font: `700 54px/1.1 ${FUENTE}` }}>{texto}</div>
    {sub && <div style={{ font: `500 28px/1.3 ${FUENTE}`, opacity: 0.85, marginTop: 8 }}>{sub}</div>}
  </div>
);

// ---------- Marco de celular con la grabación real ----------
// toques.json lo escribe grabar_demo.py: { "caso_chacra": [{ "t": 3.2, "x": 195, "y": 640 }, ...] } en px del viewport 390x844.
type Toque = { t: number; x: number; y: number };
const VP = { w: 390, h: 844 };

export const Celular: React.FC<{ ruta: string; escala?: number; desde?: number; zoom?: { t0: number; t1: number; x: number; y: number; k: number } }> = ({ ruta, escala = 1, desde = 0, zoom }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = f / fps + desde;
  const alto = 900 * escala;
  const ancho = (alto * VP.w) / VP.h;
  const k = ancho / VP.w;
  const clave = ruta.replace(/^demo\//, '').replace(/\.mp4$/, '');
  const lista: Toque[] = ((toques as Record<string, Toque[]>)[clave]) ?? [];
  // Zoom suave a una zona (p. ej. la hora de la alerta)
  let z = 1, zx = 0.5, zy = 0.5;
  if (zoom) {
    const p = interpolate(t, [zoom.t0, zoom.t0 + 0.8, zoom.t1 - 0.8, zoom.t1], [0, 1, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
    const e = p * p * (3 - 2 * p);
    z = 1 + (zoom.k - 1) * e; zx = zoom.x / VP.w; zy = zoom.y / VP.h;
  }
  return (
    <div style={{ position: 'relative', width: ancho + 28 * escala, height: alto + 28 * escala, borderRadius: 64 * escala, background: 'linear-gradient(145deg,#2b2f36,#0d0f12)', padding: 14 * escala, boxShadow: '0 40px 90px rgba(0,0,0,.55), inset 0 0 0 2px rgba(255,255,255,.08)' }}>
      <div style={{ position: 'relative', width: ancho, height: alto, borderRadius: 52 * escala, overflow: 'hidden', background: '#000' }}>
        <div style={{ position: 'absolute', inset: 0, transform: `scale(${z})`, transformOrigin: `${zx * 100}% ${zy * 100}%` }}>
          <Video ruta={ruta} tono="neutro" />
          {lista.map((q, i) => {
            const d = t - q.t;
            if (d < -0.1 || d > 0.7) return null;
            const p = interpolate(d, [-0.1, 0.15, 0.7], [0, 1, 1]);
            return (
              <div key={i} style={{ position: 'absolute', left: q.x * k - 34, top: q.y * k - 34, width: 68, height: 68, borderRadius: '50%', border: '3px solid rgba(255,255,255,.9)', background: 'rgba(255,200,120,.25)', transform: `scale(${0.5 + p * 0.7})`, opacity: interpolate(d, [-0.1, 0.1, 0.7], [0, 1, 0]), boxShadow: '0 0 24px rgba(255,190,90,.7)' }} />
            );
          })}
        </div>
        <div style={{ position: 'absolute', top: 10 * escala, left: '50%', transform: 'translateX(-50%)', width: 110 * escala, height: 30 * escala, borderRadius: 20, background: '#000' }} />
      </div>
    </div>
  );
};

// Ventana de escritorio para la vista Municipio.
// Pantalla de computadora (la vista del municipio se graba a 1280x800). Los toques salen de toques.json como en el celular.
export const Monitor: React.FC<{ ruta: string; ancho?: number }> = ({ ruta, ancho = 1500 }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = f / fps;
  const k = ancho / 1280;
  const clave = ruta.replace(/^demo\//, '').replace(/\.mp4$/, '');
  const lista: Toque[] = ((toques as Record<string, Toque[]>)[clave]) ?? [];
  return (
    <div style={{ width: ancho, borderRadius: 18, overflow: 'hidden', boxShadow: '0 40px 90px rgba(0,0,0,.5)', background: '#111' }}>
      <div style={{ height: 38, background: '#1e2228', display: 'flex', alignItems: 'center', gap: 10, paddingLeft: 18 }}>
        {['#ff5f57', '#febc2e', '#28c840'].map((c) => <span key={c} style={{ width: 13, height: 13, borderRadius: 7, background: c }} />)}
      </div>
      <div style={{ position: 'relative', width: ancho, height: (ancho * 800) / 1280 }}>
        <Video ruta={ruta} tono="neutro" />
        {lista.map((q, i) => {
          const d = t - q.t;
          if (d < -0.1 || d > 0.7) return null;
          const p = interpolate(d, [-0.1, 0.15, 0.7], [0, 1, 1]);
          return <div key={i} style={{ position: 'absolute', left: q.x * k - 30, top: q.y * k - 30, width: 60, height: 60, borderRadius: '50%', border: '3px solid rgba(30,60,140,.9)', background: 'rgba(240,162,58,.3)', transform: `scale(${0.5 + p * 0.7})`, opacity: interpolate(d, [-0.1, 0.1, 0.7], [0, 1, 0]) }} />;
        })}
      </div>
    </div>
  );
};
