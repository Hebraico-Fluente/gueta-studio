import { ceu, confete, relogio, instante, esc, api, reduzir, calmo } from '/efeitos.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const ceuFx = ceu($('#ceu'));
let E = null; // estado do servidor
let defasagem = 0;
let versao = 0;

const CATS = { entradas: 'Entradas', principais: 'Pratos principais', acompanhamentos: 'Acompanhamentos', vegetarianos: 'Vegetarianos e veganos', sobremesas: 'Sobremesas', bebidas: 'Bebidas', outros: 'Outros' };
const toast = (t) => { const el = $('#toast'); el.textContent = t; el.classList.add('ver'); clearTimeout(toast.id); toast.id = setTimeout(() => el.classList.remove('ver'), 2800); };
const fmtData = (local, op) => new Date(instante(local)).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', ...op });
function msgForm(form, texto, erro = false) { const p = $('.msg-form', form); if (p) { p.textContent = texto; p.classList.toggle('erro', erro); } }
async function enviar(form, fn) {
  const b = $('button:not([type=button])', form); b.disabled = true; msgForm(form, 'Enviando...');
  try { await fn(); } catch (e) { msgForm(form, e.message, true); } finally { b.disabled = false; }
}

// ───── entrada
async function iniciar() {
  const p = new URLSearchParams(location.search);
  const token = p.get('c');
  if (token) {
    try { await api('/api/entrar', { method: 'POST', body: { token } }); } catch (e) { toast(e.message); }
    history.replaceState(null, '', location.pathname + location.hash); // o token sai da barra de endereço
  }
  E = await api('/api/estado'); defasagem = E.agora - Date.now(); versao = E.versao;
  if (!E.convidado && E.acesso_aberto) { // acesso aberto: entra direto, sem link pessoal
    try { await api('/api/entrar', { method: 'POST', body: { auto: true } }); E = await api('/api/estado'); defasagem = E.agora - Date.now(); versao = E.versao; } catch (e) { toast(e.message); }
  }
  const ab = $('#abertura');
  if (sessionStorage.getItem('abriu') || calmo) ab.remove();
  else $('#abrir-convite').onclick = () => { ab.classList.add('saiu'); sessionStorage.setItem('abriu', 1); ceuFx.explodir(); setTimeout(() => ab.remove(), 1000); };
  if (!E.convidado) return semConvite();
  if (E.convidado.papel === 'tv') { location.href = '/tv.html'; return; }
  $('#app').hidden = false; $('#abas').hidden = false;
  pintarGeral(); ligarFormularios(); carregarTudo(); observar();
  setInterval(sondar, 10000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sondar(); });
}

function semConvite() {
  $('#sem-convite').hidden = false;
  if (E.cadastro_aberto) $('#form-codigo').hidden = false;
  $('#form-codigo').onsubmit = (e) => { e.preventDefault(); const f = e.target; enviar(f, async () => { await api('/api/entrar', { method: 'POST', body: { codigo: f.codigo.value, nome: f.nome.value } }); location.reload(); }); };
  $('#form-recuperar').onsubmit = (e) => { e.preventDefault(); const f = e.target; enviar(f, async () => { await api('/api/recuperar-link', { method: 'POST', body: { email: f.email.value } }); toast('Se o e-mail estiver cadastrado, o link chega em instantes.'); }); };
  $('#form-cap-codigo').onsubmit = (e) => { e.preventDefault(); const f = e.target; enviar(f, async () => { const c = await api('/api/capsula/abrir', { method: 'POST', body: { codigo: f.codigo.value } }); $('#cap-codigo-saida').innerHTML = cartaHtml(c); }); };
}

// Atualização entre aparelhos: pergunta a versão a cada 10 s e só recarrega o que mudou.
async function sondar() {
  if (document.hidden) return;
  try { const v = await api('/api/versao'); if (v.versao !== versao) { versao = v.versao; const n = await api('/api/estado'); const mudouFase = n.fase !== E.fase; E = n; if (mudouFase) pintarGeral(); else pintarContadores(); carregarTudo(); } } catch {}
}
function carregarTudo() {
  const r = E.recursos;
  if (r.rsvp) carregarConfirmados(); if (r.jantar) carregarPratos(); if (r.quiz) carregarQuiz(); if (r.playlist) carregarMusicas();
  if (r.mural) carregarMensagens(); if (r.capsula) carregarCapsula(); if (r.fotos) carregarFotos(); if (r.diversao) carregarDiversao();
}

// ───── geral e fases
let pararRelogios = [];
function pintarGeral() {
  const g = E.convidado, f = E.fase;
  $('#fase-selo').textContent = { antes: 'Contagem regressiva', durante: 'A festa é agora', depois: 'Memórias' }[f];
  $('#ola').textContent = g.nome && g.nome !== 'Convidado' ? `Olá, ${g.nome.split(' ')[0]}` : 'Você está convidado';
  const fn = $('#form-nome'); fn.hidden = g.nome !== 'Convidado' || g.papel === 'admin';
  fn.onsubmit = (e) => { e.preventDefault(); enviar(fn, async () => { await api('/api/nome', { method: 'POST', body: { nome: fn.nome.value } }); E = await api('/api/estado'); fn.hidden = true; pintarGeral(); ligarNomes(); }); };
  $('#nome-aniv').textContent = E.aniversariante; $('#idade-aniv').textContent = E.idade ? `${E.idade} anos` : '';
  $('#boas-vindas').textContent = E.boas_vindas;
  if (E.foto) { $('#foto-aniv').src = E.foto; $('#foto-aniv').alt = 'Foto de ' + E.aniversariante; $('#foto-aniv').hidden = false; $('#foto-inicial').hidden = true; }
  $('#data-hero').textContent = `${fmtData(E.inicio, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} · ${fmtData(E.inicio, { hour: '2-digit', minute: '2-digit' })}`;
  // recursos ligados e desligados pelo painel
  $$('[data-recurso]').forEach((el) => { el.hidden = !E.recursos[el.dataset.recurso]; });
  // fases: antes = convite; durante = foco no quiz/fotos/cápsula; depois = agradecimento e memórias
  $('#depois').hidden = f !== 'depois'; $('#acoes-hero').hidden = f === 'depois'; $('#inicio').hidden = f === 'depois';
  if (f !== 'antes') { $('#rsvp').hidden = true; $('#jantar').hidden = !E.recursos.jantar || f === 'depois'; }
  const ordem = f === 'antes' ? ['inicio', 'rsvp', 'local', 'jantar', 'playlist', 'mural', 'quiz', 'capsula', 'fotos', 'diversao']
    : f === 'durante' ? ['inicio', 'quiz', 'fotos', 'capsula', 'mural', 'playlist', 'local', 'diversao', 'jantar']
    : ['depois', 'fotos', 'quiz', 'mural', 'capsula', 'playlist', 'diversao'];
  const app = $('#app'); ordem.forEach((id) => app.insertBefore($('#' + id), $('.rodape')));
  if (f === 'depois') $('#local').hidden = true;
  pintarLocal(); pintarContadores();
}
function pintarContadores() {
  pararRelogios.forEach((p) => p()); pararRelogios = [];
  pararRelogios.push(relogio($('#cont-festa .relogio'), instante(E.inicio), defasagem, 'A festa começou!'));
  pararRelogios.push(relogio($('#cont-ano .relogio'), Date.parse('2027-01-01T00:00:00-03:00'), defasagem, 'Feliz 2027!'));
  pararRelogios.push(relogio($('#cont-capsula-depois .relogio'), E.abertura_capsulas, defasagem, 'As cápsulas abriram!'));
  $('#n-confirmados').textContent = E.confirmados; $('#n-capsulas').textContent = E.capsulas;
  $('#n-confirmados').nextSibling.textContent = E.confirmados === 1 ? ' pessoa já confirmou' : ' pessoas já confirmaram';
  $('#n-capsulas').nextSibling.textContent = E.capsulas === 1 ? ' cápsula já foi selada' : ' cápsulas já foram seladas';
  const virada = Date.parse('2027-01-01T00:00:00-03:00') - (Date.now() + defasagem);
  if (virada > 0 && virada < 864e5) { clearTimeout(pintarContadores.v); pintarContadores.v = setTimeout(() => { ceuFx.ligarFogos(true); confete($('#confete'), 5000); toast('Feliz 2027!'); setTimeout(() => ceuFx.ligarFogos(false), 60000); }, virada); }
}
function pintarLocal() {
  $('#quando').textContent = `${fmtData(E.inicio, { day: 'numeric', month: 'long', year: 'numeric' })}, às ${fmtData(E.inicio, { hour: '2-digit', minute: '2-digit' })}`;
  $('#local-nome').textContent = E.local_nome; $('#endereco').textContent = E.endereco;
  const q = encodeURIComponent(E.endereco);
  $('#link-maps').href = `https://www.google.com/maps/search/?api=1&query=${q}`;
  $('#link-waze').href = `https://waze.com/ul?q=${q}&navigate=yes`;
  $('#copiar-end').onclick = async () => { try { await navigator.clipboard.writeText(E.endereco); toast('Endereço copiado!'); } catch { toast(E.endereco); } };
  const utc = (l) => new Date(instante(l)).toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const titulo = `Aniversário + Réveillon 2027 de ${E.aniversariante}`, desc = `${E.boas_vindas}\n\n${location.origin}`, onde = `${E.local_nome}, ${E.endereco}`;
  $('#cal-google').href = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(titulo)}&dates=${utc(E.inicio)}/${utc(E.fim)}&ctz=America/Sao_Paulo&details=${encodeURIComponent(desc)}&location=${encodeURIComponent(onde)}`;
  $('#cal-outlook').href = `https://outlook.live.com/calendar/0/deeplink/compose?subject=${encodeURIComponent(titulo)}&startdt=${new Date(instante(E.inicio)).toISOString()}&enddt=${new Date(instante(E.fim)).toISOString()}&body=${encodeURIComponent(desc)}&location=${encodeURIComponent(onde)}`;
  $('#info-praticas').innerHTML = [['Como chegar', E.como_chegar], ['Estacionamento', E.estacionamento], ['Orientações', E.orientacoes]].filter(([, v]) => v)
    .map(([r, v]) => `<p class="rot">${r}</p><p>${esc(v)}</p>`).join('') || '<p class="rot">Informações práticas</p><p>Os detalhes de como chegar serão publicados em breve.</p>';
}

// ───── formulários
function ligarFormularios() {
  const fr = $('#form-rsvp'), g = E.convidado;
  fr.nome.value = g.nome === 'Convidado' ? '' : (g.nome || ''); fr.email.value = g.email || ''; fr.acompanhante.value = g.acompanhante || ''; fr.restricoes.value = g.restricoes || ''; fr.observacoes.value = g.observacoes || ''; fr.mural_ok.checked = g.mural_ok;
  if (g.status) fr.querySelector(`[value=${g.status}]`).checked = true;
  const acomp = () => { $('#campo-acomp').hidden = !(g.acompanhante_permitido && fr.status.value === 'sim'); };
  fr.addEventListener('change', acomp); acomp();
  $$('#acoes-hero [data-status]').forEach((a) => a.addEventListener('click', () => { fr.querySelector(`[value=${a.dataset.status}]`).checked = true; acomp(); }));
  fr.onsubmit = (e) => { e.preventDefault(); if (!fr.status.value) return msgForm(fr, 'Escolha uma das três respostas.', true);
    enviar(fr, async () => {
      await api('/api/rsvp', { method: 'POST', body: { status: fr.status.value, nome: fr.nome.value, email: fr.email.value, acompanhante: fr.acompanhante.value, restricoes: fr.restricoes.value, observacoes: fr.observacoes.value, mural_ok: fr.mural_ok.checked } });
      Object.assign(g, { status: fr.status.value, nome: fr.nome.value });
      msgForm(fr, { sim: 'Presença confirmada! Que alegria.', talvez: 'Anotado. Quando souber, é só voltar aqui.', nao: 'Obrigado por avisar. Vamos sentir sua falta.' }[fr.status.value]);
      if (fr.status.value === 'sim') { confete($('#confete')); ceuFx.explodir(); }
      E = await api('/api/estado'); pintarContadores(); carregarConfirmados();
    }); };

  // jantar
  const fp = $('#form-prato');
  fp.categoria.innerHTML = Object.entries(CATS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
  fp.quem.value = g.nome === 'Convidado' ? '' : (g.nome || '');
  fp.nome.addEventListener('input', () => { const n = normal(fp.nome.value); const rep = n && pratos.find((p) => normal(p.nome) === n && String(p.id) !== fp.id.value);
    const a = $('.aviso-repetido', fp); a.hidden = !rep; if (rep) a.textContent = `Atenção: "${rep.nome}" já vai ser levado por ${rep.quem}. Que tal outra coisa?`; });
  fp.onsubmit = (e) => { e.preventDefault(); enviar(fp, async () => {
    const corpo = { categoria: fp.categoria.value, nome: fp.nome.value, quem: fp.quem.value, quantidade: fp.quantidade.value, alergenicos: fp.alergenicos.value, descricao: fp.descricao.value };
    if (fp.id.value) await api('/api/pratos/' + fp.id.value, { method: 'PUT', body: corpo });
    else await api('/api/pratos', { method: 'POST', body: { ...corpo, foto: await reduzir(fp.foto.files[0], 1200) } });
    toast('Prato salvo! Obrigado.'); limparPrato(); carregarPratos(); }); };
  $('#cancelar-prato').onclick = limparPrato;

  // música
  const fm = $('#form-musica');
  fm.onsubmit = (e) => { e.preventDefault(); enviar(fm, async () => { await api('/api/musicas', { method: 'POST', body: { titulo: fm.titulo.value, artista: fm.artista.value, link: fm.link.value } }); fm.reset(); msgForm(fm, 'Sugestão enviada!'); carregarMusicas(); }); };

  // mensagem
  const fg = $('#form-mensagem'); fg.autor.value = g.nome === 'Convidado' ? '' : (g.nome || '');
  fg.onsubmit = (e) => { e.preventDefault(); enviar(fg, async () => {
    await api('/api/mensagens', { method: 'POST', body: { tipo: fg.tipo.value, texto: fg.texto.value, autor: fg.autor.value, cor: fg.cor.value, publica: fg.publica.value === '1', foto: await reduzir(fg.foto.files[0], 1200) } });
    const pub = fg.publica.value === '1'; fg.texto.value = ''; fg.foto.value = ''; msgForm(fg, pub ? 'Mensagem publicada no mural!' : 'Mensagem enviada só para o aniversariante.');
    confete($('#confete'), 1500); carregarMensagens(); }); };

  $('#sair').onclick = async () => { if (confirm('Sair deste aparelho? Você vai precisar do seu link para voltar.')) { await api('/api/sair', { method: 'POST' }); location.href = '/'; } };
  $('#mais-abas').onclick = () => { $('#menu-mais').hidden = !$('#menu-mais').hidden; };
  $$('#menu-mais a').forEach((a) => a.onclick = () => { $('#menu-mais').hidden = true; });
  ovos();
}
const normal = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
function limparPrato() { const f = $('#form-prato'); f.reset(); f.id.value = ''; f.quem.value = E.convidado.nome || ''; $('#cancelar-prato').hidden = true; $('.campo-foto', f).hidden = false; $('.aviso-repetido', f).hidden = true; $('#caixa-prato').open = false; msgForm(f, ''); }

function ligarNomes() { const n = E.convidado.nome; $('#form-rsvp').nome.value = n; $('#form-prato').quem.value = n; $('#form-mensagem').autor.value = n; }
// ───── RSVP
async function carregarConfirmados() {
  const l = await api('/api/confirmados').catch(() => []);
  $('#mural-confirmados').innerHTML = l.length ? l.map((p) => `<li>${esc(p.nome)}${p.com_acompanhante ? ' <small>+1</small>' : ''}</li>`).join('') : '<li class="vazio">Seja o primeiro a confirmar!</li>';
}

// ───── jantar
let pratos = [], filtro = 'todos';
async function carregarPratos() {
  const d = await api('/api/pratos'); pratos = d.pratos;
  const falta = Object.entries(d.categorias).filter(([k, n]) => !n && k !== 'outros');
  $('#faltando').innerHTML = falta.length ? '<span style="border:0;color:var(--suave);padding-left:0">Ainda precisamos de:</span>' + falta.map(([k]) => `<span>${CATS[k]}</span>`).join('') : '<span style="border-style:solid;color:#7fdca0;border-color:#7fdca0">Todas as categorias têm contribuição!</span>';
  $('#filtros-pratos').innerHTML = [['todos', `Todos (${pratos.length})`], ...Object.entries(CATS).map(([k, v]) => [k, `${v} (${d.categorias[k]})`])]
    .map(([k, v]) => `<button class="btn mini" data-f="${k}" aria-pressed="${filtro === k}">${v}</button>`).join('');
  $$('#filtros-pratos button').forEach((b) => b.onclick = () => { filtro = b.dataset.f; carregarPratos(); });
  const vis = pratos.filter((p) => filtro === 'todos' || p.categoria === filtro);
  $('#lista-pratos').innerHTML = vis.length ? vis.map((p) => `<article class="vidro prato">
    ${p.foto ? `<img src="${p.foto}" alt="${esc(p.nome)}" loading="lazy">` : ''}
    <span class="etq">${CATS[p.categoria]}</span>${p.repetido ? '<span class="etq rep">Repetido</span>' : ''}
    <h3>${esc(p.nome)}</h3><p>Leva: <b>${esc(p.quem)}</b>${p.quantidade ? ' · ' + esc(p.quantidade) : ''}</p>
    ${p.alergenicos ? `<p class="alerg">Atenção: ${esc(p.alergenicos)}</p>` : ''}${p.descricao ? `<p>${esc(p.descricao)}</p>` : ''}
    ${p.meu ? `<div class="botoes"><button class="btn mini" data-editar="${p.id}">Editar</button><button class="btn mini fantasma" data-excluir="${p.id}">Excluir</button></div>` : ''}
  </article>`).join('') : '<p class="vazio">Nada nesta categoria ainda. Que tal ser o primeiro?</p>';
  $$('[data-editar]').forEach((b) => b.onclick = () => { const p = pratos.find((x) => x.id == b.dataset.editar); const f = $('#form-prato');
    ['categoria', 'nome', 'quem', 'quantidade', 'alergenicos', 'descricao'].forEach((k) => f[k].value = p[k] || ''); f.id.value = p.id;
    $('.campo-foto', f).hidden = true; $('#cancelar-prato').hidden = false; $('#caixa-prato').open = true; f.nome.focus(); });
  $$('[data-excluir]').forEach((b) => b.onclick = async () => { if (confirm('Excluir este prato?')) { await api('/api/pratos/' + b.dataset.excluir, { method: 'DELETE' }); carregarPratos(); } });
}

// ───── quiz
let quiz = null, respostas = {}, atual = 0;
async function carregarQuiz() {
  quiz = await api('/api/quiz'); const a = $('#quiz-area'); const t = quiz.tentativa;
  if (quiz.estado === 'fechado' && !t) a.innerHTML = `<p class="lead">O quiz ainda não começou.</p><p class="sub">Quando o aniversariante abrir a competição, você terá <b>uma tentativa oficial</b>. Quem acertar mais (e mais rápido, em caso de empate) ganha: <b>${esc(quiz.brinde)}</b>.</p>`;
  else if (t?.terminada || quiz.revelado || (quiz.estado === 'encerrado')) {
    a.innerHTML = t?.terminada ? `<p class="lead">Tentativa enviada!</p><p class="sub">${quiz.revelado ? `Você fez <b>${t.pontos}</b> pontos.` : 'A pontuação e as respostas certas aparecem quando o vencedor for revelado.'}</p>` : `<p class="lead">O quiz foi encerrado.</p>`;
    if (quiz.revelado && quiz.perguntas.length) a.innerHTML += quiz.perguntas.map((q) => `<div class="mt"><p class="pergunta">${esc(q.texto)}</p><div class="opcoes">${q.opcoes.map((o, i) => `<button class="btn ${i === q.correta ? 'certa' : t?.respostas?.[q.id] === i ? 'errada' : ''}" disabled>${i === q.correta ? '✓ ' : ''}${esc(o)}</button>`).join('')}</div></div>`).join('');
  } else if (!t) a.innerHTML = `<p class="lead">O quiz está aberto!</p><p class="sub">São ${quiz.perguntas.length} perguntas e você tem <b>uma tentativa oficial</b>. O tempo conta como desempate. Prêmio: <b>${esc(quiz.brinde)}</b>.</p><button class="btn ouro grande" id="comecar-quiz">Começar</button>`;
  else { respostas = JSON.parse(localStorage.getItem('quiz-resp') || '{}'); atual = Math.min(Object.keys(respostas).length, quiz.perguntas.length - 1); mostrarPergunta(); }
  const c = $('#comecar-quiz'); if (c) c.onclick = async () => { c.disabled = true; try { await api('/api/quiz/iniciar', { method: 'POST' }); respostas = {}; localStorage.removeItem('quiz-resp'); atual = 0; quiz.tentativa = { iniciada: true }; mostrarPergunta(); } catch (e) { toast(e.message); c.disabled = false; } };
  carregarRanking();
}
function mostrarPergunta() {
  const q = quiz.perguntas[atual], n = quiz.perguntas.length;
  if (!q) { $('#quiz-area').innerHTML = '<p class="vazio">Nenhuma pergunta cadastrada.</p>'; return; }
  $('#quiz-area').innerHTML = `<p class="rot">Pergunta ${atual + 1} de ${n} ${q.demo ? '<span class="demo">pergunta de demonstração</span>' : ''}</p>
    <div class="barra" role="progressbar" aria-valuemin="0" aria-valuemax="${n}" aria-valuenow="${atual}"><i style="width:${(atual / n) * 100}%"></i></div>
    <p class="pergunta">${esc(q.texto)}</p><div class="opcoes">${q.opcoes.map((o, i) => `<button class="btn" data-i="${i}" aria-pressed="${respostas[q.id] === i}">${esc(o)}</button>`).join('')}</div>
    <div class="botoes">${atual > 0 ? '<button class="btn fantasma" id="q-voltar">Voltar</button>' : ''}</div>`;
  $$('.opcoes button').forEach((b) => b.onclick = async () => {
    respostas[q.id] = Number(b.dataset.i); localStorage.setItem('quiz-resp', JSON.stringify(respostas));
    if (atual < n - 1) { atual++; mostrarPergunta(); return; }
    if (!confirm('Enviar suas respostas? Esta é a sua tentativa oficial e não poderá ser refeita.')) return;
    try { await api('/api/quiz/enviar', { method: 'POST', body: { respostas } }); localStorage.removeItem('quiz-resp'); confete($('#confete'), 3500); carregarQuiz(); } catch (e) { toast(e.message); }
  });
  const v = $('#q-voltar'); if (v) v.onclick = () => { atual--; mostrarPergunta(); };
}
async function carregarRanking() {
  const r = await api('/api/quiz/ranking').catch(() => ({ visivel: false })); const el = $('#quiz-ranking');
  el.hidden = !r.visivel; if (!r.visivel) return;
  el.innerHTML = `<h3>${r.vencedor_revelado ? 'Resultado final' : 'Ranking parcial'}</h3>${r.vencedor_revelado && r.ranking[0] ? `<p class="lead">Vencedor: <b>${esc(r.ranking[0].nome)}</b>!</p>` : ''}
    <ol class="ranking">${r.ranking.map((p) => `<li><span>${esc(p.nome)}</span><span>${p.pontos} pts · ${(p.tempo / 1000).toFixed(0)}s</span></li>`).join('') || '<li class="vazio">Ninguém respondeu ainda.</li>'}</ol>`;
  if (r.vencedor_revelado && !sessionStorage.getItem('viu-vencedor')) { sessionStorage.setItem('viu-vencedor', 1); confete($('#confete'), 3000); }
}

// ───── playlist
async function carregarMusicas() {
  const sp = E.spotify_playlist; const m = /open\.spotify\.com\/(?:intl-[a-z-]+\/)?playlist\/([A-Za-z0-9]+)/.exec(sp || '');
  $('#spotify-oficial').innerHTML = m ? `<iframe class="spotify" title="Playlist oficial da festa" src="https://open.spotify.com/embed/playlist/${m[1]}?theme=0" height="352" loading="lazy" allow="encrypted-media"></iframe><a class="btn" href="${esc(sp)}" target="_blank" rel="noopener">Abrir a playlist oficial no Spotify</a><p></p>` : '';
  const l = await api('/api/musicas');
  $('#lista-musicas').innerHTML = l.length ? l.map((s, i) => `<li class="vidro"><span class="rot" style="margin:0">${i + 1}</span><div class="info"><b>${esc(s.titulo)}</b><small>${esc(s.artista)} · sugerida por ${esc(s.autor)}${s.aprovada ? ' · ✓ na playlist' : ''}</small></div>
    ${s.link ? `<a class="btn mini" href="${esc(s.link)}" target="_blank" rel="noopener" aria-label="Ouvir no Spotify">Ouvir</a>` : ''}
    <button class="btn mini voto" data-v="${s.id}" aria-pressed="${s.votei}" aria-label="${s.votei ? 'Tirar voto' : 'Votar'}">♥ ${s.votos}</button>
    ${s.meu ? `<button class="btn mini fantasma" data-x="${s.id}" aria-label="Excluir">✕</button>` : ''}</li>`).join('') : '<li class="vazio">Nenhuma sugestão ainda. Qual música não pode faltar?</li>';
  $$('#lista-musicas [data-v]').forEach((b) => b.onclick = async () => { await api(`/api/musicas/${b.dataset.v}/voto`, { method: 'POST' }); carregarMusicas(); });
  $$('#lista-musicas [data-x]').forEach((b) => b.onclick = async () => { if (confirm('Excluir sua sugestão?')) { await api('/api/musicas/' + b.dataset.x, { method: 'DELETE' }); carregarMusicas(); } });
}

const IC = (d) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const ROT_REACAO = { amei: IC('<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>') + 'Amei', rindo: IC('<circle cx="12" cy="12" r="9"/><path d="M8 14c1 1.6 2.4 2.4 4 2.4s3-.8 4-2.4M9 9.5v.1M15 9.5v.1"/>') + 'Rindo', brinde: IC('<path d="M8 3h8l-.6 6a3.4 3.4 0 0 1-6.8 0zM12 12.4V20M8.5 20h7"/>') + 'Brinde', emocionei: IC('<path d="M12 3l2 7 7 2-7 2-2 7-2-7-7-2 7-2z"/>') + 'Emocionei' };
// ───── mural
async function carregarMensagens() {
  const l = await api('/api/mensagens');
  $('#lista-mensagens').innerHTML = l.length ? l.map((m) => `<article class="cartao ${m.cor}">
    ${m.meu ? `<button class="excluir" data-x="${m.id}" aria-label="Excluir mensagem">✕</button>` : ''}
    ${!m.publica ? '<span class="privada"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/></svg>privada, só o aniversariante lê</span>' : ''}
    ${m.foto ? `<img src="${m.foto}" alt="Foto enviada por ${esc(m.autor)}" loading="lazy">` : ''}
    <p>${esc(m.texto)}</p><span class="assina">${esc(m.autor)}</span>
    ${m.publica ? `<div class="reacoes">${m.reacoes.map((r) => `<button data-m="${m.id}" data-e="${r.emoji}" aria-pressed="${r.minha}">${ROT_REACAO[r.emoji]}${r.n ? ` <b>${r.n}</b>` : ''}</button>`).join('')}</div>` : ''}
  </article>`).join('') : '<p class="vazio">O mural está esperando a primeira mensagem.</p>';
  $$('#lista-mensagens [data-m]').forEach((b) => b.onclick = async () => { await api(`/api/mensagens/${b.dataset.m}/reacao`, { method: 'POST', body: { emoji: b.dataset.e } }); carregarMensagens(); });
  $$('#lista-mensagens [data-x]').forEach((b) => b.onclick = async () => { if (confirm('Excluir sua mensagem?')) { await api('/api/mensagens/' + b.dataset.x, { method: 'DELETE' }); carregarMensagens(); } });
}

// ───── cápsula
const PERGUNTAS_CAP = ['Qual é o seu maior sonho para 2027?', 'O que você deseja mudar na sua vida?', 'Qual experiência quer viver?', 'Que hábito deseja desenvolver?', 'O que gostaria de dizer ao seu eu do futuro?', 'Pelo que espera estar agradecido daqui a um ano?'];
const cartaHtml = (c) => `<div class="carta-folha"><p><i>Carta de ${esc(c.nome)}, selada em ${new Date(c.selada_em + 'Z').toLocaleDateString('pt-BR')}</i></p>${esc(c.carta)}${Object.entries(c.respostas || {}).filter(([, v]) => v).map(([k, v]) => `\n\n<b>${esc(k)}</b>\n${esc(v)}`).join('')}</div>`;
let mostrandoCodigo = false;
async function carregarCapsula(forcar) {
  if (mostrandoCodigo && forcar !== true) return;
  mostrandoCodigo = false;
  const c = await api('/api/capsula'); const a = $('#capsula-area');
  if (c.selada) {
    a.innerHTML = `<div class="vidro centro" style="margin:0 auto"><div class="cofre" aria-hidden="true"><svg viewBox="0 0 120 120" class="selo-svg"><circle cx="60" cy="60" r="56" fill="none" stroke="currentColor" stroke-width=".8"/><circle cx="60" cy="60" r="46" fill="none" stroke="currentColor" stroke-width=".5" stroke-dasharray="2 4"/><text x="60" y="56" text-anchor="middle" font-size="13" letter-spacing="3" fill="currentColor">ABRE EM</text><text x="60" y="78" text-anchor="middle" font-size="22" fill="currentColor" font-style="italic">2028</text></svg></div><p class="lead">Sua cápsula está selada.</p>
      <p class="sub">Guardada com segurança desde ${new Date(c.selada_em + 'Z').toLocaleDateString('pt-BR')}. Ninguém, nem o aniversariante, pode lê-la antes de 1º de janeiro de 2028.${c.lembrete ? ' Você receberá um lembrete por e-mail.' : ''}</p>
      <div class="vidro contador interno"><p class="rot">Abre em</p><div class="relogio" id="rel-cap"></div></div>${c.aberta ? '<button class="btn ouro" id="abrir-cap">Abrir minha cápsula</button><div id="carta-aberta"></div>' : ''}</div>`;
    relogio($('#rel-cap'), c.abertura, defasagem, 'Sua cápsula abriu!');
    const b = $('#abrir-cap'); if (b) b.onclick = async () => { try { $('#carta-aberta').innerHTML = cartaHtml(await api('/api/capsula/abrir', { method: 'POST', body: {} })); confete($('#confete'), 4000); } catch (e) { toast(e.message); } };
    return;
  }
  a.innerHTML = `<div class="vidro"><p class="capsula-intro">Imagine quem você será daqui a um ano. O que deseja conquistar? O que quer deixar para trás? O que espera que aconteça na sua vida em 2027?</p>
    <form id="form-capsula" class="form">
      <label>Querido eu de 2028... <textarea name="carta" required maxlength="12000" rows="8" placeholder="Escreva com calma. Só você vai ler, daqui a um ano."></textarea></label>
      <div class="inspira"><p class="rot">Perguntas para inspirar (opcionais)</p>${PERGUNTAS_CAP.map((p, i) => `<details><summary>${p}</summary><textarea name="p${i}" maxlength="1500" rows="2" aria-label="${p}"></textarea></details>`).join('')}</div>
      <label class="check"><input type="checkbox" name="lembrete"> Quero receber um lembrete por e-mail em 1º de janeiro de 2028</label>
      <div id="cap-email" hidden class="form"><label>E-mail para o lembrete <input type="email" name="email" maxlength="254" value="${esc(E.convidado.email || '')}"></label>
      <label class="check"><input type="checkbox" name="consentimento"> Autorizo guardar este e-mail até 2028 apenas para enviar este lembrete.</label></div>
      <p class="aviso-privado"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/></svg>A carta é cifrada no servidor e só pode ser lida a partir de 01/01/2028, por você. O painel do aniversariante não tem acesso.</p>
      <button class="btn ouro grande">Selar minha cápsula</button><p class="msg-form" role="status"></p>
    </form></div>`;
  const f = $('#form-capsula'); f.lembrete.onchange = () => { $('#cap-email').hidden = !f.lembrete.checked; };
  f.carta.value = localStorage.getItem('rascunho-capsula') || ''; f.carta.oninput = () => localStorage.setItem('rascunho-capsula', f.carta.value);
  f.onsubmit = (e) => { e.preventDefault(); if (!confirm('Depois de selada, a carta não pode ser editada nem lida até 2028. Selar agora?')) return;
    enviar(f, async () => {
      const r = await api('/api/capsula', { method: 'POST', body: { carta: f.carta.value, respostas: Object.fromEntries(PERGUNTAS_CAP.map((p, i) => [p, f['p' + i].value])), lembrete: f.lembrete.checked, email: f.email.value, consentimento: f.consentimento.checked } });
      localStorage.removeItem('rascunho-capsula');
      a.innerHTML = `<div class="vidro centro selando" style="margin:0 auto"><div class="cofre" aria-hidden="true"><svg viewBox="0 0 120 120" class="selo-svg"><circle cx="60" cy="60" r="56" fill="none" stroke="currentColor" stroke-width=".8"/><circle cx="60" cy="60" r="46" fill="none" stroke="currentColor" stroke-width=".5" stroke-dasharray="2 4"/><text x="60" y="56" text-anchor="middle" font-size="13" letter-spacing="3" fill="currentColor">ABRE EM</text><text x="60" y="78" text-anchor="middle" font-size="22" fill="currentColor" font-style="italic">2028</text></svg></div><p class="lead">Selando sua cápsula...</p></div>`;
      mostrandoCodigo = true; setTimeout(() => { a.innerHTML = `<div class="vidro centro" style="margin:0 auto"><div class="cofre" aria-hidden="true"><svg viewBox="0 0 120 120" class="selo-svg"><circle cx="60" cy="60" r="56" fill="none" stroke="currentColor" stroke-width=".8"/><circle cx="60" cy="60" r="46" fill="none" stroke="currentColor" stroke-width=".5" stroke-dasharray="2 4"/><text x="60" y="56" text-anchor="middle" font-size="13" letter-spacing="3" fill="currentColor">ABRE EM</text><text x="60" y="78" text-anchor="middle" font-size="22" fill="currentColor" font-style="italic">2028</text></svg></div><h3 class="dourado">Cápsula selada!</h3><p>Sua carta foi armazenada com segurança e abre em <b>1º de janeiro de 2028</b>.</p><p class="sub">Guarde este código de recuperação. Com ele você abre a carta mesmo se perder este aparelho:</p><p class="codigo">${esc(r.codigo)}</p><button class="btn" id="ok-cap">Já guardei</button></div>`;
        confete($('#confete'), 3000); ceuFx.explodir(); $('#ok-cap').onclick = () => carregarCapsula(true); }, calmo ? 0 : 2500);
    }); };
}

// ───── fotos
async function carregarFotos() {
  const liberado = E.fase !== 'antes' || Date.now() + defasagem >= instante(E.inicio.slice(0, 10) + 'T00:00');
  $('#fotos-envio').innerHTML = liberado ? `<form id="form-foto" class="vidro form linha"><label>Fotos <input type="file" name="foto" accept="image/*" multiple required></label><label>Legenda <input name="legenda" maxlength="200"></label><span></span><button class="btn ouro">Enviar</button><p class="msg-form" role="status"></p></form>`
    : `<div class="vidro"><p class="lead">O álbum abre no dia da festa.</p><p class="sub">Em ${fmtData(E.inicio, { day: 'numeric', month: 'long' })}, todo mundo poderá enviar as fotos direto do celular.</p></div>`;
  const f = $('#form-foto');
  if (f) f.onsubmit = (e) => { e.preventDefault(); enviar(f, async () => { const arqs = [...f.foto.files].slice(0, 10); let i = 0;
    for (const a of arqs) { msgForm(f, `Enviando ${++i} de ${arqs.length}...`); await api('/api/fotos', { method: 'POST', body: { foto: await reduzir(a), legenda: f.legenda.value } }); }
    f.reset(); msgForm(f, 'Fotos no álbum!'); carregarFotos(); }); };
  const l = await api('/api/fotos');
  $('#lista-fotos').innerHTML = l.length ? l.map((p) => `<figure><img src="${p.url}" alt="${esc(p.legenda || 'Foto de ' + p.autor)}" loading="lazy"><figcaption><span>${esc(p.legenda || p.autor)}</span>
    <span><button data-c="${p.id}" aria-pressed="${p.curti}" aria-label="Curtir">${p.curti ? '♥' : '♡'} ${p.curtidas}</button>${p.meu ? `<button data-x="${p.id}" aria-label="Excluir">✕</button>` : ''}</span></figcaption></figure>`).join('') : '<p class="vazio">Nenhuma foto ainda.</p>';
  $$('#lista-fotos [data-c]').forEach((b) => b.onclick = async () => { await api(`/api/fotos/${b.dataset.c}/curtir`, { method: 'POST' }); carregarFotos(); });
  $$('#lista-fotos [data-x]').forEach((b) => b.onclick = async () => { if (confirm('Excluir esta foto?')) { await api('/api/fotos/' + b.dataset.x, { method: 'DELETE' }); carregarFotos(); } });
}

// ───── diversão
const BINGO = ['Alguém chora na virada', 'Alguém derruba bebida', 'Pedido de casamento', 'Foto em grupo dá errado', 'Alguém dorme antes da meia-noite', 'Brinde com discurso longo', 'Alguém pula 7 ondas sem mar', 'Alguém come uva demais', 'Música sertaneja toca', 'Alguém dança sozinho', 'Fogos atrasados', 'Alguém liga para a mãe', 'Selfie com o aniversariante', 'Alguém chega atrasado', 'Alguém de branco suja a roupa', 'Abraço coletivo', 'Alguém perde o celular', 'Contagem regressiva errada', 'Bolo antes da meia-noite', 'Alguém promete academia em 2027'];
const PREVISOES = ['Em 2027 você vai rir tanto que vai faltar ar, pelo menos três vezes.', 'Uma viagem inesperada está no seu caminho.', '2027 traz uma amizade nova que vai durar anos.', 'Você vai aprender algo que nunca imaginou aprender.', 'Prepare-se: uma notícia boa chega antes do Carnaval.', 'Seu talento escondido vai aparecer em público.', 'Você finalmente vai tirar aquele plano da gaveta.', 'Uma mesa farta e boas companhias marcam o seu ano.', 'Você vai dançar mais do que em 2026 inteiro.', 'Coragem é a palavra do seu ano.'];
const POSITIVAS = ['Que 2027 seja leve onde 2026 pesou.', 'Você merece tudo de bonito que está por vir.', 'Novo ano, nova coragem.', 'Que não faltem motivos para brindar.', 'O melhor ainda está por vir, e você vai estar lá.', 'Que cada dia de 2027 tenha um pouquinho de festa.', 'Que os seus planos encontrem portas abertas.'];
const ENQ = { 'primeiro-a-dancar': { t: 'Quem será o primeiro a dançar?', o: null }, 'musica-da-virada': { t: 'Qual será a música da virada?', o: null } };
async function carregarDiversao() {
  const r = E.recursos, el = $('#diversao-area'); const blocos = [];
  if (r.enquetes) blocos.push('<div class="vidro" id="enquetes"></div>');
  if (r.bingo) blocos.push(`<div class="vidro"><h3>Bingo da festa</h3><p class="sub">Marque o que acontecer. Fez uma linha? Grite BINGO!</p><div class="bingo" id="bingo"></div><button class="btn mini mt" id="nova-cartela">Nova cartela</button></div>`);
  if (r.previsoes) blocos.push(`<div class="vidro"><h3>Sua previsão para 2027</h3><p class="previsao" id="previsao">Toque para revelar o que 2027 guarda para você.</p><button class="btn" id="prever">Revelar</button></div>`);
  if (r.gerador) blocos.push(`<div class="vidro"><h3>Mensagem para o novo ano</h3><p class="previsao" id="positiva"></p><div class="botoes"><button class="btn" id="gerar">Gerar</button><button class="btn" id="compartilhar">Compartilhar</button></div></div>`);
  if (r.brinde) blocos.push(`<div class="vidro centro" style="margin:0"><h3>Brinde virtual</h3><p class="sub"><b id="n-brindes">0</b> brindes já foram feitos. Eles aparecem na TV da festa!</p><button class="btn ouro grande" id="brindar">Tim-tim!</button></div>`);
  if (r.cartao) blocos.push(`<div class="vidro"><h3>Seu cartão de participação</h3><p class="sub">Um cartão com o seu nome para guardar ou postar.</p><button class="btn" id="gerar-cartao">Criar meu cartão</button><canvas class="cartao-pessoal" id="cartao-pessoal" width="1080" height="1350" hidden></canvas></div>`);
  if (el.dataset.feito) { atualizarEnquetes(); return; } el.dataset.feito = 1; el.innerHTML = blocos.join('');
  if (r.bingo) bingo();
  if (r.previsoes) $('#prever').onclick = () => { const k = 'previsao-' + E.convidado.id; let p = localStorage.getItem(k); if (!p) { p = PREVISOES[(Math.random() * PREVISOES.length) | 0]; localStorage.setItem(k, p); } $('#previsao').textContent = p; ceuFx.explodir(); };
  if (r.gerador) { const g = () => { $('#positiva').textContent = POSITIVAS[(Math.random() * POSITIVAS.length) | 0]; }; g(); $('#gerar').onclick = g;
    $('#compartilhar').onclick = async () => { const t = $('#positiva').textContent; try { if (navigator.share) await navigator.share({ text: t }); else { await navigator.clipboard.writeText(t); toast('Copiado!'); } } catch {} }; }
  if (r.brinde) $('#brindar').onclick = async () => { try { await api('/api/brinde', { method: 'POST' }); confete($('#confete'), 1200); toast('Tim-tim!'); atualizarEnquetes(); } catch (e) { toast(e.message); } };
  if (r.cartao) $('#gerar-cartao').onclick = cartaoPessoal;
  atualizarEnquetes();
}
function bingo() {
  const k = 'bingo-' + E.convidado.id; let c = JSON.parse(localStorage.getItem(k) || 'null');
  const nova = () => { c = { casas: [...BINGO].sort(() => Math.random() - .5).slice(0, 16), marcadas: [] }; localStorage.setItem(k, JSON.stringify(c)); pinta(); };
  const pinta = () => { $('#bingo').innerHTML = c.casas.map((t, i) => `<button aria-pressed="${c.marcadas.includes(i)}" data-i="${i}">${t}</button>`).join('');
    $$('#bingo button').forEach((b) => b.onclick = () => { const i = +b.dataset.i; c.marcadas = c.marcadas.includes(i) ? c.marcadas.filter((x) => x !== i) : [...c.marcadas, i]; localStorage.setItem(k, JSON.stringify(c)); pinta();
      const m = new Set(c.marcadas); const linhas = [0, 1, 2, 3].flatMap((x) => [[0, 1, 2, 3].map((y) => x * 4 + y), [0, 1, 2, 3].map((y) => y * 4 + x)]).concat([[0, 5, 10, 15], [3, 6, 9, 12]]);
      if (m.has(i) && linhas.some((l) => l.includes(i) && l.every((q) => m.has(q)))) { confete($('#confete')); toast('BINGO!'); } }); };
  $('#nova-cartela').onclick = () => confirm('Trocar de cartela?') && nova(); c ? pinta() : nova();
}
async function atualizarEnquetes() {
  if (!E.recursos.enquetes && !E.recursos.brinde) return;
  const d = await api('/api/enquetes').catch(() => null); if (!d) return;
  if ($('#n-brindes')) $('#n-brindes').textContent = d.brindes;
  const el = $('#enquetes'); if (!el) return;
  const confirmados = await api('/api/confirmados').catch(() => []); const musicas = await api('/api/musicas').catch(() => []);
  ENQ['primeiro-a-dancar'].o = [...new Set(confirmados.map((c) => c.nome))].slice(0, 30); ENQ['musica-da-virada'].o = musicas.slice(0, 10).map((m) => `${m.titulo} (${m.artista})`);
  el.innerHTML = Object.entries(ENQ).map(([k, e]) => { const tot = d.votos.filter((v) => v.enquete === k).reduce((s, v) => s + v.n, 0) || 1;
    return `<div class="enquete mt"><h3>${e.t}</h3>${e.o.length ? e.o.map((o) => { const n = d.votos.find((v) => v.enquete === k && v.opcao === o)?.n || 0;
      return `<button class="btn" data-q="${k}" data-o="${esc(o)}" aria-pressed="${d.meus[k] === o}"><i style="width:${(n / tot) * 100}%"></i><span>${esc(o)}</span><span>${n}</span></button>`; }).join('') : '<p class="sub">As opções aparecem quando houver confirmados e músicas sugeridas.</p>'}</div>`; }).join('');
  $$('#enquetes [data-q]').forEach((b) => b.onclick = async () => { await api('/api/enquetes', { method: 'POST', body: { enquete: b.dataset.q, opcao: b.dataset.o } }); atualizarEnquetes(); });
}
function cartaoPessoal() {
  const c = $('#cartao-pessoal'), x = c.getContext('2d'); c.hidden = false;
  const g = x.createLinearGradient(0, 0, 1080, 1350); g.addColorStop(0, '#1b1630'); g.addColorStop(1, '#050508'); x.fillStyle = g; x.fillRect(0, 0, 1080, 1350);
  for (let i = 0; i < 220; i++) { x.globalAlpha = Math.random() * .8; x.fillStyle = '#fff6dc'; x.beginPath(); x.arc(Math.random() * 1080, Math.random() * 1350, Math.random() * 2.2, 0, 6.28); x.fill(); }
  x.globalAlpha = 1; x.strokeStyle = '#d9b56b'; x.lineWidth = 3; x.strokeRect(50, 50, 980, 1250);
  x.textAlign = 'center'; x.fillStyle = '#d9b56b'; x.font = '600 34px system-ui, sans-serif'; x.fillText('EU ESTAVA LÁ', 540, 250);
  x.fillStyle = '#fbf8f1'; x.font = 'italic 110px Georgia, serif'; x.fillText(E.convidado.nome.split(' ')[0], 540, 520);
  x.font = 'italic 54px Georgia, serif'; x.fillStyle = '#f3e6c9'; x.fillText('na virada para', 540, 650);
  x.fillStyle = '#f4dc9f'; x.font = '200px Georgia, serif'; x.fillText('2027', 540, 880);
  x.font = '40px system-ui, sans-serif'; x.fillStyle = '#a8a294'; x.fillText(`Aniversário de ${E.aniversariante}`, 540, 1050); x.fillText('31.12.2026 → 01.01.2027', 540, 1110);
  c.toBlob(async (b) => { const arq = new File([b], 'meu-cartao-2027.png', { type: 'image/png' });
    if (navigator.canShare?.({ files: [arq] })) { try { await navigator.share({ files: [arq], title: 'Eu estava lá' }); return; } catch {} }
    const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = arq.name; a.click(); });
}

// ───── easter eggs
function ovos() {
  let n = 0; $('#ovo').onclick = () => { if (++n === 3) { n = 0; toast('Você achou um segredo! 1 de 3'); confete($('#confete')); } };
  let toques = 0; $('#foto-inicial').parentElement.onclick = () => { if (++toques === 5) { toques = 0; toast('Parabéns em dobro para quem é curioso! 2 de 3'); ceuFx.explodir(); } };
  const seq = []; addEventListener('keydown', (e) => { seq.push(e.key); seq.splice(0, seq.length - 4); if (seq.join('').toLowerCase() === '2027') { toast('Pulou para 2027! 3 de 3'); ceuFx.ligarFogos(true); setTimeout(() => ceuFx.ligarFogos(false), 6000); } });
}

// ───── navegação
function observar() {
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('visto'); const id = e.target.id; $$('.abas a').forEach((a) => a.classList.toggle('ativa', a.getAttribute('href') === '#' + id)); } }), { threshold: .2 });
  $$('.secao').forEach((s) => { if (s.id !== 'inicio') s.classList.add('revelar'); io.observe(s); });
}

iniciar().catch((e) => { document.body.insertAdjacentHTML('beforeend', `<p class="vidro centro" style="position:relative;z-index:85">Não foi possível carregar o convite. ${esc(e.message)} <button class="btn" id="recarregar">Tentar de novo</button></p>`); $('#recarregar').onclick = () => location.reload(); });
