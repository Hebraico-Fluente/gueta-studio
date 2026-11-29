// API da festa: Aniversário + Réveillon 2027.
// Convidados entram por link individual (?c=TOKEN) e recebem um cookie HttpOnly.
// O administrador entra com senha (segredo ADMIN_PASSWORD). Nenhum segredo vai ao navegador.

const TZ_OFFSET = '-03:00'; // America/Sao_Paulo, sem horário de verão desde 2019
const ABERTURA_REAL = Date.parse('2028-01-01T00:00:00-03:00');
// Só para testar em `wrangler dev`: AMBIENTE=local e ABERTURA_TESTE=<ms>. Em produção vale sempre a data real.
let ABERTURA_CAPSULAS = ABERTURA_REAL;
const MAX_FOTO = 6 * 1024 * 1024;
const CATEGORIAS = ['entradas', 'principais', 'acompanhamentos', 'vegetarianos', 'sobremesas', 'bebidas', 'outros'];
const EMOJIS = ['amei', 'rindo', 'brinde', 'emocionei'];
const ENQUETES = { 'primeiro-a-dancar': null, 'musica-da-virada': null };

const PADRAO = {
  aniversariante: 'Nome do aniversariante',
  foto: '',
  idade: '',
  inicio: '2026-12-31T20:00',
  fim: '2027-01-01T05:00',
  local_nome: 'Local a definir',
  endereco: 'Endereço completo a definir',
  como_chegar: '',
  estacionamento: '',
  orientacoes: '',
  boas_vindas: 'Vamos celebrar mais um ano de vida e começar 2027 juntos!',
  url_site: '',
  spotify_playlist: '',
  brinde_quiz: 'Um brinde especial do aniversariante',
  acesso_aberto: '1',        // 1 = quem abrir o endereço entra direto (sem link pessoal)
  codigo_aberto: '',          // código para auto-cadastro (vazio = só links individuais)
  fase_manual: '',            // '', antes, durante, depois
  quiz_estado: 'fechado',     // fechado | aberto | encerrado
  quiz_ranking_visivel: '0',
  quiz_vencedor_revelado: '0',
  recursos: JSON.stringify({ rsvp: 1, jantar: 1, quiz: 1, playlist: 1, mural: 1, capsula: 1, fotos: 1, diversao: 1, bingo: 1, previsoes: 1, enquetes: 1, brinde: 1, gerador: 1, cartao: 1, easter: 1 }),
};

// ───────────────────────── utilidades
const enc = new TextEncoder();
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const deB64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const sha256 = async (s) => b64u(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const aleatorio = (n = 24) => b64u(crypto.getRandomValues(new Uint8Array(n)));
async function hmac(segredo, msg) {
  const k = await crypto.subtle.importKey('raw', enc.encode(segredo), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64u(await crypto.subtle.sign('HMAC', k, enc.encode(msg)));
}
function igual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0;
}
const texto = (v, max, obrigatorio = false) => {
  const s = typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim() : '';
  if (obrigatorio && !s) throw new Erro(400, 'Preencha os campos obrigatórios.');
  if (s.length > max) throw new Erro(400, `Texto longo demais (máximo de ${max} caracteres).`);
  return s;
};
const emailOk = (e) => /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,}$/i.test(e);
const normalizar = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
class Erro extends Error { constructor(status, msg) { super(msg); this.status = status; } }

const SEG = {
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'camera=(self), microphone=(), geolocation=()',
  'Strict-Transport-Security': 'max-age=31536000',
  'Content-Security-Policy': "default-src 'self'; font-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; frame-src https://open.spotify.com; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
};
function blindar(res) {
  const r = new Response(res.body, res);
  for (const [k, v] of Object.entries(SEG)) r.headers.set(k, v);
  return r;
}
const json = (dados, status = 200, extra = {}) => new Response(JSON.stringify(dados), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra } });

function cookies(req) {
  const o = {}; (req.headers.get('Cookie') || '').split(';').forEach((p) => { const i = p.indexOf('='); if (i > 0) o[p.slice(0, i).trim()] = p.slice(i + 1).trim(); }); return o;
}
const cookie = (nome, valor, maxAge) => `${nome}=${valor}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;

// ───────────────────────── configuração e fase
async function config(env) {
  const { results } = await env.DB.prepare('SELECT chave, valor FROM config').all();
  const c = { ...PADRAO }; for (const r of results) c[r.chave] = r.valor;
  try { c.recursos = { ...JSON.parse(PADRAO.recursos), ...JSON.parse(c.recursos) }; } catch { c.recursos = JSON.parse(PADRAO.recursos); }
  return c;
}
const instante = (local) => Date.parse(local + ':00' + TZ_OFFSET);
function fase(c, agora = Date.now()) {
  if (['antes', 'durante', 'depois'].includes(c.fase_manual)) return c.fase_manual;
  if (agora < instante(c.inicio)) return 'antes';
  if (agora < instante(c.fim)) return 'durante';
  return 'depois';
}
async function mudou(env) { await env.DB.prepare('UPDATE mudancas SET versao = versao + 1 WHERE id = 1').run(); }

// Freio atômico: n pedidos por janela (segundos) por chave.
async function freio(env, chave, max, janela) {
  const j = Math.floor(Date.now() / 1000 / janela);
  const r = await env.DB.prepare(`INSERT INTO limites (chave, n, janela) VALUES (?1, 1, ?2)
    ON CONFLICT(chave) DO UPDATE SET n = CASE WHEN janela = ?2 THEN n + 1 ELSE 1 END, janela = ?2 RETURNING n`).bind(chave, j).first();
  if (r.n > max) throw new Erro(429, 'Muitas tentativas. Espere um pouco e tente de novo.');
}
const ip = (req) => req.headers.get('CF-Connecting-IP') || 'local';

// ───────────────────────── autenticação
async function convidado(req, env) {
  const t = cookies(req).convite;
  if (!t) return null;
  return env.DB.prepare('SELECT * FROM convidados WHERE token_hash = ?').bind(await sha256(t)).first();
}
async function exigirConvidado(req, env) {
  const g = await convidado(req, env);
  if (!g) throw new Erro(401, 'Abra o seu link de convite para continuar.');
  return g;
}
async function ehAdmin(req, env) {
  const v = cookies(req).adm; if (!v || !env.SESSION_SECRET) return false;
  const [exp, sig] = v.split('.'); if (!exp || Number(exp) < Date.now()) return false;
  return igual(sig, await hmac(env.SESSION_SECRET, 'adm:' + exp));
}
async function exigirAdmin(req, env) { if (!(await ehAdmin(req, env))) throw new Erro(401, 'Entre no painel.'); }

// ───────────────────────── e-mail (Resend)
async function enviarEmail(env, para, assunto, html) {
  if (!env.RESEND_API_KEY) return false;
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST', headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env.EMAIL_FROM, to: [para], subject: assunto, html }),
  });
  return r.ok;
}
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// ───────────────────────── cápsula (AES-GCM, chave derivada do segredo CAPSULE_KEY)
async function chaveCapsula(env) {
  if (!env.CAPSULE_KEY) throw new Erro(503, 'A cápsula ainda não foi configurada.');
  const base = await crypto.subtle.importKey('raw', enc.encode(env.CAPSULE_KEY), 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: enc.encode('capsula-2028'), info: enc.encode('v1') }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

// ───────────────────────── fotos
function tipoImagem(b) {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'image/webp';
  return null;
}
async function guardarFoto(env, dataUrlOuNada, prefixo) {
  if (!dataUrlOuNada) return null;
  const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrlOuNada);
  if (!m) throw new Erro(400, 'Formato de imagem inválido.');
  const bytes = Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0));
  if (bytes.length > MAX_FOTO) throw new Erro(413, 'Imagem grande demais.');
  const tipo = tipoImagem(bytes); if (!tipo) throw new Erro(400, 'O arquivo não é uma imagem válida.');
  const chave = `${prefixo}/${Date.now()}-${aleatorio(9)}`;
  await env.FOTOS.put(chave, bytes, { httpMetadata: { contentType: tipo } });
  return chave;
}

// ───────────────────────── calendário
function ics(c, url) {
  const f = (l) => l.replace(/[-:]/g, '') + '00';
  const e = (s) => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
  const desc = `${c.boas_vindas}\n\nConvite: ${url}`;
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Festa 2027//PT-BR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VTIMEZONE', 'TZID:America/Sao_Paulo', 'BEGIN:STANDARD', 'DTSTART:19700101T000000', 'TZOFFSETFROM:-0300', 'TZOFFSETTO:-0300', 'TZNAME:-03', 'END:STANDARD', 'END:VTIMEZONE',
    'BEGIN:VEVENT', `UID:festa-2027-${f(c.inicio)}@festa`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
    `DTSTART;TZID=America/Sao_Paulo:${f(c.inicio)}`, `DTEND;TZID=America/Sao_Paulo:${f(c.fim)}`,
    `SUMMARY:${e('Aniversário + Réveillon 2027 de ' + c.aniversariante)}`, `LOCATION:${e(c.local_nome + ', ' + c.endereco)}`,
    `DESCRIPTION:${e(desc)}`, `URL:${url}`, 'BEGIN:VALARM', 'TRIGGER:-PT3H', 'ACTION:DISPLAY', 'DESCRIPTION:A festa começa em 3 horas!', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
}

// ───────────────────────── CSV
function csv(linhas) {
  if (!linhas.length) return '\ufeff';
  const cols = Object.keys(linhas[0]);
  const c = (v) => { const s = v == null ? '' : String(v); return /[",\n;]/.test(s) || /^[=+\-@]/.test(s) ? '"' + s.replace(/^([=+\-@])/, "'$1").replace(/"/g, '""') + '"' : s; };
  return '\ufeff' + [cols.join(','), ...linhas.map((l) => cols.map((k) => c(l[k])).join(','))].join('\n');
}

// ───────────────────────── rotas
const rotas = [];
const rota = (metodo, padrao, fn) => rotas.push({ metodo, re: new RegExp('^' + padrao.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$'), fn });

// Entrar com o link do convite: troca o token da URL por um cookie HttpOnly.
rota('POST', '/api/entrar', async (req, env) => {
  await freio(env, 'entrar:' + ip(req), 30, 600);
  const { token, codigo, nome, auto } = await req.json();
  if (auto) {
    // Acesso aberto: cria um convidado anônimo na primeira visita. O nome vem depois, em /api/nome ou no RSVP.
    const c = await config(env);
    if (c.acesso_aberto !== '1') throw new Erro(403, 'Este convite é pessoal. Abra o link que você recebeu.');
    await freio(env, 'auto:' + ip(req), 80, 3600); // generoso: vários convidados compartilham o Wi-Fi da festa
    const t = aleatorio();
    await env.DB.prepare('INSERT INTO convidados (token_hash, nome) VALUES (?, ?)').bind(await sha256(t), 'Convidado').run();
    return json({ ok: true }, 200, { 'Set-Cookie': cookie('convite', t, 60 * 60 * 24 * 800) });
  }
  if (token) {
    const g = await env.DB.prepare('SELECT id FROM convidados WHERE token_hash = ?').bind(await sha256(String(token))).first();
    if (!g) throw new Erro(404, 'Convite não encontrado. Confira o link que você recebeu.');
    return json({ ok: true }, 200, { 'Set-Cookie': cookie('convite', String(token), 60 * 60 * 24 * 800) });
  }
  const c = await config(env);
  if (!c.codigo_aberto || !igual(String(codigo || '').trim().toUpperCase(), c.codigo_aberto.toUpperCase())) throw new Erro(403, 'Código inválido.');
  await freio(env, 'cadastro:' + ip(req), 8, 3600);
  const t = aleatorio();
  await env.DB.prepare('INSERT INTO convidados (token_hash, nome) VALUES (?, ?)').bind(await sha256(t), texto(nome, 80, true)).run();
  return json({ ok: true, token: t }, 200, { 'Set-Cookie': cookie('convite', t, 60 * 60 * 24 * 800) });
});
rota('POST', '/api/nome', async (req, env) => {
  const g = await exigirConvidado(req, env); await freio(env, 'nome:' + g.id, 20, 3600);
  const { nome } = await req.json();
  await env.DB.prepare('UPDATE convidados SET nome=? WHERE id=?').bind(texto(nome, 80, true), g.id).run();
  await mudou(env); return json({ ok: true });
});
rota('POST', '/api/sair', async () => json({ ok: true }, 200, { 'Set-Cookie': cookie('convite', '', 0) }));

// Recuperar o link por e-mail (resposta igual exista ou não).
rota('POST', '/api/recuperar-link', async (req, env, ctx) => {
  await freio(env, 'rec:' + ip(req), 5, 3600);
  const { email } = await req.json(); const e = texto(email, 254).toLowerCase();
  if (emailOk(e)) {
    ctx.waitUntil((async () => {
      const g = await env.DB.prepare('SELECT id, nome FROM convidados WHERE lower(email) = ? AND papel = ?').bind(e, 'convidado').first();
      if (!g) return;
      const t = aleatorio();
      await env.DB.prepare('UPDATE convidados SET token_hash = ? WHERE id = ?').bind(await sha256(t), g.id).run();
      const url = new URL(req.url).origin + '/?c=' + t;
      await enviarEmail(env, e, 'Seu link da festa', `<p>Oi, ${esc(g.nome)}!</p><p>Aqui está o seu link pessoal da festa: <a href="${url}">${url}</a></p><p>O link antigo deixou de valer.</p>`);
    })());
  }
  return json({ ok: true });
});

// Estado geral: tudo que a página precisa num pedido só.
rota('GET', '/api/estado', async (req, env) => {
  const c = await config(env); const g = await convidado(req, env); const adm = await ehAdmin(req, env);
  const conf = await env.DB.prepare("SELECT count(*) n, sum(CASE WHEN acompanhante IS NOT NULL AND acompanhante <> '' THEN 1 ELSE 0 END) a FROM convidados WHERE status = 'sim'").first();
  const caps = await env.DB.prepare('SELECT count(*) n FROM capsulas').first();
  const v = await env.DB.prepare('SELECT versao FROM mudancas WHERE id = 1').first();
  const publico = {
    aniversariante: c.aniversariante, foto: c.foto, idade: c.idade, inicio: c.inicio, fim: c.fim, boas_vindas: c.boas_vindas,
    recursos: c.recursos, fase: fase(c), agora: Date.now(), abertura_capsulas: ABERTURA_CAPSULAS, versao: v.versao,
    cadastro_aberto: !!c.codigo_aberto, acesso_aberto: c.acesso_aberto === '1', confirmados: (conf.n || 0) + (conf.a || 0), capsulas: caps.n,
    quiz: { estado: c.quiz_estado, ranking: c.quiz_ranking_visivel === '1', vencedor: c.quiz_vencedor_revelado === '1', brinde: c.brinde_quiz },
  };
  if (!g && !adm) return json({ ...publico, convidado: null });
  return json({
    ...publico,
    local_nome: c.local_nome, endereco: c.endereco, como_chegar: c.como_chegar, estacionamento: c.estacionamento, orientacoes: c.orientacoes, spotify_playlist: c.spotify_playlist,
    convidado: g ? { id: g.id, nome: g.nome, email: g.email, papel: g.papel, status: g.status, acompanhante: g.acompanhante, acompanhante_permitido: !!g.acompanhante_permitido, restricoes: g.restricoes, observacoes: g.observacoes, mural_ok: !!g.mural_ok } : { id: 0, nome: 'Administrador', papel: 'admin' },
  });
});
rota('GET', '/api/versao', async (req, env) => json(await env.DB.prepare('SELECT versao FROM mudancas WHERE id = 1').first()));

// RSVP
rota('POST', '/api/rsvp', async (req, env) => {
  const g = await exigirConvidado(req, env); if (g.papel !== 'convidado') throw new Erro(403, 'Somente convidados.');
  await freio(env, 'rsvp:' + g.id, 20, 3600);
  const b = await req.json();
  if (!['sim', 'talvez', 'nao'].includes(b.status)) throw new Erro(400, 'Escolha uma resposta.');
  const nome = texto(b.nome, 80, true); const email = texto(b.email, 254).toLowerCase();
  if (email && !emailOk(email)) throw new Erro(400, 'E-mail inválido.');
  const acomp = g.acompanhante_permitido && b.status === 'sim' ? texto(b.acompanhante, 80) : '';
  await env.DB.prepare(`UPDATE convidados SET nome=?, email=?, status=?, acompanhante=?, restricoes=?, observacoes=?, mural_ok=?, respondido_em=datetime('now') WHERE id=?`)
    .bind(nome, email || null, b.status, acomp || null, texto(b.restricoes, 300), texto(b.observacoes, 600), b.mural_ok ? 1 : 0, g.id).run();
  await mudou(env); return json({ ok: true });
});
rota('GET', '/api/confirmados', async (req, env) => {
  await exigirConvidado(req, env).catch(async (e) => { if (!(await ehAdmin(req, env))) throw e; });
  const { results } = await env.DB.prepare("SELECT nome, acompanhante FROM convidados WHERE status='sim' AND mural_ok=1 ORDER BY respondido_em").all();
  return json(results.map((r) => ({ nome: r.nome, com_acompanhante: !!r.acompanhante })));
});

// Jantar
rota('GET', '/api/pratos', async (req, env) => {
  const g = await exigirConvidado(req, env);
  const { results } = await env.DB.prepare('SELECT id, convidado_id, categoria, nome, quem, quantidade, alergenicos, descricao, foto FROM pratos ORDER BY categoria, id').all();
  const contagem = {}; for (const p of results) { const k = normalizar(p.nome); contagem[k] = (contagem[k] || 0) + 1; }
  const porCat = Object.fromEntries(CATEGORIAS.map((k) => [k, 0])); results.forEach((p) => porCat[p.categoria]++);
  return json({ categorias: porCat, pratos: results.map((p) => ({ ...p, meu: p.convidado_id === g.id, repetido: contagem[normalizar(p.nome)] > 1, convidado_id: undefined, foto: p.foto ? '/api/img/' + encodeURIComponent(p.foto) : null })) });
});
async function dadosPrato(env, b) {
  if (!CATEGORIAS.includes(b.categoria)) throw new Erro(400, 'Escolha uma categoria.');
  return { categoria: b.categoria, nome: texto(b.nome, 80, true), quem: texto(b.quem, 80, true), quantidade: texto(b.quantidade, 60), alergenicos: texto(b.alergenicos, 200), descricao: texto(b.descricao, 400) };
}
rota('POST', '/api/pratos', async (req, env) => {
  const g = await exigirConvidado(req, env); await freio(env, 'prato:' + g.id, 15, 3600);
  const b = await req.json(); const d = await dadosPrato(env, b);
  const dup = await env.DB.prepare('SELECT id FROM pratos WHERE convidado_id=? AND nome=? AND categoria=?').bind(g.id, d.nome, d.categoria).first();
  if (dup) throw new Erro(409, 'Você já cadastrou este prato.');
  const foto = await guardarFoto(env, b.foto, 'pratos');
  await env.DB.prepare('INSERT INTO pratos (convidado_id, categoria, nome, quem, quantidade, alergenicos, descricao, foto) VALUES (?,?,?,?,?,?,?,?)')
    .bind(g.id, d.categoria, d.nome, d.quem, d.quantidade, d.alergenicos, d.descricao, foto).run();
  await mudou(env); return json({ ok: true });
});
rota('PUT', '/api/pratos/:id', async (req, env, p) => {
  const g = await exigirConvidado(req, env); const d = await dadosPrato(env, await req.json());
  const r = await env.DB.prepare(`UPDATE pratos SET categoria=?, nome=?, quem=?, quantidade=?, alergenicos=?, descricao=?, atualizado_em=datetime('now') WHERE id=? AND convidado_id=?`)
    .bind(d.categoria, d.nome, d.quem, d.quantidade, d.alergenicos, d.descricao, Number(p.id), g.id).run();
  if (!r.meta.changes) throw new Erro(403, 'Só quem cadastrou pode editar.');
  await mudou(env); return json({ ok: true });
});
rota('DELETE', '/api/pratos/:id', async (req, env, p) => {
  const adm = await ehAdmin(req, env); const g = adm ? null : await exigirConvidado(req, env);
  const pr = await env.DB.prepare('SELECT * FROM pratos WHERE id=?').bind(Number(p.id)).first();
  if (!pr || (!adm && pr.convidado_id !== g.id)) throw new Erro(403, 'Só quem cadastrou pode excluir.');
  if (pr.foto) await env.FOTOS.delete(pr.foto);
  await env.DB.prepare('DELETE FROM pratos WHERE id=?').bind(pr.id).run(); await mudou(env); return json({ ok: true });
});

// Quiz: as respostas certas nunca saem antes do resultado ser revelado.
rota('GET', '/api/quiz', async (req, env) => {
  const g = await exigirConvidado(req, env); const c = await config(env);
  const t = await env.DB.prepare('SELECT * FROM tentativas WHERE convidado_id=?').bind(g.id).first();
  const revelado = c.quiz_vencedor_revelado === '1';
  const { results } = await env.DB.prepare('SELECT id, tipo, texto, opcoes, correta, demo FROM perguntas ORDER BY ordem, id').all();
  const perguntas = results.map((q) => ({ id: q.id, tipo: q.tipo, texto: q.texto, opcoes: JSON.parse(q.opcoes), demo: !!q.demo, ...(revelado ? { correta: q.correta } : {}) }));
  return json({
    estado: c.quiz_estado, brinde: c.brinde_quiz, revelado,
    tentativa: t ? { iniciada: true, terminada: !!t.fim_ms, pontos: t.fim_ms ? t.pontos : null, respostas: t.respostas ? JSON.parse(t.respostas) : null } : null,
    perguntas: c.quiz_estado === 'aberto' || t?.fim_ms || revelado ? perguntas : [],
  });
});
rota('POST', '/api/quiz/iniciar', async (req, env) => {
  const g = await exigirConvidado(req, env); const c = await config(env);
  if (g.papel !== 'convidado') throw new Erro(403, 'Somente convidados.');
  if (c.quiz_estado !== 'aberto') throw new Erro(409, 'O quiz não está aberto.');
  await env.DB.prepare('INSERT OR IGNORE INTO tentativas (convidado_id, inicio_ms) VALUES (?, ?)').bind(g.id, Date.now()).run();
  return json({ ok: true });
});
rota('POST', '/api/quiz/enviar', async (req, env) => {
  const g = await exigirConvidado(req, env); const c = await config(env);
  if (c.quiz_estado !== 'aberto') throw new Erro(409, 'O quiz não está aberto.');
  const t = await env.DB.prepare('SELECT * FROM tentativas WHERE convidado_id=?').bind(g.id).first();
  if (!t) throw new Erro(409, 'Comece o quiz primeiro.');
  if (t.fim_ms) throw new Erro(409, 'Você já usou sua tentativa oficial.');
  const { respostas } = await req.json();
  const { results } = await env.DB.prepare('SELECT id, correta, opcoes FROM perguntas').all();
  const limpas = {}; let pontos = 0;
  for (const q of results) {
    const r = respostas?.[q.id]; const n = Number.isInteger(r) && r >= 0 && r < JSON.parse(q.opcoes).length ? r : null;
    limpas[q.id] = n; if (n === q.correta) pontos += 10;
  }
  const r = await env.DB.prepare('UPDATE tentativas SET fim_ms=?, respostas=?, pontos=? WHERE convidado_id=? AND fim_ms IS NULL').bind(Date.now(), JSON.stringify(limpas), pontos, g.id).run();
  if (!r.meta.changes) throw new Erro(409, 'Você já usou sua tentativa oficial.');
  await mudou(env); return json({ ok: true, enviado: true });
});
async function ranking(env) {
  const { results } = await env.DB.prepare(`SELECT c.nome, t.pontos, (t.fim_ms - t.inicio_ms) tempo FROM tentativas t JOIN convidados c ON c.id = t.convidado_id
    WHERE t.fim_ms IS NOT NULL ORDER BY t.pontos DESC, tempo ASC, t.fim_ms ASC LIMIT 50`).all();
  return results;
}
rota('GET', '/api/quiz/ranking', async (req, env) => {
  const adm = await ehAdmin(req, env); if (!adm) await exigirConvidado(req, env);
  const c = await config(env);
  if (!adm && c.quiz_ranking_visivel !== '1' && c.quiz_vencedor_revelado !== '1') return json({ visivel: false });
  return json({ visivel: true, vencedor_revelado: c.quiz_vencedor_revelado === '1', ranking: await ranking(env) });
});

// Playlist
rota('GET', '/api/musicas', async (req, env) => {
  const g = await exigirConvidado(req, env);
  const { results } = await env.DB.prepare(`SELECT m.id, m.titulo, m.artista, m.link, m.aprovada, m.convidado_id, c.nome autor, (SELECT count(*) FROM votos_musica v WHERE v.musica_id = m.id) votos,
    EXISTS(SELECT 1 FROM votos_musica v WHERE v.musica_id = m.id AND v.convidado_id = ?) votei FROM musicas m JOIN convidados c ON c.id = m.convidado_id WHERE m.oculta = 0 ORDER BY votos DESC, m.id`).bind(g.id).all();
  return json(results.map((m) => ({ ...m, meu: m.convidado_id === g.id, convidado_id: undefined, votei: !!m.votei, aprovada: !!m.aprovada })));
});
rota('POST', '/api/musicas', async (req, env) => {
  const g = await exigirConvidado(req, env); await freio(env, 'musica:' + g.id, 15, 3600);
  const b = await req.json(); const titulo = texto(b.titulo, 120, true), artista = texto(b.artista, 120, true); let link = texto(b.link, 300);
  if (link && !/^https:\/\/(open\.spotify\.com|spotify\.link)\//.test(link)) throw new Erro(400, 'O link precisa ser do Spotify (open.spotify.com).');
  const { results } = await env.DB.prepare('SELECT titulo, artista FROM musicas WHERE oculta = 0').all();
  if (results.some((m) => normalizar(m.titulo) === normalizar(titulo) && normalizar(m.artista) === normalizar(artista))) throw new Erro(409, 'Essa música já foi sugerida. Que tal votar nela?');
  await env.DB.prepare('INSERT INTO musicas (convidado_id, titulo, artista, link) VALUES (?,?,?,?)').bind(g.id, titulo, artista, link || null).run();
  await mudou(env); return json({ ok: true });
});
rota('POST', '/api/musicas/:id/voto', async (req, env, p) => {
  const g = await exigirConvidado(req, env); const id = Number(p.id);
  const r = await env.DB.prepare('DELETE FROM votos_musica WHERE musica_id=? AND convidado_id=?').bind(id, g.id).run();
  if (!r.meta.changes) await env.DB.prepare('INSERT OR IGNORE INTO votos_musica (musica_id, convidado_id) SELECT id, ? FROM musicas WHERE id=?').bind(g.id, id).run();
  await mudou(env); return json({ ok: true });
});
rota('DELETE', '/api/musicas/:id', async (req, env, p) => {
  const adm = await ehAdmin(req, env); const g = adm ? null : await exigirConvidado(req, env);
  const r = adm ? await env.DB.prepare('DELETE FROM musicas WHERE id=?').bind(Number(p.id)).run() : await env.DB.prepare('DELETE FROM musicas WHERE id=? AND convidado_id=?').bind(Number(p.id), g.id).run();
  if (!r.meta.changes) throw new Erro(403, 'Só quem sugeriu pode excluir.');
  await env.DB.prepare('DELETE FROM votos_musica WHERE musica_id=?').bind(Number(p.id)).run(); await mudou(env); return json({ ok: true });
});

// Mural de mensagens
const TIPOS_MSG = ['desejo', 'memoria', 'historia', 'carinho'];
rota('GET', '/api/mensagens', async (req, env) => {
  const g = await convidado(req, env); const adm = await ehAdmin(req, env); if (!g && !adm) throw new Erro(401, 'Abra o seu link de convite.');
  const gid = g?.id || 0;
  const { results } = await env.DB.prepare('SELECT id, convidado_id, autor, tipo, texto, foto, cor, publica, criado_em FROM mensagens WHERE oculta = 0 AND (publica = 1 OR convidado_id = ?) ORDER BY id DESC LIMIT 200').bind(gid).all();
  const { results: rs } = await env.DB.prepare('SELECT mensagem_id, emoji, count(*) n, max(convidado_id = ?) minha FROM reacoes GROUP BY mensagem_id, emoji').bind(gid).all();
  return json(results.map((m) => ({ ...m, convidado_id: undefined, meu: m.convidado_id === gid, publica: !!m.publica, foto: m.foto ? '/api/img/' + encodeURIComponent(m.foto) : null,
    reacoes: EMOJIS.map((e) => { const r = rs.find((x) => x.mensagem_id === m.id && x.emoji === e); return { emoji: e, n: r?.n || 0, minha: !!r?.minha }; }) })));
});
rota('POST', '/api/mensagens', async (req, env) => {
  const g = await exigirConvidado(req, env); await freio(env, 'msg:' + g.id, 10, 3600);
  const b = await req.json(); const t = texto(b.texto, 1500, true); const tipo = TIPOS_MSG.includes(b.tipo) ? b.tipo : 'carinho';
  const ultima = await env.DB.prepare('SELECT 1 FROM (SELECT texto FROM mensagens WHERE convidado_id=? ORDER BY id DESC LIMIT 5) WHERE texto=?').bind(g.id, t).first();
  if (ultima) throw new Erro(409, 'Essa mensagem já foi enviada.');
  const foto = await guardarFoto(env, b.foto, 'mensagens');
  await env.DB.prepare('INSERT INTO mensagens (convidado_id, autor, tipo, texto, foto, cor, publica) VALUES (?,?,?,?,?,?,?)')
    .bind(g.id, texto(b.autor, 80) || g.nome, tipo, t, foto, /^(ouro|champagne|noite|rose)$/.test(b.cor) ? b.cor : 'ouro', b.publica ? 1 : 0).run();
  await mudou(env); return json({ ok: true });
});
rota('DELETE', '/api/mensagens/:id', async (req, env, p) => {
  const adm = await ehAdmin(req, env); const g = adm ? null : await exigirConvidado(req, env);
  const m = await env.DB.prepare('SELECT * FROM mensagens WHERE id=?').bind(Number(p.id)).first();
  if (!m || (!adm && m.convidado_id !== g.id)) throw new Erro(403, 'Só quem escreveu pode excluir.');
  if (m.foto) await env.FOTOS.delete(m.foto);
  await env.DB.batch([env.DB.prepare('DELETE FROM reacoes WHERE mensagem_id=?').bind(m.id), env.DB.prepare('DELETE FROM mensagens WHERE id=?').bind(m.id)]);
  await mudou(env); return json({ ok: true });
});
rota('POST', '/api/mensagens/:id/reacao', async (req, env, p) => {
  const g = await exigirConvidado(req, env); const { emoji } = await req.json(); if (!EMOJIS.includes(emoji)) throw new Erro(400, 'Reação inválida.');
  const id = Number(p.id);
  const r = await env.DB.prepare('DELETE FROM reacoes WHERE mensagem_id=? AND convidado_id=? AND emoji=?').bind(id, g.id, emoji).run();
  if (!r.meta.changes) await env.DB.prepare('INSERT OR IGNORE INTO reacoes (mensagem_id, convidado_id, emoji) SELECT id, ?, ? FROM mensagens WHERE id=? AND publica=1 AND oculta=0').bind(g.id, emoji, id).run();
  await mudou(env); return json({ ok: true });
});

// Cápsula do tempo
rota('GET', '/api/capsula', async (req, env) => {
  const g = await exigirConvidado(req, env);
  const cap = await env.DB.prepare('SELECT selada_em, lembrete, email FROM capsulas WHERE convidado_id=?').bind(g.id).first();
  return json({ selada: !!cap, selada_em: cap?.selada_em, lembrete: !!cap?.lembrete, abertura: ABERTURA_CAPSULAS, aberta: Date.now() >= ABERTURA_CAPSULAS });
});
rota('POST', '/api/capsula', async (req, env, _p, ctx) => {
  const g = await exigirConvidado(req, env); if (g.papel !== 'convidado') throw new Erro(403, 'Somente convidados.');
  await freio(env, 'cap:' + g.id, 5, 3600);
  const b = await req.json(); const carta = texto(b.carta, 12000, true);
  const respostas = Object.fromEntries(Object.entries(b.respostas || {}).slice(0, 10).map(([k, v]) => [texto(k, 120), texto(v, 1500)]));
  const lembrete = !!b.lembrete; const email = texto(b.email, 254).toLowerCase();
  if (lembrete && (!emailOk(email) || !b.consentimento)) throw new Erro(400, 'Para o lembrete, informe um e-mail válido e marque o consentimento.');
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cifra = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode('capsula:' + g.id) }, await chaveCapsula(env), enc.encode(JSON.stringify({ carta, respostas, nome: g.nome })));
  const codigo = aleatorio(9).toUpperCase().replace(/[^A-Z0-9]/g, 'X').slice(0, 12).replace(/(.{4})(?=.)/g, '$1-');
  const r = await env.DB.prepare('INSERT OR IGNORE INTO capsulas (convidado_id, cifra, iv, recuperacao_hash, email, lembrete) VALUES (?,?,?,?,?,?)')
    .bind(g.id, b64u(cifra), b64u(iv), await sha256('rec:' + codigo), lembrete ? email : null, lembrete ? 1 : 0).run();
  if (!r.meta.changes) throw new Erro(409, 'Sua cápsula já está selada.');
  if (lembrete) ctx.waitUntil(enviarEmail(env, email, 'Sua cápsula do tempo foi selada', `<p>Oi, ${esc(g.nome)}!</p><p>Sua carta para o futuro está guardada até <b>1º de janeiro de 2028</b>. Nesse dia mandaremos um lembrete para este e-mail.</p><p>Seu código de recuperação: <b>${codigo}</b></p>`));
  await mudou(env); return json({ ok: true, codigo });
});
// Ler a cápsula: só a partir de 01/01/2028, com o cookie do dono ou com o código de recuperação.
rota('POST', '/api/capsula/abrir', async (req, env) => {
  await freio(env, 'abrir:' + ip(req), 10, 3600);
  if (Date.now() < ABERTURA_CAPSULAS) throw new Erro(423, 'A cápsula só abre em 1º de janeiro de 2028.');
  const b = await req.json().catch(() => ({})); let cap;
  if (b.codigo) cap = await env.DB.prepare('SELECT * FROM capsulas WHERE recuperacao_hash=?').bind(await sha256('rec:' + String(b.codigo).trim().toUpperCase())).first();
  else { const g = await exigirConvidado(req, env); cap = await env.DB.prepare('SELECT * FROM capsulas WHERE convidado_id=?').bind(g.id).first(); }
  if (!cap) throw new Erro(404, 'Cápsula não encontrada.');
  const claro = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deB64u(cap.iv), additionalData: enc.encode('capsula:' + cap.convidado_id) }, await chaveCapsula(env), deB64u(cap.cifra));
  return json({ ...JSON.parse(new TextDecoder().decode(claro)), selada_em: cap.selada_em });
});

// Fotos da festa (liberadas a partir do dia do evento)
rota('GET', '/api/fotos', async (req, env) => {
  const g = await convidado(req, env); const adm = await ehAdmin(req, env); if (!g && !adm) throw new Erro(401, 'Abra o seu link de convite.');
  const gid = g?.id || 0;
  const { results } = await env.DB.prepare(`SELECT f.id, f.chave, f.legenda, f.convidado_id, c.nome autor, (SELECT count(*) FROM curtidas_foto x WHERE x.foto_id=f.id) curtidas,
    EXISTS(SELECT 1 FROM curtidas_foto x WHERE x.foto_id=f.id AND x.convidado_id=?) curti FROM fotos f JOIN convidados c ON c.id=f.convidado_id WHERE f.oculta=0 ORDER BY f.id DESC LIMIT 300`).bind(gid).all();
  return json(results.map((f) => ({ id: f.id, url: '/api/img/' + encodeURIComponent(f.chave), legenda: f.legenda, autor: f.autor, curtidas: f.curtidas, curti: !!f.curti, meu: f.convidado_id === gid })));
});
function albumLiberado(c) { const f = fase(c); return f !== 'antes' || Date.now() >= instante(c.inicio.slice(0, 10) + 'T00:00'); }
rota('POST', '/api/fotos', async (req, env) => {
  const g = await exigirConvidado(req, env); const c = await config(env);
  if (!albumLiberado(c)) throw new Erro(423, 'O álbum abre no dia da festa.');
  await freio(env, 'foto:' + g.id, 40, 3600);
  const b = await req.json(); const chave = await guardarFoto(env, b.foto, 'album'); if (!chave) throw new Erro(400, 'Escolha uma foto.');
  await env.DB.prepare('INSERT INTO fotos (convidado_id, chave, legenda) VALUES (?,?,?)').bind(g.id, chave, texto(b.legenda, 200)).run();
  await mudou(env); return json({ ok: true });
});
rota('POST', '/api/fotos/:id/curtir', async (req, env, p) => {
  const g = await exigirConvidado(req, env); const id = Number(p.id);
  const r = await env.DB.prepare('DELETE FROM curtidas_foto WHERE foto_id=? AND convidado_id=?').bind(id, g.id).run();
  if (!r.meta.changes) await env.DB.prepare('INSERT OR IGNORE INTO curtidas_foto (foto_id, convidado_id) SELECT id, ? FROM fotos WHERE id=?').bind(g.id, id).run();
  await mudou(env); return json({ ok: true });
});
rota('DELETE', '/api/fotos/:id', async (req, env, p) => {
  const adm = await ehAdmin(req, env); const g = adm ? null : await exigirConvidado(req, env);
  const f = await env.DB.prepare('SELECT * FROM fotos WHERE id=?').bind(Number(p.id)).first();
  if (!f || (!adm && f.convidado_id !== g.id)) throw new Erro(403, 'Só quem enviou pode excluir.');
  await env.FOTOS.delete(f.chave); await env.DB.batch([env.DB.prepare('DELETE FROM curtidas_foto WHERE foto_id=?').bind(f.id), env.DB.prepare('DELETE FROM fotos WHERE id=?').bind(f.id)]);
  await mudou(env); return json({ ok: true });
});
rota('GET', '/api/img/:chave', async (req, env, p) => {
  if (!(await convidado(req, env)) && !(await ehAdmin(req, env))) throw new Erro(401, 'Sem acesso.');
  const chave = decodeURIComponent(p.chave);
  if (!/^(pratos|mensagens|album|perfil)\/[\w.-]+$/.test(chave)) throw new Erro(404, 'Não encontrado.');
  const o = await env.FOTOS.get(chave); if (!o) throw new Erro(404, 'Não encontrado.');
  return new Response(o.body, { headers: { 'Content-Type': o.httpMetadata?.contentType || 'image/jpeg', 'Cache-Control': 'private, max-age=86400' } });
});

// Diversão
rota('GET', '/api/enquetes', async (req, env) => {
  const g = await exigirConvidado(req, env);
  const { results } = await env.DB.prepare('SELECT enquete, opcao, count(*) n FROM enquetes_votos GROUP BY enquete, opcao').all();
  const { results: meus } = await env.DB.prepare('SELECT enquete, opcao FROM enquetes_votos WHERE convidado_id=?').bind(g.id).all();
  const b = await env.DB.prepare('SELECT count(*) n FROM brindes').first();
  return json({ votos: results, meus: Object.fromEntries(meus.map((m) => [m.enquete, m.opcao])), brindes: b.n });
});
rota('POST', '/api/enquetes', async (req, env) => {
  const g = await exigirConvidado(req, env); const b = await req.json();
  if (!(b.enquete in ENQUETES)) throw new Erro(400, 'Enquete inválida.');
  await env.DB.prepare('INSERT INTO enquetes_votos (enquete, convidado_id, opcao) VALUES (?,?,?) ON CONFLICT(enquete, convidado_id) DO UPDATE SET opcao=excluded.opcao').bind(b.enquete, g.id, texto(b.opcao, 80, true)).run();
  await mudou(env); return json({ ok: true });
});
rota('POST', '/api/brinde', async (req, env) => {
  const g = await exigirConvidado(req, env); await freio(env, 'brinde:' + g.id, 10, 600);
  await env.DB.prepare('INSERT INTO brindes (autor) VALUES (?)').bind(g.nome).run(); await mudou(env); return json({ ok: true });
});

// Modo festa (TV)
rota('GET', '/api/tv', async (req, env) => {
  const g = await convidado(req, env); if (!(g && g.papel === 'tv') && !(await ehAdmin(req, env))) throw new Erro(401, 'Esta tela precisa do link da TV.');
  const c = await config(env);
  const { results: msgs } = await env.DB.prepare('SELECT autor, texto, cor FROM mensagens WHERE publica=1 AND oculta=0 ORDER BY id DESC LIMIT 30').all();
  const { results: fotos } = await env.DB.prepare('SELECT chave, legenda FROM fotos WHERE oculta=0 ORDER BY id DESC LIMIT 30').all();
  const { results: brindes } = await env.DB.prepare('SELECT autor, criado_em FROM brindes ORDER BY id DESC LIMIT 5').all();
  return json({ aniversariante: c.aniversariante, url_site: c.url_site || new URL(req.url).origin, agora: Date.now(), fase: fase(c), mensagens: msgs,
    fotos: fotos.map((f) => ({ url: '/api/img/' + encodeURIComponent(f.chave), legenda: f.legenda })), brindes,
    ranking: c.quiz_ranking_visivel === '1' || c.quiz_vencedor_revelado === '1' ? (await ranking(env)).slice(0, 5) : null });
});

// Calendário
rota('GET', '/api/evento.ics', async (req, env) => {
  const c = await config(env);
  return new Response(ics(c, c.url_site || new URL(req.url).origin), { headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': 'attachment; filename="festa-2027.ics"' } });
});

// ───────────────────────── painel do administrador
rota('POST', '/api/admin/entrar', async (req, env) => {
  await freio(env, 'admlogin:' + ip(req), 8, 900);
  if (!env.ADMIN_PASSWORD || !env.SESSION_SECRET) throw new Erro(503, 'Configure ADMIN_PASSWORD e SESSION_SECRET.');
  const { senha } = await req.json();
  if (!igual(await sha256(String(senha || '')), await sha256(env.ADMIN_PASSWORD))) throw new Erro(401, 'Senha incorreta.');
  const exp = Date.now() + 12 * 3600e3;
  return json({ ok: true }, 200, { 'Set-Cookie': cookie('adm', `${exp}.${await hmac(env.SESSION_SECRET, 'adm:' + exp)}`, 12 * 3600) });
});
rota('POST', '/api/admin/sair', async () => json({ ok: true }, 200, { 'Set-Cookie': cookie('adm', '', 0) }));
rota('GET', '/api/admin/resumo', async (req, env) => {
  await exigirAdmin(req, env); const c = await config(env);
  const q = (s) => env.DB.prepare(s).first();
  const { results: convidados } = await env.DB.prepare('SELECT id, nome, email, papel, acompanhante_permitido, status, acompanhante, restricoes, observacoes, mural_ok, respondido_em FROM convidados ORDER BY nome').all();
  const { results: pratos } = await env.DB.prepare('SELECT categoria, count(*) n FROM pratos GROUP BY categoria').all();
  return json({
    config: c, fase: fase(c), convidados,
    stats: {
      sim: convidados.filter((g) => g.status === 'sim').length, talvez: convidados.filter((g) => g.status === 'talvez').length,
      nao: convidados.filter((g) => g.status === 'nao').length, sem_resposta: convidados.filter((g) => !g.status && g.papel === 'convidado').length,
      acompanhantes: convidados.filter((g) => g.status === 'sim' && g.acompanhante).length,
      pratos: Object.fromEntries(CATEGORIAS.map((k) => [k, pratos.find((p) => p.categoria === k)?.n || 0])),
      mensagens: (await q('SELECT count(*) n FROM mensagens')).n, fotos: (await q('SELECT count(*) n FROM fotos')).n,
      musicas: (await q('SELECT count(*) n FROM musicas')).n, capsulas: (await q('SELECT count(*) n FROM capsulas')).n,
      capsulas_lembrete: (await q('SELECT count(*) n FROM capsulas WHERE lembrete=1')).n, quiz: (await q('SELECT count(*) n FROM tentativas WHERE fim_ms IS NOT NULL')).n,
      brindes: (await q('SELECT count(*) n FROM brindes')).n,
    },
  });
});
rota('PUT', '/api/admin/config', async (req, env) => {
  await exigirAdmin(req, env); const b = await req.json(); const stmts = [];
  for (const k of Object.keys(PADRAO)) {
    if (!(k in b)) continue;
    let v = k === 'recursos' ? JSON.stringify(b[k]) : texto(String(b[k]), 4000);
    if ((k === 'inicio' || k === 'fim') && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)) throw new Erro(400, 'Data inválida.');
    if (k === 'fase_manual' && !['', 'antes', 'durante', 'depois'].includes(v)) throw new Erro(400, 'Fase inválida.');
    if (k === 'quiz_estado' && !['fechado', 'aberto', 'encerrado'].includes(v)) throw new Erro(400, 'Estado inválido.');
    stmts.push(env.DB.prepare('INSERT INTO config (chave, valor) VALUES (?,?) ON CONFLICT(chave) DO UPDATE SET valor=excluded.valor').bind(k, v));
  }
  if (stmts.length) await env.DB.batch(stmts);
  await mudou(env); return json({ ok: true });
});
rota('POST', '/api/admin/foto-perfil', async (req, env) => {
  await exigirAdmin(req, env); const chave = await guardarFoto(env, (await req.json()).foto, 'perfil');
  await env.DB.prepare("INSERT INTO config (chave, valor) VALUES ('foto', ?) ON CONFLICT(chave) DO UPDATE SET valor=excluded.valor").bind('/api/foto-perfil/' + encodeURIComponent(chave)).run();
  await mudou(env); return json({ ok: true });
});
rota('GET', '/api/foto-perfil/:chave', async (req, env, p) => {
  const chave = decodeURIComponent(p.chave); if (!/^perfil\/[\w.-]+$/.test(chave)) throw new Erro(404, 'Não encontrado.');
  const o = await env.FOTOS.get(chave); if (!o) throw new Erro(404, 'Não encontrado.');
  return new Response(o.body, { headers: { 'Content-Type': o.httpMetadata?.contentType || 'image/jpeg', 'Cache-Control': 'public, max-age=3600' } });
});
rota('POST', '/api/admin/convidados', async (req, env) => {
  await exigirAdmin(req, env); const b = await req.json();
  const nomes = Array.isArray(b.nomes) ? b.nomes : [b.nome]; const criados = [];
  for (const n of nomes.slice(0, 200)) {
    const nome = texto(n, 80); if (!nome) continue; const t = aleatorio();
    await env.DB.prepare('INSERT INTO convidados (token_hash, nome, papel, acompanhante_permitido, email) VALUES (?,?,?,?,?)')
      .bind(await sha256(t), nome, b.papel === 'tv' ? 'tv' : 'convidado', b.acompanhante_permitido ? 1 : 0, emailOk(texto(b.email, 254)) ? b.email.toLowerCase() : null).run();
    criados.push({ nome, link: (new URL(req.url).origin) + (b.papel === 'tv' ? '/tv.html?c=' : '/?c=') + t });
  }
  await mudou(env); return json({ criados });
});
rota('PUT', '/api/admin/convidados/:id', async (req, env, p) => {
  await exigirAdmin(req, env); const b = await req.json();
  await env.DB.prepare('UPDATE convidados SET nome=?, acompanhante_permitido=?, email=? WHERE id=?').bind(texto(b.nome, 80, true), b.acompanhante_permitido ? 1 : 0, texto(b.email, 254).toLowerCase() || null, Number(p.id)).run();
  await mudou(env); return json({ ok: true });
});
rota('POST', '/api/admin/convidados/:id/novo-link', async (req, env, p) => {
  await exigirAdmin(req, env); const t = aleatorio();
  const g = await env.DB.prepare('UPDATE convidados SET token_hash=? WHERE id=? RETURNING papel').bind(await sha256(t), Number(p.id)).first();
  if (!g) throw new Erro(404, 'Convidado não encontrado.');
  return json({ link: new URL(req.url).origin + (g.papel === 'tv' ? '/tv.html?c=' : '/?c=') + t });
});
rota('DELETE', '/api/admin/convidados/:id', async (req, env, p) => {
  await exigirAdmin(req, env); const id = Number(p.id);
  const tem = await env.DB.prepare(['capsulas', 'tentativas', 'musicas', 'mensagens', 'fotos'].map((t) => `(SELECT count(*) FROM ${t} WHERE convidado_id=?1)`).join(' + ').replace(/^/, 'SELECT ') + ' n').bind(id).first();
  if (tem.n) throw new Erro(409, 'Este convidado já participou (cápsula, quiz, músicas, mensagens ou fotos). Gere um link novo em vez de excluir.');
  await env.DB.batch([env.DB.prepare('DELETE FROM pratos WHERE convidado_id=?').bind(id), env.DB.prepare('DELETE FROM convidados WHERE id=?').bind(id)]);
  await mudou(env); return json({ ok: true });
});
rota('GET', '/api/admin/perguntas', async (req, env) => { await exigirAdmin(req, env); const { results } = await env.DB.prepare('SELECT * FROM perguntas ORDER BY ordem, id').all(); return json(results.map((q) => ({ ...q, opcoes: JSON.parse(q.opcoes), demo: !!q.demo }))); });
async function dadosPergunta(b) {
  const tipo = b.tipo === 'vf' ? 'vf' : 'multipla';
  const opcoes = tipo === 'vf' ? ['Verdadeiro', 'Falso'] : (b.opcoes || []).map((o) => texto(o, 160)).filter(Boolean);
  if (opcoes.length < 2 || opcoes.length > 6) throw new Erro(400, 'Use de 2 a 6 alternativas.');
  const correta = Number(b.correta); if (!Number.isInteger(correta) || correta < 0 || correta >= opcoes.length) throw new Erro(400, 'Marque a resposta certa.');
  return { tipo, texto: texto(b.texto, 400, true), opcoes: JSON.stringify(opcoes), correta, ordem: Number(b.ordem) || 0, demo: b.demo ? 1 : 0 };
}
rota('POST', '/api/admin/perguntas', async (req, env) => { await exigirAdmin(req, env); const d = await dadosPergunta(await req.json()); await env.DB.prepare('INSERT INTO perguntas (ordem, tipo, texto, opcoes, correta, demo) VALUES (?,?,?,?,?,?)').bind(d.ordem, d.tipo, d.texto, d.opcoes, d.correta, d.demo).run(); return json({ ok: true }); });
rota('PUT', '/api/admin/perguntas/:id', async (req, env, p) => { await exigirAdmin(req, env); const d = await dadosPergunta(await req.json()); await env.DB.prepare('UPDATE perguntas SET ordem=?, tipo=?, texto=?, opcoes=?, correta=?, demo=? WHERE id=?').bind(d.ordem, d.tipo, d.texto, d.opcoes, d.correta, d.demo, Number(p.id)).run(); return json({ ok: true }); });
rota('DELETE', '/api/admin/perguntas/:id', async (req, env, p) => { await exigirAdmin(req, env); await env.DB.prepare('DELETE FROM perguntas WHERE id=?').bind(Number(p.id)).run(); return json({ ok: true }); });
rota('POST', '/api/admin/quiz/zerar', async (req, env) => { await exigirAdmin(req, env); await env.DB.prepare('DELETE FROM tentativas').run(); await mudou(env); return json({ ok: true }); });
rota('GET', '/api/admin/moderacao', async (req, env) => {
  await exigirAdmin(req, env);
  const m = await env.DB.prepare("SELECT id, autor, tipo, texto, publica, oculta, criado_em, CASE WHEN foto IS NULL THEN NULL ELSE '/api/img/' || replace(foto, '/', '%2F') END foto FROM mensagens ORDER BY id DESC").all();
  const f = await env.DB.prepare("SELECT f.id, f.legenda, f.oculta, c.nome autor, '/api/img/' || replace(f.chave, '/', '%2F') url FROM fotos f JOIN convidados c ON c.id=f.convidado_id ORDER BY f.id DESC").all();
  const mu = await env.DB.prepare('SELECT m.id, m.titulo, m.artista, m.link, m.aprovada, m.oculta, c.nome autor, (SELECT count(*) FROM votos_musica v WHERE v.musica_id=m.id) votos FROM musicas m JOIN convidados c ON c.id=m.convidado_id ORDER BY votos DESC').all();
  const pr = await env.DB.prepare('SELECT id, categoria, nome, quem, quantidade, alergenicos FROM pratos ORDER BY categoria').all();
  return json({ mensagens: m.results, fotos: f.results, musicas: mu.results, pratos: pr.results });
});
rota('POST', '/api/admin/moderar', async (req, env) => {
  await exigirAdmin(req, env); const { tipo, id, campo, valor } = await req.json();
  const permitido = { mensagens: ['oculta'], fotos: ['oculta'], musicas: ['oculta', 'aprovada'] };
  if (!permitido[tipo]?.includes(campo)) throw new Erro(400, 'Ação inválida.');
  await env.DB.prepare(`UPDATE ${tipo} SET ${campo}=? WHERE id=?`).bind(valor ? 1 : 0, Number(id)).run(); await mudou(env); return json({ ok: true });
});
const EXPORTS = {
  convidados: "SELECT nome, email, CASE status WHEN 'sim' THEN 'Confirmado' WHEN 'talvez' THEN 'Ainda não sei' WHEN 'nao' THEN 'Não vai' ELSE 'Sem resposta' END status, acompanhante, restricoes, observacoes, respondido_em FROM convidados WHERE papel='convidado' ORDER BY nome",
  pratos: 'SELECT categoria, nome, quem, quantidade, alergenicos, descricao FROM pratos ORDER BY categoria',
  mensagens: "SELECT autor, tipo, CASE publica WHEN 1 THEN 'Pública' ELSE 'Privada' END visibilidade, texto, criado_em FROM mensagens ORDER BY id",
  musicas: 'SELECT m.titulo, m.artista, m.link, (SELECT count(*) FROM votos_musica v WHERE v.musica_id=m.id) votos, m.aprovada FROM musicas m ORDER BY votos DESC',
  quiz: 'SELECT c.nome, t.pontos, round((t.fim_ms - t.inicio_ms) / 1000.0, 1) segundos FROM tentativas t JOIN convidados c ON c.id=t.convidado_id WHERE t.fim_ms IS NOT NULL ORDER BY t.pontos DESC, segundos',
  fotos: "SELECT f.id, c.nome autor, f.legenda, f.chave, f.criado_em FROM fotos f JOIN convidados c ON c.id=f.convidado_id ORDER BY f.id",
};
rota('GET', '/api/admin/exportar/:nome', async (req, env, p) => {
  await exigirAdmin(req, env); const s = EXPORTS[p.nome]; if (!s) throw new Erro(404, 'Exportação inexistente.');
  const { results } = await env.DB.prepare(s).all();
  return new Response(csv(results), { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${p.nome}.csv"`, 'Cache-Control': 'no-store' } });
});
rota('GET', '/api/admin/foto-original/:id', async (req, env, p) => {
  await exigirAdmin(req, env); const f = await env.DB.prepare('SELECT chave FROM fotos WHERE id=?').bind(Number(p.id)).first(); if (!f) throw new Erro(404, 'Não encontrada.');
  const o = await env.FOTOS.get(f.chave);
  return new Response(o.body, { headers: { 'Content-Type': o.httpMetadata?.contentType || 'image/jpeg', 'Content-Disposition': `attachment; filename="foto-${p.id}.jpg"` } });
});
async function backup(env) {
  const tabelas = ['config', 'convidados', 'pratos', 'perguntas', 'tentativas', 'musicas', 'votos_musica', 'mensagens', 'reacoes', 'capsulas', 'fotos', 'curtidas_foto', 'enquetes_votos', 'brindes'];
  const dados = { gerado_em: new Date().toISOString(), versao: 1 };
  for (const t of tabelas) dados[t] = (await env.DB.prepare(`SELECT * FROM ${t}`).all()).results;
  return dados; // as cápsulas saem cifradas: o backup não revela o conteúdo
}
rota('GET', '/api/admin/backup', async (req, env) => {
  await exigirAdmin(req, env);
  return new Response(JSON.stringify(await backup(env)), { headers: { 'Content-Type': 'application/json', 'Content-Disposition': `attachment; filename="festa-backup-${new Date().toISOString().slice(0, 10)}.json"`, 'Cache-Control': 'no-store' } });
});
rota('POST', '/api/admin/restaurar', async (req, env) => {
  await exigirAdmin(req, env); const d = await req.json(); if (d.versao !== 1) throw new Erro(400, 'Arquivo de backup inválido.');
  const stmts = [];
  for (const [t, linhas] of Object.entries(d)) {
    if (!Array.isArray(linhas) || !/^[a-z_]+$/.test(t)) continue;
    stmts.push(env.DB.prepare(`DELETE FROM ${t}`));
    for (const l of linhas) { const cols = Object.keys(l).filter((c) => /^[a-z_]+$/.test(c)); stmts.push(env.DB.prepare(`INSERT INTO ${t} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`).bind(...cols.map((c) => l[c]))); }
  }
  await env.DB.batch(stmts); await mudou(env); return json({ ok: true, comandos: stmts.length });
});
rota('POST', '/api/admin/testar-email', async (req, env) => {
  await exigirAdmin(req, env); const { email } = await req.json(); if (!emailOk(email || '')) throw new Erro(400, 'E-mail inválido.');
  const ok = await enviarEmail(env, email, 'Teste da festa', '<p>O envio de e-mails está funcionando.</p>');
  return json({ ok, configurado: !!env.RESEND_API_KEY });
});

// ───────────────────────── tarefa agendada (todo dia)
async function agendada(env) {
  // 1) backup diário no R2 (guarda 60 dias)
  const hoje = new Date().toISOString().slice(0, 10);
  await env.FOTOS.put(`backups/${hoje}.json`, JSON.stringify(await backup(env)), { httpMetadata: { contentType: 'application/json' } });
  const lista = await env.FOTOS.list({ prefix: 'backups/' });
  for (const o of lista.objects) if (Date.parse(o.key.slice(8, 18)) < Date.now() - 60 * 864e5) await env.FOTOS.delete(o.key);
  // 2) lembrete das cápsulas, a partir de 01/01/2028
  if (Date.now() >= ABERTURA_CAPSULAS) {
    const c = await config(env); const url = c.url_site || '';
    const { results } = await env.DB.prepare('SELECT c.id, c.email, g.nome FROM capsulas c JOIN convidados g ON g.id=c.convidado_id WHERE c.lembrete=1 AND c.lembrete_enviado=0 LIMIT 50').all();
    for (const r of results) {
      const ok = await enviarEmail(env, r.email, 'Chegou o dia: sua cápsula do tempo abriu!', `<p>Oi, ${esc(r.nome)}!</p><p>Há um ano você escreveu uma carta para quem você seria hoje. Ela já pode ser lida: <a href="${url}/#capsula">${url}/#capsula</a></p><p>Se o link pessoal não funcionar, use o código de recuperação que você recebeu ao selar.</p>`);
      if (ok) await env.DB.prepare('UPDATE capsulas SET lembrete_enviado=1 WHERE id=?').bind(r.id).run();
    }
  }
  // 3) faxina do freio
  await env.DB.prepare('DELETE FROM limites WHERE janela < ?').bind(Math.floor(Date.now() / 1000 / 86400) - 2).run().catch(() => {});
}

// ───────────────────────── entrada
export default {
  async fetch(req, env, ctx) {
    ABERTURA_CAPSULAS = env.AMBIENTE === 'local' && env.ABERTURA_TESTE ? Number(env.ABERTURA_TESTE) : ABERTURA_REAL;
    const url = new URL(req.url);
    try {
      if (url.pathname.startsWith('/api/')) {
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          const origem = req.headers.get('Origin');
          if (origem && origem !== url.origin) throw new Erro(403, 'Origem não permitida.');
          const tam = Number(req.headers.get('Content-Length') || 0); if (tam > 9 * 1024 * 1024) throw new Erro(413, 'Envio grande demais.');
        }
        for (const r of rotas) {
          if (r.metodo !== req.method) continue; const m = r.re.exec(url.pathname);
          if (m) return blindar(await r.fn(req, env, m.groups || {}, ctx));
        }
        throw new Erro(404, 'Rota inexistente.');
      }
      return blindar(await env.ASSETS.fetch(req));
    } catch (e) {
      if (e instanceof Erro) return blindar(json({ erro: e.message }, e.status));
      if (e instanceof SyntaxError) return blindar(json({ erro: 'Pedido inválido.' }, 400));
      console.error('erro', e?.stack || e);
      return blindar(json({ erro: 'Algo deu errado do nosso lado. Tente de novo.' }, 500));
    }
  },
  async scheduled(_ev, env, ctx) { ctx.waitUntil(agendada(env)); },
};
export { fase, ics, csv, instante };
