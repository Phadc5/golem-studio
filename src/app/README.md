# Golem Studio — casca nativa (Neutralinojs)

criado por Pedrão_PH

Janela própria do aplicativo no Windows (WebView2), sem barra de navegador:
barra de título vermelho/roxo com logo, minimizar/maximizar/fechar, bandeja
do sistema (X esconde, Sair encerra) e motor local (Node, porta 4323) ligado
sozinho e escondido ao abrir — mesmo molde da casca do Golem TTS.

A interface do estúdio continua sendo a do motor (`../payload/`),
mostrada dentro da janela. A captura de tela/câmera/microfone é a do motor
do Edge (WebView2): não é o game capture nativo do OBS.

Build: `./build.sh` → `dist-windows/GolemStudio.exe` + `resources.neu`,
copiados para o payload do instalador em `../payload/`.
