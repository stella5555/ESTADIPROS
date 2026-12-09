// Escenas con la app REAL grabada: 3, 4, 6 y 7. Nítidas, sin grano ni gradación encima.
import React from 'react';
import { AbsoluteFill, Sequence, interpolate, useCurrentFrame } from 'remotion';
import { Imagen, primera } from '../comp/assets';
import { useEntrada } from '../comp/efectos';
import { Celular, Monitor, Rotulo, Dramatizacion } from '../comp/ui';
import { Pintada } from './animadas';
import { Grado } from '../comp/efectos';
import { SCORE_PUBLICO, RECETA_MODELO, DECISIONES, s } from '../datos';
import zooms from '../zooms.json';

type P = { dur: number };
const FONDO_CALIDO = 'radial-gradient(120% 100% at 30% 30%, #3a2412 0%, #170e07 70%)';
const FONDO_DORADO = 'radial-gradient(120% 100% at 70% 20%, #f1d39a 0%, #b47b36 75%)';
const ZOOMS = zooms as Record<string, { t0: number; t1: number; x: number; y: number; k: number }>;

// Reloj de la historia en la esquina.
const Reloj: React.FC<{ hora: string; color?: string }> = ({ hora, color = '#ffd9a0' }) => (
  <div style={{ position: 'absolute', left: 90, top: 80, font: '700 76px/1 "Segoe UI", system-ui', color, textShadow: '0 4px 18px rgba(0,0,0,.6)' }}>{hora}</div>
);

// Salida del match cut: el celular entra desde pantalla completa (escala grande → 1)
const useMatchIn = (frames = 24) => {
  const f = useCurrentFrame();
  const p = interpolate(f, [0, frames], [0, 1], { extrapolateRight: 'clamp' });
  const e = 1 - Math.pow(1 - p, 3);
  return 1 + (1 - e) * 4.2;
};

// ---------- 3 · 6 p. m. · Mi chacra (0:45 a 2:00) ----------
export const E3: React.FC<P> = () => {
  const esc = useMatchIn();
  const txt = useEntrada(30);
  return (
    <AbsoluteFill style={{ background: FONDO_CALIDO }}>
      <Reloj hora="6:00 p. m." />
      <div style={{ position: 'absolute', left: 90, top: 190, opacity: txt, transform: `translateY(${(1 - txt) * 30}px)`, color: '#fff', font: '500 34px/1.4 "Segoe UI", system-ui', maxWidth: 560 }}>
        Noche real del <b>28 de julio de 2024</b>.<br />El pronóstico global de esa fecha pasado por nuestro modelo.
      </div>
      <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', paddingLeft: 520 }}>
        <div style={{ transform: `scale(${esc})` }}>
          <Celular ruta="demo/caso_chacra.mp4" escala={1.08} zoom={ZOOMS.caso_chacra} />
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// ---------- 3b · Esta semana en tu chacra (1:47 a 2:05) ----------
export const E3b: React.FC<P> = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: FONDO_CALIDO }}>
      <div style={{ position: 'absolute', left: 90, top: 90, color: '#fff', maxWidth: 640 }}>
        <div style={{ font: '700 60px/1.1 "Segoe UI", system-ui' }}>Esta semana en tu chacra</div>
        <div style={{ font: '500 32px/1.4 "Segoe UI", system-ui', marginTop: 20, opacity: 0.85 }}>Mismo modelo: temperatura, humedad y viento.</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, marginTop: 36 }}>
          {DECISIONES.map((d, k) => {
            const e = Math.max(0, Math.min(1, (f - s(1 + k * 1.6)) / 10));
            return <span key={d} style={{ padding: '10px 22px', borderRadius: 999, background: k === 0 ? '#f0a23a' : 'rgba(255,255,255,.14)', border: '2px solid rgba(255,210,140,.6)', color: '#fff', font: '600 30px system-ui', opacity: e, transform: `scale(${0.8 + 0.2 * e})` }}>{d}</span>;
          })}
        </div>
      </div>
      <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'flex-end', paddingRight: 200 }}>
        <Celular ruta="demo/semana.mp4" escala={1.02} zoom={ZOOMS.semana} />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// ---------- 4 · ¿Por qué Qasa sabe esto? 27 km contra 3 km (2:00 a 2:20) ----------
export const E4: React.FC<P> = () => {
  const f = useCurrentFrame();
  const barrido = interpolate(f, [s(2), s(5)], [0, 100], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: (x) => x * x * (3 - 2 * x) });
  const izq = primera('demo/mapa_gfs27.png');
  const der = primera('demo/mapa_qasa3.png');
  const rot = useEntrada(s(9));
  return (
    <AbsoluteFill style={{ background: '#0d1117' }}>
      <Rotulo texto="¿Por qué Qasa sabe esto?" y={50} />
      <div style={{ position: 'absolute', left: 80, right: 80, top: 170, bottom: 160, display: 'flex', gap: 40 }}>
        {[['Pronóstico global · 27 km', izq ?? 'demo/mapa_gfs27.png', false], ['Qasa · 3 km', der ?? 'demo/mapa_qasa3.png', true]].map(([t, r, nuevo]) => (
          <div key={t as string} style={{ flex: 1, position: 'relative', borderRadius: 20, overflow: 'hidden', boxShadow: '0 20px 60px rgba(0,0,0,.5)' }}>
            <div style={{ position: 'absolute', inset: 0, clipPath: nuevo ? `inset(0 ${100 - barrido}% 0 0)` : undefined }}>
              <Imagen ruta={r as string} tono="neutro" fit="contain" />
            </div>
            <div style={{ position: 'absolute', left: 20, top: 16, padding: '8px 18px', borderRadius: 999, background: nuevo ? '#f0a23a' : '#4a5563', color: '#fff', font: '700 30px system-ui' }}>{t}</div>
          </div>
        ))}
      </div>
      <div style={{ position: 'absolute', left: 80, right: 80, bottom: 60, opacity: rot, transform: `translateY(${(1 - rot) * 20}px)`, color: '#fff', font: '500 32px/1.35 system-ui', textAlign: 'center' }}>
        14 noches de validación que el modelo no vio · falsas alarmas: <b>70 → 19</b> de cada 100 avisos · error de la mínima: <b>3.2 → 0.8 °C</b>
        <div style={{ font: '400 22px/1.3 system-ui', opacity: 0.6, marginTop: 6 }}>Referencia: el mapa de 3 km del modelo regional WRF (data oficial). Mapas: noche del 28 de julio de 2024, 6 a. m.</div>
      </div>
    </AbsoluteFill>
  );
};

// ---------- 6 · 7 a. m. · Municipio (2:35 a 3:10) ----------
export const E6: React.FC<P> = () => {
  const f = useCurrentFrame();
  const entrada = s(3);
  const p = interpolate(f, [entrada - s(0.8), entrada], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const e = p * p * (3 - 2 * p);
  return (
    <AbsoluteFill style={{ background: FONDO_DORADO }}>
      {f < entrada ? (
        <AbsoluteFill style={{ transform: `scale(${1 + e * 3})`, transformOrigin: '55% 45%' }}>
          <Pintada ruta="personajes/escena_h_fondo.png" dur={entrada} tono="dorado" />
          <Grado de="dorado" />
          <Dramatizacion />
        </AbsoluteFill>
      ) : null}
      {/* La grabación empieza cuando aparece el monitor (sus tiempos van con las voces vo_12 a vo_15c) */}
      <Sequence from={entrada}>
        <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center' }}>
          <Monitor ruta="demo/caso_municipio.mp4" ancho={1560} />
        </AbsoluteFill>
      </Sequence>
      {f < entrada + s(0.5) && <Reloj hora="7:00 a. m." color="#fff7e6" />}
    </AbsoluteFill>
  );
};

// ---------- 7 · Hoy, en vivo (3:10 a 3:30) ----------
export const E7: React.FC<P> = () => {
  const r = useEntrada(s(1.5));
  return (
    <AbsoluteFill style={{ background: 'radial-gradient(120% 100% at 30% 30%, #12324a, #07131d)' }}>
      <div style={{ position: 'absolute', left: 90, top: 90, color: '#fff', maxWidth: 820, opacity: r, transform: `translateY(${(1 - r) * 30}px)` }}>
        <div style={{ font: '700 64px/1.1 system-ui' }}>Y hoy, con el pronóstico de esta noche</div>
        <div style={{ font: '500 34px/1.4 system-ui', marginTop: 28, opacity: 0.9 }}>
          GFS de hoy (Open-Meteo) → el mismo modelo que enviamos a Kaggle, con los mismos pesos.
        </div>
        <div style={{ marginTop: 40, display: 'inline-block', padding: '14px 26px', borderRadius: 16, background: 'rgba(240,162,58,.18)', border: '2px solid #f0a23a', font: '700 40px system-ui', color: '#ffd28a' }}>
          Score público en Kaggle: {SCORE_PUBLICO}
        </div>
        <div style={{ font: '400 26px/1.4 system-ui', marginTop: 18, opacity: 0.7 }}>{RECETA_MODELO}</div>
      </div>
      <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'flex-end', paddingRight: 170 }}>
        <Celular ruta="demo/vivo.mp4" escala={1.02} zoom={ZOOMS.vivo} />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

