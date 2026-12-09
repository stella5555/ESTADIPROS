// Escena pintada simple: fondo + un personaje con parallax, nieve opcional y gradación.
import React from 'react';
import { AbsoluteFill, useVideoConfig } from 'remotion';
import { Imagen, tiene } from '../comp/assets';
import { Grado, Nieve, Parallax, Tono } from '../comp/efectos';

export const borde = (c = 'rgba(255,180,90,.85)') => ({ filter: `drop-shadow(0 0 2px ${c}) drop-shadow(0 0 14px rgba(255,170,80,.35))` });

export const Personaje: React.FC<{ ruta: string; x: string; alto: string }> = ({ ruta, x, alto }) => (
  <div style={{ position: 'absolute', left: x, bottom: 0, height: alto, aspectRatio: '0.55' }}>
    {tiene(ruta) ? (
      <Imagen ruta={ruta} fit="contain" style={borde()} />
    ) : (
      <div style={{ width: '100%', height: '100%', borderRadius: '45% 45% 8% 8%', background: 'linear-gradient(180deg, rgba(40,30,30,.9), rgba(20,15,20,.95))', ...borde(), display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'rgba(255,255,255,.45)', font: '500 20px system-ui', textAlign: 'center' }}>
        Falta:<br />{ruta}
      </div>
    )}
  </div>
);

export const EscenaPintada: React.FC<{ fondo: string; personaje: string; tono?: Tono; nieve?: boolean }> = ({ fondo, personaje, tono = 'dorado', nieve }) => {
  const { durationInFrames } = useVideoConfig();
  return (
    <AbsoluteFill>
      <Parallax duracion={durationInFrames} capas={[
        { prof: 0.3, nodo: <Imagen ruta={fondo} tono="dorado" /> },
        { prof: 0.9, nodo: <Personaje ruta={personaje} x="45%" alto="75%" /> },
      ]} />
      {nieve && <Nieve capa={1} />}
      <Grado de={tono} />
    </AbsoluteFill>
  );
};
