// Montaje: transiciones de 5 cuadros a cada lado del corte, planos de la historia (clip o imagen con parallax),
// títulos cortos, cuadrícula de 3 km y fondos desenfocados.
import React, { useMemo } from 'react';
import { AbsoluteFill, OffthreadVideo, Sequence, interpolate, random, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { Imagen, tiene } from './assets';
import { Rafaga } from './efectos';
import type { Trans as TipoTrans } from '../datos';

export const C = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
export const F = '"Segoe UI", "Noto Sans", system-ui, sans-serif';
const N = 5; // cuadros de transición a cada lado del corte

// ---------- Envoltura de un plano: entra y sale con barrido (desenfoque por movimiento) o zoom de golpe ----------
export const Corte: React.FC<{ dur: number; entra?: TipoTrans; sale?: TipoTrans; children: React.ReactNode }> = ({ dur, entra = 'corte', sale = 'corte', children }) => {
  const f = useCurrentFrame();
  const pin = interpolate(f, [0, N], [1, 0], C);
  const pout = interpolate(f, [dur - N - 1, dur - 1], [0, 1], C);
  let tx = 0, k = 1, sx = 1, blur = 0;
  if (entra === 'whip' && pin > 0) { tx += 34 * pin * pin; blur += 28 * pin; sx += 0.72 * pin; }   // el estirado cubre el cuadro: sin bordes negros
  if (entra === 'zoom' && pin > 0) { k *= 1 + 0.4 * pin * pin; blur += 8 * pin; }
  if (sale === 'whip' && pout > 0) { tx -= 34 * pout * pout; blur += 28 * pout; sx += 0.72 * pout; }
  if (sale === 'zoom' && pout > 0) { k *= 1 + 0.55 * pout * pout; blur += 10 * pout; }
  const quieto = tx === 0 && k === 1 && blur === 0;
  return (
    <AbsoluteFill style={quieto ? undefined : { transform: `translateX(${tx}%) scale(${k * sx}, ${k})`, filter: blur > 0.3 ? `blur(${blur}px)` : undefined }}>
      {children}
    </AbsoluteFill>
  );
};

// Ráfaga de nieve sobre un corte (va encima de las dos escenas): 6 cuadros antes y 6 después, con destello blanco en el corte.
export const RafagaCorte: React.FC<{ en: number }> = ({ en }) => {
  const f = useCurrentFrame();
  if (f < en - 7 || f > en + 7) return null;
  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      <AbsoluteFill style={{ background: '#eef5ff', opacity: interpolate(f, [en - 5, en, en + 5], [0, 0.92, 0], C) }} />
      <Rafaga p={interpolate(f, [en - 7, en + 7], [0.02, 0.98], C)} />
    </AbsoluteFill>
  );
};

// ---------- Plano de la historia: el clip de Higgsfield si ya llegó; si no, la imagen más parecida con parallax ----------
// k0/k1/origen/tx/espejo valen para la imagen; ck0/ck1/corigen/ctx para el clip (por defecto, encuadre completo con empuje lento).
export type TomaP = {
  clip?: string; desde?: number; vel?: number; ck0?: number; ck1?: number; corigen?: string; ctx?: number;
  img: string; k0?: number; k1?: number; origen?: string; tx?: number; espejo?: boolean; dx?: number;
  dur: number;
};
const CLIP_S = 5.92; // los clips de Seedance duran 6.04 s
export const Toma: React.FC<TomaP> = ({ clip, desde = 0, vel = 1, ck0 = 1.02, ck1 = 1.1, corigen = '50% 50%', ctx = 0, img, k0 = 1.05, k1 = 1.14, origen = '50% 50%', tx = 0, espejo, dx = 26, dur }) => {
  const f = useCurrentFrame();
  const t = interpolate(f, [0, dur], [0, 1], C);
  const e = 1 - Math.pow(1 - t, 1.6);
  const hayClip = !!clip && tiene(clip);
  const estilo: React.CSSProperties = { width: '100%', height: '100%', objectFit: 'cover' };
  if (hayClip) {
    const d = Math.min(desde, CLIP_S - 0.4);
    const v = Math.min(vel, (CLIP_S - d) / (dur / 30));
    const k = ck0 + (ck1 - ck0) * e;
    return (
      <AbsoluteFill style={{ overflow: 'hidden', background: '#000' }}>
        <AbsoluteFill style={{ transform: `translateX(${ctx}%) scale(${k})`, transformOrigin: corigen }}>
          <OffthreadVideo src={staticFile(clip!)} muted trimBefore={Math.round(d * 30)} playbackRate={v} style={estilo} />
        </AbsoluteFill>
      </AbsoluteFill>
    );
  }
  const k = k0 + (k1 - k0) * e;
  return (
    <AbsoluteFill style={{ overflow: 'hidden', background: '#000' }}>
      <AbsoluteFill style={{ transform: `translate(${tx}%, 0) translateX(${dx * (0.5 - e)}px) scale(${k})`, transformOrigin: origen }}>
        {/* espejo: la imagen se voltea sobre su centro; `origen` se da ya en la imagen volteada */}
        <AbsoluteFill style={espejo ? { transform: 'scaleX(-1)' } : undefined}><Imagen ruta={img} /></AbsoluteFill>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// ---------- Secuencia de planos con su transición ----------
export type Plano = { dur: number; nodo: React.ReactNode; entra?: TipoTrans };
export const Planos: React.FC<{ planos: Plano[]; sale?: TipoTrans }> = ({ planos, sale }) => {
  let desde = 0;
  const cortes: number[] = [];
  const nodos = planos.map((p, i) => {
    const from = desde; desde += p.dur;
    if (p.entra === 'nieve' && i > 0) cortes.push(from);
    const sig = planos[i + 1]?.entra ?? (i === planos.length - 1 ? sale : undefined);
    return (
      <Sequence key={i} from={from} durationInFrames={p.dur} name={`plano ${i + 1}`}>
        <Corte dur={p.dur} entra={i === 0 ? 'corte' : p.entra} sale={i === planos.length - 1 ? 'corte' : sig}>{p.nodo}</Corte>
      </Sequence>
    );
  });
  return <>{nodos}{cortes.map((c) => <RafagaCorte key={c} en={c} />)}</>;
};

// ---------- Título corto de la escena (3 a 6 palabras), entra con rebote ----------
export const Titulo: React.FC<{ texto: string; sub?: string; desde?: number; x?: number; y?: number; oscuro?: boolean; tam?: number }> = ({ texto, sub, desde = 4, x = 70, y = 56, oscuro, tam = 58 }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const e = spring({ frame: f - desde, fps, config: { damping: 11, mass: 0.7 } });
  if (f < desde) return null;
  return (
    <div style={{ position: 'absolute', left: x, top: y, transform: `translateX(${(1 - e) * -80}px) scale(${0.92 + 0.08 * e})`, transformOrigin: '0 50%', opacity: Math.min(1, e * 1.4), display: 'flex', alignItems: 'stretch', gap: 18 }}>
      <div style={{ width: 9, borderRadius: 5, background: '#f0a23a', boxShadow: '0 0 18px rgba(240,162,58,.8)' }} />
      <div style={{ color: oscuro ? '#3a2410' : '#fff', textShadow: oscuro ? 'none' : '0 3px 14px rgba(0,0,0,.85), 0 0 3px rgba(0,0,0,.8)' }}>
        <div style={{ font: `800 ${tam}px/1.08 ${F}`, letterSpacing: -0.5 }}>{texto}</div>
        {sub && <div style={{ font: `600 ${Math.round(tam * 0.5)}px/1.25 ${F}`, opacity: 0.92, marginTop: 6 }}>{sub}</div>}
      </div>
    </div>
  );
};

// Tarjeta con lo que hace la app en ese toque. Entra con rebote.
export const Tarjeta: React.FC<{ texto: string; sub?: string; desde: number; hasta?: number; color?: string; style?: React.CSSProperties; tam?: number }> = ({ texto, sub, desde, hasta, color = '#f0a23a', style, tam = 38 }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (f < desde || (hasta !== undefined && f >= hasta)) return null;
  const e = spring({ frame: f - desde, fps, config: { damping: 10, mass: 0.6 } });
  const sal = hasta !== undefined ? interpolate(f, [hasta - 4, hasta], [1, 0], C) : 1;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '16px 26px 16px 20px', borderRadius: 20, background: 'rgba(8,16,32,.78)', border: '1.5px solid rgba(255,255,255,.18)', boxShadow: '0 18px 44px rgba(0,0,0,.5)', color: '#fff', transform: `translateY(${(1 - e) * 46}px) scale(${0.86 + 0.14 * e})`, opacity: Math.min(1, e * 1.5) * sal, ...style }}>
      <div style={{ width: 16, height: 16, borderRadius: 8, background: color, boxShadow: `0 0 16px ${color}`, flex: 'none' }} />
      <div>
        <div style={{ font: `700 ${tam}px/1.15 ${F}` }}>{texto}</div>
        {sub && <div style={{ font: `500 ${Math.round(tam * 0.62)}px/1.25 ${F}`, opacity: 0.82, marginTop: 4 }}>{sub}</div>}
      </div>
    </div>
  );
};

// Etiqueta fija pequeña (p. ej. "App real · grabación de pantalla").
export const Sello: React.FC<{ texto: string; style?: React.CSSProperties; vivo?: boolean }> = ({ texto, style, vivo }) => {
  const f = useCurrentFrame();
  return (
    <div style={{ position: 'absolute', display: 'flex', alignItems: 'center', gap: 10, padding: '8px 18px', borderRadius: 999, background: vivo ? 'rgba(190,30,30,.92)' : 'rgba(8,16,32,.7)', border: '1.5px solid rgba(255,255,255,.3)', color: '#fff', font: `700 22px/1 ${F}`, letterSpacing: 1.2, textTransform: 'uppercase', ...style }}>
      {vivo && <span style={{ width: 13, height: 13, borderRadius: 7, background: '#fff', opacity: 0.45 + 0.55 * Math.abs(Math.sin(f / 9)) }} />}
      {texto}
    </div>
  );
};

// ---------- Cuadrícula de 3 km apenas visible, que deriva ----------
export const Rejilla: React.FC<{ paso?: number; op?: number; color?: string }> = ({ paso = 54, op = 0.08, color = '#cfe3ff' }) => {
  const f = useCurrentFrame();
  const d = (f * 0.35) % paso;
  return (
    <AbsoluteFill style={{ pointerEvents: 'none', opacity: op, backgroundImage: `linear-gradient(${color} 1px, transparent 1px), linear-gradient(90deg, ${color} 1px, transparent 1px)`, backgroundSize: `${paso}px ${paso}px`, backgroundPosition: `${d}px ${d * 0.6}px` }} />
  );
};

// ---------- Paja que vuela (plano de tapar la papa cuando el clip no está animado) ----------
export const Paja: React.FC<{ cantidad?: number }> = ({ cantidad = 46 }) => {
  const f = useCurrentFrame();
  const { width: W, height: H } = useVideoConfig();
  const p = useMemo(() => Array.from({ length: cantidad }, (_, i) => ({ x: random(`px${i}`) * W, y: H * (0.35 + 0.6 * random(`py${i}`)), l: 14 + random(`pl${i}`) * 30, v: 2 + random(`pv${i}`) * 5, a: random(`pa${i}`) * Math.PI, w: 0.05 + random(`pw${i}`) * 0.12 })), [cantidad, W, H]);
  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      <svg width={W} height={H}>
        {p.map((q, i) => {
          const x = ((q.x + f * q.v) % (W + 80)) - 40, y = q.y + Math.sin(f * 0.06 + q.a) * 26 - f * 0.25 * (i % 3);
          const ang = q.a + f * q.w;
          return <line key={i} x1={x} y1={y} x2={x + Math.cos(ang) * q.l} y2={y + Math.sin(ang) * q.l} stroke="#f2c766" strokeWidth={2.4} strokeLinecap="round" opacity={0.75} />;
        })}
      </svg>
    </AbsoluteFill>
  );
};

// ---------- Fondo desenfocado y oscurecido (para cuando la app aparece sola) ----------
// Se dibuja en chico y se escala: el desenfoque sale casi gratis en el render.
export const FondoBorroso: React.FC<{ clip?: string; img: string; desde?: number; vel?: number; oscuro?: number }> = ({ clip, img, desde = 0, vel = 0.5, oscuro = 0.66 }) => {
  const f = useCurrentFrame();
  const hayClip = !!clip && tiene(clip);
  return (
    <AbsoluteFill style={{ overflow: 'hidden', background: '#07131d' }}>
      <div style={{ position: 'absolute', left: -96, top: -54, width: 480, height: 270, transform: `scale(${4.4 + f * 0.0006})`, transformOrigin: '0 0', filter: 'blur(4px)' }}>
        {hayClip ? <OffthreadVideo src={staticFile(clip!)} muted trimBefore={Math.round(desde * 30)} playbackRate={vel} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <Imagen ruta={img} />}
      </div>
      <AbsoluteFill style={{ background: `linear-gradient(180deg, rgba(6,14,30,${oscuro - 0.06}), rgba(6,14,30,${oscuro + 0.1}))` }} />
    </AbsoluteFill>
  );
};

// Viñeta suave alrededor de un punto (para que la app se lea sobre la historia nítida).
export const Vineta: React.FC<{ x: number; y?: number; rx?: number; ry?: number; fuerza?: number }> = ({ x, y = 540, rx = 560, ry = 700, fuerza = 0.62 }) => (
  <AbsoluteFill style={{ pointerEvents: 'none', background: `radial-gradient(${rx}px ${ry}px at ${x}px ${y}px, rgba(0,0,0,${fuerza}), rgba(0,0,0,${fuerza * 0.45}) 55%, transparent 100%)` }} />
);

// ---------- Barrido digital (0.3 s): una franja de luz cruza el cuadro y deja líneas de barrido; el corte va justo después ----------
export const BarridoDigital: React.FC<{ desde: number; dur?: number }> = ({ desde, dur = 9 }) => {
  const f = useCurrentFrame();
  const p = (f - desde) / dur;
  if (p < 0 || p > 1.01) return null;
  const x = p * 125 - 12;
  return (
    <AbsoluteFill style={{ pointerEvents: 'none', overflow: 'hidden' }}>
      <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${Math.max(0, x)}%`, background: 'repeating-linear-gradient(0deg, rgba(6,16,34,.97) 0 6px, rgba(24,70,104,.97) 6px 8px)' }} />
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <div key={i} style={{ position: 'absolute', left: `${x - 4 + random(`bd${i}`) * 14}%`, top: `${i * 17 + random(`bt${i}`) * 6}%`, height: `${3 + random(`bh${i}`) * 7}%`, width: `${8 + random(`bw${i}`) * 16}%`, background: 'rgba(120,225,255,.75)' }} />
      ))}
      <div style={{ position: 'absolute', left: `${x - 7}%`, top: 0, bottom: 0, width: '14%', background: 'linear-gradient(90deg, rgba(90,220,255,0), rgba(160,240,255,.9) 50%, #fff 58%, rgba(90,220,255,0))', filter: 'blur(5px)' }} />
    </AbsoluteFill>
  );
};
