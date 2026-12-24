# Golem Studio

Estudio de live do Golem (cenas, fontes, efeitos, compartilhar tela, Pausa Viva). Criado por Pedrao_PH.

Versao atual: 0.10.9

## Fluxo de atualizacao (recorrente)
- Cada versao nova montada e publicada aqui: `atualizacao.json` (manifesto) + `atualizacoes/GolemStudio-<versao>.zip.b64` (pacote).
- O aplicativo le o manifesto deste repositorio (e tambem a pasta local Downloads/GolemStudio-Atualizacoes).
- Na abertura, antes da tela principal, se houver versao nova aparece a tela obrigatoria "O app do Golem atualizou - clique aqui para atualizar"; clicando, aplica e reinicia sozinho.
- Assim, atualizar os arquivos atualiza o GitHub, e o GitHub atualiza o PC de quem tiver o app.
