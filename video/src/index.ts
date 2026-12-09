import React from 'react';
import { Composition, registerRoot } from 'remotion';
import { Pitch } from './Pitch';
import { ANCHO, ALTO, FPS, DURACION_S } from './datos';

// QasaFinal: música baja + efectos. QasaSinMusica: solo efectos (para mezclar en CapCut). Ninguna lleva voz.
const comun = { component: Pitch, durationInFrames: DURACION_S * FPS, fps: FPS, width: ANCHO, height: ALTO };
const Root: React.FC = () =>
  React.createElement(React.Fragment, null,
    React.createElement(Composition, { id: 'QasaFinal', ...comun, defaultProps: { sinMusica: false } }),
    React.createElement(Composition, { id: 'QasaSinMusica', ...comun, defaultProps: { sinMusica: true } }),
  );

registerRoot(Root);
