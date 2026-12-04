CREATE TABLE IF NOT EXISTS config (chave TEXT PRIMARY KEY, valor TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS convidados (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  token_hash TEXT UNIQUE NOT NULL,
  nome TEXT NOT NULL,
  email TEXT,
  papel TEXT NOT NULL DEFAULT 'convidado',      -- convidado | tv
  acompanhante_permitido INTEGER NOT NULL DEFAULT 0,
  status TEXT,                                  -- sim | talvez | nao | NULL
  acompanhante TEXT,
  restricoes TEXT,
  observacoes TEXT,
  mural_ok INTEGER NOT NULL DEFAULT 0,
  criado_em TEXT NOT NULL DEFAULT (datetime('now')),
  respondido_em TEXT
);
CREATE TABLE IF NOT EXISTS pratos (
  id INTEGER PRIMARY KEY AUTOINCREMENT, convidado_id INTEGER NOT NULL, categoria TEXT NOT NULL,
  nome TEXT NOT NULL, quem TEXT NOT NULL, quantidade TEXT, alergenicos TEXT, descricao TEXT, foto TEXT,
  criado_em TEXT NOT NULL DEFAULT (datetime('now')), atualizado_em TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS perguntas (
  id INTEGER PRIMARY KEY AUTOINCREMENT, ordem INTEGER NOT NULL DEFAULT 0, tipo TEXT NOT NULL, -- multipla | vf
  texto TEXT NOT NULL, opcoes TEXT NOT NULL, correta INTEGER NOT NULL, demo INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS tentativas (
  convidado_id INTEGER PRIMARY KEY, inicio_ms INTEGER NOT NULL, fim_ms INTEGER, respostas TEXT, pontos INTEGER);
CREATE TABLE IF NOT EXISTS musicas (
  id INTEGER PRIMARY KEY AUTOINCREMENT, convidado_id INTEGER NOT NULL, titulo TEXT NOT NULL, artista TEXT NOT NULL,
  link TEXT, aprovada INTEGER NOT NULL DEFAULT 0, oculta INTEGER NOT NULL DEFAULT 0, criado_em TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS votos_musica (musica_id INTEGER NOT NULL, convidado_id INTEGER NOT NULL, PRIMARY KEY (musica_id, convidado_id));
CREATE TABLE IF NOT EXISTS mensagens (
  id INTEGER PRIMARY KEY AUTOINCREMENT, convidado_id INTEGER NOT NULL, autor TEXT NOT NULL, tipo TEXT NOT NULL,
  texto TEXT NOT NULL, foto TEXT, cor TEXT, publica INTEGER NOT NULL DEFAULT 1, oculta INTEGER NOT NULL DEFAULT 0,
  criado_em TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS reacoes (mensagem_id INTEGER NOT NULL, convidado_id INTEGER NOT NULL, emoji TEXT NOT NULL, PRIMARY KEY (mensagem_id, convidado_id, emoji));
CREATE TABLE IF NOT EXISTS capsulas (
  id INTEGER PRIMARY KEY AUTOINCREMENT, convidado_id INTEGER UNIQUE NOT NULL, cifra TEXT NOT NULL, iv TEXT NOT NULL,
  recuperacao_hash TEXT NOT NULL, email TEXT, lembrete INTEGER NOT NULL DEFAULT 0, lembrete_enviado INTEGER NOT NULL DEFAULT 0,
  selada_em TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS fotos (
  id INTEGER PRIMARY KEY AUTOINCREMENT, convidado_id INTEGER NOT NULL, chave TEXT NOT NULL, legenda TEXT,
  oculta INTEGER NOT NULL DEFAULT 0, criado_em TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS curtidas_foto (foto_id INTEGER NOT NULL, convidado_id INTEGER NOT NULL, PRIMARY KEY (foto_id, convidado_id));
CREATE TABLE IF NOT EXISTS enquetes_votos (enquete TEXT NOT NULL, convidado_id INTEGER NOT NULL, opcao TEXT NOT NULL, PRIMARY KEY (enquete, convidado_id));
CREATE TABLE IF NOT EXISTS brindes (id INTEGER PRIMARY KEY AUTOINCREMENT, autor TEXT NOT NULL, criado_em TEXT NOT NULL DEFAULT (datetime('now')));
-- Quem o aniversariante tirou da classificação do quiz (continua jogando, só não aparece no ranking).
CREATE TABLE IF NOT EXISTS fora_ranking (convidado_id INTEGER PRIMARY KEY);
-- Controle do aniversariante: quando o convite individual foi enviado a cada pessoa (só o painel enxerga).
CREATE TABLE IF NOT EXISTS envios (convidado_id INTEGER PRIMARY KEY, enviado_em TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS limites (chave TEXT PRIMARY KEY, n INTEGER NOT NULL, janela INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS mudancas (id INTEGER PRIMARY KEY CHECK (id = 1), versao INTEGER NOT NULL);
INSERT OR IGNORE INTO mudancas (id, versao) VALUES (1, 1);
CREATE INDEX IF NOT EXISTS idx_msg ON mensagens (publica, oculta, id);
CREATE INDEX IF NOT EXISTS idx_fotos ON fotos (oculta, id);
