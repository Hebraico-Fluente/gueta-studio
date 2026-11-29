// Céu estrelado, fogos, confete e relógios. Leve: para quando a aba some e respeita "reduzir movimento".
export const calmo = matchMedia('(prefers-reduced-motion: reduce)').matches;
const claro = () => false;
const fraco = (navigator.hardwareConcurrency || 4) <= 4 || (navigator.deviceMemory || 4) <= 2;

export function ceu(canvas, { fogos = false } = {}) {
  const ctx = canvas.getContext('2d');
  const TAU = Math.PI * 2;
  const CORES = ['#f7e2a3', '#e6c36a', '#fff9ec', '#ff8fa3', '#6fe0d0', '#9b8cff', '#ffb36b'];
  const cor = () => CORES[(Math.random() * CORES.length) | 0];
  let w, h, dpr, estrelas = [], foguetes = [], faiscas = [], proximo = 0, rodando = true;
  const redim = () => {
    dpr = Math.min(devicePixelRatio || 1, fraco ? 1 : 2); w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = w * dpr; canvas.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.round((w * h) / (fraco ? 9000 : 5500));
    estrelas = Array.from({ length: Math.min(n, 240) }, () => ({ x: Math.random() * w, y: Math.random() * h * .8, r: Math.random() * 1.2 + .25, f: Math.random() * TAU, v: Math.random() * .02 + .006 }));
  };
  addEventListener('resize', redim); redim();
  // Explosão: peônia (esfera cheia) ou anel; cada faísca deixa um rastro.
  const explodir = (x = w / 2, y = h / 3, c = cor()) => {
    const n = fraco ? 44 : 96, anel = Math.random() < .35, dupla = Math.random() < .3 ? cor() : null;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU, v = anel ? 3.1 : Math.random() * 3.6 + .8;
      faiscas.push({ x, y, px: x, py: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vida: 1, cor: dupla && i % 2 ? dupla : c });
    }
  };
  const lancar = (x = w * (.1 + Math.random() * .8)) => foguetes.push({ x, px: x, y: h * (.8 + Math.random() * .08), py: h, vy: -(h * .011 + Math.random() * 1.6), vx: (Math.random() - .5) * .5, alvo: h * (.14 + Math.random() * .32), cor: cor() });
  const passo = (t) => {
    if (!rodando) return;
    ctx.clearRect(0, 0, w, h);
    for (const s of estrelas) { s.f += s.v; ctx.globalAlpha = .35 + Math.sin(s.f) * .35; ctx.fillStyle = '#fff6dc'; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, TAU); ctx.fill(); }
    // Na festa: fogos sem parar. No resto do site: um de vez em quando, só enquanto o início está à vista.
    const intervalo = fogos ? (fraco ? 1800 : 900) : (fraco ? 6500 : 4200);
    if (t - proximo > intervalo && (fogos || scrollY < innerHeight * .8)) { proximo = t; lancar(); if (fogos && !fraco && Math.random() < .4) lancar(); }
    ctx.lineCap = 'round';
    for (let i = foguetes.length - 1; i >= 0; i--) {
      const f = foguetes[i]; f.px = f.x; f.py = f.y; f.x += f.vx; f.y += f.vy; f.vy *= .991;
      ctx.globalAlpha = .9; ctx.strokeStyle = '#f7e2a3'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(f.px, f.py); ctx.lineTo(f.x, f.y + 9); ctx.stroke();
      if (f.y <= f.alvo || f.vy > -1.2) { explodir(f.x, f.y, f.cor); foguetes.splice(i, 1); }
    }
    for (let i = faiscas.length - 1; i >= 0; i--) {
      const p = faiscas[i]; p.px = p.x; p.py = p.y; p.x += p.vx; p.y += p.vy; p.vy += .045; p.vx *= .984; p.vy *= .984; p.vida -= .0105;
      if (p.vida <= 0) { faiscas.splice(i, 1); continue; }
      ctx.globalAlpha = Math.min(1, p.vida * 1.3); ctx.strokeStyle = p.cor; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(p.px, p.py); ctx.lineTo(p.x, p.y); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    if (!calmo) requestAnimationFrame(passo);
  };
  document.addEventListener('visibilitychange', () => { rodando = !document.hidden; if (rodando && !calmo) requestAnimationFrame(passo); });
  requestAnimationFrame(passo);
  return { explodir: (x, y) => { explodir(x, y); if (calmo) requestAnimationFrame(passo); }, lancar: () => lancar(), ligarFogos: (v) => { fogos = v; } };
}

export function confete(canvas, duracao = 2600) {
  if (calmo) return;
  const ctx = canvas.getContext('2d'); const w = (canvas.width = innerWidth), h = (canvas.height = innerHeight);
  const p = Array.from({ length: fraco ? 90 : 180 }, () => ({ x: Math.random() * w, y: -20 - Math.random() * h * .5, vx: Math.random() * 2 - 1, vy: Math.random() * 3 + 2, r: Math.random() * 6.28, c: (claro() ? ['#d9b56b', '#c9a052', '#e8a5a0', '#8f7bd1', '#f0d58a'] : ['#f4dc9f', '#d9b56b', '#fff', '#f6d8d0'])[(Math.random() * 4) | 0] }));
  const fim = performance.now() + duracao;
  const passo = (t) => {
    ctx.clearRect(0, 0, w, h);
    for (const q of p) { q.x += q.vx; q.y += q.vy; q.r += .1; ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.r); ctx.fillStyle = q.c; ctx.fillRect(-4, -2, 8, 4); ctx.restore(); }
    if (t < fim) requestAnimationFrame(passo); else ctx.clearRect(0, 0, w, h);
  };
  requestAnimationFrame(passo);
}

// Relógio regressivo. `alvo` em ms; `defasagem` corrige o relógio do aparelho pela hora do servidor.
export function relogio(el, alvo, defasagem = 0, fim = 'Chegou a hora!') {
  const pinta = () => {
    const d = alvo - (Date.now() + defasagem);
    if (d <= 0) { el.innerHTML = `<p class="feito">${fim}</p>`; return false; }
    const u = [[Math.floor(d / 864e5), 'dias'], [Math.floor(d / 36e5) % 24, 'horas'], [Math.floor(d / 6e4) % 60, 'min'], [Math.floor(d / 1e3) % 60, 'seg']];
    el.innerHTML = u.map(([n, r]) => `<div><b>${String(n).padStart(2, '0')}</b><span>${r}</span></div>`).join('');
    el.setAttribute('aria-label', `${u[0][0]} dias, ${u[1][0]} horas e ${u[2][0]} minutos`);
    return true;
  };
  pinta(); const id = setInterval(() => { if (!pinta()) clearInterval(id); }, 1000); return () => clearInterval(id);
}

export const instante = (local) => Date.parse(local + ':00-03:00');
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export async function api(caminho, opcoes = {}) {
  const r = await fetch(caminho, { credentials: 'same-origin', headers: opcoes.body ? { 'Content-Type': 'application/json' } : {}, ...opcoes, body: opcoes.body ? JSON.stringify(opcoes.body) : undefined });
  const dados = r.headers.get('Content-Type')?.includes('json') ? await r.json() : null;
  if (!r.ok) throw Object.assign(new Error(dados?.erro || 'Não foi possível concluir. Verifique a conexão.'), { status: r.status });
  return dados;
}
// Reduz a foto no aparelho antes de enviar (economiza dados e armazenamento).
export async function reduzir(arquivo, max = 1600) {
  if (!arquivo) return null;
  if (!arquivo.type.startsWith('image/')) throw new Error('Escolha um arquivo de imagem.');
  const img = await createImageBitmap(arquivo).catch(() => null);
  if (!img) throw new Error('Não consegui ler esta imagem. Tente uma foto JPG ou PNG.');
  const k = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', .82);
}
