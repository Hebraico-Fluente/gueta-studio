import { ceu, confete, relogio, esc, api } from '/efeitos.js';
const $ = (s) => document.querySelector(s);
const fx = ceu($('#ceu'));
const VIRADA = Date.parse('2027-01-01T00:00:00-03:00');
let dados, defasagem = 0, fila = [], i = 0, viradaFeita = false;

async function entrar() {
  const t = new URLSearchParams(location.search).get('c');
  if (t) { await api('/api/entrar', { method: 'POST', body: { token: t } }).catch(() => {}); history.replaceState(null, '', location.pathname); }
}
async function carregar() {
  dados = await api('/api/tv'); defasagem = dados.agora - Date.now();
  fila = [...dados.fotos.map((f) => ({ f })), ...dados.mensagens.map((m) => ({ m }))].sort(() => Math.random() - .5);
  $('#tv-brindes').innerHTML = `<h3>🥂 Brindes</h3>${dados.brindes.length ? `<ul class="nomes">${dados.brindes.map((b) => `<li>${esc(b.autor)}</li>`).join('')}</ul>` : '<p>Faça um brinde pelo site!</p>'}`;
  if (dados.ranking) { $('#tv-ranking').hidden = false; $('#tv-ranking').innerHTML = `<h3>🧠 Ranking do quiz</h3><ol class="ranking">${dados.ranking.map((p) => `<li><span>${esc(p.nome)}</span><span>${p.pontos} pts</span></li>`).join('')}</ol>`; }
  else $('#tv-ranking').hidden = true;
}
function girar() {
  const el = $('#tv-rotativo'); if (!fila.length) { el.innerHTML = `<p>Mande sua mensagem e suas fotos pelo site!<small>${esc(dados.aniversariante)} agradece ✦</small></p>`; return; }
  el.classList.add('sai');
  setTimeout(() => { const x = fila[i++ % fila.length];
    el.innerHTML = x.f ? `<div><img src="${x.f.url}" alt="">${x.f.legenda ? `<small>${esc(x.f.legenda)}</small>` : ''}</div>` : `<p>“${esc(x.m.texto.slice(0, 280))}”<small>${esc(x.m.autor)}</small></p>`;
    el.classList.remove('sai'); }, 600);
}
function viradaAgora() {
  if (viradaFeita) return; viradaFeita = true; $('#virada').hidden = false; fx.ligarFogos(true); confete($('#confete'), 9000);
  setTimeout(() => { $('#virada').hidden = true; }, 120000);
}
(async () => {
  await entrar();
  try { await carregar(); } catch { $('#tv-erro').hidden = false; return; }
  $('#tv').hidden = false;
  const url = dados.url_site; const qr = qrcode(0, 'M'); qr.addData(url); qr.make(); $('#qr').innerHTML = qr.createImgTag(6, 0);
  $('#qr img').alt = 'QR Code para ' + url;
  relogio($('#tv-relogio'), VIRADA, defasagem, 'Feliz 2027! 🎆');
  if (VIRADA - (Date.now() + defasagem) < 0 && Date.now() + defasagem - VIRADA < 120000) viradaAgora();
  else { const d = VIRADA - (Date.now() + defasagem); if (d > 0 && d < 2 ** 31) setTimeout(viradaAgora, d); }
  if (VIRADA - (Date.now() + defasagem) < 0) $('#tv-sobre').textContent = 'Bem-vindo, 2027!';
  girar(); setInterval(girar, 9000); setInterval(() => carregar().catch(() => {}), 20000);
  // nos últimos 10 minutos, fogos discretos de aquecimento
  setInterval(() => { const d = VIRADA - (Date.now() + defasagem); fx.ligarFogos(d < 600000 && d > -120000); }, 5000);
  $('#tela-cheia').onclick = () => document.documentElement.requestFullscreen?.();
})();
