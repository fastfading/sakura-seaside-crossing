import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve('.');
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.mkdirSync(path.join(root, 'web'), { recursive: true });
const template = fs.readFileSync(path.join(root, 'src/template.html'), 'utf8');

// 1) regular external bundle (used by local ./index.html during development)
const outApp = path.join(root, 'dist/app.js');
await build({
  entryPoints: [path.join(root, 'src/main.js')],
  bundle: true,
  format: 'iife',
  target: 'es2020',
  outfile: outApp,
  logLevel: 'warning',
});
fs.writeFileSync(path.join(root, 'index.html'), template.replace('__APP_SCRIPT__', './dist/app.js'));

// 2) single-file offline build → web/index.html (GitHub Pages) + dist/index.html (local copy)
const min = await build({
  entryPoints: [path.join(root, 'src/main.js')],
  bundle: true,
  format: 'iife',
  target: 'es2020',
  minify: true,
  write: false,
  legalComments: 'none',
});
let js = min.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const singleHtml = template.replace('<script src="__APP_SCRIPT__"></script>', () => '<script>\n' + js + '\n</script>');
fs.writeFileSync(path.join(root, 'web/index.html'), singleHtml);
fs.writeFileSync(path.join(root, 'dist/index.html'), singleHtml);

const kb = (s) => (Buffer.byteLength(s) / 1024).toFixed(0) + ' KB';
console.log('dist/app.js', kb(fs.readFileSync(outApp)));
console.log('web/index.html', kb(singleHtml));
console.log('dist/index.html', kb(singleHtml));
