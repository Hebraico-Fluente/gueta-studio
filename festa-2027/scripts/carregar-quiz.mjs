// Gera o SQL que troca as perguntas de demonstração pelas reais.
// As perguntas e o gabarito vêm do segredo FESTA_QUIZ (JSON), nunca do repositório, que é público.
// Formato: [{ "t": "Pergunta?", "o": ["alternativa 1", "alternativa 2", "alternativa 3"], "c": 0 }, ...]  (c = posição da certa, começando em 0)
// Só mexe se não houver pergunta cadastrada à mão: o que você editar no painel não é sobrescrito.
const bruto = process.env.QUIZ || '';
if (!bruto.trim()) { console.error('FESTA_QUIZ vazio'); process.exit(2); }
let lista; try { lista = JSON.parse(bruto); } catch { console.error('FESTA_QUIZ não é um JSON válido'); process.exit(2); }
if (!Array.isArray(lista) || !lista.length) { console.error('FESTA_QUIZ precisa ser uma lista de perguntas'); process.exit(2); }
const q = (v) => "'" + String(v).replace(/'/g, "''") + "'";
// Marcador temporário na tabela config: vale só durante este arquivo e só se não houver pergunta cadastrada à mão.
const PENDENTE = "(SELECT valor FROM config WHERE chave = 'quiz_pendente') = '1'";
const linhas = [
  "DELETE FROM config WHERE chave = 'quiz_pendente';",
  "INSERT INTO config (chave, valor) SELECT 'quiz_pendente', '1' WHERE NOT EXISTS (SELECT 1 FROM perguntas WHERE demo = 0);",
  `DELETE FROM perguntas WHERE demo = 1 AND ${PENDENTE};`,
];
lista.forEach((p, i) => {
  const o = Array.isArray(p.o) ? p.o.map((x) => String(x).trim()).filter(Boolean) : [];
  if (!p.t || o.length < 2 || o.length > 6 || !Number.isInteger(p.c) || p.c < 0 || p.c >= o.length) { console.error(`Pergunta ${i + 1} inválida`); process.exit(2); }
  linhas.push(`INSERT INTO perguntas (ordem, tipo, texto, opcoes, correta, demo) SELECT ${i + 1}, 'multipla', ${q(String(p.t).trim())}, ${q(JSON.stringify(o))}, ${p.c}, 0 WHERE ${PENDENTE};`);
});
linhas.push("DELETE FROM config WHERE chave = 'quiz_pendente';");
console.log(linhas.join('\n'));
