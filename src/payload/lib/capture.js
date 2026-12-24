'use strict';
// Golem Studio — captura de tela/janela pelo MOTOR LOCAL (ffmpeg), sem passar
// pelo navegador: assim não aparece o aviso "está compartilhando uma janela"
// do Chromium e a escolha é na janela do próprio Golem Studio.
// Windows: vídeo pelo ajudante nativo lib/golem-capture.exe (PrintWindow
// para janela, BitBlt para monitor) em quadros BGRA crus para o ffmpeg.
// O gdigrab title= do ffmpeg devolve PRETO em janela GPU/Electron
// (Discord, Muse, Edge acelerado, jogo) — defeito da v0.10.4 no PC do
// usuario: compartilhava, mas a prévia ficava preta. gdigrab virou só
// reserva, se o ajudante não rodar. Som do PC (WASAPI) entra no ffmpeg
// por TCP local, porque o pipe:0 já é o vídeo.
// Lista de telas/janelas + miniaturas e som do PC: mesmo ajudante
// (código-fonte golem-capture.cpp junto).
//  - O script PowerShell antigo era BLOQUEADO pelo antivírus (AMSI) no PC
//    do usuario: lista vazia, sem miniatura, sem janelas. Não usamos mais.
//  - Som do PC por WASAPI loopback: não precisa ativar "Mixagem estéreo".
// v0.10.7 (fluidez): a entrega para a tela e QUADRO A QUADRO (MJPEG
// multipart), nao MP4 fragmentado com player. O player do Chromium
// acumulava buffer e entregava em saltos (fragmento a cada ~100ms+,
// GOP de 0,5s) — o usuario sentia "travadinho" mesmo sem o delay grande.
// Quadro JPEG direto: chega, desenha; cliente lento PERDE quadro velho
// em vez de acumular atraso (latencia fica em ~1 quadro). Som do PC vai
// em PCM cru separado (pipe:3 do mesmo ffmpeg) tocado via WebAudio com
// fila curta: MP3 ao vivo nao entrava no player do Chromium (readyState
// 0 no teste) e ainda somava atraso de encoder+buffer.
// WebRTC foi avaliado: exigiria encoder+signaling nativos no ajudante
// (risco alto sem testar no Windows); MJPEG local da latencia parecida
// na previa, com custo de banda local maior (so neste PC).
// Reservas se o ajudante não rodar: tasklist (títulos) + ffmpeg (miniatura)
// e dispositivo de loopback do DirectShow, se existir.
// Fora do Windows (teste na VM): fonte sintética do ffmpeg, só para provar
// o encanamento — no PC do usuario é sempre a captura de verdade.
const fs = require('fs');
const net = require('net');
const path = require('path');
const crypto = require('crypto');
const { spawn, execFile } = require('child_process');

const IS_WIN = process.platform === 'win32';
const HELPER = path.join(__dirname, 'golem-capture.exe');
const QUALITY = {
  // q = qualidade JPEG (menor = melhor/maior). v0.10.8 (qualidade
  // maxima, pedido do usuario): q bem menor e SEM subamostragem de cor
  // (yuvj444p abaixo) — era ela que borrava texto colorido pequeno do
  // Discord/chat. Medido na VM (1080p, conteudo tipo tela): 444 q3 =
  // 192 KB/quadro e codifica a 1,5x tempo real, mesmo custo de CPU do
  // 420 q4 antigo; so usa mais banda LOCAL (este PC), sem segurar
  // quadro — cliente lento continua perdendo quadro velho.
  '1080p60': { h: 1080, fps: 60, q: 3 },
  '1080p30': { h: 1080, fps: 30, q: 2 },
  '720p60': { h: 720, fps: 60, q: 2 },
  '720p30': { h: 720, fps: 30, q: 2 },
  '480p30': { h: 480, fps: 30, q: 2 },
};
const sessions = new Map();

function logList(line) {
  try {
    const f = path.join(__dirname, '..', 'capture-debug.log');
    try { if (fs.statSync(f).size > 200000) fs.writeFileSync(f, ''); } catch (e) {}
    fs.appendFileSync(f, new Date().toISOString() + ' ' + line + '\n');
  } catch (e) {}
}
function run(file, args, opts) {
  return new Promise(resolve => {
    execFile(file, args, { timeout: 20000, windowsHide: true, maxBuffer: 32 * 1024 * 1024, ...(opts || {}) },
      (err, stdout, stderr) => resolve({ err, stdout: String(stdout || ''), stderr: String(stderr || '') }));
  });
}

// ---------- som do PC ----------
// 1) WASAPI loopback pelo ajudante nativo (funciona sem mexer no Windows).
// 2) Reserva: dispositivo de loopback do DirectShow (Mixagem estéreo etc).
let audioCache = { at: 0, value: null };
async function probePcAudio() {
  if (!IS_WIN) return { available: true, device: 'demo', kind: 'demo', note: '' };
  if (Date.now() - audioCache.at < 60000 && audioCache.value) return audioCache.value;
  let value = null;
  if (fs.existsSync(HELPER)) {
    const r = await run(HELPER, ['audio-info'], { timeout: 8000 });
    try {
      const j = JSON.parse(r.stdout.trim().split(/\r?\n/).pop());
      if (j.ok && j.rate) value = { available: true, kind: 'wasapi', device: j.device || 'Som do PC', rate: j.rate, note: '' };
      else logList('audio-info sem som: ' + (j.error || r.stderr || '').slice(0, 200));
    } catch (e) { logList('audio-info falhou: ' + ((r.err && r.err.message) || r.stderr || '').slice(0, 200)); }
  }
  if (!value) {
    const r = await run('ffmpeg', ['-hide_banner', '-list_devices', 'true', '-f', 'dshow', '-i', 'dummy'], { timeout: 8000 });
    const names = [];
    for (const line of (r.stderr + r.stdout).split(/\r?\n/)) {
      const m = line.match(/"([^"]+)"\s*\(audio\)/);
      if (m) names.push(m[1]);
    }
    const dev = names.find(n => /stereo mix|mixagem|loopback|cable output|voicemeeter|what u hear/i.test(n));
    value = dev
      ? { available: true, kind: 'dshow', device: dev, note: '' }
      : { available: false, kind: '', device: '', note: 'Som do PC indisponível neste PC agora — a tela vai sem o som do PC. Feche e abra o Compartilhar tela para tentar de novo.' };
  }
  audioCache = { at: Date.now(), value };
  return value;
}

// ---------- listar telas e janelas (com miniatura real) ----------
function demoThumb(file) {
  try {
    const p = path.join(__dirname, '..', 'artes', file);
    return 'data:image/webp;base64,' + fs.readFileSync(p).toString('base64');
  } catch (e) { return null; }
}
function demoList() {
  return {
    demo: true,
    monitors: [
      { id: 'monitor-0', kind: 'monitor', index: 0, name: 'Tela inteira', sub: 'Monitor principal — mostra tudo, inclusive o jogo', x: 0, y: 0, w: 1920, h: 1080, primary: true, thumb: demoThumb('entrada-horizontal.webp') },
      { id: 'monitor-1', kind: 'monitor', index: 1, name: 'Monitor 2', sub: 'Outra tela ligada neste PC', x: 1920, y: 0, w: 1366, h: 768, primary: false, thumb: demoThumb('comecando-horizontal.webp') },
    ],
    windows: [
      { id: 'window-0', kind: 'window', index: 0, name: 'Jogo de teste', title: 'Jogo de teste', sub: 'Só esta janela, sem o resto do PC', x: 0, y: 0, w: 1600, h: 900, thumb: demoThumb('javolto-horizontal.webp') },
      { id: 'window-1', kind: 'window', index: 1, name: 'Golem Studio', title: 'Golem Studio', sub: 'Só esta janela, sem o resto do PC', x: 0, y: 0, w: 1400, h: 900, thumb: demoThumb('encerrando-horizontal.webp') },
    ],
  };
}
function fallbackMonitor() {
  return [{ id: 'monitor-0', kind: 'monitor', index: 0, name: 'Tela inteira',
    sub: 'Monitor principal — mostra tudo, inclusive o jogo',
    x: 0, y: 0, w: 1920, h: 1080, primary: true, thumb: null }];
}
// Tamanho de um JPEG (para saber a resolução real da tela na reserva).
function jpegSize(buf) {
  for (let i = 2; i + 9 < buf.length;) {
    if (buf[i] !== 0xFF) { i++; continue; }
    const marker = buf[i + 1];
    if (marker >= 0xC0 && marker <= 0xCF && marker !== 0xC4 && marker !== 0xC8 && marker !== 0xCC)
      return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) };
    i += 2 + buf.readUInt16BE(i + 2);
  }
  return null;
}
// Miniatura de 1 quadro pelo ffmpeg (reserva, sem ajudante nativo).
function ffmpegThumb(inputArgs) {
  return new Promise(resolve => {
    const args = ['-hide_banner', '-loglevel', 'error', '-f', 'gdigrab', '-framerate', '1',
      ...inputArgs, '-frames:v', '1', '-vf', 'scale=400:-2', '-f', 'mjpeg', 'pipe:1'];
    let proc;
    try { proc = spawn('ffmpeg', args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true }); }
    catch (e) { return resolve(null); }
    const chunks = []; let size = 0;
    const kill = setTimeout(() => { try { proc.kill('SIGKILL'); } catch (e) {} }, 6000);
    proc.stdout.on('data', d => { size += d.length; if (size < 2 * 1024 * 1024) chunks.push(d); });
    proc.on('error', () => { clearTimeout(kill); resolve(null); });
    proc.on('close', () => {
      clearTimeout(kill);
      const buf = Buffer.concat(chunks);
      resolve(buf.length > 500 ? { thumb: 'data:image/jpeg;base64,' + buf.toString('base64'), buf } : null);
    });
  });
}
// Títulos das janelas pelo tasklist do próprio Windows (sem script).
function parseTasklistCsv(text) {
  const titles = [];
  for (const line of String(text).split(/\r?\n/)) {
    const cols = [];
    let cur = '', inQ = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (c === '"') { if (inQ && line[i + 1] === '"') { cur += '"'; i++; } else inQ = !inQ; }
      else if (c === ',' && !inQ) { cols.push(cur); cur = ''; }
      else cur += c;
    }
    cols.push(cur);
    const title = (cols[8] || '').trim(); // "Window Title" é a 9ª coluna do /v
    if (title && title !== 'N/A' && title !== 'Window Title' && title !== 'Program Manager' &&
        !titles.includes(title)) titles.push(title);
  }
  return titles;
}
async function fallbackList(why) {
  logList('listagem reserva (tasklist+ffmpeg): ' + why);
  const monitors = fallbackMonitor();
  const shot = await ffmpegThumb(['-i', 'desktop']);
  if (shot) {
    monitors[0].thumb = shot.thumb;
    // A miniatura é 400px de largura; a resolução real vem do quadro cheio
    // só se ele não foi reduzido — então mantemos 1920x1080 como reserva e
    // o ffmpeg captura o desktop inteiro de qualquer forma.
  }
  const r = await run('tasklist', ['/v', '/fo', 'csv', '/nh'], { timeout: 10000 });
  const titles = parseTasklistCsv(r.stdout).slice(0, 12);
  const windows = [];
  for (let i = 0; i < titles.length; i++) {
    const t = titles[i];
    const s = await ffmpegThumb(['-i', 'title=' + t]);
    windows.push({ id: 'window-' + i, kind: 'window', index: i, name: t, title: t,
      sub: 'Só esta janela, sem o resto do PC', x: 0, y: 0, w: 0, h: 0, thumb: s ? s.thumb : null });
  }
  return { monitors, windows };
}
async function listCapture() {
  const pcAudio = await probePcAudio();
  if (!IS_WIN) return { ok: true, platform: process.platform, pcAudio, ...demoList() };
  if (fs.existsSync(HELPER)) {
    const r = await run(HELPER, ['list'], { timeout: 25000 });
    let j = null;
    const lines = r.stdout.split(/\r?\n/).map(l => l.trim()).filter(l => l.startsWith('{'));
    if (lines.length) { try { j = JSON.parse(lines[lines.length - 1]); } catch (e) {} }
    if (j && (Array.isArray(j.monitors) || Array.isArray(j.windows))) {
      let monitors = Array.isArray(j.monitors) ? j.monitors : [];
      const windows = Array.isArray(j.windows) ? j.windows : [];
      if (!monitors.length) monitors = fallbackMonitor();
      logList('listagem ok (ajudante nativo): ' + monitors.length + ' monitor(es), ' + windows.length +
        ' janela(s): ' + windows.map(w => '"' + String(w.name || '').slice(0, 60) + '"' +
          (w.minimized ? ' (minimizada)' : '') + (w.cloaked ? ' (outra area)' : '') +
          (w.thumb ? '' : ' (sem miniatura)')).join(', '));
      return { ok: true, platform: 'win32', pcAudio, monitors, windows,
        warning: windows.length ? '' :
          'Nenhuma janela aberta foi encontrada agora — a Tela inteira continua disponível. Abra o jogo/programa e aperte Tentar de novo.' };
    }
    logList('ajudante nativo falhou: ' + ((r.err && r.err.message) || r.stderr || 'resposta vazia').slice(0, 240));
  } else {
    logList('ajudante nativo nao encontrado em lib/');
  }
  const fb = await fallbackList('ajudante indisponivel');
  return { ok: true, platform: 'win32', pcAudio, ...fb,
    warning: fb.windows.length ? '' :
      'Não consegui listar as janelas neste PC, mas a Tela inteira está aí para compartilhar.' };
}

// ---------- iniciar / parar captura ----------
function intIn(v, min, max, dflt) {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : dflt;
}
// video: {mode:'helper', w, h} quadros BGRA do ajudante no pipe:0 |
//        {mode:'gdigrab'} reserva antiga | null fora do Windows (demo)
// audioPort: porta TCP local onde o som WASAPI espera o ffmpeg.
function buildArgs(opts, pcAudio, video, audioPort) {
  const q = QUALITY[opts.quality] || QUALITY['1080p30'];
  const fps = q.fps;
  const args = ['-hide_banner', '-loglevel', 'warning'];
  let audioIn = -1;
  if (IS_WIN && video && video.mode === 'helper') {
    args.push('-f', 'rawvideo', '-pixel_format', 'bgra',
      '-video_size', video.w + 'x' + video.h, '-framerate', String(fps),
      '-i', 'pipe:0');
    if (opts.audio && pcAudio.available) {
      audioIn = 1;
      if (pcAudio.kind === 'wasapi')
        args.push('-probesize', '32k', '-analyzeduration', '0', '-f', 's16le',
          '-ar', String(pcAudio.rate || 48000), '-ac', '2',
          '-i', 'tcp://127.0.0.1:' + audioPort + '?timeout=10000000');
      else
        args.push('-f', 'dshow', '-i', 'audio=' + pcAudio.device);
    }
  } else if (IS_WIN) {
    // Reserva gdigrab (ajudante nao rodou). SEM -thread_queue_size antes
    // do input: no ffmpeg atual essa e opcao de SAIDA; antes do -i ele
    // recusa o comando inteiro (log do PC do usuario 2026-12-24T01:07Z).
    args.push('-f', 'gdigrab', '-framerate', String(fps),
      '-draw_mouse', opts.mouse === false ? '0' : '1');
    if (opts.kind === 'window') {
      const title = String(opts.title || '').slice(0, 300);
      if (!title) return { error: 'Janela sem título para capturar.' };
      args.push('-i', 'title=' + title);
    } else {
      const x = intIn(opts.x, -10000, 10000, 0), y = intIn(opts.y, -10000, 10000, 0);
      const w = intIn(opts.w, 16, 7680, 1920), h = intIn(opts.h, 16, 4320, 1080);
      args.push('-offset_x', String(x), '-offset_y', String(y),
        '-video_size', w + 'x' + h, '-i', 'desktop');
    }
    if (opts.audio && pcAudio.available) {
      audioIn = 1;
      if (pcAudio.kind === 'wasapi')
        args.push('-probesize', '32k', '-analyzeduration', '0', '-f', 's16le',
          '-ar', String(pcAudio.rate || 48000), '-ac', '2', '-i', 'pipe:0');
      else
        args.push('-f', 'dshow', '-i', 'audio=' + pcAudio.device);
    }
  } else {
    const pat = opts.kind === 'window' ? 'smptehdbars' : 'testsrc2';
    args.push('-re', '-f', 'lavfi', '-i', pat + '=size=1280x720:rate=' + fps);
    if (opts.audio) { audioIn = 1; args.push('-re', '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=44100'); }
  }
  // Saida 1 (pipe:1): quadros JPEG um a um. Escala ja veio reduzida do
  // ajudante (maxH); o scale aqui so garante o teto na reserva/demo.
  // Sem GOP/fragmento/player: nada segurando quadro no caminho.
  args.push('-map', '0:v',
    '-vf', 'fps=' + fps + ",scale=-2:'trunc(min(" + q.h + ",ih)/2)*2',format=yuvj444p",
    '-c:v', 'mjpeg', '-q:v', String(q.q), '-huffman', 'default',
    '-flush_packets', '1', '-f', 'mjpeg', 'pipe:1');
  // Saida 2 (pipe:3): som do PC em PCM s16le 48kHz estereo, fluxo
  // separado de baixa latencia (a tela toca via WebAudio, fila curta).
  if (audioIn >= 0) args.push('-map', audioIn + ':a',
    '-af', 'aresample=async=1:first_pts=0',
    '-c:a', 'pcm_s16le', '-ar', '48000', '-ac', '2',
    '-flush_packets', '1', '-f', 's16le', 'pipe:3');
  return { args, audio: audioIn >= 0, fps };
}

// Quadros JPEG chegando do ffmpeg: guarda SO o ultimo e entrega na hora.
// Cliente lento perde quadro (nunca acumula atraso): e isso que mantem a
// previa colada no ao vivo mesmo se o PC engasgar um instante.
function feedVideo(sess, chunk) {
  sess.written += chunk.length;
  sess.jpegBuf = sess.jpegBuf.length ? Buffer.concat([sess.jpegBuf, chunk]) : chunk;
  for (;;) {
    const soi = sess.jpegBuf.indexOf(Buffer.from([0xFF, 0xD8]));
    if (soi < 0) { sess.jpegBuf = Buffer.alloc(0); return; }
    if (soi > 0) sess.jpegBuf = sess.jpegBuf.subarray(soi);
    const eoi = sess.jpegBuf.indexOf(Buffer.from([0xFF, 0xD9]), 2);
    if (eoi < 0) {
      if (sess.jpegBuf.length > 4 * 1024 * 1024) sess.jpegBuf = Buffer.alloc(0);
      return;
    }
    const frame = sess.jpegBuf.subarray(0, eoi + 2);
    sess.jpegBuf = sess.jpegBuf.subarray(eoi + 2);
    sess.latestFrame = frame;
    sess.frameSeq++;
    sess.gotData = true;
    const head = Buffer.from('--golemframe\r\nContent-Type: image/jpeg\r\nContent-Length: ' +
      frame.length + '\r\n\r\n');
    for (const res of sess.clients) {
      try {
        if (res.writableLength > 512 * 1024) { sess.dropped++; continue; } // pula o velho
        res.write(head); res.write(frame); res.write('\r\n');
      } catch (e) {}
    }
  }
}
function feedAudio(sess, chunk) {
  // PCM ao vivo: sem replay (som velho nao serve) e cliente lento perde
  // pedaco em vez de acumular atraso.
  for (const res of sess.audioClients) {
    try { if (res.writableLength <= 128 * 1024) res.write(chunk); } catch (e) {}
  }
}

// Sobe o ajudante de video e espera ele dizer o tamanho dos quadros
// ("video <w> <h>" no stderr). Se ele nao subir (antivirus, janela
// fechou), devolve null e quem chamou usa a reserva gdigrab.
function startVideoHelper(opts, fps, maxH) {
  return new Promise(resolve => {
    let args;
    const mouse = opts.mouse === false ? '0' : '1';
    if (opts.kind === 'window') {
      if (!opts.hwnd) return resolve(null);
      args = ['video-window', String(opts.hwnd), String(fps), mouse, String(maxH || 1080)];
    } else {
      const x = intIn(opts.x, -10000, 10000, 0), y = intIn(opts.y, -10000, 10000, 0);
      const w = intIn(opts.w, 16, 7680, 1920), h = intIn(opts.h, 16, 4320, 1080);
      args = ['video-monitor', String(x), String(y), String(w), String(h), String(fps), mouse, String(maxH || 1080)];
    }
    let proc;
    try { proc = spawn(HELPER, args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true }); }
    catch (e) { return resolve(null); }
    proc.stdout.pause(); // segura os quadros ate o ffmpeg existir
    let buf = '', done = false;
    const finish = v => { if (!done) { done = true; clearTimeout(to); resolve(v); } };
    const to = setTimeout(() => {
      logList('ajudante de video nao respondeu em 5s; reserva gdigrab');
      try { proc.kill('SIGKILL'); } catch (e) {}
      finish(null);
    }, 5000);
    proc.stderr.on('data', d => {
      buf += String(d);
      const m = buf.match(/video (\d+) (\d+)/);
      if (m) finish({ proc, w: Number(m[1]), h: Number(m[2]), stderrBuf: buf });
    });
    proc.on('error', e => { logList('ajudante de video erro: ' + e.message); finish(null); });
    proc.on('close', code => {
      if (!done) logList('ajudante de video fechou antes de comecar (codigo ' + code + ') ' +
        buf.replace(/\s+/g, ' ').slice(0, 200));
      finish(null);
    });
  });
}

async function startCapture(opts) {
  opts = opts || {};
  if ([...sessions.values()].filter(x => !x.dead).length >= 4)
    return { ok: false, error: 'Já há capturas demais abertas. Pare uma antes.' };
  const pcAudio = await probePcAudio();
  const q = QUALITY[opts.quality] || QUALITY['1080p30'];
  // Video pelo ajudante nativo (PrintWindow/BitBlt). Janela por hwnd:
  // nao depende de titulo (que muda e pode repetir) nem relista tudo.
  let videoHelper = null;
  if (IS_WIN && fs.existsSync(HELPER)) videoHelper = await startVideoHelper(opts, q.fps, q.h);
  const video = videoHelper
    ? { mode: 'helper', w: videoHelper.w, h: videoHelper.h }
    : (IS_WIN ? { mode: 'gdigrab' } : null);
  if (IS_WIN && !videoHelper)
    logList('start: ajudante de video indisponivel; reserva gdigrab' +
      (opts.kind === 'window' ? ' (janela GPU pode vir preta nessa reserva)' : ''));
  const wantWasapi = IS_WIN && opts.audio && pcAudio.available && pcAudio.kind === 'wasapi';
  // Som WASAPI por TCP local quando o pipe:0 e o video; na reserva
  // gdigrab o pipe:0 continua sendo o audio, como antes.
  let audioServer = null, audioPort = 0, audioSock = null;
  const sessRef = { audioPending: [] };
  if (wantWasapi && video.mode === 'helper') {
    audioServer = net.createServer(sock => {
      audioSock = sock; sessRef.sock = sock;
      sock.on('error', () => {});
      if (sessRef.audioPending) { for (const c of sessRef.audioPending) sock.write(c); sessRef.audioPending = null; }
    });
    await new Promise(r => audioServer.listen(0, '127.0.0.1', r));
    audioPort = audioServer.address().port;
  }
  const built = buildArgs(opts, pcAudio, video, audioPort);
  if (built.error) {
    if (videoHelper) try { videoHelper.proc.kill('SIGKILL'); } catch (e) {}
    if (audioServer) audioServer.close();
    return { ok: false, error: built.error };
  }
  const stdinMode = (video && video.mode === 'helper') || (wantWasapi && video.mode === 'gdigrab')
    ? 'pipe' : 'ignore';
  let proc;
  try {
    proc = spawn('ffmpeg', built.args,
      { stdio: [stdinMode, 'pipe', 'pipe', built.audio ? 'pipe' : 'ignore'], windowsHide: true });
  } catch (e) {
    if (videoHelper) try { videoHelper.proc.kill('SIGKILL'); } catch (e2) {}
    if (audioServer) audioServer.close();
    return { ok: false, error: 'ffmpeg não encontrado neste PC: ' + e.message };
  }
  const id = crypto.randomBytes(8).toString('hex');
  const sess = { id, proc, helper: null, videoHelper: videoHelper ? videoHelper.proc : null,
    audioServer, audioSock: null, name: String(opts.name || 'Tela').slice(0, 80),
    audio: built.audio, log: [], dead: false, startedAt: Date.now(),
    clients: new Set(), audioClients: new Set(),
    jpegBuf: Buffer.alloc(0), latestFrame: null, frameSeq: 0, dropped: 0,
    written: 0, graceTimer: null, silenceTimer: null, gotData: false };
  sessions.set(id, sess);
  if (sessRef.sock) sess.audioSock = sessRef.sock;
  if (audioServer) audioServer.on('connection', sock => { sess.audioSock = sock; });
  logList('start ' + id + ' kind=' + (opts.kind || 'monitor') + ' nome="' + sess.name +
    '" hwnd=' + (opts.hwnd || '-') + ' video=' + (video ? video.mode : 'demo') +
    (videoHelper ? ' ' + videoHelper.w + 'x' + videoHelper.h : '') +
    ' audio=' + (built.audio ? pcAudio.kind : 'nao') +
    ' qualidade=' + (opts.quality || '1080p30') + ' ffmpeg ' + built.args.join(' '));
  if (proc.stdin) proc.stdin.on('error', () => {});
  if (videoHelper) {
    videoHelper.proc.stdout.pipe(proc.stdin, { end: false });
    videoHelper.proc.stdout.resume();
    videoHelper.proc.stderr.on('data', d =>
      logList('video ajudante ' + id + ': ' + String(d).replace(/\s+/g, ' ').slice(0, 240)));
    videoHelper.proc.on('close', code => {
      logList('video ajudante ' + id + ' fechou (codigo ' + code + ')');
      // Sem video nao ha captura: encerra o ffmpeg para a tela avisar
      // "captura encerrada" em vez de ficar preta para sempre.
      if (!sess.dead) try { proc.kill('SIGKILL'); } catch (e) {}
    });
  }
  if (wantWasapi) {
    // Destino do PCM: socket TCP (video no pipe) ou pipe:0 (reserva).
    // Se o ajudante de audio morrer, NAO fecha o destino (EOF no audio
    // encerra o ffmpeg inteiro): completa com silencio e registra.
    const writeAudio = chunk => {
      try {
        if (audioServer) {
          if (audioSock) audioSock.write(chunk);
          else if (sessRef.audioPending && sessRef.audioPending.length < 50) sessRef.audioPending.push(chunk);
        } else if (proc.stdin) proc.stdin.write(chunk);
      } catch (e) {}
    };
    const feedSilence = () => {
      if (sess.dead || sess.silenceTimer) return;
      logList('start ' + id + ': ajudante de audio parou; completando com silencio');
      const rate = pcAudio.rate || 48000;
      const chunk = Buffer.alloc(Math.round(rate * 4 / 10)); // 100ms estereo s16
      sess.silenceTimer = setInterval(() => writeAudio(chunk), 100);
    };
    try {
      const helper = spawn(HELPER, ['audio'], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
      sess.helper = helper;
      helper.stdout.on('data', writeAudio);
      helper.stdout.on('error', feedSilence);
      helper.on('error', e => { logList('start ' + id + ': ajudante de audio erro: ' + e.message); feedSilence(); });
      helper.on('close', code => { logList('start ' + id + ': ajudante de audio fechou (codigo ' + code + ')'); feedSilence(); });
      helper.stderr.on('data', d => logList('audio ajudante: ' + String(d).replace(/\s+/g, ' ').slice(0, 200)));
    } catch (e) { sess.helper = null; feedSilence(); }
  }
  proc.stderr.on('data', d => { sess.log.push(String(d).slice(0, 300)); if (sess.log.length > 20) sess.log.shift(); });
  proc.on('error', e => { sess.dead = true; sess.error = e.message; logList('start ' + id + ': ffmpeg erro: ' + e.message); });
  proc.on('close', code => {
    sess.dead = true; sess.code = code;
    logList('captura ' + id + ' encerrou (codigo ' + code + ', ' +
      Math.round((Date.now() - sess.startedAt) / 1000) + 's, ' + sess.written + ' bytes)' +
      (sess.log.length ? ' ffmpeg: ' + sess.log.join(' ').replace(/\s+/g, ' ').slice(-700) : ''));
    cleanupSess(sess);
    for (const res of [...sess.clients, ...sess.audioClients]) { try { res.end(); } catch (e) {} }
    sess.clients.clear(); sess.audioClients.clear();
    setTimeout(() => sessions.delete(id), 30000).unref?.();
  });
  proc.stdout.on('data', d => feedVideo(sess, d));
  if (built.audio && proc.stdio[3]) {
    proc.stdio[3].on('data', d => feedAudio(sess, d));
    proc.stdio[3].on('error', () => {});
  }
  proc.stdout.on('error', () => {});
  // So diz "compartilhando" quando o primeiro video de verdade chegou.
  const t0 = Date.now();
  while (!sess.gotData && !sess.dead && Date.now() - t0 < 8000)
    await new Promise(r => setTimeout(r, 100));
  if (sess.dead || !sess.gotData) {
    sessions.delete(id);
    cleanupSess(sess);
    try { proc.kill('SIGKILL'); } catch (e) {}
    const tail = sess.log.join(' ').replace(/\s+/g, ' ').slice(-700);
    logList('start ' + id + ' FALHOU: ' + (sess.dead ? 'ffmpeg morreu' : 'sem video em 8s') + (tail ? ' (' + tail + ')' : ''));
    return { ok: false, error: 'Não consegui capturar ' + sess.name + '.' + (tail ? ' (' + tail + ')' : '') };
  }
  logList('start ' + id + ' ok: video chegando (' + sess.written + ' bytes)');
  return {
    ok: true, id, name: sess.name, audio: sess.audio,
    audioNote: opts.audio && !sess.audio ? pcAudio.note : '',
    videoNote: IS_WIN && !videoHelper && opts.kind === 'window'
      ? 'Captura pela reserva: janela de jogo/programa com aceleração pode vir preta; a Tela inteira funciona.' : '',
  };
}
function cleanupSess(sess) {
  if (sess.silenceTimer) { clearInterval(sess.silenceTimer); sess.silenceTimer = null; }
  if (sess.helper) { try { sess.helper.kill('SIGKILL'); } catch (e) {} sess.helper = null; }
  if (sess.videoHelper) { try { sess.videoHelper.kill('SIGKILL'); } catch (e) {} sess.videoHelper = null; }
  if (sess.audioSock) { try { sess.audioSock.destroy(); } catch (e) {} sess.audioSock = null; }
  if (sess.audioServer) { try { sess.audioServer.close(); } catch (e) {} sess.audioServer = null; }
}

function streamCapture(id, res) {
  const sess = sessions.get(id);
  if (!sess || sess.dead) { res.writeHead(404); return res.end('Captura não encontrada'); }
  if (sess.graceTimer) { clearTimeout(sess.graceTimer); sess.graceTimer = null; }
  res.writeHead(200, { 'Content-Type': 'multipart/x-mixed-replace; boundary=golemframe',
    'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*', 'X-Accel-Buffering': 'no' });
  if (res.socket) res.socket.setNoDelay(true);
  // Ultimo quadro na hora (sem esperar o proximo) e segue ao vivo.
  try {
    if (sess.latestFrame) {
      res.write('--golemframe\r\nContent-Type: image/jpeg\r\nContent-Length: ' +
        sess.latestFrame.length + '\r\n\r\n');
      res.write(sess.latestFrame); res.write('\r\n');
    }
  } catch (e) {}
  sess.clients.add(res);
  logList('stream ' + id + ': tela conectou (' + sess.clients.size + ' cliente(s), quadro ' + sess.frameSeq + ')');
  res.on('close', () => {
    sess.clients.delete(res);
    if (!sess.clients.size && !sess.audioClients.size && !sess.dead) {
      // O navegador as vezes cancela e repete o pedido: espera 8s antes
      // de parar a captura de verdade (parar pelo botao e imediato).
      sess.graceTimer = setTimeout(() => {
        logList('stream ' + id + ': sem navegador por 8s; parando captura');
        stopCapture(id);
      }, 8000);
      sess.graceTimer.unref?.();
    }
  });
}
function streamAudio(id, res) {
  const sess = sessions.get(id);
  if (!sess || sess.dead || !sess.audio) { res.writeHead(404); return res.end('Sem som nesta captura'); }
  res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*', 'X-Accel-Buffering': 'no' });
  if (res.socket) res.socket.setNoDelay(true);
  sess.audioClients.add(res);
  res.on('close', () => sess.audioClients.delete(res));
}
function stopCapture(id) {
  const sess = sessions.get(id);
  if (!sess) return { ok: false, error: 'Captura não encontrada.' };
  sessions.delete(id);
  if (sess.graceTimer) clearTimeout(sess.graceTimer);
  for (const res of [...sess.clients, ...sess.audioClients]) { try { res.end(); } catch (e) {} }
  sess.clients.clear(); sess.audioClients.clear();
  sess.dead = true;
  try { sess.proc.kill('SIGKILL'); } catch (e) {}
  cleanupSess(sess);
  logList('stop ' + id + ' (' + sess.name + ')');
  return { ok: true };
}
function captureStatus() {
  return [...sessions.values()].map(s => ({ id: s.id, name: s.name, audio: s.audio, dead: s.dead }));
}

module.exports = { listCapture, startCapture, streamCapture, streamAudio, stopCapture, captureStatus,
  _test: { parseTasklistCsv, jpegSize, buildArgs } };
