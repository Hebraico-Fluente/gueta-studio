// Céu estrelado, fogos, confete e relógios. Leve: para quando a aba some e respeita "reduzir movimento".
export const calmo = matchMedia('(prefers-reduced-motion: reduce)').matches;
const claro = () => !document.body.classList.contains('tv');
const fraco = (navigator.hardwareConcurrency || 4) <= 4 || (navigator.deviceMemory || 4) <= 2;

export function ceu(canvas, { fogos = false } = {}) {
  const ctx = canvas.getContext('2d');
  let w, h, dpr, estrelas = [], faiscas = [], ultimo = 0, rodando = true;
  const redim = () => {
    dpr = Math.min(devicePixelRatio || 1, fraco ? 1 : 2); w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = w * dpr; canvas.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.round((w * h) / (fraco ? 9000 : 5000));
    estrelas = Array.from({ length: Math.min(n, 260) }, () => ({ x: Math.random() * w, y: Math.random() * h, r: Math.random() * 1.2 + .2, f: Math.random() * 6.28, v: Math.random() * .02 + .005 }));
  };
  addEventListener('resize', redim); redim();
  const explodir = (x, y, cor) => {
    const n = fraco ? 40 : 80;
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.283, s = Math.random() * 3 + 1.5; faiscas.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, vida: 1, cor }); }
  };
  const CORES_ESCURO = ['#f4dc9f', '#d9b56b', '#ffffff', '#f3e6c9', '#ffd1a8'], CORES_CLARO = ['#c9a052', '#b8892f', '#d98f7a', '#8f7bd1', '#e0b84e'];
  const cores = () => claro() ? CORES_CLARO : CORES_ESCURO;
  const passo = (t) => {
    if (!rodando) return;
    ctx.clearRect(0, 0, w, h);
    for (const s of estrelas) { s.f += s.v; ctx.globalAlpha = (claro() ? .22 : .35) + Math.sin(s.f) * (claro() ? .2 : .35); ctx.fillStyle = claro() ? '#b8892f' : '#fff6dc'; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.283); ctx.fill(); }
    if (fogos && t - ultimo > (fraco ? 2200 : 1200)) { ultimo = t; explodir(w * (.15 + Math.random() * .7), h * (.15 + Math.random() * .35), cores()[(Math.random() * 5) | 0]); }
    for (let i = faiscas.length - 1; i >= 0; i--) {
      const p = faiscas[i]; p.x += p.vx; p.y += p.vy; p.vy += .04; p.vx *= .985; p.vy *= .985; p.vida -= .012;
      if (p.vida <= 0) { faiscas.splice(i, 1); continue; }
      ctx.globalAlpha = p.vida; ctx.fillStyle = p.cor; ctx.fillRect(p.x, p.y, 2, 2);
    }
    ctx.globalAlpha = 1;
    if (!calmo) requestAnimationFrame(passo);
  };
  document.addEventListener('visibilitychange', () => { rodando = !document.hidden; if (rodando && !calmo) requestAnimationFrame(passo); });
  requestAnimationFrame(passo);
  return { explodir: (x = w / 2, y = h / 3) => { explodir(x, y, cores()[0]); if (calmo) requestAnimationFrame(passo); }, ligarFogos: (v) => { fogos = v; } };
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
