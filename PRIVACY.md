# Privacy policy — Golem Studio

Criado por Pedrão_PH. This policy describes what the Golem Studio
application (version 0.11.0) does with data. The application is free and
open source (MIT); its source code is in this repository
(`Phadc5/golem-studio`), so every statement below can be checked in the
code.

## Summary

This program will not transfer any information to other networked systems
unless specifically requested by the user or the person installing or
operating it.

There is no account, no telemetry, no analytics, no advertising and no
server operated by the maintainer receiving user data. Settings —
including the user's RTMP stream key and Pix/LivePix details, if the user
configures them — are stored only in the local configuration file on the
user's own PC and are never uploaded to this repository.

## Network connections the user requests by using the app

- **Streaming platform chosen by the user** (Twitch, YouTube, TikTok or
  another RTMP/RTMPS destination the user configured): when the user
  starts a stream, the app sends the composed audio/video and the user's
  own stream key directly from the user's PC to that platform, using
  ffmpeg. The platform's privacy policy applies.
- **GitHub** (`raw.githubusercontent.com/Phadc5/golem-studio`): the app
  checks `atualizacao.json` for updates and, only when the user accepts
  an update, downloads the package and verifies its SHA-256 before
  applying it. GitHub's privacy statement applies.
- **Local connections**: the interface is served on `localhost` (port
  4323); screen/window capture, camera and microphone are used only when
  the user starts sharing/recording/streaming, and the captured image and
  sound stay on the PC unless the user streams them as above. If the
  companion Golem TTS app is running on the same PC, the Studio may read
  its local overlay state on `127.0.0.1`.
- **Installer**: if Node.js or ffmpeg is missing, the installer installs
  the free Node.js LTS and ffmpeg through Windows `winget`. Those
  downloads are governed by Microsoft's and the package publishers'
  policies.
- Links the user configures or opens (for example a Pix/LivePix page) go
  to those third-party services under their own privacy policies.

## Installation, system changes and uninstallation

The installer copies the application to `%USERPROFILE%\GolemStudio`,
creates a "Golem Studio" shortcut on the Desktop and, only if missing,
installs Node.js LTS and ffmpeg via `winget`. It makes no other system
changes. To uninstall: close the app, delete `%USERPROFILE%\GolemStudio`
and the Desktop shortcut; Node.js/ffmpeg can be removed in Windows
Settings > Apps.

## Code signing policy

See the "Code signing policy" section of the [README](README.md) and
[CODE_SIGNING_POLICY.md](CODE_SIGNING_POLICY.md).
