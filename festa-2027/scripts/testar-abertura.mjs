// Roda com `wrangler dev --var AMBIENTE:local --var ABERTURA_TESTE:0` (cápsula já "aberta").
const BASE = process.env.BASE || 'http://localhost:8791';
const h = { 'Content-Type': 'application/json', Origin: BASE };
const adm = await fetch(BASE + '/api/admin/entrar', { method: 'POST', headers: h, body: JSON.stringify({ senha: 'teste-local-123' }) });
const ck = adm.headers.getSetCookie()[0].split(';')[0];
const l = (await (await fetch(BASE + '/api/admin/convidados', { method: 'POST', headers: { ...h, Cookie: ck }, body: JSON.stringify({ nome: 'Cora' }) })).json()).criados[0].link;
const e = await fetch(BASE + '/api/entrar', { method: 'POST', headers: h, body: JSON.stringify({ token: new URL(l).searchParams.get('c') }) });
const cg = e.headers.getSetCookie()[0].split(';')[0];
const s = await (await fetch(BASE + '/api/capsula', { method: 'POST', headers: { ...h, Cookie: cg }, body: JSON.stringify({ carta: 'Olá futuro' }) })).json();
const a = await (await fetch(BASE + '/api/capsula/abrir', { method: 'POST', headers: { ...h, Cookie: cg }, body: '{}' })).json();
const b = await (await fetch(BASE + '/api/capsula/abrir', { method: 'POST', headers: h, body: JSON.stringify({ codigo: s.codigo }) })).json();
const c = await fetch(BASE + '/api/capsula/abrir', { method: 'POST', headers: h, body: JSON.stringify({ codigo: 'AAAA-BBBB-CCCC' }) });
const okk = a.carta === 'Olá futuro' && b.carta === 'Olá futuro' && c.status === 404;
console.log(okk ? 'ok  cápsula abre depois da data, pela dona e pelo código; código errado recusado' : 'FALHA ' + JSON.stringify({ a, b, c: c.status }));
process.exit(okk ? 0 : 1);
