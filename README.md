# Golem Studio

Estúdio de live gratuito e de código aberto para Windows: cenas animadas
(Estamos começando, Já volto, Entrada, Encerrando), fontes editáveis,
compartilhamento de tela e janela, câmera, microfone, soundboard, alertas,
quiz no chat durante a pausa e transmissão RTMP (Twitch, YouTube, TikTok e
outras plataformas) com ffmpeg.

**Criado por Pedrão_PH.** Licença MIT (veja [LICENSE](LICENSE)).
Versão atual do aplicativo: **0.11.0**.

## Como funciona

- **Motor** (`src/payload/`): servidor Node.js sem dependências externas
  (`server.js`) que serve a interface (`index.html`, arquivo único) na porta
  4323 e transmite via ffmpeg. A captura nativa de janela/monitor e o som do
  PC usam um ajudante próprio em C++ (`src/payload/lib/golem-capture.cpp`,
  Windows/WASAPI/PrintWindow — só lê tela e som de saída, não clica em nada).
- **Casca nativa** (`src/app/`): janela própria do Windows com
  [Neutralinojs](https://neutralino.js.org/) (WebView2), sem barra de
  navegador. Liga o motor sozinha ao abrir.
- **Instalador** (`src/installer/`): script PowerShell que instala Node.js e
  ffmpeg via winget (se faltarem), copia o aplicativo para
  `%USERPROFILE%\GolemStudio` e cria o atalho na Área de Trabalho.
- **Atualização automática**: o aplicativo lê o manifesto
  [`atualizacao.json`](atualizacao.json) deste repositório e baixa o pacote
  em `atualizacoes/GolemStudio-<versão>.zip.b64`. Na abertura, se houver
  versão nova, aparece a tela de atualização; clicando, aplica e reinicia
  sozinho. O script que gera o pacote está em `src/release/gerar-release.js`.

## Como rodar a partir do código-fonte

Requisitos (todos gratuitos): [Node.js LTS](https://nodejs.org/) e
[ffmpeg](https://ffmpeg.org/) no PATH.

```bat
cd src\payload
node server.js
```

Depois abra `http://localhost:4323` no navegador. Para a janela nativa:

```bat
cd src\app
npm install
npx neu update
npx neu build --release
```

Isso gera `GolemStudio.exe` + `resources.neu` (casca Neutralinojs). O
`src/app/build.sh` faz o mesmo e copia os dois para `src/payload/`.

O ajudante de captura é compilado a partir de
`src/payload/lib/golem-capture.cpp` com um compilador C++ para Windows
(MSVC ou MinGW-w64), ligando as bibliotecas do Windows (`dwmapi`,
`gdiplus`, `winmm`, `ole32`); o executável resultante vai em
`src/payload/lib/golem-capture.exe`. Sem ele, o compartilhamento cai para o
caminho do navegador.

## Arquivos binários que não estão neste repositório

Este repositório guarda o código-fonte em texto. Os binários abaixo fazem
parte do aplicativo instalado e do pacote de atualização, mas não são
versionados aqui:

| Arquivo | O que é | Como obter/gerar |
| --- | --- | --- |
| `GolemStudio.exe`, `resources.neu` | Casca nativa Neutralinojs | `npx neu build --release` em `src/app/` |
| `lib/golem-capture.exe` | Ajudante de captura | Compilar `src/payload/lib/golem-capture.cpp` |
| `sons/*.mp3` (36 sons) | Soundboard, todos CC0 1.0 | Fontes e licenças em [`src/payload/sons/manifest.json`](src/payload/sons/manifest.json) (Freesound, com URL de cada som) |
| `artes/*.webp` (8 artes) | Fundo das cenas (horizontal/vertical) | Vêm no pacote de atualização |
| `golem-foto.jpg`, `golem.ico` | Logo e ícone | Vêm no pacote de atualização |
| Ícones da casca (`src/app/resources/icons/`) | Ícone da janela/bandeja | Vêm no pacote de atualização |

Ou seja: para o aplicativo completo, use o pacote de atualização publicado
neste repositório; para estudar, auditar ou compilar, o código está todo em
`src/`.

## Aviso do Windows SmartScreen

O executável ainda **não é assinado digitalmente**, então o Windows pode
mostrar o aviso azul do SmartScreen ("O Windows protegeu o computador") na
primeira abertura. Isso acontece com qualquer programa novo sem assinatura,
não é vírus. Para abrir mesmo assim:

1. Clique em **Mais informações**.
2. Clique em **Executar assim mesmo**.

Estamos buscando assinatura de código gratuita para projetos de código
aberto (SignPath Foundation) para reduzir esse aviso no futuro — veja
[CODE_SIGNING_POLICY.md](CODE_SIGNING_POLICY.md).

Para conferir a integridade do pacote de atualização atual (0.11.0), o
SHA-256 do arquivo zip é:

```
144ee6f3a458f7b03c4cfba9af451aac58585933c932b2b4c66aa9d1e8515e6c
```

O mesmo valor está no manifesto [`atualizacao.json`](atualizacao.json), e o
aplicativo confere esse resumo antes de aplicar qualquer atualização.

## Privacidade

O Golem Studio roda localmente. Chave de transmissão (RTMP), chave Pix e
demais ajustes ficam só no computador de quem usa (arquivo de configuração
local) — nada disso é enviado para este repositório nem para terceiros. A
transmissão vai direto do seu PC para a plataforma que você escolher.

## Licença

MIT — criado por Pedrão_PH. Os sons do soundboard são CC0 1.0 (domínio
público), com autor e fonte registrados em
`src/payload/sons/manifest.json`. A biblioteca cliente do Neutralinojs
(`src/app/resources/js/neutralino.js`) é do projeto Neutralinojs, licença
MIT.
