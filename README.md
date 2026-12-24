<div align="center">

# 🔴🟣 GOLEM STUDIO 🟣🔴

### 🎬 O estúdio de live do Golem — monte, transmita e grave a sua live num aplicativo só

**Sem navegador. Sem gambiarra. Com a cara do Golem: vermelho, roxo e preto.**

![Versão atual](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2FPhadc5%2Fgolem-studio%2Fmain%2Fatualizacao.json&query=%24.version&label=vers%C3%A3o%20atual&color=dc2626&style=for-the-badge)
![Plataforma](https://img.shields.io/badge/plataforma-Windows-7c3aed?style=for-the-badge)
![Atualização](https://img.shields.io/badge/atualiza%C3%A7%C3%A3o-autom%C3%A1tica-16a34a?style=for-the-badge)

<sub>🔄 O selo de versão acima lê direto do `atualizacao.json` deste repositório: quando sai versão nova, ele mostra a nova sozinho, sem precisar editar esta página.</sub>

### ✍️ criado por **Pedrão_PH**

<img src="imagens/golem-studio.svg" alt="Tela real do Golem Studio" width="920">

<sub>📸 Tela real do aplicativo, do jeito que ele abre no computador.</sub>

</div>

---

## 📌 Índice

- [🆕 Novidades da versão atual](#-novidades-da-versão-atual)
- [🎯 O que é](#-o-que-é)
- [📸 Telas do aplicativo](#-telas-do-aplicativo)
- [👥 Para quem é](#-para-quem-é)
- [✨ Recursos detalhados](#-recursos-detalhados)
- [⬇️ Como instalar](#️-como-instalar)
- [🔄 Como funciona a atualização automática](#-como-funciona-a-atualização-automática)
- [🛡️ Aviso do Windows na primeira instalação](#️-aviso-do-windows-na-primeira-instalação-smartscreen)
- [❓ Perguntas frequentes](#-perguntas-frequentes)
- [✍️ Crédito](#️-crédito)

---

<!-- AUTO:NOVIDADES:INICIO -->
## 🆕 Novidades da versão atual — 0.11.0

> 🤖 Esta seção se atualiza sozinha: um robô lê o `atualizacao.json` deste repositório de hora em hora (e na hora em que sai versão nova) e reescreve as novidades aqui. A versão de hoje é a do selo no topo.

### ✨ O que chegou na 0.11.0 — a atualização do "tudo editável"

- 📝 **Texto na tela completo**: várias linhas, tamanho, roda de cor e amostras, efeitos (sombra, contorno, neon, degradê, caixa), 10 fontes, negrito/itálico, alinhamento e fundo com cor e opacidade.
- 💬 **Legenda automática de verdade**: status e erro aparecem no painel, tamanho/cor/fundo ajustáveis e texto manual de reserva.
- 📜 **Letreiro rolando e nome na tela editáveis**: texto, velocidade, direção, cores, fonte, faixa e pausar; título/subtítulo, escala, opacidade e repetir a animação.
- 🎯 **Tudo de quem entra na live editável**: meta, contagem (pausar, +1min, texto final), ranking, alerta, chat na tela, relógio/timer, contador e enquete — tudo fica salvo na cena.
- 🔔 **Alertas do Golem TTS móveis**: arraste na prévia para onde quiser e redimensione com a roda do mouse; fica salvo ao reabrir.
- 💚 **QR Code Pix / LivePix** ao lado do QR do Discord: link de resgate, chave Pix ou copia e cola. A chave fica mascarada, só neste PC, e não vai na exportação de cenas.
- 🔊 **Soundboard no começo de Ferramentas**: 36 sons reais, parar todos de uma vez e som personalizado removível.
- ⌨️ **Tecla de atalho para tudo**: 133 ações logo no começo dos Ajustes, com busca, F1–F12, espaço, setas e combinações — ou deixe sem tecla, se preferir.

### 🔧 O que foi arrumado e bugs corrigidos

- 🧹 Tela mais limpa: saíram as faixas que ocupavam o topo sem ajudar.
- 💬 A legenda não fica mais muda sem explicação: se algo der errado, o painel mostra o status e o erro; ela para ao ocultar/remover a fonte ou trocar de cena, e tenta voltar sozinha com espera crescente.
- ⌨️ Atalho repetido não sobrescreve o outro em silêncio: o conflito é avisado antes de trocar.
<!-- AUTO:NOVIDADES:FIM -->

---

## 🎯 O que é

O **Golem Studio** é o programa onde a live é **montada e transmitida**: cenas, câmera, compartilhamento de tela, textos, alertas, sons, efeitos e gravação — **tudo num aplicativo só, no computador**, sem precisar abrir nada no navegador.

Ele nasceu para as lives do **Golem_Sinistro** (Twitch e TikTok), com a identidade **vermelho/roxo do Golem**, e conversa com o **Golem TTS** (que lê o chat em voz alta) e com o bot de Discord do Golem. É um ecossistema: cada aplicativo faz a sua parte e eles se falam.

> 💡 A ideia é simples: abrir o aplicativo, montar a cena do seu jeito e apertar **Entrar ao vivo**. O resto ele cuida.

## 👥 Para quem é

| 👤 Quem | 🎁 O que ganha |
|---|---|
| 🎮 Quem faz live de jogo | Cena de jogo + câmera, compartilhar tela ou janela, alertas e chat na tela |
| 📱 Quem faz live no formato celular | Formato vertical 9:16 pronto, do jeito do TikTok |
| 🗣️ Quem conversa com o chat | Cenas de conversa, enquete, ranking, meta e Pausa Viva |
| 🎨 Quem gosta de deixar a live com a sua cara | Tudo editável: texto, cor, tamanho, posição, efeito e fonte |
| 🆕 Quem está começando | Cenas prontas e animadas, tela de abertura guiando os primeiros passos |

---

## ✨ Recursos detalhados

### 🎬 Cenas prontas e animadas

Quatro telas oficiais do Golem, **animadas e editáveis**, nos formatos celular e PC:

| 🎨 Cena | 🧭 Para quê |
|---|---|
| 🚀 **Estamos começando** | Tela de espera com **temporizador** que você escolhe |
| ⏳ **Já volto** | Pausa com arte animada — e depois de alguns segundos entra a **Pausa Viva** |
| 🔥 **Entrada** | Abertura da live com a identidade do Golem |
| 👋 **Encerrando** | Fechamento da live agradecendo quem colou |

Além disso: criar cena nova, apagar, **coleções de cenas** (uma para Twitch, outra para TikTok…), **layout herdado** (logo, QR e nomes em todas as cenas de uma vez), **modo estúdio** (montar a próxima cena na prévia e mandar para o ar quando estiver pronta), **multiview** e **transições** entre cenas, incluindo Stinger.

### 🎲 Pausa Viva — o jogo da tela "Já volto"

Quando a live pausa, o chat não fica olhando para uma tela parada:

- ❓ **Jogo de perguntas** direto no chat, com respostas **A, B, C e D**
- ✅ Nomes de quem **acertou** e de quem **errou**, aparecendo na tela
- 🏆 **Ranking** dos melhores e **prêmio** configurável
- 🔇 Sem voz do TTS atrapalhando — é só o jogo e o chat

### 🧩 Fontes: tudo que entra na live, tudo editável

Clique num objeto e ele fica **contornado sozinho**, com o 🗑️ lixinho ao lado para excluir ali mesmo. Cada fonte pode ser movida, redimensionada e ajustada:

| 🧩 Fonte | 🎛️ O que dá para ajustar |
|---|---|
| 📷 **Câmera** | Tamanho, posição e formato na cena |
| 🖥️ **Compartilhar tela ou janela** | Janela própria dentro do aplicativo, com miniaturas, busca, som do PC, mouse e qualidade — e botão de **parar dentro do app**, sem aviso do navegador |
| 🖼️ **Imagem e vídeo** | Tamanho, posição e repetição |
| ✍️ **Texto na tela** | Multilinha, **10 fontes**, tamanho, **roda de cor** e amostras, negrito/itálico, alinhamento, efeitos (nenhum, sombra, contorno, neon, degradê, caixa) e fundo com cor e opacidade |
| 📜 **Letreiro rolando** | Texto, velocidade, direção, cor, tamanho, fonte, faixa com cor/opacidade e pausar |
| 🏷️ **Nome na tela** | Título e subtítulo, cores, escala, tamanho da fonte, opacidade e repetir a animação |
| 🎯 **Meta** | Nome, valor atual, alvo e cor |
| ⏱️ **Contagem regressiva** | Minutos e segundos, pausar, **+1 min**, rótulo e texto final |
| 🏆 **Ranking** | Título, linhas e cores |
| 🔔 **Alerta** | Texto de teste, duração, cor e som |
| 💬 **Chat na tela** | As mensagens do chat aparecendo na cena |
| 🕐 **Relógio / timer** | Hora e tempo de live na tela |
| 🔢 **Contador** | Contagem do que você quiser acompanhar |
| 📊 **Enquete** | Pergunta e opções para o chat votar |
| 🎙️ **Legenda automática** | Legenda da sua fala na tela, com tamanho, cor, fundo e texto manual de reserva |
| 🔔 **Alertas do Golem TTS** | Arrastar na prévia para posicionar e redimensionar com a roda do mouse — fica salvo ao reabrir |

### 📱 QR Code na tela

- 💬 **QR do Discord** — quem assiste aponta a câmera e entra no servidor
- 💸 **QR Pix / LivePix** — aceita link de resgate, chave Pix (gera o código na hora) ou copia e cola
- 🔒 A chave Pix fica **só no computador de quem usa**, mascarada na tela, e **nunca é publicada** nem vai junto na exportação de cenas

### 🔊 Soundboard

- 🎉 **36 sons de verdade** logo no começo de Ferramentas: aplausos, risadas, torcida, fanfarra e mais
- 🔈 Volume ajustável, **parar todos** de uma vez
- 🎵 Som personalizado: coloque o seu e remova quando quiser

### ⌨️ Teclas de atalho para tudo

- 🎹 **133 ações** com atalho, logo no começo dos Ajustes, com **busca** para achar rápido
- F1–F12, espaço, setas e combinações — cada ação com a tecla que você quiser, **ou sem tecla nenhuma**
- ⚠️ Se a tecla já estiver em uso, ele **avisa o conflito** em vez de sobrescrever em silêncio

### 📐 Formatos para celular e PC

**9:16** (celular/TikTok) · **16:9** (PC/YouTube/Twitch) · **1:1** · **4:5** · **21:9** · **personalizado**

### 🎥 Gravação e transmissão

- 🔴 **Entrar ao vivo** para até **2 plataformas** ao mesmo tempo (RTMP) — as chaves ficam só no seu computador, mascaradas
- ⏺️ **Gravação** com **qualidade máxima por padrão**, ajustável do seu jeito
- ⏪ **Replay** dos últimos segundos, para não perder o momento
- 🎚️ **Áudio profissional**: dispositivos, mixer, equalizador e redução de ruído
- 📱 **Controle pelo celular** na mesma rede Wi-Fi
- 🪟 **Overlays / Source Dock**: ligue e desligue pedaços da cena sem trocar de cena
- 👤 **Perfis** e **saída avançada** com escolha de encoder

### 🤝 Ponte com o Golem TTS

O Studio conversa com o **Golem TTS**: chat, presentes e estatísticas aparecem no painel, e os alertas da leitura entram na cena. Um aplicativo ajuda o outro — é o ecossistema Golem trabalhando junto.

---

## 📸 Telas do aplicativo

<div align="center">

<img src="imagens/studio-fontes.svg" alt="Tela real do Golem Studio: Fontes" width="920">

<sub>➕ <b>Fontes</b> — câmera, tela/janela/jogo, imagem, vídeo, texto, letreiro, nome na tela e legenda automática, tudo editável.</sub>

<img src="imagens/studio-ferramentas.svg" alt="Tela real do Golem Studio: Ferramentas e soundboard" width="920">

<sub>🧰 <b>Ferramentas</b> — o soundboard com 36 sons reais logo no começo, com volume geral e parar todos.</sub>

<img src="imagens/studio-ajustes.svg" alt="Tela real do Golem Studio: Ajustes e teclas de atalho" width="920">

<sub>⚙️ <b>Ajustes</b> — teclas de atalho para tudo, logo no primeiro card, com busca e aviso de conflito.</sub>

</div>

---

## ⬇️ Como instalar

1. 📥 Baixe o **instalador do Golem Studio**
2. ▶️ Execute o instalador no seu Windows
3. 🛡️ Se aparecer a tela azul do Windows, siga o passo a passo do [aviso abaixo](#️-aviso-do-windows-na-primeira-instalação-smartscreen)
4. 🎬 Abra o **Golem Studio**, monte sua cena e aperte **Entrar ao vivo**

> ✅ Depois da primeira instalação, **você não instala mais nada na mão**: as atualizações chegam sozinhas, como explicado a seguir.

## 🔄 Como funciona a atualização automática

Este repositório é o **canal oficial de atualização** do Golem Studio:

| 🔢 Passo | 🔄 O que acontece |
|---|---|
| 1️⃣ | Cada versão nova é publicada aqui: `atualizacao.json` (o manifesto, com versão, tamanho e código de conferência) + o pacote em `atualizacoes/` |
| 2️⃣ | O aplicativo lê o manifesto e **percebe sozinho** quando há versão nova |
| 3️⃣ | Na abertura, antes da tela principal, aparece a **tela de atualização** avisando |
| 4️⃣ | Ele baixa, **confere o tamanho e o código** do pacote, aplica e **reinicia sozinho** |
| 5️⃣ | Pronto: você já está na versão nova, sem baixar nem instalar arquivo na mão |

Quem já tem o aplicativo não precisa fazer nada além de abrir: atualizar os arquivos aqui atualiza o PC de quem tiver o app.

---

## 🛡️ Aviso do Windows na primeira instalação (SmartScreen)

Na primeira vez que o instalador é executado, o Windows pode mostrar a tela azul **"O Windows protegeu o computador"**, dizendo que o editor é desconhecido. Isso **não quer dizer que foi detectado vírus**: acontece porque o aplicativo ainda não tem assinatura digital paga, e o Windows desconfia de programa novo baixado da internet.

Eu tentei resolver isso do jeito certo, com a assinatura gratuita que existe para tirar essa janela, mas ela só é liberada para projeto que já tem reputação pública conhecida — e o Golem Studio ainda é novo, ainda não tem essa reputação. Por isso, por enquanto, essa parte não foi adiante.

Infelizmente, então, por enquanto é confiar em mim, **Pedrão_PH**. Se preferir conferir antes, pode mandar uma IA ou um antivírus analisar o pacote baixado daqui, para ver se tem vírus ou não — vai da preferência de cada um.

E um lembrete: este estúdio (o OBS do Golem) é produzido e atualizado por uma pessoa só — **é só eu, Pedrão_PH, que produzo e atualizo**. Então tenham paciência comigo: ele está crescendo, e cada atualização é feita com cuidado, uma de cada vez.

**Para continuar a instalação:**

1. Clique em **"Mais informações"**
2. Clique em **"Executar assim mesmo"**

> ✅ Isso só aparece na **primeira instalação**. As atualizações dentro do aplicativo não passam por essa tela.

---

## ❓ Perguntas frequentes

**Preciso abrir alguma coisa no navegador?**
Não. O Golem Studio é um aplicativo de computador, com janela própria.

**Ele funciona para live de celular e de PC?**
Sim: formato vertical 9:16 para celular/TikTok, 16:9 para PC, e outros formatos além do personalizado.

**Dá para transmitir para duas plataformas ao mesmo tempo?**
Sim, até 2 plataformas por RTMP. As chaves de transmissão ficam só no seu computador.

**Minha chave Pix fica exposta?**
Não. Ela fica só no seu computador, mascarada na tela, e não vai junto quando você exporta cenas.

**Preciso baixar a versão nova toda vez?**
Não. O aplicativo percebe a versão nova por este repositório, avisa na abertura, aplica e reinicia sozinho.

**A tela azul do Windows quer dizer que tem vírus?**
Não. É falta de assinatura digital paga e de reputação de programa novo — está explicado no aviso acima. Se quiser, mande uma IA ou antivírus analisar o pacote antes.

**Quem faz o Golem Studio?**
É só eu, Pedrão_PH, que produzo e atualizo — uma pessoa só, com paciência e uma atualização de cada vez.

---

<div align="center">

### 🔴🟣 GOLEM STUDIO 🟣🔴

**criado por Pedrão_PH** · para as lives do Golem_Sinistro

<sub>Versão atual: a do selo no topo desta página, lida direto do `atualizacao.json` · Atualização automática por este repositório</sub>

</div>
