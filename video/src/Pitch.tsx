// Montaje final (8 dic): 5:00, sin voz. Cada escena entra con su transición (barrido, zoom de golpe, ráfaga de nieve o match cut).
import React from 'react';
import { AbsoluteFill, Sequence } from 'remotion';
import { ESCENAS, s } from './datos';
import { Banda } from './comp/banda';
import { Corte, RafagaCorte } from './comp/trans';
import { Gancho, Familia, VidaCambia, AlMunicipio, AyudaLlega } from './escenas/historia';
import { DemoAgricultor, Dispositivos, Reporte, DemoMunicipio, EnVivo } from './escenas/demos';
import { Problema, Costo, Solucion, Prueba, Fases, QuienPaga, LoQueSabemos, Cierre } from './escenas/graficos';

const COMP: Record<string, React.FC<{ dur: number }>> = {
  gancho: Gancho, problema: Problema, costo: Costo, solucion: Solucion, prueba: Prueba, familia: Familia,
  demoAgricultor: DemoAgricultor, dispositivos: Dispositivos, vidaCambia: VidaCambia, reporte: Reporte,
  alMunicipio: AlMunicipio, demoMunicipio: DemoMunicipio, ayudaLlega: AyudaLlega, enVivo: EnVivo,
  fases: Fases, quienPaga: QuienPaga, loQueSabemos: LoQueSabemos, cierre: Cierre,
};

export const Pitch: React.FC<{ sinMusica?: boolean }> = ({ sinMusica }) => (
  <AbsoluteFill style={{ background: '#000' }}>
    {ESCENAS.map((e, i) => {
      const C = COMP[e.id];
      const desde = s(e.desde), dur = s(e.hasta) - desde;
      const sale = ESCENAS[i + 1]?.entra;
      return (
        <Sequence key={e.id} from={desde} durationInFrames={dur} name={e.id}>
          <Corte dur={dur} entra={i === 0 ? 'corte' : e.entra} sale={sale}>
            <C dur={dur} />
          </Corte>
        </Sequence>
      );
    })}
    {ESCENAS.filter((e) => e.entra === 'nieve').map((e) => <RafagaCorte key={e.id} en={s(e.desde)} />)}
    <Banda sinMusica={sinMusica} />
  </AbsoluteFill>
);
