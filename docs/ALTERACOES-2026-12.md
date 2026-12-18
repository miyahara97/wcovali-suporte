# Revisão da plataforma — dezembro/2026

## Causas raiz corrigidas
| # | Problema | Causa | Correção |
|---|---|---|---|
| 1 | Nenhuma ação do site funcionava (salvar acesso, trocar motorista, atribuir, salvar base, sincronizar) | O CSP de `index.html` só liberava `self`, AwesomeAPI e BrasilAPI em `connect-src`; o `acoes.js` chama `api.github.com`, que o navegador bloqueava | `connect-src 'self' https://api.github.com https://brasilapi.com.br` |
| 2 | Mapa da Roteirização com pinos empilhados no centro das cidades | AwesomeAPI estourou a quota (HTTP 429, sem CORS → o navegador mostra "CORS"); a BrasilAPI v2 só devolve o **centro da cidade** para quase todo CEP (365 CEPs → 7 coordenadas) | `geo.js`: só BrasilAPI; coordenada repetida em 8+ CEPs = "aproximada" (círculo cinza por cidade, fora da rota); cache migrado para `wc_geo2` |
| 3 | Rolagem horizontal em Motoristas, Performance por motorista, barra de filtros e (celular) em 5 tabelas | colunas com `min-width` e `nowrap` | colunas fixas/quebra de linha; no celular, linha vira cartão rótulo/valor |

## Funcionalidades
- **Novo motorista / novo acesso** (`js/views/usuarios.js`): botão destacado, diálogo com validação (nome, login 3–32 `[a-z0-9._-]`, senha ≥ 8, telefone 10–11 dígitos, duplicidade de login, de nome+perfil e de motorista do iMile), vínculo opcional ao cadastro do iMile (preenche nome/telefone/login sugerido e guarda o código dentro do perfil cifrado), edição, ativar/desativar, bloqueio de desativar o próprio acesso, lista atualizada na hora e marcada "Publicando" por ~90 s.
- **Robô** (`tools/acoes_imile.py`, ação `usuarios`): cadastro marcado `novo` é recusado se o login já existe (nunca sobrescreve senha alheia); login novo precisa do formato válido; perfil cifrado precisa de `iv`/`ct`. Teste: `python tools/test_acoes_usuarios.py`.
- **Forecast**: selo "✦ Novo seller" em destaque, linha tingida, KPI destacado e filtro "Só novos". A regra de `novo` (seller fora da base de roteirização, em `forecast_calc.py`) não mudou.
- **Roteirização**: filtros combinados (motorista, cidade, origem + busca) com chips removíveis e "Limpar filtros"; painel lateral de rotas que filtra tabela e mapa; mapa maior; o mapa não é mais redesenhado a cada zoom.
- **Menu**: grupos Operação / Planejamento / Gestão (`GRUPO` em `acesso.js`).

## Limitações que dependem de infraestrutura/decisão
- **Coordenada por CEP**: não há fonte gratuita confiável no navegador. Caminho recomendado: o robô geocodificar a base uma vez (chave em *GitHub Secrets*) e publicar `lat/lng` na base cifrada. Enquanto isso o mapa mostra a região (círculo por cidade) e só desenha rota onde a coordenada é própria.
- **Cluster de pinos**: não incluído (o número no pino é a ordem de coleta e o Leaflet.markercluster não está no `assets/vendor`).
- **Chave dos dados pública** (`data/aberto.json`, "acesso sem senha" pedido pelo dono): a cifra dos dados não protege nada enquanto esse arquivo existir.
- Contas `admin.exemplo` / `maria.exemplo` existem em `data/users.json`: conferir/remover.
