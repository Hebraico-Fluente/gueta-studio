# Festa 2027: Aniversário + Réveillon

Convite interativo, central da festa e álbum de memórias. Worker da Cloudflare + D1 (banco) + R2 (fotos e backups) + Cron (lembretes e backup diário). Sem framework no navegador: HTML, CSS e JavaScript puros, para abrir rápido até em celular simples.

## Como funciona
- **Convidado:** entra pelo link individual (`/?c=...`), que vira um cookie HttpOnly e some da barra de endereço. Sem cadastro nem senha. Opcional: um "código da festa" para auto-cadastro (painel → Evento).
- **Administrador:** `/admin.html`, senha no segredo `ADMIN_PASSWORD`, sessão de 12 h assinada com `SESSION_SECRET`.
- **TV / projetor:** painel → Convidados → "Gerar link da TV". Abra o link na TV e toque em "Tela cheia".
- **Fases:** antes / durante / depois mudam sozinhas pelos horários de início e fim (Brasília); o painel pode forçar uma fase.
- **Atualização ao vivo:** cada página pergunta a versão dos dados a cada 10 s e só recarrega o que mudou.

## Segurança e privacidade
- Pontuação do quiz calculada só no servidor; gabarito nunca vai ao navegador antes de "revelar vencedor"; uma tentativa por convidado; desempate pelo tempo.
- Cápsulas cifradas (AES-GCM, chave derivada de `CAPSULE_KEY`). O servidor recusa a leitura antes de 01/01/2028 00:00 (Brasília). O painel e o backup só veem o texto cifrado. Recuperação: o link pessoal (reenviado por e-mail) ou o código de recuperação mostrado ao selar.
- Recusas, restrições, observações e mensagens privadas só aparecem no painel. Mural de confirmados só com consentimento.
- Freio por IP/convidado em todas as escritas; escrita só da própria origem; envio duplicado recusado; imagens conferidas pelos bytes e reduzidas no aparelho antes do envio; fotos servidas só a quem tem convite.
- `noindex` em cabeçalho, meta e `robots.txt`; CSP estrita; nenhum segredo no front-end.

## Endereço
`https://festa.guetastudio.com.br` (domínio próprio do Worker, como os outros sites do estúdio) e o atalho `guetastudio.com.br/festa`. No painel, preencha "Endereço público do site" com `https://festa.guetastudio.com.br` (QR Code e calendário).

## Publicar (uma vez)
```sh
cd festa-2027 && npm install
npx wrangler login
npx wrangler d1 create festa-2027          # copie o database_id para wrangler.jsonc
npx wrangler r2 bucket create festa-2027-fotos
npx wrangler d1 execute festa-2027 --remote --file=schema.sql
npx wrangler d1 execute festa-2027 --remote --file=seed.sql   # perguntas de DEMONSTRAÇÃO
npx wrangler secret put ADMIN_PASSWORD     # senha forte
npx wrangler secret put SESSION_SECRET     # 32+ caracteres aleatórios
npx wrangler secret put CAPSULE_KEY        # 32+ caracteres aleatórios. GUARDE: sem ela as cápsulas não abrem
npx wrangler secret put RESEND_API_KEY     # opcional (lembretes e recuperação de link)
npx wrangler deploy
```
Depois: edite `EMAIL_FROM` no `wrangler.jsonc` com um domínio verificado na Resend; opcionalmente ligue um domínio próprio (Workers → Settings → Domains); no painel preencha nome, foto, datas, endereço, `Endereço público do site`, playlist do Spotify, troque as perguntas de demonstração e gere os links dos convidados.

Gere segredos com `openssl rand -base64 32`. Guarde `CAPSULE_KEY` num gerenciador de senhas: trocá-la torna as cápsulas ilegíveis.

## Testes
```sh
./scripts/banco-local.sh
cp .dev.vars.exemplo .dev.vars   # ou crie com ADMIN_PASSWORD=teste-local-123, SESSION_SECRET, CAPSULE_KEY
npx wrangler dev --port 8790 & node scripts/testar.mjs                    # 55 verificações de API
npx wrangler dev --port 8791 --var AMBIENTE:local --var ABERTURA_TESTE:0 & BASE=http://localhost:8791 node scripts/testar-abertura.mjs
```

## Manutenção até 2028
- Cron diário (03:17 Brasília): backup JSON no R2 (60 dias) e, a partir de 01/01/2028, os lembretes das cápsulas (repete até a Resend aceitar).
- Backup manual e restauração: painel → Exportar e backup. Exportações em CSV de convidados, pratos, mensagens, músicas, quiz e fotos.
- Uma vez por trimestre: abrir o site, baixar um backup e conferir o domínio de e-mail na Resend.

## Spotify
A playlist oficial aparece embutida (basta o link no painel). Adicionar músicas automaticamente exigiria OAuth do dono da playlist e um app no Spotify Developer; ficou o fluxo manual: o painel lista as sugestões por votos, com link, e o botão "Aprovar" marca "✓ na playlist" para todos verem.

## Custos estimados
| Serviço | Uso previsto (até ~150 convidados) | Custo |
|---|---|---|
| Workers (plano Free) | 100 mil pedidos/dia | R$ 0 |
| D1 | 5 GB, 5 mi leituras/dia | R$ 0 |
| R2 | 10 GB grátis (~3.000 fotos reduzidas) | R$ 0 (depois US$ 0,015/GB/mês) |
| Resend | 3.000 e-mails/mês | R$ 0 |
| Domínio próprio (opcional) | .com.br | ~R$ 40/ano |

Se a noite passar de 100 mil pedidos (muito improvável), o Workers Paid custa US$ 5/mês.
