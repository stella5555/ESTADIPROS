// Escenas 8 (voces reales) y 9 (cómo funciona, quién paga, cierre).
import React from 'react';
import { AbsoluteFill, Img, interpolate, staticFile, useCurrentFrame } from 'remotion';
import { Imagen, tiene } from '../comp/assets';
import { Grado, Nieve, Parallax, useEntrada } from '../comp/efectos';
import { INTEGRANTES, REPO_URL, CIERRE_1, CIERRE_2, DECISIONES, s } from '../datos';

type P = { dur: number };
const F = '"Segoe UI", system-ui, sans-serif';

// ---------- 8 · Su voz (3:30 a 3:55) ----------
// Solo audios reales. Cada opinión: foto opcional + onda + transcripción (rellenar cuando lleguen).
const OPINIONES = [
  { audio: 'audio/opinion_1.wav', foto: 'personajes/opinion_1.jpg', quien: '[PENDIENTE]', texto: '[transcripción pendiente]' },
  { audio: 'audio/opinion_2.wav', foto: 'personajes/opinion_2.jpg', quien: '[PENDIENTE]', texto: '[transcripción pendiente]' },
  { audio: 'audio/opinion_3.wav', foto: 'personajes/opinion_3.jpg', quien: '[PENDIENTE]', texto: '[transcripción pendiente]' },
  { audio: 'audio/opinion_4.wav', foto: 'personajes/opinion_4.jpg', quien: '[PENDIENTE]', texto: '[transcripción pendiente]' },
];

export const E8: React.FC<P> = ({ dur }) => {
  const f = useCurrentFrame();
  const tramo = dur / OPINIONES.length;
  const i = Math.min(OPINIONES.length - 1, Math.floor(f / tramo));
  const o = OPINIONES[i];
  const local = f - i * tramo;
  const op = interpolate(local, [0, 10, tramo - 10, tramo], [0, 1, 1, 0]);
  return (
    <AbsoluteFill style={{ background: 'radial-gradient(120% 100% at 50% 30%, #e9c98d, #8a5a24)' }}>
      <AbsoluteFill style={{ opacity: op }}>
        <Parallax duracion={tramo} capas={[{ prof: 0.5, nodo: <Imagen ruta={o.foto} tono="dorado" /> }]} />
        <Grado de="dorado" />
        <div style={{ position: 'absolute', left: 120, right: 120, bottom: 110, color: '#fff', textShadow: '0 2px 12px rgba(0,0,0,.8)' }}>
          <div style={{ font: `italic 500 46px/1.3 ${F}` }}>“{o.texto}”</div>
          <div style={{ font: `600 30px ${F}`, marginTop: 14, opacity: 0.85 }}>— {o.quien}</div>
        </div>
        {/* Onda simple para indicar que es su voz */}
        <svg width="360" height="80" style={{ position: 'absolute', right: 120, top: 100 }}>
          {Array.from({ length: 36 }, (_, k) => {
            const h = 12 + 50 * Math.abs(Math.sin(local / 4 + k * 0.7) * Math.sin(k * 1.3));
            return <rect key={k} x={k * 10} y={40 - h / 2} width={5} height={h} rx={2.5} fill="#fff" opacity={0.85} />;
          })}
        </svg>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// ---------- 9 · Cómo funciona, quién paga y cierre (3:55 a 4:30) ----------
const PASOS = [
  ['GFS de hoy', 'Open-Meteo · 27 km'],
  ['Nuestro modelo de Kaggle', 'T, humedad y viento · 3 km'],
  ['Tabla de umbrales', 'papa · crías de alpaca'],
  ['Orden con hora', 'SMS · voz · WhatsApp · quechua'],
];
// En el anillo van las cinco decisiones de "Esta semana" (la frase dice "cinco decisiones").
const PERFILES = DECISIONES.filter((d) => d !== 'Helada');

export const E9: React.FC<P> = () => {
  const f = useCurrentFrame();
  const fase2 = s(12);
  const fase3 = s(19);
  const logo = useEntrada(fase3 + s(5));
  return (
    <AbsoluteFill style={{ background: 'radial-gradient(130% 100% at 50% 0%, #f6e2b5, #c48a3e 80%)', fontFamily: F }}>
      <Nieve capa={0} semilla="fin" brillo={0.35} viento={0.3} />
      {f < fase3 && (
        <div style={{ position: 'absolute', left: 90, right: 90, top: 150, display: 'flex', alignItems: 'center', gap: 22 }}>
          {PASOS.map(([t, sub], k) => {
            const e = Math.max(0, Math.min(1, (f - s(0.5 + k * 1.8)) / 14));
            return (
              <React.Fragment key={t}>
                {k > 0 && <div style={{ fontSize: 60, color: '#5a3510', opacity: e }}>→</div>}
                <div style={{ flex: 1, padding: '30px 26px', borderRadius: 26, background: k === 1 ? '#5a3510' : 'rgba(255,255,255,.75)', color: k === 1 ? '#fff' : '#3a2410', opacity: e, transform: `translateY(${(1 - e) * 40}px) scale(${0.9 + 0.1 * e})`, boxShadow: '0 18px 40px rgba(90,50,10,.25)' }}>
                  <div style={{ font: `700 38px/1.15 ${F}` }}>{t}</div>
                  <div style={{ font: `500 26px/1.3 ${F}`, marginTop: 10, opacity: 0.85 }}>{sub}</div>
                </div>
              </React.Fragment>
            );
          })}
        </div>
      )}
      {f >= fase2 && f < fase3 && (
        <div style={{ position: 'absolute', left: 90, right: 90, top: 520, color: '#3a2410', opacity: Math.min(1, (f - fase2) / 15) }}>
          <div style={{ font: `700 52px/1.2 ${F}` }}>Gratis para el agricultor.</div>
          <div style={{ font: `500 38px/1.3 ${F}`, marginTop: 10 }}>Lo financian los municipios, con su presupuesto de gestión de riesgos.</div>
          <div style={{ font: `400 28px/1.4 ${F}`, marginTop: 30, opacity: 0.8 }}>Límites: predice el aire y la hoja se enfría más, por eso avisa con margen. Entrenado con datos de febrero a junio. El modelo está congelado: los reportes no lo reentrenan.</div>
        </div>
      )}
      {f >= fase3 && (
        <AbsoluteFill style={{ justifyContent: 'flex-start', alignItems: 'center', paddingTop: 40 }}>
          <div style={{ position: 'relative', width: 900, height: 520 }}>
            {PERFILES.map((p, k) => {
              const ang = (k / PERFILES.length) * Math.PI * 2 - Math.PI / 2;
              const e = Math.max(0, Math.min(1, (f - fase3 - k * 8) / 12));
              return (
                <div key={p} style={{ position: 'absolute', left: 450 + Math.cos(ang) * 380 - 130, top: 260 + Math.sin(ang) * 210 - 30, width: 260, textAlign: 'center', padding: '12px 0', borderRadius: 999, background: k < 1 ? '#5a3510' : 'rgba(255,255,255,.8)', color: k < 1 ? '#fff' : '#5a3510', font: `600 28px ${F}`, opacity: e, transform: `scale(${0.7 + 0.3 * e})` }}>{p}</div>
              );
            })}
            <div style={{ position: 'absolute', left: 300, top: 200, width: 300, textAlign: 'center', font: `800 36px/1.2 ${F}`, color: '#3a2410' }}>Mismo modelo</div>
          </div>
          <div style={{ position: 'absolute', bottom: 250, textAlign: 'center', color: '#3a2410' }}>
            <div style={{ font: `800 50px/1.2 ${F}` }}>{CIERRE_1}</div>
            <div style={{ font: `600 38px/1.3 ${F}`, marginTop: 8 }}>{CIERRE_2}</div>
          </div>
          <div style={{ position: 'absolute', bottom: 70, display: 'flex', alignItems: 'center', gap: 40, opacity: logo, transform: `translateY(${(1 - logo) * 30}px)` }}>
            {tiene('logo.svg') && <Img src={staticFile('logo.svg')} style={{ height: 130 }} />}
            <div style={{ color: '#3a2410' }}>
              <div style={{ font: `800 48px ${F}` }}>Qasa · ESTADIPROS</div>
              <div style={{ font: `500 26px ${F}`, marginTop: 6 }}>{INTEGRANTES.join(' · ')}</div>
              <div style={{ font: `500 24px ${F}`, opacity: 0.8 }}>{REPO_URL}</div>
            </div>
          </div>
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
};
