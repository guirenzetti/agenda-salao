// tests/apoio/servidor.cjs — servidor estático mínimo para os testes
// Sem dependências. Imita o Cloudflare Pages: "/agendar" serve agendar.html.
// Uso: node tests/apoio/servidor.cjs [porta]   (padrão 5510)
const http = require('http');
const fs = require('fs');
const path = require('path');

const RAIZ = path.resolve(__dirname, '..', '..');
const PORTA = Number(process.argv[2] || process.env.PORTA || 5510);
const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webp': 'image/webp',
};
// Nunca servir arquivos locais sensíveis ou fora do site
const PROIBIDO = /(^|\/)(\.env[^/]*|\.git|node_modules|supabase|tests|playwright-report|test-results)(\/|$)/;

http.createServer((req, res) => {
  let rota = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (rota.endsWith('/')) rota += 'index.html';
  let arq = path.join(RAIZ, rota);
  if (!path.extname(arq) && fs.existsSync(arq + '.html')) arq += '.html';
  const rel = path.relative(RAIZ, arq).split(path.sep).join('/');
  if (rel.startsWith('..') || PROIBIDO.test(rel) || !fs.existsSync(arq) || fs.statSync(arq).isDirectory()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('404');
  }
  res.writeHead(200, { 'Content-Type': TIPOS[path.extname(arq).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(arq).pipe(res);
}).listen(PORTA, '127.0.0.1', () => console.log(`servidor de testes em http://127.0.0.1:${PORTA}`));
