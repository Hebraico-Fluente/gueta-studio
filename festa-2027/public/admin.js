import { api, esc, reduzir } from '/efeitos.js';
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const toast = (t) => { const el = $('#toast'); el.textContent = t; el.classList.add('ver'); clearTimeout(toast.id); toast.id = setTimeout(() => el.classList.remove('ver'), 3000); };
const ABAS = { resumo: 'Resumo', convidados: 'Convidados', evento: 'Evento e textos', jantar: 'Jantar', quiz: 'Quiz', moderacao: 'Moderação', dados: 'Exportar e backup' };
const CATS = { entradas: 'Entradas', principais: 'Pratos principais', acompanhamentos: 'Acompanhamentos', vegetarianos: 'Vegetarianos e veganos', sobremesas: 'Sobremesas', bebidas: 'Bebidas', outros: 'Outros' };
const STATUS = { sim: 'Confirmado', talvez: 'Ainda não sei', nao: 'Não vai' };
const RECURSOS = { rsvp: 'Confirmação de presença', jantar: 'Jantar colaborativo', quiz: 'Quiz', playlist: 'Playlist', mural: 'Mural de mensagens', capsula: 'Cápsula do tempo', fotos: 'Álbum de fotos', diversao: 'Seção de diversão', bingo: 'Bingo', previsoes: 'Previsões', enquetes: 'Enquetes', brinde: 'Brinde virtual', gerador: 'Mensagens positivas', cartao: 'Cartão personalizado', easter: 'Easter eggs' };
let R = null;

async function iniciar() {
  try { R = await api('/api/admin/resumo'); } catch { return login(); }
  $('#painel').hidden = false; $('#sair').hidden = false;
  $('#sair').onclick = async () => { await api('/api/admin/sair', { method: 'POST' }); location.reload(); };
  $('.adm-abas').innerHTML = Object.entries(ABAS).map(([k, v]) => `<button class="btn mini" role="tab" data-a="${k}" aria-selected="${k === 'resumo'}">${v}</button>`).join('');
  $$('.adm-abas button').forEach((b) => b.onclick = () => abrir(b.dataset.a));
  abrir(location.hash.slice(1) in ABAS ? location.hash.slice(1) : 'resumo');
}
function login() {
  const f = $('#login'); f.hidden = false; f.senha.focus();
  f.onsubmit = async (e) => { e.preventDefault(); try { await api('/api/admin/entrar', { method: 'POST', body: { senha: f.senha.value } }); location.reload(); } catch (er) { $('.msg-form', f).textContent = er.message; } };
}
async function abrir(a) {
  history.replaceState(null, '', '#' + a);
  $$('.adm-abas button').forEach((b) => b.setAttribute('aria-selected', b.dataset.a === a));
  $$('[data-aba]').forEach((s) => s.hidden = s.dataset.aba !== a);
  R = await api('/api/admin/resumo');
  ({ resumo, convidados, evento, jantar, quiz, moderacao, dados })[a]($(`[data-aba=${a}]`));
}
const salvarConfig = async (obj) => { await api('/api/admin/config', { method: 'PUT', body: obj }); toast('Salvo!'); R = await api('/api/admin/resumo'); };

function resumo(el) {
  const s = R.stats, c = R.config;
  el.innerHTML = `<div class="vidro"><p class="rot">Fase atual</p><p class="destaque">${{ antes: 'Antes da festa', durante: 'Durante a festa', depois: 'Depois da festa' }[R.fase]} ${c.fase_manual ? '(definida à mão)' : '(automática)'}</p>
    <div class="botoes">${['', 'antes', 'durante', 'depois'].map((f) => `<button class="btn mini" data-f="${f}" aria-pressed="${c.fase_manual === f}">${f || 'Automática'}</button>`).join('')}</div></div>
    <div class="numeros">${[[s.sim + s.acompanhantes, 'pessoas confirmadas (com acompanhantes)'], [s.sim, 'convidados confirmados'], [s.talvez, 'ainda não sabem'], [s.nao, 'não vão'], [s.sem_resposta, 'sem resposta'],
      [Object.values(s.pratos).reduce((a, b) => a + b, 0), 'pratos e bebidas'], [s.mensagens, 'mensagens'], [s.fotos, 'fotos'], [s.musicas, 'músicas sugeridas'], [s.quiz, 'quizzes respondidos'], [s.capsulas, 'cápsulas seladas'], [s.capsulas_lembrete, 'pediram lembrete'], [s.brindes, 'brindes virtuais']]
      .map(([n, t]) => `<div class="vidro"><b>${n}</b><span>${t}</span></div>`).join('')}</div>
    <div class="vidro mt"><p class="rot">O que falta no jantar</p><p>${Object.entries(s.pratos).filter(([k, n]) => !n && k !== 'outros').map(([k]) => CATS[k]).join(', ') || 'Nada: todas as categorias têm contribuição.'}</p></div>`;
  $$('[data-f]', el).forEach((b) => b.onclick = async () => { await salvarConfig({ fase_manual: b.dataset.f }); abrir('resumo'); });
}

function convidados(el) {
  const l = R.convidados;
  el.innerHTML = `<div class="vidro"><h3>Criar convites</h3><form id="novos" class="form"><label>Nomes (um por linha) <textarea name="nomes" rows="4" required></textarea></label>
    <label class="check"><input type="checkbox" name="acompanhante_permitido"> Pode levar acompanhante</label><div class="botoes"><button class="btn ouro">Gerar links individuais</button><button class="btn" type="button" id="link-tv">Gerar link da TV (modo festa)</button></div></form><div id="saida-links"></div></div>
    <div class="vidro tabela"><table><thead><tr><th>Nome</th><th>Status</th><th>Acompanhante</th><th>Restrições</th><th>Observações</th><th></th></tr></thead><tbody>
    ${l.map((g) => `<tr><td>${esc(g.nome)}${g.papel === 'tv' ? ' <small>(TV)</small>' : ''}<br><small>${esc(g.email || '')}</small></td><td class="st-${g.status || ''}">${STATUS[g.status] || '-'}</td>
      <td>${g.acompanhante_permitido ? esc(g.acompanhante || 'permitido') : 'não'}</td><td>${esc(g.restricoes || '')}</td><td>${esc(g.observacoes || '')}</td>
      <td><button class="btn mini" data-link="${g.id}">Novo link</button> <button class="btn mini" data-acomp="${g.id}" data-v="${g.acompanhante_permitido ? 0 : 1}">${g.acompanhante_permitido ? 'Tirar +1' : 'Permitir +1'}</button> <button class="btn mini fantasma" data-x="${g.id}">Excluir</button></td></tr>`).join('')}
    </tbody></table></div>`;
  const mostrar = (cs) => { $('#saida-links').innerHTML = `<p class="rot mt">Links gerados (copie e envie a cada pessoa; não aparecem de novo)</p><div class="links">${cs.map((c) => `${esc(c.nome)}: ${esc(c.link)}`).join('\n')}</div><button class="btn mini mt" id="copiar">Copiar tudo</button>`;
    $('#copiar').onclick = () => navigator.clipboard.writeText(cs.map((c) => `${c.nome}: ${c.link}`).join('\n')).then(() => toast('Copiado!')); };
  $('#novos').onsubmit = async (e) => { e.preventDefault(); const f = e.target; const r = await api('/api/admin/convidados', { method: 'POST', body: { nomes: f.nomes.value.split('\n'), acompanhante_permitido: f.acompanhante_permitido.checked } }); mostrar(r.criados); f.reset(); };
  $('#link-tv').onclick = async () => mostrar((await api('/api/admin/convidados', { method: 'POST', body: { nome: 'Tela da festa', papel: 'tv' } })).criados);
  $$('[data-link]', el).forEach((b) => b.onclick = async () => { if (!confirm('O link antigo deixa de funcionar. Gerar um novo?')) return; const r = await api(`/api/admin/convidados/${b.dataset.link}/novo-link`, { method: 'POST' }); mostrar([{ nome: l.find((g) => g.id == b.dataset.link).nome, link: r.link }]); });
  $$('[data-acomp]', el).forEach((b) => b.onclick = async () => { const g = l.find((x) => x.id == b.dataset.acomp); await api('/api/admin/convidados/' + g.id, { method: 'PUT', body: { nome: g.nome, email: g.email || '', acompanhante_permitido: b.dataset.v === '1' } }); abrir('convidados'); });
  $$('[data-x]', el).forEach((b) => b.onclick = async () => { if (!confirm('Excluir este convidado?')) return; try { await api('/api/admin/convidados/' + b.dataset.x, { method: 'DELETE' }); abrir('convidados'); } catch (e) { toast(e.message); } });
}

function evento(el) {
  const c = R.config;
  const campo = (k, rot, tipo = 'text', extra = '') => `<label>${rot} ${tipo === 'area' ? `<textarea name="${k}" rows="3">${esc(c[k])}</textarea>` : `<input type="${tipo}" name="${k}" value="${esc(c[k])}" ${extra}>`}</label>`;
  el.innerHTML = `<form id="f-evento" class="vidro form"><h3>Convite</h3>${campo('aniversariante', 'Nome do aniversariante')}${campo('idade', 'Idade que vai completar (opcional)')}
    ${campo('boas_vindas', 'Mensagem de boas-vindas', 'area')}${campo('inicio', 'Início (horário de Brasília)', 'datetime-local')}${campo('fim', 'Fim (horário de Brasília)', 'datetime-local')}
    <h3 class="mt">Local</h3>${campo('local_nome', 'Nome do local')}${campo('endereco', 'Endereço completo')}${campo('como_chegar', 'Como chegar', 'area')}${campo('estacionamento', 'Estacionamento', 'area')}${campo('orientacoes', 'Orientações adicionais', 'area')}
    <h3 class="mt">Outros</h3>${campo('url_site', 'Endereço público do site (usado no QR Code e no calendário)', 'url')}${campo('spotify_playlist', 'Link da playlist oficial no Spotify', 'url')}
    ${campo('brinde_quiz', 'Prêmio do quiz')}${campo('codigo_aberto', 'Código da festa para auto-cadastro (vazio = só links individuais)')}
    <button class="btn ouro">Salvar</button></form>
    <div class="vidro"><h3>Acesso</h3><label class="check"><input type="checkbox" id="acesso-aberto" ${c.acesso_aberto === '1' ? 'checked' : ''}> Abrir para todos: quem tiver o endereço entra direto, sem link pessoal</label><p class="sub">Desmarque para voltar ao modo "só com link individual".</p></div>
    <div class="vidro"><h3>Foto do aniversariante</h3><input type="file" id="foto" accept="image/*"> <button class="btn mt" id="enviar-foto">Enviar foto</button></div>
    <div class="vidro"><h3>Funcionalidades ligadas</h3><div class="recursos">${Object.entries(RECURSOS).map(([k, v]) => `<label class="check"><input type="checkbox" data-r="${k}" ${c.recursos[k] ? 'checked' : ''}> ${v}</label>`).join('')}</div><button class="btn ouro mt" id="salvar-rec">Salvar funcionalidades</button></div>
    <div class="vidro"><h3>E-mail (lembretes)</h3><p class="sub">Teste o envio pela Resend.</p><form id="f-mail" class="form linha"><label>E-mail <input type="email" name="email" required></label><button class="btn">Enviar teste</button></form></div>`;
  $('#f-evento').onsubmit = (e) => { e.preventDefault(); salvarConfig(Object.fromEntries(new FormData(e.target))).catch((er) => toast(er.message)); };
  $('#acesso-aberto').onchange = (e) => salvarConfig({ acesso_aberto: e.target.checked ? '1' : '0' });
  $('#enviar-foto').onclick = async () => { const f = $('#foto').files[0]; if (!f) return; await api('/api/admin/foto-perfil', { method: 'POST', body: { foto: await reduzir(f, 800) } }); toast('Foto atualizada!'); };
  $('#salvar-rec').onclick = () => salvarConfig({ recursos: Object.fromEntries($$('[data-r]').map((i) => [i.dataset.r, i.checked ? 1 : 0])) });
  $('#f-mail').onsubmit = async (e) => { e.preventDefault(); const r = await api('/api/admin/testar-email', { method: 'POST', body: { email: e.target.email.value } }); toast(r.ok ? 'E-mail enviado!' : r.configurado ? 'A Resend recusou o envio. Confira o domínio.' : 'Falta configurar RESEND_API_KEY.'); };
}

async function jantar(el) {
  const m = await api('/api/admin/moderacao');
  el.innerHTML = `<div class="vidro tabela"><h3>Pratos e bebidas</h3><table><thead><tr><th>Categoria</th><th>Prato</th><th>Quem</th><th>Quantidade</th><th>Alergênicos</th><th></th></tr></thead><tbody>
    ${m.pratos.map((p) => `<tr><td>${CATS[p.categoria]}</td><td>${esc(p.nome)}</td><td>${esc(p.quem)}</td><td>${esc(p.quantidade || '')}</td><td>${esc(p.alergenicos || '')}</td><td><button class="btn mini fantasma" data-x="${p.id}">Excluir</button></td></tr>`).join('') || '<tr><td colspan="6">Nenhum prato ainda.</td></tr>'}</tbody></table></div>
    <div class="vidro"><h3>Restrições alimentares dos confirmados</h3><ul>${R.convidados.filter((g) => g.status === 'sim' && g.restricoes).map((g) => `<li><b>${esc(g.nome)}</b>: ${esc(g.restricoes)}</li>`).join('') || '<li>Nenhuma informada.</li>'}</ul></div>`;
  $$('[data-x]', el).forEach((b) => b.onclick = async () => { if (confirm('Excluir?')) { await api('/api/pratos/' + b.dataset.x, { method: 'DELETE' }); abrir('jantar'); } });
}

async function quiz(el) {
  const c = R.config; const ps = await api('/api/admin/perguntas'); const rk = await api('/api/quiz/ranking');
  el.innerHTML = `<div class="vidro"><p class="rot">Estado</p><div class="botoes">${['fechado', 'aberto', 'encerrado'].map((s) => `<button class="btn mini" data-s="${s}" aria-pressed="${c.quiz_estado === s}">${s}</button>`).join('')}</div>
    <label class="check mt"><input type="checkbox" id="rk" ${c.quiz_ranking_visivel === '1' ? 'checked' : ''}> Mostrar ranking parcial aos convidados e na TV</label>
    <label class="check"><input type="checkbox" id="vc" ${c.quiz_vencedor_revelado === '1' ? 'checked' : ''}> Revelar o vencedor e as respostas certas</label>
    <div class="botoes"><button class="btn mini fantasma" id="zerar">Apagar todas as tentativas</button></div></div>
    <div class="vidro"><h3>Ranking (${rk.ranking.length})</h3><ol class="ranking">${rk.ranking.map((p) => `<li><span>${esc(p.nome)}</span><span>${p.pontos} pts · ${(p.tempo / 1000).toFixed(1)}s</span></li>`).join('')}</ol></div>
    <div class="vidro"><h3>Perguntas (${ps.length})</h3><div id="lista-q">${ps.map((q) => `<div class="mod-item"><div class="t"><b>${q.ordem}. ${esc(q.texto)}</b> ${q.demo ? '<span class="demo">demonstração</span>' : ''}<br><small>${q.opcoes.map((o, i) => i === q.correta ? `<b>✓ ${esc(o)}</b>` : esc(o)).join(' · ')}</small></div><button class="btn mini" data-e="${q.id}">Editar</button><button class="btn mini fantasma" data-x="${q.id}">Excluir</button></div>`).join('')}</div></div>
    <form id="f-q" class="vidro form"><h3>Nova pergunta</h3><input type="hidden" name="id"><label>Tipo <select name="tipo"><option value="multipla">Múltipla escolha</option><option value="vf">Verdadeiro ou falso</option></select></label>
      <label>Pergunta <textarea name="texto" required rows="2"></textarea></label><label>Alternativas (uma por linha; para V/F deixe vazio) <textarea name="opcoes" rows="4"></textarea></label>
      <label>Número da alternativa certa (1 = primeira) <input type="number" name="correta" min="1" max="6" required></label><label>Ordem <input type="number" name="ordem" value="${ps.length + 1}"></label>
      <label class="check"><input type="checkbox" name="demo"> Pergunta de demonstração</label><button class="btn ouro">Salvar pergunta</button></form>`;
  $$('[data-s]', el).forEach((b) => b.onclick = async () => { await salvarConfig({ quiz_estado: b.dataset.s }); abrir('quiz'); });
  $('#rk').onchange = (e) => salvarConfig({ quiz_ranking_visivel: e.target.checked ? '1' : '0' });
  $('#vc').onchange = (e) => { if (e.target.checked && !confirm('Revelar o vencedor e as respostas? Isso também encerra o quiz.')) { e.target.checked = false; return; } salvarConfig({ quiz_vencedor_revelado: e.target.checked ? '1' : '0', ...(e.target.checked ? { quiz_estado: 'encerrado' } : {}) }).then(() => abrir('quiz')); };
  $('#zerar').onclick = async () => { if (prompt('Isso apaga todas as respostas. Digite APAGAR para confirmar.') === 'APAGAR') { await api('/api/admin/quiz/zerar', { method: 'POST' }); abrir('quiz'); } };
  const f = $('#f-q');
  $$('[data-e]', el).forEach((b) => b.onclick = () => { const q = ps.find((x) => x.id == b.dataset.e); f.id.value = q.id; f.tipo.value = q.tipo; f.texto.value = q.texto; f.opcoes.value = q.tipo === 'vf' ? '' : q.opcoes.join('\n'); f.correta.value = q.correta + 1; f.ordem.value = q.ordem; f.demo.checked = q.demo; f.scrollIntoView(); });
  $$('[data-x]', el).forEach((b) => b.onclick = async () => { if (confirm('Excluir a pergunta?')) { await api('/api/admin/perguntas/' + b.dataset.x, { method: 'DELETE' }); abrir('quiz'); } });
  f.onsubmit = async (e) => { e.preventDefault(); const corpo = { tipo: f.tipo.value, texto: f.texto.value, opcoes: f.opcoes.value.split('\n'), correta: Number(f.correta.value) - 1, ordem: f.ordem.value, demo: f.demo.checked };
    try { await api('/api/admin/perguntas' + (f.id.value ? '/' + f.id.value : ''), { method: f.id.value ? 'PUT' : 'POST', body: corpo }); abrir('quiz'); } catch (er) { toast(er.message); } };
}

async function moderacao(el) {
  const m = await api('/api/admin/moderacao');
  const bt = (tipo, id, campo, v, rot) => `<button class="btn mini" data-t="${tipo}" data-id="${id}" data-c="${campo}" data-v="${v}">${rot}</button>`;
  el.innerHTML = `<div class="vidro"><h3>Mensagens (${m.mensagens.length})</h3>${m.mensagens.map((x) => `<div class="mod-item ${x.oculta ? 'oculto' : ''}">${x.foto ? `<img src="${x.foto}" alt="">` : ''}<div class="t"><b>${esc(x.autor)}</b> ${x.publica ? '' : 'privada'}<br>${esc(x.texto)}</div>${bt('mensagens', x.id, 'oculta', x.oculta ? 0 : 1, x.oculta ? 'Mostrar' : 'Ocultar')}<button class="btn mini fantasma" data-del="/api/mensagens/${x.id}">Excluir</button></div>`).join('') || '<p>Nenhuma.</p>'}</div>
    <div class="vidro"><h3>Fotos (${m.fotos.length})</h3>${m.fotos.map((x) => `<div class="mod-item ${x.oculta ? 'oculto' : ''}"><img src="${x.url}" alt=""><div class="t">${esc(x.legenda || '')}<br><small>${esc(x.autor)}</small></div><a class="btn mini" href="/api/admin/foto-original/${x.id}">Baixar</a>${bt('fotos', x.id, 'oculta', x.oculta ? 0 : 1, x.oculta ? 'Mostrar' : 'Ocultar')}<button class="btn mini fantasma" data-del="/api/fotos/${x.id}">Excluir</button></div>`).join('') || '<p>Nenhuma.</p>'}</div>
    <div class="vidro"><h3>Músicas (${m.musicas.length})</h3><p class="sub">Marque como "na playlist" depois de adicionar no Spotify.</p>${m.musicas.map((x) => `<div class="mod-item ${x.oculta ? 'oculto' : ''}"><div class="t"><b>${esc(x.titulo)}</b> · ${esc(x.artista)} · ♥ ${x.votos}<br><small>${esc(x.autor)} ${x.link ? `· <a href="${esc(x.link)}" target="_blank" rel="noopener">Spotify</a>` : ''}</small></div>${bt('musicas', x.id, 'aprovada', x.aprovada ? 0 : 1, x.aprovada ? '✓ Na playlist' : 'Aprovar')}${bt('musicas', x.id, 'oculta', x.oculta ? 0 : 1, x.oculta ? 'Mostrar' : 'Ocultar')}</div>`).join('') || '<p>Nenhuma.</p>'}</div>`;
  $$('[data-t]', el).forEach((b) => b.onclick = async () => { await api('/api/admin/moderar', { method: 'POST', body: { tipo: b.dataset.t, id: b.dataset.id, campo: b.dataset.c, valor: b.dataset.v === '1' } }); abrir('moderacao'); });
  $$('[data-del]', el).forEach((b) => b.onclick = async () => { if (confirm('Excluir de vez?')) { await api(b.dataset.del, { method: 'DELETE' }); abrir('moderacao'); } });
}

function dados(el) {
  el.innerHTML = `<div class="vidro"><h3>Exportar (CSV)</h3><div class="botoes">${['convidados', 'pratos', 'mensagens', 'musicas', 'quiz', 'fotos'].map((n) => `<a class="btn" href="/api/admin/exportar/${n}">${n}</a>`).join('')}</div>
    <p class="sub mt">As mensagens exportadas incluem as privadas. As fotos saem como lista; baixe cada uma na Moderação ou a pasta inteira pelo R2.</p></div>
    <div class="vidro"><h3>Backup</h3><p class="sub">Um backup automático vai para o R2 todo dia (guardado por 60 dias). Aqui você baixa um agora. As cápsulas saem cifradas.</p>
    <div class="botoes"><a class="btn ouro" href="/api/admin/backup">Baixar backup completo</a></div>
    <h3 class="mt">Restaurar</h3><p class="sub">Substitui TODOS os dados pelos do arquivo.</p><input type="file" id="arq" accept="application/json"> <button class="btn mt" id="restaurar">Restaurar</button></div>`;
  $('#restaurar').onclick = async () => { const f = $('#arq').files[0]; if (!f || prompt('Isso substitui tudo. Digite RESTAURAR.') !== 'RESTAURAR') return; try { const r = await api('/api/admin/restaurar', { method: 'POST', body: JSON.parse(await f.text()) }); toast(`Restaurado (${r.comandos} comandos).`); } catch (e) { toast(e.message); } };
}
iniciar();
