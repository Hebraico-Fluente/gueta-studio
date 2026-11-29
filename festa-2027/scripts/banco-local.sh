#!/usr/bin/env bash
# Recria o banco local do zero (só o de desenvolvimento, nunca o de produção).
set -e; cd "$(dirname "$0")/.."
rm -rf .wrangler/state
npx wrangler d1 execute festa-2027 --local --file=schema.sql
npx wrangler d1 execute festa-2027 --local --file=seed.sql
