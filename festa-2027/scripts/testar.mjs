// Teste de ponta a ponta contra `wrangler dev` (BASE=http://localhost:8790).
const BASE = process.env.BASE || 'http://localhost:8790';
const SENHA = process.env.ADMIN_PASSWORD || 'teste-local-123';
let falhas = 0;
const ok = (c, m) => { console.log((c ? '  ok  ' : 'FALHA ') + m); if (!c) falhas++; };
function cliente() {
  let ck = {};
  return async (metodo, caminho, corpo, extra = {}) => {
    const r = await fetch(BASE + caminho, { method: metodo, headers: { 'Content-Type': 'application/json', Origin: BASE, Cookie: Object.entries(ck).map(([k, v]) => `${k}=${v}`).join('; '), ...extra }, body: corpo ? JSON.stringify(corpo) : undefined, redirect: 'manual' });
    for (const s of r.headers.getSetCookie?.() || []) { const [kv] = s.split(';'); const [k, v] = kv.split('='); if (v) ck[k] = v; else delete ck[k]; }
    const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; }
    return { s: r.status, j, h: r.headers };
  };
}
const adm = cliente(), ana = cliente(), bia = cliente(), anon = cliente();
ok((await anon('GET', '/api/admin/resumo')).s === 401, 'painel recusa sem login');
ok((await anon('POST', '/api/admin/entrar', { senha: 'errada' })).s === 401, 'senha errada recusada');
ok((await adm('POST', '/api/admin/entrar', { senha: SENHA })).s === 200, 'admin entra');
await adm('PUT', '/api/admin/config', { fase_manual: '', quiz_estado: 'fechado', quiz_vencedor_revelado: '0', quiz_ranking_visivel: '0' });
const cr = await adm('POST', '/api/admin/convidados', { nomes: ['Ana Teste', 'Bia Teste'], acompanhante_permitido: true });
ok(cr.j.criados?.length === 2, 'cria dois convites');
ok(cr.j.criados.every((c) => Number.isInteger(c.id) && /[?]c=/.test(c.link)), 'cada convite devolve o número do convidado e o link individual');
const tok = (l) => new URL(l).searchParams.get('c');
ok((await ana('POST', '/api/entrar', { token: tok(cr.j.criados[0].link) })).s === 200, 'Ana entra pelo link');
await bia('POST', '/api/entrar', { token: tok(cr.j.criados[1].link) });
ok((await anon('POST', '/api/entrar', { token: 'falso' })).s === 404, 'token falso recusado');
ok((await anon('GET', '/api/estado')).j.endereco === undefined, 'visitante sem convite não vê o endereço');
ok((await anon('GET', '/api/pratos')).s === 401, 'visitante não lê o jantar');
// Controle de envio dos convites (só o painel)
const idA = cr.j.criados[0].id;
ok((await ana('POST', `/api/admin/convidados/${idA}/enviado`, { enviado: true })).s === 401, 'convidado não mexe no controle de envios');
const m1 = await adm('POST', `/api/admin/convidados/${idA}/enviado`, { enviado: true });
ok(m1.s === 200 && m1.j.enviado_em, 'painel marca o convite como enviado, com data e hora');
ok((await adm('GET', '/api/admin/resumo')).j.convidados.find((g) => g.id === idA).enviado_em, 'o resumo mostra quem já recebeu');
ok((await anon('GET', '/api/estado')).j.convidado === null && !JSON.stringify((await ana('GET', '/api/estado')).j).includes('enviado_em'), 'o convidado não enxerga o controle de envios');
await adm('POST', `/api/admin/convidados/${idA}/enviado`, { enviado: false });
ok(!(await adm('GET', '/api/admin/resumo')).j.convidados.find((g) => g.id === idA).enviado_em, 'desmarcar tira o envio');
await adm('POST', `/api/admin/convidados/${idA}/enviado`, { enviado: true });
const nl = await adm('POST', `/api/admin/convidados/${idA}/novo-link`);
ok(nl.s === 200 && !(await adm('GET', '/api/admin/resumo')).j.convidados.find((g) => g.id === idA).enviado_em, 'gerar link novo zera o envio (o antigo deixou de valer)');
// o link antigo da Ana deixou de valer; entra pelo novo
await ana('POST', '/api/sair'); ok((await ana('POST', '/api/entrar', { token: tok(nl.j.link) })).s === 200, 'link novo funciona');
// Acesso aberto (padrão): entra direto, sem link
const livre = cliente();
ok((await livre('POST', '/api/entrar', { auto: true })).s === 200, 'acesso aberto cria convidado na primeira visita');
ok((await livre('GET', '/api/estado')).j.endereco !== undefined, 'convidado automático vê o convite completo');
ok((await livre('POST', '/api/rsvp', { status: 'sim', nome: 'Dani Livre' })).s === 200 && (await livre('GET', '/api/estado')).j.convidado.nome === 'Dani Livre', 'o convidado automático informa o nome na confirmação de presença');
await adm('PUT', '/api/admin/config', { acesso_aberto: '0' });
ok((await cliente()('POST', '/api/entrar', { auto: true })).s === 403, 'modo só-com-link recusa entrada automática');
await adm('PUT', '/api/admin/config', { acesso_aberto: '1' });
// RSVP e alteração
ok((await ana('POST', '/api/rsvp', { status: 'sim', nome: 'Ana Teste', acompanhante: 'Caio', restricoes: 'sem glúten' })).s === 200, 'Ana confirma');
await ana('POST', '/api/rsvp', { status: 'talvez', nome: 'Ana Teste' });
let e = await ana('GET', '/api/estado'); ok(e.j.convidado.status === 'talvez', 'Ana altera a resposta e persiste');
await ana('POST', '/api/rsvp', { status: 'sim', nome: 'Ana Teste', acompanhante: 'Caio' });
await bia('POST', '/api/rsvp', { status: 'nao', nome: 'Bia Teste', observacoes: 'viagem' });
const conf = (await bia('GET', '/api/confirmados')).j;
ok(conf.some((c) => c.nome === 'Ana Teste') && !conf.some((c) => c.nome === 'Bia Teste'), 'a lista mostra automaticamente quem confirmou; quem recusou fica oculto');
ok(JSON.stringify(conf).indexOf('glúten') < 0, 'restrições não vazam no mural');
ok((await bia('POST', '/api/rsvp', { status: 'xyz', nome: 'B' })).s === 400, 'status inválido recusado');
// Jantar: dono edita, outro não
await ana('POST', '/api/pratos', { categoria: 'sobremesas', nome: 'Pudim', quem: 'Ana', quantidade: '1 forma' });
await bia('POST', '/api/pratos', { categoria: 'sobremesas', nome: 'pudim', quem: 'Bia' });
let p = (await ana('GET', '/api/pratos')).j;
const pudim = p.pratos.find((x) => x.meu);
ok(p.pratos.filter((x) => x.repetido).length === 2, 'pratos repetidos identificados');
ok(p.categorias.bebidas === 0, 'categoria sem contribuição aparece zerada');
ok((await bia('PUT', '/api/pratos/' + pudim.id, { categoria: 'bebidas', nome: 'X', quem: 'Bia' })).s === 403, 'outro convidado não edita prato alheio');
ok((await bia('DELETE', '/api/pratos/' + pudim.id)).s === 403, 'outro convidado não exclui prato alheio');
ok((await ana('PUT', '/api/pratos/' + pudim.id, { categoria: 'sobremesas', nome: 'Pudim de leite', quem: 'Ana' })).s === 200, 'dono edita o próprio prato');
ok((await ana('POST', '/api/pratos', { categoria: 'x', nome: 'a', quem: 'b' })).s === 400, 'categoria inválida recusada');
// Foto (PNG 1x1)
const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
ok((await ana('POST', '/api/fotos', { foto: png })).s === 423, 'álbum fechado antes do dia');
await adm('PUT', '/api/admin/config', { fase_manual: 'durante' });
ok((await ana('GET', '/api/estado')).j.fase === 'durante', 'fase muda pelo painel');
ok((await ana('POST', '/api/fotos', { foto: png, legenda: 'oi' })).s === 200, 'foto enviada no dia');
ok((await ana('POST', '/api/fotos', { foto: 'data:image/png;base64,' + Buffer.from('<script>').toString('base64') })).s === 400, 'arquivo que não é imagem recusado');
const fotos = (await bia('GET', '/api/fotos')).j; ok(fotos.length >= 1, 'Bia vê a foto de Ana (outro aparelho)');
const img = await bia('GET', fotos[0].url); ok(img.s === 200, 'imagem servida a convidado');
ok((await anon('GET', fotos[0].url)).s === 401, 'imagem recusada a visitante');
// Quiz
await adm('POST', '/api/admin/quiz/zerar');
ok((await ana('POST', '/api/quiz/iniciar')).s === 409, 'quiz fechado não começa');
await adm('PUT', '/api/admin/config', { quiz_estado: 'aberto' });
const semNome = cliente(); await semNome('POST', '/api/entrar', { auto: true });
const rn = await semNome('POST', '/api/quiz/iniciar');
ok(rn.s === 409 && /Digite o seu nome/.test(rn.j.erro), 'quiz aberto pede o nome a quem entrou sem nome');
ok((await semNome('POST', '/api/quiz/iniciar', { nome: 'Convidado' })).s === 409, 'o nome genérico não vale');
const rz = await semNome('POST', '/api/quiz/iniciar', { nome: 'Zeca Quiz' });
ok(rz.s === 200 && (await semNome('GET', '/api/estado')).j.convidado.nome === 'Zeca Quiz', 'quem entra sem nome informa o nome no próprio quiz e começa a jogar, sem confirmar presença');
const q = (await ana('GET', '/api/quiz')).j;
ok(q.perguntas.length > 0 && q.perguntas.every((x) => x.certa === undefined), 'antes de responder, a resposta certa não vai ao navegador');
ok((await ana('POST', '/api/quiz/responder', { id: q.perguntas[0].id, resposta: 0 })).s === 409, 'não responde sem começar o quiz');
await ana('POST', '/api/quiz/iniciar');
const certas = Object.fromEntries((await adm('GET', '/api/admin/perguntas')).j.map((x) => [x.id, x.correta]));
const ids = q.perguntas.map((x) => x.id);
// Ana acerta tudo, vendo o retorno de cada pergunta
const r0 = await ana('POST', '/api/quiz/responder', { id: ids[0], resposta: certas[ids[0]], pontos: 9999 });
ok(r0.s === 200 && r0.j.correta === true && r0.j.certa === certas[ids[0]] && r0.j.pontos === 10, 'resposta certa: a pessoa vê na hora, e a pontuação vem do servidor (ignora pontos enviados)');
ok((await ana('POST', '/api/quiz/responder', { id: ids[0], resposta: 0 })).s === 409, 'não dá para trocar a resposta depois de ver');
const meio = (await ana('GET', '/api/quiz')).j;
ok(meio.perguntas.find((x) => x.id === ids[0]).certa === certas[ids[0]] && meio.perguntas.slice(1).every((x) => x.certa === undefined), 'só a pergunta já respondida mostra a resposta certa');
ok((await ana('POST', '/api/quiz/responder', { id: ids[1], resposta: 99 })).s === 400, 'alternativa inválida recusada');
ok((await bia('GET', '/api/quiz/ranking')).j.visivel === false, 'ranking oculto até a pessoa terminar');
let ultima; for (const id of ids.slice(1)) ultima = await ana('POST', '/api/quiz/responder', { id, resposta: certas[id] });
ok(ultima.j.fim === true && ultima.j.pontos === ids.length * 10, 'a última resposta encerra a tentativa com a soma do servidor');
ok((await ana('POST', '/api/quiz/responder', { id: ids[0], resposta: 0 })).s === 409, 'tentativa terminada não aceita mais respostas');
ok((await ana('GET', '/api/quiz/ranking')).j.visivel === true, 'quem terminou já vê o ranking');
// Dois toques ao mesmo tempo na mesma pergunta valem uma resposta só
const par = cliente(); await par('POST', '/api/entrar', { auto: true }); await par('POST', '/api/rsvp', { status: 'sim', nome: 'Paulo Paralelo' }); await par('POST', '/api/quiz/iniciar');
const dois = await Promise.all([par('POST', '/api/quiz/responder', { id: ids[0], resposta: certas[ids[0]] }), par('POST', '/api/quiz/responder', { id: ids[0], resposta: certas[ids[0]] })]);
ok(dois.filter((x) => x.s === 200).length === 1 && (await par('GET', '/api/quiz')).j.tentativa.pontos === 10, 'resposta simultânea conta uma vez só');
// Bia erra tudo
await bia('POST', '/api/quiz/iniciar');
for (const id of ids) { const errada = (certas[id] + 1) % 2 === certas[id] ? 0 : (certas[id] === 0 ? 1 : 0); const r = await bia('POST', '/api/quiz/responder', { id, resposta: errada }); if (r.j.correta !== false) ok(false, 'Bia deveria errar'); }
const rk = (await adm('GET', '/api/quiz/ranking')).j.ranking;
ok(rk[0].nome === 'Ana Teste' && rk[0].pontos === ids.length * 10 && rk.find((x) => x.nome === 'Bia Teste').pontos === 0, 'ranking ordenado por acertos, com desempate pelo tempo');
// Tirar alguém do ranking (a pessoa continua jogando, só não aparece na lista)
const idBia = (await adm('GET', '/api/admin/resumo')).j.convidados.find((g) => g.nome === 'Bia Teste').id;
ok((await bia('POST', '/api/admin/quiz/ranking-fora', { id: idBia, fora: true })).s === 401, 'convidado não tira ninguém do ranking');
ok((await adm('POST', '/api/admin/quiz/ranking-fora', { id: idBia, fora: true })).s === 200, 'painel tira alguém do ranking');
ok(!(await ana('GET', '/api/quiz/ranking')).j.ranking.some((x) => x.nome === 'Bia Teste' && true) && !JSON.stringify((await ana('GET', '/api/quiz/ranking')).j).includes('"id"'), 'o convidado não vê quem foi tirado, nem códigos internos');
ok((await adm('GET', '/api/quiz/ranking')).j.ranking.find((x) => x.nome === 'Bia Teste')?.fora === true, 'o painel continua vendo, com a marca "fora do ranking"');
ok((await adm('POST', '/api/tv-nada')).s === 404, 'rota inexistente segue 404');
await adm('POST', '/api/admin/quiz/ranking-fora', { id: idBia, fora: false });
ok((await ana('GET', '/api/quiz/ranking')).j.ranking.some((x) => x.nome === 'Bia Teste'), 'voltar ao ranking funciona');
await adm('PUT', '/api/admin/config', { quiz_vencedor_revelado: '1', quiz_estado: 'encerrado' });
ok((await bia('GET', '/api/quiz/ranking')).j.vencedor_revelado === true, 'vencedor revelado pelo painel');
// Playlist
await ana('POST', '/api/musicas', { titulo: 'Evidências', artista: 'Chitãozinho & Xororó' });
ok((await bia('POST', '/api/musicas', { titulo: 'evidencias', artista: 'chitaozinho & xororo' })).s === 409, 'música repetida recusada');
ok((await bia('POST', '/api/musicas', { titulo: 'A', artista: 'B', link: 'https://evil.com/x' })).s === 400, 'link que não é do Spotify recusado');
const mu = (await bia('GET', '/api/musicas')).j[0];
await bia('POST', `/api/musicas/${mu.id}/voto`); await bia('POST', `/api/musicas/${mu.id}/voto`); await bia('POST', `/api/musicas/${mu.id}/voto`);
ok((await bia('GET', '/api/musicas')).j[0].votos === 1, 'voto é um por pessoa (alterna)');
// Calendário
const ics = await anon('GET', '/api/evento.ics');
ok(ics.s === 200 && ics.j.includes('DTSTART;TZID=America/Sao_Paulo:20261231T190000') && ics.j.includes('DTEND;TZID=America/Sao_Paulo:20270101T050000'), 'ics com fuso e virada de ano');
// Segurança geral
ok((await ana('POST', '/api/rsvp', { status: 'sim', nome: 'A' }, { Origin: 'https://malicioso.com' })).s === 403, 'escrita de outra origem recusada');
ok((await ana('GET', '/api/admin/resumo')).s === 401, 'convidado não acessa o painel');
ok((await ana('POST', '/api/admin/moderar', { tipo: 'fotos', id: 1, campo: 'oculta', valor: true })).s === 401, 'convidado não modera');
ok((await adm('POST', '/api/admin/moderar', { tipo: 'convidados', id: 1, campo: 'papel', valor: 1 })).s === 400, 'moderação só em campos permitidos');
ok((await anon('GET', '/')).h.get('x-robots-tag')?.includes('noindex'), 'noindex no cabeçalho');
const csv = await adm('GET', '/api/admin/exportar/convidados'); ok(csv.s === 200 && csv.j.includes('Ana Teste'), 'exporta CSV');
let r429 = 0; for (let i = 0; i < 10; i++) if ((await anon('POST', '/api/admin/entrar', { senha: 'x' })).s === 429) r429++;
ok(r429 > 0, 'rate limit no login do painel');
await adm('PUT', '/api/admin/config', { fase_manual: '', quiz_estado: 'fechado', quiz_vencedor_revelado: '0' });
console.log(falhas ? `\n${falhas} falha(s)` : '\nTudo certo.'); process.exit(falhas ? 1 : 0);
