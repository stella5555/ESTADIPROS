// Banda sonora en tiempo absoluto: música baja y constante, efectos (nevada, puerta, camión), un clic en cada toque de la demo,
// un golpe grave en los toques importantes y un barrido en cada transición. Sin voces: la voz se graba encima en CapCut.
import React from 'react';
import { Audio, Sequence, interpolate, staticFile } from 'remotion';
import { ESCENAS, PISTAS, SUBTITULOS, inicioDe, s, Pista } from '../datos';
import { primera } from './assets';
import { Subtitulos } from './ui';
import { toquesDe } from './dispositivos';

const PistaAudio: React.FC<{ p: Pista }> = ({ p }) => {
  if (!primera(p.archivo)) return null;
  const dur = s(p.hasta - p.en);
  const fade = s(p.fade ?? 1);
  return (
    <Sequence from={s(p.en)} durationInFrames={dur} name={p.archivo.replace('audio/', '')} layout="none">
      <Audio
        src={staticFile(p.archivo)}
        trimBefore={p.desde ? s(p.desde) : undefined}
        loop={p.loop}
        volume={(f) => p.vol * interpolate(f, [0, Math.max(1, fade), Math.max(2, dur - fade), dur], [0, 1, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })}
      />
    </Sequence>
  );
};

// Efecto corto en un segundo absoluto.
const Golpe: React.FC<{ archivo: string; en: number; vol: number; dur?: number; desde?: number }> = ({ archivo, en, vol, dur = 0.5, desde }) =>
  primera(archivo) ? (
    <Sequence from={Math.max(0, Math.round(en * 30))} durationInFrames={s(dur)} layout="none">
      <Audio src={staticFile(archivo)} trimBefore={desde ? s(desde) : undefined} volume={(f) => { const n = s(dur), a = Math.min(2, n / 4), b = Math.max(a + 0.5, n - Math.min(6, n / 2)); return vol * interpolate(f, [0, a, b, n], [0.6, 1, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }); }} />
    </Sequence>
  ) : null;

// Toques de la demo en tiempo absoluto: [escena, grabación, velocidad, segundo inicial de la grabación, toques importantes]
const DEMOS: [string, string, number, number, number[]][] = [
  ['demoAgricultor', 'caso_chacra', 1, 0, [6.31, 13.02, 16.02, 23.06, 30.52]],
  ['reporte', 'caso_reporte', 1, 0, [7.03]],
  ['demoMunicipio', 'caso_municipio', 1, 0, [4.62, 6.64, 16.06, 24.01, 38.06]],
  ['enVivo', 'vivo', 1.15, 0.5, [8.01]],
];
const CLICS = DEMOS.flatMap(([esc, clave, vel, t0, fuertes]) => {
  const e = ESCENAS.find((x) => x.id === esc)!;
  return toquesDe(clave).map((q) => ({ en: e.desde + (q.t - t0) / vel, fuerte: fuertes.some((x) => Math.abs(x - q.t) < 0.5) })).filter((c) => c.en < e.hasta - 0.3);
});
// Cortes dentro de las escenas de historia (segundos absolutos) que también llevan barrido.
const CORTES_INTERNOS = [5.0, 7.5, 9.75, 86.6, 147.8, 150.5, 153.3, 156.0, 172.7, 176.3, 227.8, 230.5, 233.3, 235.8];

export const Banda: React.FC<{ sinMusica?: boolean }> = ({ sinMusica }) => (
  <>
    {PISTAS.filter((p) => !(sinMusica && p.musica)).map((p, i) => <PistaAudio key={i} p={p} />)}
    {/* Transiciones entre escenas: ráfaga más fuerte en las de nieve */}
    {ESCENAS.slice(1).map((e) => <Golpe key={e.id} archivo="audio/sfx_rafaga.mp3" en={e.desde - 0.25} vol={e.entra === 'nieve' ? 0.5 : 0.3} dur={e.entra === 'nieve' ? 1.6 : 1.0} desde={0.15} />)}
    {CORTES_INTERNOS.map((t) => <Golpe key={t} archivo="audio/sfx_rafaga.mp3" en={t - 0.2} vol={0.2} dur={0.8} desde={0.2} />)}
    {/* Golpe de la puerta (refuerzo grave) y entradas a las pantallas */}
    <Golpe archivo="audio/sfx_golpe.wav" en={2.58} vol={0.9} dur={0.4} />
    {[inicioDe('demoAgricultor'), inicioDe('demoMunicipio')].map((t) => <Golpe key={t} archivo="audio/sfx_golpe.wav" en={t} vol={0.5} dur={0.4} />)}
    {/* Un clic en cada toque; golpe grave en los importantes (punch-in) */}
    {CLICS.map((c, i) => <Golpe key={`c${i}`} archivo="audio/sfx_clic.wav" en={c.en} vol={0.55} dur={0.2} />)}
    {CLICS.filter((c) => c.fuerte).map((c, i) => <Golpe key={`g${i}`} archivo="audio/sfx_golpe.wav" en={c.en} vol={0.42} dur={0.4} />)}
    <Subtitulos lineas={SUBTITULOS} />
  </>
);
