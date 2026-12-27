// Packs the built game into one offline HTML file: dist/delivery-kalesh.html
import { readFileSync, writeFileSync } from 'node:fs';
let html = readFileSync('dist/index.html', 'utf8');
let js = '', css = '';
html = html.replace(/<script type="module"[^>]*src="\.\/(assets\/[^"]+)"><\/script>/, (_, f) => ((js = readFileSync('dist/' + f, 'utf8')), ''));
html = html.replace(/<link rel="stylesheet"[^>]*href="\.\/(assets\/[^"]+)">/, (_, f) => ((css = readFileSync('dist/' + f, 'utf8')), ''));
html = html.replace('</head>', () => `<style>${css}</style>\n</head>`)
  .replace('</body>', () => `<script type="module">${js.replace(/<\/script/g, '<\\/script')}</script>\n</body>`);
writeFileSync('dist/delivery-kalesh.html', html);
