// Lista lo que hay en public/ y lo guarda en src/assets.json.
// Así cada escena sabe si un asset ya llegó o si debe mostrar un placeholder.
import { readdirSync, statSync, writeFileSync, copyFileSync, existsSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const pub = join(raiz, 'public');

// El logo se copia de la app (no se edita allá).
const logoApp = join(raiz, '..', 'app', 'web', 'assets', 'logo_qasa.svg');
if (existsSync(logoApp)) copyFileSync(logoApp, join(pub, 'logo.svg'));

const lista = [];
const recorrer = (d) => {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (statSync(p).isDirectory()) recorrer(p);
    else if (!f.startsWith('.') && !f.endsWith('.md')) lista.push(relative(pub, p).split(sep).join('/'));
  }
};
recorrer(pub);
writeFileSync(join(raiz, 'src', 'assets.json'), JSON.stringify(lista.sort(), null, 2));
console.log(`assets.json: ${lista.length} archivos en public/`);
