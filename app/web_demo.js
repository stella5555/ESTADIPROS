/* Qasa · DEMO PUBLICADA (GitHub Pages, sin servidor).
   Responde las rutas /api/... de la app desde archivos JSON precalculados por app/armar_demo_web.py con el mismo modelo de
   Kaggle (models/modelo_final.json). Lo que la persona hace (reportes, "ya lo hice", alertas y ayuda del municipio) se guarda
   solo en su navegador. Se carga antes que qasa.js. */
(function () {
  const real = window.fetch.bind(window);
  const CLAVE = 'qasa2026';
  const LS = 'qasa_demo_campo';
  let malla = null;
  const json = (obj, status = 200) => Promise.resolve(new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json' } }));
  const archivo = async nombre => {
    const r = await real('api/' + nombre);
    if (!r.ok) throw new Error('sin ' + nombre);
    return r;
  };
  const ahora = () => { const d = new Date(), p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`; };
  const leer = () => { try { return JSON.parse(localStorage.getItem(LS) || '{}'); } catch (e) { return {}; } };
  let memoria = leer();
  const guardar = () => { try { localStorage.setItem(LS, JSON.stringify(memoria)); } catch (e) { /* sin almacenamiento: queda en memoria */ } };
  const de = noche => (memoria[noche] = memoria[noche] || { reportes: [], acciones: [], ayudas: [], estados: {}, alertas: [] });
  const campo = noche => { const c = de(noche); return { reportes: c.reportes, acciones: c.acciones, ayudas: c.ayudas, estados: c.estados, alertas: c.alertas, ahora: ahora() }; };
  const sector = i => (malla && malla.sectores[+i]) || { nombre: '', provincia: '' };
  const ANIMALES = new Set(['crias', 'alpaca', 'oveja', 'vaca', 'cuy']);
  const cercano = (fila, col) => malla.sectores.reduce((m, s) => { const d = Math.hypot(s.fila - fila, s.columna - col); return d < m.d ? { s, d } : m; }, { s: malla.sectores[0], d: 1e9 }).s;

  async function get(u) {
    const q = u.searchParams, p = u.pathname.replace(/^.*\/api\//, '');
    if (p === 'malla') { const r = await archivo('malla.json'); malla = await r.clone().json(); return r; }
    if (p === 'estado') return json({ etapa: 'listo', modo: null, actualizando: [], sellos: {}, api: 9 });
    if (p === 'datos') return archivo(`datos_${q.get('modo') === 'caso' ? 'caso' : 'vivo'}.json`);
    if (p === 'rancha') {
      if (q.has('fila')) return json({ error: 'En la demo publicada la rancha se ve por sector.' }, 404);
      try { return await archivo(`rancha_${q.get('modo') === 'caso' ? 'caso' : 'vivo'}.json`); }
      catch (e) { return json({ error: 'La rancha no está en la demo publicada: corre la app en local (README).' }, 404); }
    }
    if (p === 'punto') return json({ error: 'En la demo publicada, elige tu chacra tocando un sector del mapa o de la lista.' }, 404);
    if (p === 'campo') return json(campo(q.get('noche') || ''));
    if (p === 'tiempo') {
      const per = q.get('perfil') || 'papa', clave = per === 'papa' || per === 'maiz' ? per : ANIMALES.has(per) ? 'crias' : 'otro';
      const s = cercano(+q.get('fila'), +q.get('columna')), modo = q.get('modo') === 'caso' ? 'caso' : 'vivo';
      return archivo(`tiempo_${modo}_${s.fila}_${s.columna}_${clave}.json`);
    }
    return json({ error: 'no existe en la demo' }, 404);
  }

  function post(u, b, cab) {
    const p = u.pathname.replace(/^.*\/api\//, ''), noche = String(b.noche || ''), c = de(noche);
    const muni = String(cab['X-Qasa-Clave'] || '').trim().toLowerCase() === CLAVE;
    if (p === 'clave') return json({ ok: String(b.clave || '').trim().toLowerCase() === CLAVE });
    if (p === 'reporte') {
      const s = sector(b.sector), danos = (b.danos || []).map(x => `${x.id}:${x.cuanto}`).join(';');
      const anim = (b.danos || []).filter(x => ANIMALES.has(x.id)).reduce((t, x) => t + (+x.cuanto || 0), 0);
      const peor = ['casi_todo', 'mitad', 'poco'].find(k => (b.danos || []).some(x => x.cuanto === k)) || '';
      c.reportes.push({ registrado: ahora().slice(0, 16), noche, sector: s.nombre, provincia: s.provincia, perfil: b.perfil || '', fase: b.fase || '',
        hubo_helada: b.hubo === 'sí' ? 'sí' : 'no', dano: ['ninguno', 'leve', 'fuerte'].includes(b.dano) ? b.dano : 'ninguno', comentario: '',
        tmin_modelo: '', color: '', origen: 'usuario', anexo: b.anexo || s.nombre, familias: String(b.familias || ''), perdida: peor,
        crias_perdidas: anim ? String(anim) : '', telefono: b.acepta ? String(b.telefono || '') : '', acepta_contacto: b.acepta ? 'sí' : '', danos });
      guardar(); return json({ ok: true, reportes: c.reportes });
    }
    if (p === 'accion') {
      const s = sector(b.sector), k = x => x.sector === s.nombre && x.perfil === b.perfil && x.accion === b.accion;
      c.acciones = c.acciones.filter(x => !k(x));
      if (b.hecho !== false) c.acciones.push({ registrado: ahora(), noche, sector: s.nombre, provincia: s.provincia, perfil: b.perfil, fase: b.fase,
        accion: b.accion, texto: '', hecho: 'sí', color: '', origen: 'usuario' });
      guardar(); return json({ ok: true, ...campo(noche) });
    }
    if (!muni) return json({ error: 'hace falta el código del municipio' }, 403);
    if (p === 'estado_aviso') { c.estados[String(b.aviso)] = b.estado; guardar(); return json({ ok: true, ...campo(noche) }); }
    if (p === 'alerta') { c.alertas.push({ registrado: ahora(), noche, sectores: b.sectores || [], origen: 'demostración' }); guardar(); return json({ ok: true, ...campo(noche) }); }
    if (p === 'ayuda') {
      c.ayudas = c.ayudas.filter(x => x.sector !== b.anexo);
      if (b.enviada !== false) c.ayudas.push({ registrado: ahora(), noche, sector: b.anexo, ayuda: b.ayuda || '', enviada: 'sí', origen: 'municipio' });
      guardar(); return json({ ok: true, ...campo(noche) });
    }
    return json({ error: 'no existe en la demo' }, 404);
  }

  window.fetch = function (entrada, op = {}) {
    const url = typeof entrada === 'string' ? entrada : entrada.url;
    if (!/^\/?api\//.test(url) && !/\/api\//.test(new URL(url, location.href).pathname)) return real(entrada, op);
    const u = new URL(url.replace(/^\//, ''), location.href);
    if ((op.method || 'GET').toUpperCase() === 'POST') {
      let b = {}; try { b = JSON.parse(op.body || '{}'); } catch (e) { /* cuerpo vacío */ }
      return post(u, b, op.headers || {});
    }
    return get(u).catch(e => json({ error: String(e.message || e) }, 404));
  };

  /* Aviso fijo y discreto: es la demo publicada; el pronóstico de "hoy" es el calculado el día de la entrega. */
  document.addEventListener('DOMContentLoaded', () => {
    const b = document.createElement('div');
    b.setAttribute('role', 'note');
    b.textContent = 'Demo publicada · mismo modelo de Kaggle (E32) · noche real del 28 jul 2024 y pronóstico calculado el 8 dic 2026. Para el GFS de hoy en vivo, ver el README.';
    b.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:9999;padding:4px 10px;font:12px/1.3 system-ui,sans-serif;text-align:center;background:rgba(11,21,48,.88);color:#dfe7ff;pointer-events:none';
    b.style.transition = 'opacity .6s';
    document.body.appendChild(b);
    setTimeout(() => { b.style.opacity = '0'; setTimeout(() => b.remove(), 700); }, 9000);   // no tapa la barra de pestañas
  });
})();
