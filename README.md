# Golem Studio

**Estúdio de live do Golem** — um aplicativo de computador, feito para as lives do Golem_Sinistro, no estilo dos estúdios de live mais conhecidos, com a identidade vermelho/roxo do Golem.

**Versão atual: 0.11.0** · Criado por **Pedrão_PH**

## O que é

O Golem Studio é o programa onde a live é montada e transmitida: cenas, câmera, compartilhamento de tela, textos, alertas, sons e efeitos, tudo num aplicativo só, sem precisar abrir nada no navegador. Ele conversa com o **Golem TTS** (que lê o chat em voz alta) e faz parte do ecossistema Golem, junto do bot de Discord.

## Recursos principais

- **Cenas prontas e animadas**: Estamos começando (com temporizador), Já volto, Entrada e Encerrando — todas editáveis
- **Pausa Viva**: na tela Já volto, depois de alguns segundos entra um jogo de perguntas no chat (respostas A–D, nomes de quem acertou e errou, ranking e prêmio)
- **Fontes de tudo que entra na live**: câmera, compartilhar tela ou janela, imagem, vídeo, texto, letreiro rolando, nome na tela, meta, contagem regressiva, ranking, alerta, chat na tela, relógio/timer, contador, enquete e legenda automática — tudo editável: texto, cor (com roda de cor), tamanho, posição e efeito
- **Alertas do Golem TTS** que dá para arrastar e redimensionar na tela
- **QR Code na tela**: para o Discord e para Pix/LivePix (a chave fica só no computador de quem usa, nunca é publicada)
- **Soundboard** no começo de Ferramentas, com 36 sons de verdade (aplausos, risadas, torcida, fanfarra e mais)
- **Teclas de atalho para tudo**, logo no começo dos Ajustes: cada ação pode ter a tecla que a pessoa quiser, ou ficar sem
- **Formatos para celular e PC**: 9:16, 16:9, 1:1, 4:5, 21:9 e personalizado
- **Gravação e transmissão** com qualidade máxima por padrão, ajustável
- **Efeitos, transições, áudio e ferramentas** organizados para achar tudo de cara, sem opção escondida

## Como funciona a atualização

Este repositório é o **canal de atualização** do Golem Studio:

- Cada versão nova é publicada aqui: `atualizacao.json` (o manifesto, com versão, tamanho e código de conferência) + `atualizacoes/GolemStudio-<versão>.zip.b64` (o pacote)
- O aplicativo lê o manifesto deste repositório e percebe sozinho quando há versão nova
- Na abertura, antes da tela principal, aparece a tela de atualização; clicando, ele aplica e reinicia sozinho, sem precisar baixar nem instalar arquivo na mão
- Quem já tem o aplicativo não precisa fazer nada além de abrir: atualizar os arquivos aqui atualiza o PC de quem tiver o app

## Como instalar

A primeira instalação é feita pelo instalador do Golem Studio. Depois de instalado, todas as atualizações chegam sozinhas por este repositório, do jeito explicado acima.

### Aviso do Windows na primeira instalação (SmartScreen)

Na primeira vez que o instalador é executado, o Windows pode mostrar a tela azul **"O Windows protegeu o computador"**, dizendo que o editor é desconhecido. Isso **não quer dizer que foi detectado vírus**: acontece porque o aplicativo ainda não tem assinatura digital paga, e o Windows desconfia de programa novo baixado da internet.

Tentamos resolver isso do jeito certo, com a assinatura gratuita que existe para tirar essa janela, mas ela só é liberada para projeto que já tem reputação pública conhecida — e o Golem Studio ainda é novo, ainda não tem essa reputação. Por isso, por enquanto, essa parte não foi adiante.

Infelizmente, então, por enquanto é confiar em nós. Se preferir conferir antes, pode mandar uma IA ou um antivírus analisar o pacote baixado daqui, para ver se tem vírus ou não — vai da preferência de cada um.

E um lembrete: este estúdio (o OBS do Golem) é produzido e atualizado por uma pessoa só. Então tenham paciência com a gente: ele está crescendo, e cada atualização é feita com cuidado, uma de cada vez.

Para continuar a instalação:

1. Clique em **"Mais informações"**
2. Clique em **"Executar assim mesmo"**

Isso só aparece na primeira instalação. As atualizações dentro do aplicativo não passam por essa tela.

## Crédito

Criado por **Pedrão_PH**, para as lives do Golem_Sinistro.
