import { api, esc, reduzir } from '/efeitos.js';
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const toast = (t) => { const el = $('#toast'); el.textContent = t; el.classList.add('ver'); clearTimeout(toast.id); toast.id = setTimeout(() => el.classList.remove('ver'), 3000); };
const ABAS = { resumo: 'Resumo', convidados: 'Convidados', evento: 'Evento e textos', jantar: 'Jantar', quiz: 'Quiz', moderacao: 'Moderação', dados: 'Exportar e backup' };
const CATS = { entradas: 'Entradas', principais: 'Pratos principais', acompanhamentos: 'Acompanhamentos', vegetarianos: 'Vegetarianos e veganos', sobremesas: 'Sobremesas', bebidas: 'Bebidas', outros: 'Outros' };
const STATUS = { sim: 'Confirmado', talvez: 'Ainda não sei', nao: 'Não vai' };
const RECURSOS = { rsvp: 'Confirmação de presença', jantar: 'Jantar colaborativo', quiz: 'Quiz', playlist: 'Playlist', fotos: 'Álbum de fotos', diversao: 'Seção de diversão', previsoes: 'Previsões', easter: 'Easter eggs' };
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
      [Object.values(s.pratos).reduce((a, b) => a + b, 0), 'pratos e bebidas'], [s.fotos, 'fotos'], [s.musicas, 'músicas sugeridas'], [s.quiz, 'quizzes respondidos'], ]
      .map(([n, t]) => `<div class="vidro"><b>${n}</b><span>${t}</span></div>`).join('')}</div>
    <div class="vidro mt"><p class="rot">O que falta no jantar</p><p>${Object.entries(s.pratos).filter(([k, n]) => !n && k !== 'outros').map(([k]) => CATS[k]).join(', ') || 'Nada: todas as categorias têm contribuição.'}</p></div>`;
  $$('[data-f]', el).forEach((b) => b.onclick = async () => { await salvarConfig({ fase_manual: b.dataset.f }); abrir('resumo'); });
}

// Convites individuais: nomes e telefones ficam só neste aparelho (localStorage); o site guarda apenas o nome e um código do link.
const GUARDA = 'festa-convites', GUARDA_MSG = 'festa-mensagem';
const lerConvites = () => { try { return JSON.parse(localStorage.getItem(GUARDA) || '{}'); } catch { return {}; } };
const salvarConvites = (o) => localStorage.setItem(GUARDA, JSON.stringify(o));
const soDigitos = (t) => String(t || '').replace(/\D/g, '');
function telefoneInternacional(t) { const d = soDigitos(t); if (!d) return ''; return d.length === 10 || d.length === 11 ? '55' + d : d; }
function dadosDaFesta() {
  const c = R.config, [dia, mes, hora, min] = [c.inicio.slice(8, 10), c.inicio.slice(5, 7), c.inicio.slice(11, 13), c.inicio.slice(14, 16)];
  const h = `${Number(hora)}${min === '00' ? 'h' : ':' + min}`;
  return { aniv: c.aniversariante, hora: h, quando: `${dia}/${mes}, às ${h}`, onde: c.endereco };
}
function modelos() {
  const f = dadosDaFesta();
  return {
    convite: `Oi, {nome}! Quero muito você na *minha festa de aniversário e festa da virada, juntas, na mesma noite*!\n\nDia ${f.quando}\nEndereço: ${f.onde}\n\nEste é o seu convite pessoal. Por ele você confirma presença, diz o que vai levar para o jantar e sugere músicas:\n{link}\n\nSe não puder vir, me avise mesmo assim: ajuda muito na organização. Um abraço!`,
    resposta: `Oi, {nome}! Ainda não vi a sua resposta para a *minha festa de aniversário e festa da virada*, dia ${f.quando}. Pode confirmar (ou me avisar que não vai dar) por aqui?\n{link}\n\nIsso me ajuda a organizar comida e espaço. Obrigado!`,
    lembrete: `Oi, {nome}! Amanhã é a *minha festa de aniversário e festa da virada*! Começa às ${f.hora}, aqui: ${f.onde}.\n\nSeu convite, com tudo o que você precisa:\n{link}\n\nTe espero!`,
  };
}
const mensagemPadrao = () => modelos().convite;
const montarMensagem = (modelo, nome, link) => modelo.replaceAll('{nome}', nome.split(' ')[0]).replaceAll('{link}', link);

const quandoEnviou = (t) => new Date(t.replace(' ', 'T') + 'Z').toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', ' às');
let filtroConvites = 'todos';
function convidados(el) {
  const l = R.convidados, gente = l.filter((g) => g.papel === 'convidado');
  const modelo = localStorage.getItem(GUARDA_MSG) || mensagemPadrao();
  el.innerHTML = `<div class="vidro"><h3>Controle dos convites</h3><div id="contadores" class="numeros"></div>
      <div class="filtros" id="filtros-convites" role="group" aria-label="Filtrar convidados"></div><div id="fila" class="fila"></div></div>
    <details class="vidro" id="caixa-msg"><summary class="btn">Mensagem que vai com o convite</summary>
      <label class="mt">Modelo <select id="modelo"><option value="convite">Convite</option><option value="resposta">Pedir a resposta de quem não respondeu</option><option value="lembrete">Lembrete da véspera</option></select></label>
      <label>Mensagem (use {nome} e {link}) <textarea id="msg" rows="9">${esc(modelo)}</textarea></label>
      <div class="botoes"><button class="btn mini" id="msg-padrao" type="button">Voltar ao texto padrão</button></div></details>
    <div class="vidro"><h3>Adicionar convidados</h3>
      <form id="novos" class="form"><label>Um por linha, com o telefone (com DDD) se quiser <textarea name="nomes" rows="5" placeholder="Ana Souza, 41 99999-0000&#10;Carlos Lima, 11 98888-1111" required></textarea></label>
        <label class="check"><input type="checkbox" name="acompanhante_permitido"> Pode levar acompanhante</label>
        <div class="botoes"><button class="btn ouro">Gerar convites</button><button class="btn" type="button" id="link-tv">Gerar link da TV</button></div></form>
      <p class="aviso-privado">Os telefones ficam só neste aparelho. O site guarda apenas quem já recebeu o convite e quando.</p><div id="saida-tv"></div></div>
    <div class="vidro tabela"><h3>Respostas</h3><table><thead><tr><th>Nome</th><th>Status</th><th>Acompanhante</th><th>Restrições</th><th>Observações</th><th></th></tr></thead><tbody>
    ${l.map((g) => `<tr><td>${esc(g.nome)}${g.papel === 'tv' ? ' <small>(TV)</small>' : ''}</td><td class="st-${g.status || ''}">${STATUS[g.status] || '-'}</td>
      <td>${g.acompanhante_permitido ? esc(g.acompanhante || 'permitido') : 'não'}</td><td>${esc(g.restricoes || '')}</td><td>${esc(g.observacoes || '')}</td>
      <td><button class="btn mini" data-acomp="${g.id}" data-v="${g.acompanhante_permitido ? 0 : 1}">${g.acompanhante_permitido ? 'Tirar +1' : 'Permitir +1'}</button> <button class="btn mini fantasma" data-x="${g.id}">Excluir</button></td></tr>`).join('')}
    </tbody></table></div>`;

  const msgEl = $('#msg');
  const marcar = async (id, v) => { const r = await api(`/api/admin/convidados/${id}/enviado`, { method: 'POST', body: { enviado: v } }); const g = l.find((x) => x.id == id); if (g) g.enviado_em = r.enviado_em; };
  const FILTROS = { todos: 'Todos', faltam: 'Falta enviar', enviados: 'Já enviados', naoresp: 'Enviados sem resposta' };
  const desenharFila = () => {
    const base = lerConvites(), enviados = gente.filter((g) => g.enviado_em).length, confirmaram = gente.filter((g) => g.status === 'sim').length, semResp = gente.filter((g) => !g.status).length;
    $('#contadores').innerHTML = [[`${enviados} de ${gente.length}`, 'convites enviados'], [gente.length - enviados, 'falta enviar'], [confirmaram, 'confirmaram'], [semResp, 'sem resposta']].map(([n, t]) => `<div class="vidro"><b>${n}</b><span>${t}</span></div>`).join('');
    $('#filtros-convites').innerHTML = Object.entries(FILTROS).map(([k, v]) => `<button class="btn mini" data-f="${k}" aria-pressed="${filtroConvites === k}">${v}</button>`).join('');
    $$('#filtros-convites button').forEach((b) => b.onclick = () => { filtroConvites = b.dataset.f; desenharFila(); });
    const passa = (g) => filtroConvites === 'faltam' ? !g.enviado_em : filtroConvites === 'enviados' ? !!g.enviado_em : filtroConvites === 'naoresp' ? (g.enviado_em && !g.status) : true;
    const ordem = gente.filter(passa).sort((a, b) => (a.enviado_em ? 1 : 0) - (b.enviado_em ? 1 : 0));
    $('#fila').innerHTML = ordem.length ? ordem.map((g) => { const e = base[g.id] || {};
      const href = e.link ? `https://wa.me/${telefoneInternacional(e.tel)}?text=${encodeURIComponent(montarMensagem(msgEl.value, g.nome, e.link))}` : '';
      return `<div class="fila-item ${g.enviado_em ? 'feito' : ''}"><div class="t"><b>${esc(g.nome)}</b>${e.tel ? ` <small>${esc(e.tel)}</small>` : ''}<br>
        <small class="${g.enviado_em ? 'ok-envio' : 'falta-envio'}">${g.enviado_em ? 'Enviado em ' + quandoEnviou(g.enviado_em) : 'Falta enviar'}</small> <small>· ${g.status ? STATUS[g.status] : 'sem resposta'}</small></div>
        ${e.link ? `<a class="btn mini ouro" href="${href}" target="_blank" rel="noopener" data-enviar="${g.id}">WhatsApp</a><button class="btn mini" data-copiar="${g.id}">Copiar</button>` : `<button class="btn mini" data-gerar="${g.id}">Gerar link</button>`}
        <button class="btn mini ${g.enviado_em ? 'fantasma' : ''}" data-marcar="${g.id}">${g.enviado_em ? 'Desmarcar enviado' : 'Marcar enviado'}</button>
        <button class="btn mini fantasma" data-tel="${g.id}">${e.tel ? 'Mudar telefone' : 'Telefone'}</button></div>`; }).join('') : '<p class="sub">Ninguém neste filtro.</p>';
    $$('#fila [data-enviar]').forEach((a) => a.addEventListener('click', () => { marcar(a.dataset.enviar, true).then(() => setTimeout(desenharFila, 300)).catch((er) => toast(er.message)); }));
    $$('#fila [data-copiar]').forEach((b) => b.onclick = () => { const e = lerConvites()[b.dataset.copiar], g = gente.find((x) => x.id == b.dataset.copiar); navigator.clipboard.writeText(montarMensagem(msgEl.value, g.nome, e.link)).then(() => toast('Mensagem copiada! Depois de enviar, toque em Marcar enviado.')); });
    $$('#fila [data-marcar]').forEach((b) => b.onclick = async () => { const g = gente.find((x) => x.id == b.dataset.marcar); try { await marcar(g.id, !g.enviado_em); desenharFila(); } catch (er) { toast(er.message); } });
    $$('#fila [data-tel]').forEach((b) => b.onclick = () => { const o = lerConvites(), g = gente.find((x) => x.id == b.dataset.tel); const t = prompt(`Telefone de ${g.nome} (com DDD):`, o[g.id]?.tel || ''); if (t === null) return; o[g.id] = { ...(o[g.id] || {}), tel: t.trim() }; salvarConvites(o); desenharFila(); });
    $$('#fila [data-gerar]').forEach((b) => b.onclick = async () => { const g = gente.find((x) => x.id == b.dataset.gerar); if (g.enviado_em && !confirm('O link que já foi enviado deixa de funcionar. Gerar um novo?')) return;
      const r = await api(`/api/admin/convidados/${g.id}/novo-link`, { method: 'POST' }); const o = lerConvites(); o[g.id] = { ...(o[g.id] || {}), link: r.link }; salvarConvites(o); g.enviado_em = null; desenharFila(); });
  };
  msgEl.oninput = () => { localStorage.setItem(GUARDA_MSG, msgEl.value); desenharFila(); };
  $('#msg-padrao').onclick = () => { localStorage.removeItem(GUARDA_MSG); $('#modelo').value = 'convite'; msgEl.value = mensagemPadrao(); desenharFila(); };
  $('#modelo').onchange = (e) => { msgEl.value = modelos()[e.target.value]; localStorage.setItem(GUARDA_MSG, msgEl.value); desenharFila(); };
  desenharFila();

  $('#novos').onsubmit = async (e) => { e.preventDefault(); const f = e.target;
    const linhas = f.nomes.value.split('\n').map((x) => x.trim()).filter(Boolean).map((x) => { const [nome, ...resto] = x.split(/[,;\t]/); return { nome: nome.trim(), tel: resto.join(' ').trim() }; }).filter((x) => x.nome);
    if (!linhas.length) return;
    const r = await api('/api/admin/convidados', { method: 'POST', body: { nomes: linhas.map((x) => x.nome), acompanhante_permitido: f.acompanhante_permitido.checked } });
    const o = lerConvites(); r.criados.forEach((c, i) => { o[c.id] = { link: c.link, tel: linhas[i]?.tel || '' }; }); salvarConvites(o);
    toast(`${r.criados.length} convites gerados.`); abrir('convidados'); };
  $('#link-tv').onclick = async () => { const r = (await api('/api/admin/convidados', { method: 'POST', body: { nome: 'Tela da festa', papel: 'tv' } })).criados[0];
    $('#saida-tv').innerHTML = `<p class="rot mt">Link da TV (copie agora, ele não aparece de novo)</p><div class="links">${esc(r.link)}</div><button class="btn mini mt" id="copiar-tv">Copiar</button>`;
    $('#copiar-tv').onclick = () => navigator.clipboard.writeText(r.link).then(() => toast('Copiado!')); };
  $$('[data-acomp]', el).forEach((b) => b.onclick = async () => { const g = l.find((x) => x.id == b.dataset.acomp); await api('/api/admin/convidados/' + g.id, { method: 'PUT', body: { nome: g.nome, acompanhante_permitido: b.dataset.v === '1' } }); abrir('convidados'); });
  $$('[data-x]', el).forEach((b) => b.onclick = async () => { if (!confirm('Excluir este convidado?')) return; try { await api('/api/admin/convidados/' + b.dataset.x, { method: 'DELETE' }); const o = lerConvites(); delete o[b.dataset.x]; salvarConvites(o); abrir('convidados'); } catch (e) { toast(e.message); } });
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
    <div class="vidro"><h3>Funcionalidades ligadas</h3><div class="recursos">${Object.entries(RECURSOS).map(([k, v]) => `<label class="check"><input type="checkbox" data-r="${k}" ${c.recursos[k] ? 'checked' : ''}> ${v}</label>`).join('')}</div><button class="btn ouro mt" id="salvar-rec">Salvar funcionalidades</button></div>`;
  $('#f-evento').onsubmit = (e) => { e.preventDefault(); salvarConfig(Object.fromEntries(new FormData(e.target))).catch((er) => toast(er.message)); };
  $('#acesso-aberto').onchange = (e) => salvarConfig({ acesso_aberto: e.target.checked ? '1' : '0' });
  $('#enviar-foto').onclick = async () => { const f = $('#foto').files[0]; if (!f) return; await api('/api/admin/foto-perfil', { method: 'POST', body: { foto: await reduzir(f, 800) } }); toast('Foto atualizada!'); };
  $('#salvar-rec').onclick = () => salvarConfig({ recursos: Object.fromEntries($$('[data-r]').map((i) => [i.dataset.r, i.checked ? 1 : 0])) });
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
    <label class="check mt"><input type="checkbox" id="rk" ${c.quiz_ranking_visivel === '1' ? 'checked' : ''}> Mostrar o ranking a todos desde já (quem termina o quiz já vê o ranking) e na TV</label>
    <label class="check"><input type="checkbox" id="vc" ${c.quiz_vencedor_revelado === '1' ? 'checked' : ''}> Revelar o vencedor em destaque</label>
    <div class="botoes"><button class="btn mini fantasma" id="zerar">Apagar todas as tentativas</button></div></div>
    <div class="vidro"><h3>Ranking (${rk.ranking.length})</h3><ol class="ranking">${rk.ranking.map((p) => `<li class="${p.fora ? 'fora' : ''}"><span>${esc(p.nome)}${p.fora ? ' <small>(fora do ranking)</small>' : ''}</span><span>${p.pontos / 10} acertos · ${(p.tempo / 1000).toFixed(0)}s</span><button class="btn mini ${p.fora ? '' : 'fantasma'}" data-fora="${p.id}" data-v="${p.fora ? 0 : 1}">${p.fora ? 'Voltar ao ranking' : 'Tirar do ranking'}</button></li>`).join('') || '<li class="vazio">Ninguém terminou ainda.</li>'}</ol></div>
    <div class="vidro"><h3>Perguntas (${ps.length})</h3><div id="lista-q">${ps.map((q) => `<div class="mod-item"><div class="t"><b>${q.ordem}. ${esc(q.texto)}</b> ${q.demo ? '<span class="demo">demonstração</span>' : ''}<br><small>${q.opcoes.map((o, i) => i === q.correta ? `<b>✓ ${esc(o)}</b>` : esc(o)).join(' · ')}</small></div><button class="btn mini" data-e="${q.id}">Editar</button><button class="btn mini fantasma" data-x="${q.id}">Excluir</button></div>`).join('')}</div></div>
    <form id="f-q" class="vidro form"><h3>Nova pergunta</h3><input type="hidden" name="id"><label>Tipo <select name="tipo"><option value="multipla">Múltipla escolha</option><option value="vf">Verdadeiro ou falso</option></select></label>
      <label>Pergunta <textarea name="texto" required rows="2"></textarea></label><label>Alternativas (uma por linha; para V/F deixe vazio) <textarea name="opcoes" rows="4"></textarea></label>
      <label>Número da alternativa certa (1 = primeira) <input type="number" name="correta" min="1" max="6" required></label><label>Ordem <input type="number" name="ordem" value="${ps.length + 1}"></label>
      <label class="check"><input type="checkbox" name="demo"> Pergunta de demonstração</label><button class="btn ouro">Salvar pergunta</button></form>`;
  $$('[data-fora]', el).forEach((b) => b.onclick = async () => { await api('/api/admin/quiz/ranking-fora', { method: 'POST', body: { id: Number(b.dataset.fora), fora: b.dataset.v === '1' } }); abrir('quiz'); });
  $$('[data-s]', el).forEach((b) => b.onclick = async () => { await salvarConfig({ quiz_estado: b.dataset.s }); abrir('quiz'); });
  $('#rk').onchange = (e) => salvarConfig({ quiz_ranking_visivel: e.target.checked ? '1' : '0' });
  $('#vc').onchange = (e) => { if (e.target.checked && !confirm('Revelar o vencedor? Isso também encerra o quiz.')) { e.target.checked = false; return; } salvarConfig({ quiz_vencedor_revelado: e.target.checked ? '1' : '0', ...(e.target.checked ? { quiz_estado: 'encerrado' } : {}) }).then(() => abrir('quiz')); };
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
  el.innerHTML = `<div class="vidro"><h3>Fotos (${m.fotos.length})</h3>${m.fotos.map((x) => `<div class="mod-item ${x.oculta ? 'oculto' : ''}"><img src="${x.url}" alt=""><div class="t">${esc(x.legenda || '')}<br><small>${esc(x.autor)}</small></div><a class="btn mini" href="/api/admin/foto-original/${x.id}">Baixar</a>${bt('fotos', x.id, 'oculta', x.oculta ? 0 : 1, x.oculta ? 'Mostrar' : 'Ocultar')}<button class="btn mini fantasma" data-del="/api/fotos/${x.id}">Excluir</button></div>`).join('') || '<p>Nenhuma.</p>'}</div>
    <div class="vidro"><h3>Músicas (${m.musicas.length})</h3><p class="sub">Marque como "na playlist" depois de adicionar no Spotify.</p>${m.musicas.map((x) => `<div class="mod-item ${x.oculta ? 'oculto' : ''}"><div class="t"><b>${esc(x.titulo)}</b> · ${esc(x.artista)} · ♥ ${x.votos}<br><small>${esc(x.autor)} ${x.link ? `· <a href="${esc(x.link)}" target="_blank" rel="noopener">Spotify</a>` : ''}</small></div>${bt('musicas', x.id, 'aprovada', x.aprovada ? 0 : 1, x.aprovada ? '✓ Na playlist' : 'Aprovar')}${bt('musicas', x.id, 'oculta', x.oculta ? 0 : 1, x.oculta ? 'Mostrar' : 'Ocultar')}</div>`).join('') || '<p>Nenhuma.</p>'}</div>`;
  $$('[data-t]', el).forEach((b) => b.onclick = async () => { await api('/api/admin/moderar', { method: 'POST', body: { tipo: b.dataset.t, id: b.dataset.id, campo: b.dataset.c, valor: b.dataset.v === '1' } }); abrir('moderacao'); });
  $$('[data-del]', el).forEach((b) => b.onclick = async () => { if (confirm('Excluir de vez?')) { await api(b.dataset.del, { method: 'DELETE' }); abrir('moderacao'); } });
}

function dados(el) {
  el.innerHTML = `<div class="vidro"><h3>Exportar (CSV)</h3><div class="botoes">${['convidados', 'pratos', 'musicas', 'quiz', 'fotos'].map((n) => `<a class="btn" href="/api/admin/exportar/${n}">${n}</a>`).join('')}</div>
    <p class="sub mt">As fotos saem como lista; baixe cada uma na Moderação ou a pasta inteira pelo R2.</p></div>
    <div class="vidro"><h3>Backup</h3><p class="sub">Um backup automático vai para o R2 todo dia (guardado por 60 dias). Aqui você baixa um agora.</p>
    <div class="botoes"><a class="btn ouro" href="/api/admin/backup">Baixar backup completo</a></div>
    <h3 class="mt">Restaurar</h3><p class="sub">Substitui TODOS os dados pelos do arquivo.</p><input type="file" id="arq" accept="application/json"> <button class="btn mt" id="restaurar">Restaurar</button></div>`;
  $('#restaurar').onclick = async () => { const f = $('#arq').files[0]; if (!f || prompt('Isso substitui tudo. Digite RESTAURAR.') !== 'RESTAURAR') return; try { const r = await api('/api/admin/restaurar', { method: 'POST', body: JSON.parse(await f.text()) }); toast(`Restaurado (${r.comandos} comandos).`); } catch (e) { toast(e.message); } };
}
iniciar();
