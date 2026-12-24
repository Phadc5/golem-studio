// Golem Studio 0.11.0 — motor local. Criado por Pedrão_PH.
// Serve a interface e recebe o vídeo do navegador para transmitir via ffmpeg (RTMP).
const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const update = require('./lib/update');
const capture = require('./lib/capture');
const VERSION = '0.11.0';
// Fluxo recorrente aprovado pelo mantenedor: cada versao nova e publicada no
// GitHub (Phadc5/golem-studio: atualizacao.json + pacote .b64) e o app le
// de la, alem da pasta local Downloads/GolemStudio-Atualizacoes. Assim,
// atualizar os arquivos aqui atualiza o GitHub e o GitHub atualiza o PC de
// quem tiver o app (tela obrigatoria na abertura, clique, aplica e reinicia).
const DEFAULT_UPDATE_URL = 'https://raw.githubusercontent.com/Phadc5/golem-studio/main/atualizacao.json';
function updateUrl(){ return readConfig().updateUrl || DEFAULT_UPDATE_URL; }
function updateOpts(){ const c=readConfig(); return { baseDir: __dirname, localDir: c.updateLocalDir || '' }; }
const CONFIG_FILE = path.join(__dirname, 'config.json');
function readConfig(){ try{ return JSON.parse(fs.readFileSync(CONFIG_FILE,'utf8')); }catch(e){ return {}; } }
function writeConfig(c){ const t=CONFIG_FILE+'.tmp'; fs.writeFileSync(t,JSON.stringify(c,null,2)); fs.renameSync(t,CONFIG_FILE); }
// Reinicia o motor de verdade: sobe um processo novo (que espera a porta
// liberar) e encerra este. A janela recarrega sozinha quando ele volta.
function restartMotor(){
  try{ stopStream(); }catch(e){}
  try{ for (const c of capture.captureStatus()) capture.stopCapture(c.id); }catch(e){}
  const child = spawn(process.execPath, [path.join(__dirname,'server.js')], { cwd: __dirname, detached: true, stdio: 'ignore', env: { ...process.env, GOLEM_RESTART_DELAY: '900' } });
  child.unref();
  setTimeout(()=>process.exit(0), 350);
}

// Porta: 4323 por padrao. Se outra copia do Studio ja estiver segurando
// a 4323, este modulo pode ser ligado em outra porta via GOLEM_STUDIO_PORT.
const PORT_RAW = Number(process.env.GOLEM_STUDIO_PORT || 4323);
const PORT = Number.isInteger(PORT_RAW) && PORT_RAW > 0 && PORT_RAW <= 65535 ? PORT_RAW : 4323;
const ROOT = __dirname;
const MIME = { '.html': 'text/html; charset=utf-8', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon', '.mp3': 'audio/mpeg', '.json': 'application/json; charset=utf-8' };

let ffmpegProc = null;
let streamTargets = [];
let streamLog = [];

function logLine(s) {
  const clean = String(s).replace(/rtmps?:\/\/[^\s'"|]+/gi, 'rtmp://•••');
  streamLog.push(clean.slice(0, 300)); if (streamLog.length > 60) streamLog.shift();
}

let streamStopping = false;
async function startStream(targets, bitrateKbps, fps, opts) { opts = opts || {};
  if (ffmpegProc && !streamStopping) return { ok: false, error: 'Transmissão já está no ar.' };
  if (ffmpegProc && streamStopping) { try { ffmpegProc.kill('SIGKILL'); } catch (e) {} ffmpegProc = null; streamStopping = false; }
  const clean = (targets || []).filter(t => t && /^rtmps?:\/\/[^\s|\[\]'"<>]+$/.test(t.url || '')).slice(0, 3);
  if (!clean.length) return { ok: false, error: 'Nenhum endereço RTMP válido.' };
  const vb = Math.min(12000, Math.max(800, bitrateKbps || 4500));
  const outs = clean.map(t => `[f=flv]${t.url.replace(/\\/g, '\\\\').replace(/\|/g, '\\|')}`).join('|');
  const ENCODERS = ['libx264','h264_nvenc','hevc_nvenc','h264_amf','hevc_amf','h264_qsv','hevc_qsv'];
  const enc = ENCODERS.includes(opts.encoder) ? opts.encoder : 'libx264';
  const preset = ['ultrafast','veryfast','faster','medium'].includes(opts.preset) ? opts.preset : 'veryfast';
  const fpsN = fps===60?60:30;
  const keyint = Math.min(10, Math.max(1, parseInt(opts.keyintSec)||2));
  const ab = [96,128,160,192,320].includes(parseInt(opts.audioKbps)) ? parseInt(opts.audioKbps) : 160;
  const args = ['-hide_banner', '-loglevel', 'warning', '-i', 'pipe:0',
    '-c:v', enc, ...(enc==='libx264' ? ['-preset', preset] : []), '-pix_fmt', 'yuv420p',
    '-b:v', vb + 'k', '-maxrate', vb + 'k', '-bufsize', (vb * 2) + 'k',
    '-g', String(fpsN*keyint), '-keyint_min', String(fpsN*keyint), '-sc_threshold', '0',
    '-r', String(fpsN), '-c:a', 'aac', '-b:a', ab + 'k', '-ar', '44100',
    '-map', '0:v', '-map', '0:a?', '-f', 'tee', outs];
  let proc;
  try {
    proc = spawn('ffmpeg', args, { stdio: ['pipe', 'ignore', 'pipe'] });
  } catch (e) { return { ok: false, error: 'ffmpeg não encontrado: ' + e.message }; }
  ffmpegProc = proc; streamStopping = false;
  streamTargets = clean.map(t => t.name || 'RTMP');
  streamLog = [];
  proc.stderr.on('data', d => logLine(d.toString().trim()));
  proc.stdin.on('error', () => {});
  // spawn nao lanca quando o ffmpeg nao existe: o erro vem async. Espera
  // um instante para nao dizer "ao vivo" sem ffmpeg (botao tem que fazer
  // o que promete).
  const early = await new Promise(resolve => {
    const to = setTimeout(() => resolve(null), 400);
    proc.once('error', e => { clearTimeout(to); resolve(e); });
    proc.once('close', code => { clearTimeout(to); resolve(new Error('ffmpeg encerrou na largada (código ' + code + ')')); });
  });
  proc.on('error', e => { logLine('ERRO ffmpeg: ' + e.message); if (ffmpegProc === proc) { ffmpegProc = null; streamTargets = []; } });
  proc.on('close', code => { logLine('ffmpeg encerrou (código ' + code + ')'); if (ffmpegProc === proc) { ffmpegProc = null; streamTargets = []; streamStopping = false; } });
  if (early) {
    if (ffmpegProc === proc) { ffmpegProc = null; streamTargets = []; }
    try { proc.kill('SIGKILL'); } catch (e) {}
    return { ok: false, error: 'Não consegui ligar o ffmpeg: ' + early.message };
  }
  return { ok: true, targets: streamTargets };
}

function stopStream() {
  if (!ffmpegProc || streamStopping) return { ok: false, error: 'Nenhuma transmissão no ar.' };
  streamStopping = true;
  try { ffmpegProc.stdin.end(); } catch (e) {}
  const p = ffmpegProc;
  setTimeout(() => { try { p.kill('SIGKILL'); } catch (e) {} }, 3000).unref?.();
  streamTargets = [];
  return { ok: true };
}

// Controle pelo celular (Stream Deck grátis): estado publicado pelo estúdio,
// comandos vindos do celular na mesma Wi-Fi. Ações sensíveis (atualizar,
// reiniciar, transmitir, chaves) continuam só neste PC (localhost).
let controlState = { scenes: [], layout: [], live: false, rec: false, cur: 0 };
let controlStateAt = 0;
// Atualizacao automatica OBRIGATORIA (v0.10.7): pacote novo na pasta local
// aplica e reinicia SOZINHO, sem apertar botao. Os botoes Atualizar e
// Reiniciar ficam so como reserva/forca. Seguranca: nunca no meio de
// transmissao, gravacao ou compartilhamento — espera ficar seguro
// (ao abrir o app ja e seguro) e avisa na tela pelo /api/status.
let autoUpdatePending = null;
let applyingUpdate = false;
function autoUpdateSafe(){
  if (ffmpegProc && !streamStopping) return false;
  if (capture.captureStatus().some(c=>!c.dead)) return false;
  const fresh = Date.now() - controlStateAt < 15000;
  if (fresh && (controlState.live || controlState.rec)) return false;
  return true;
}
async function autoUpdateCheck(reason){
  if (applyingUpdate) return;
  try{
    const info = await update.checkUpdate(VERSION, updateUrl(), updateOpts());
    if (!info.ok || !info.available) { autoUpdatePending = null; return; }
    const failed = readConfig().autoUpdateFailed;
    if (failed && failed.version === info.latest && failed.sha256 === info.sha256) {
      autoUpdatePending = { version: info.latest, failed: true, error: failed.error || '' };
      return; // nao repete sozinho pacote que ja falhou; botao Atualizar forca
    }
    // Nao aplica sozinho no motor: na abertura a tela obrigatoria pede o
    // clique do usuario; com o app aberto, a tela aplica e reinicia sozinha
    // quando ficar seguro. Aqui so registra o pendente para a tela.
    autoUpdatePending = { version: info.latest, source: info.source, waiting: !autoUpdateSafe() };
  }catch(e){ /* sem pacote/sem rede: tenta de novo no proximo ciclo */ }
}
let controlCmds = [];
function isLocal(req){ const a = req.socket.remoteAddress || ''; return a==='127.0.0.1' || a==='::1' || a==='::ffff:127.0.0.1'; }
function originAllowed(req){
  const o = req.headers.origin;
  if (!o) return true; // app/casca/curl: sem Origin
  try {
    const h = new URL(o).hostname.toLowerCase();
    return h==='localhost' || h==='::1' || h.endsWith('.local') ||
      /^127\./.test(h) || /^10\./.test(h) || /^192\.168\./.test(h) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(h);
  } catch (e) { return false; } // 'null' (iframe sandboxed/file) nao comanda
}
function lanAddresses(){
  const os = require('os'); const out = [];
  for (const list of Object.values(os.networkInterfaces()))
    for (const n of list || []) if (n.family==='IPv4' && !n.internal) out.push(n.address);
  return out;
}
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  // CORS liberado: a casca (janela do app) consulta /api/status de outra
  // origem; sem isso o navegador bloqueia a resposta, a casca acha que o
  // motor esta fora do ar e tenta ligar outro (EADDRINUSE na 4323).
  const send = (code, obj) => {
    if (res.headersSent || res.writableEnded) return;
    const headers = { 'Content-Type': 'application/json', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' };
    // CORS aberto so no /api/status (a casca consulta de outra origem).
    // No resto, so ecoa origem local/rede local: site de fora nao le nem
    // comanda o motor pelo navegador.
    if (url.pathname === '/api/status') headers['Access-Control-Allow-Origin'] = '*';
    else if (req.headers.origin && originAllowed(req)) headers['Access-Control-Allow-Origin'] = req.headers.origin;
    res.writeHead(code, headers); res.end(JSON.stringify(obj));
  };
  if (req.method === 'OPTIONS') return send(200, { ok: true });
  const SENSITIVE = ['/api/restart','/api/update/apply','/api/update/check','/api/config','/api/stream/start','/api/stream/chunk','/api/stream/stop','/api/tts-state'];
  if ((SENSITIVE.includes(url.pathname) || url.pathname.startsWith('/api/capture/')) && !isLocal(req)) return send(403, { ok:false, error:'Só neste PC.' });
  if ((SENSITIVE.includes(url.pathname) || url.pathname.startsWith('/api/capture/') ||
       url.pathname === '/api/control/cmd' || url.pathname === '/api/control/state') && !originAllowed(req))
    return send(403, { ok:false, error:'Origem não permitida.' });
  if (url.pathname === '/api/lan') return send(200, { ok:true, addresses: lanAddresses(), port: PORT });
  if (url.pathname === '/api/control/state' && req.method === 'GET') return send(200, { ok:true, state: controlState });
  if (url.pathname === '/api/control/state' && req.method === 'POST') {
    if (!isLocal(req)) return send(403, { ok:false });
    let body=''; req.on('data',c=>{body+=c; if(body.length>60000) req.destroy();});
    req.on('end',()=>{ try{ controlState = JSON.parse(body); controlStateAt = Date.now(); send(200,{ok:true}); }catch(e){ send(400,{ok:false}); } });
    return;
  }
  if (url.pathname === '/api/control/cmd' && req.method === 'POST') {
    let body=''; req.on('data',c=>{body+=c; if(body.length>4000) req.destroy();});
    req.on('end',()=>{ try{ const j=JSON.parse(body);
      if (['scene','toggle','fx','rec','live','marker'].includes(j.action)) controlCmds.push(j);
      send(200,{ok:true}); }catch(e){ send(400,{ok:false}); } });
    return;
  }
  if (url.pathname === '/api/control/cmds') {
    if (!isLocal(req)) return send(403, { ok:false });
    const cmds = controlCmds; controlCmds = []; return send(200, { ok:true, cmds });
  }
  if (url.pathname === '/controle') {
    res.writeHead(200, { 'Content-Type':'text/html; charset=utf-8', 'Cache-Control':'no-store' });
    return res.end(CONTROL_HTML);
  }

  if (url.pathname === '/api/status') return send(200, { app: 'golem-studio', version: VERSION, streaming: !!ffmpegProc && !streamStopping, targets: streamTargets, log: streamLog.slice(-8), autoUpdatePending, applyingUpdate });

  if (url.pathname === '/api/config' && req.method === 'GET') { const c = readConfig(); return send(200, { ok: true, version: VERSION, updateUrl: updateUrl(), newsBar: c.newsBar || null }); }
  if (url.pathname === '/api/config' && req.method === 'POST') {
    let body=''; req.on('data',c=>{body+=c; if(body.length>20000) req.destroy();});
    req.on('end',()=>{ try{ const j=JSON.parse(body); const c=readConfig();
      if (typeof j.updateUrl==='string') {
        const u = j.updateUrl.trim();
        if (u && !/^https?:\/\/[^\s]+$/.test(u)) return send(400,{ok:false,error:'Endereço de atualização inválido (use http/https ou deixe vazio).'});
        c.updateUrl = u;
      }
      if (j.newsBar && typeof j.newsBar === 'object'
          && ['open','min','closed'].includes(j.newsBar.state)
          && typeof j.newsBar.version === 'string' && j.newsBar.version.length <= 20) {
        c.newsBar = { state: j.newsBar.state, version: j.newsBar.version };
      }
      try { writeConfig(c); } catch (e) { return send(500,{ok:false,error:'Não consegui gravar a configuração: ' + e.message}); }
      send(200,{ok:true,updateUrl:c.updateUrl||'',newsBar:c.newsBar||null});
    }catch(e){ send(400,{ok:false,error:'Pedido inválido.'}); } });
    return;
  }
  if (url.pathname === '/api/restart' && req.method === 'POST') {
    req.resume(); send(200, { ok: true, restarting: true }); restartMotor(); return;
  }
  if (url.pathname === '/api/update/check') {
    update.checkUpdate(VERSION, updateUrl(), updateOpts())
      .then(r=>send(200,r)).catch(e=>send(200,{ok:false,current:VERSION,error:e.message}));
    return;
  }
  if (url.pathname === '/api/update/apply' && req.method === 'POST') {
    req.resume();
    (async()=>{ try{
      if (applyingUpdate) return send(200,{ok:false,error:'Atualização já está sendo aplicada sozinha. Aguarde o reinício.'});
      applyingUpdate = true;
      const info = await update.checkUpdate(VERSION, updateUrl(), updateOpts());
      if (!info.ok || !info.available) { applyingUpdate = false; return send(200,{ok:false,error:'Nenhuma versão nova disponível.'}); }
      const r = await update.applyUpdate({ baseDir: __dirname, manifest: info });
      const c = readConfig(); delete c.autoUpdateFailed; writeConfig(c);
      send(200,{ok:true,version:r.version,files:r.files,restarting:true});
      restartMotor();
    }catch(e){ applyingUpdate = false; send(200,{ok:false,error:e.message}); } })();
    return;
  }
  if (url.pathname === '/api/stream/start' && req.method === 'POST') {
    let body = '';
    req.on('data', c => { body += c; if (body.length > 20000) req.destroy(); });
    req.on('end', () => {
      try { const j = JSON.parse(body); startStream(j.targets, j.bitrateKbps, j.fps, j).then(r => send(200, r)); }
      catch (e) { send(400, { ok: false, error: 'Pedido inválido.' }); }
    });
    return;
  }
  if (url.pathname === '/api/stream/chunk' && req.method === 'POST') {
    if (!ffmpegProc || streamStopping) { req.resume(); return send(409, { ok: false, error: 'Transmissão não iniciada.' }); }
    req.pipe(ffmpegProc.stdin, { end: false });
    req.on('end', () => send(200, { ok: true }));
    req.on('error', () => { try { send(500, { ok: false }); } catch (e) {} });
    return;
  }
  if (url.pathname === '/api/stream/stop' && req.method === 'POST') { req.resume(); return send(200, stopStream()); }



  // Captura de tela/janela pelo motor local (sem aviso do navegador)
  if (url.pathname === '/api/capture/list') {
    capture.listCapture().then(r=>send(200,r)).catch(e=>send(200,{ok:false,error:e.message}));
    return;
  }
  if (url.pathname === '/api/capture/start' && req.method === 'POST') {
    let body=''; req.on('data',c=>{body+=c; if(body.length>20000) req.destroy();});
    req.on('end',()=>{ try{ const j=JSON.parse(body);
      capture.startCapture(j).then(r=>send(200,r)).catch(e=>send(200,{ok:false,error:e.message}));
    }catch(e){ send(400,{ok:false,error:'Pedido inválido.'}); } });
    return;
  }
  if (url.pathname === '/api/capture/stream') return capture.streamCapture(url.searchParams.get('id')||'', res);
  if (url.pathname === '/api/capture/audio') return capture.streamAudio(url.searchParams.get('id')||'', res);
  if (url.pathname === '/api/capture/stop' && req.method === 'POST') {
    let body=''; req.on('data',c=>{body+=c; if(body.length>4000) req.destroy();});
    req.on('end',()=>{ try{ send(200, capture.stopCapture(JSON.parse(body).id||'')); }
      catch(e){ send(400,{ok:false}); } });
    return;
  }
  if (url.pathname === '/api/capture/status') return send(200,{ok:true,captures:capture.captureStatus()});

  // Ponte com o Golem TTS (chat/presentes/meta/ranking/enquete), só leitura local
  if (url.pathname === '/api/tts-state') {
    const req2 = http.get('http://127.0.0.1:' + (Number(process.env.GOLEM_TTS_PORT) || 4322) + '/api/overlay-state', r2 => {
      let body = '';
      r2.on('data', c => { body += c; if (body.length > 200000) req2.destroy(); });
      r2.on('end', () => {
        try { send(200, { ok: true, state: JSON.parse(body) }); }
        catch (e) { send(200, { ok: false, error: 'Resposta inválida do Golem TTS.' }); }
      });
    });
    req2.on('error', () => send(200, { ok: false, error: 'Golem TTS fechado.' }));
    req2.setTimeout(2500, () => { req2.destroy(); });
    return;
  }

  // Arquivos da interface: lista fechada (pagina, foto, icone e artes).
  // O resto da pasta (motor, lib, config, logs, backups) nao vai para a rede.
  let file = url.pathname === '/' ? '/index.html' : url.pathname;
  try { file = decodeURIComponent(file); } catch (e) { res.writeHead(400); return res.end('Pedido inválido'); }
  const allowed = file === '/index.html' || file === '/golem-foto.jpg' || file === '/golem.ico' ||
    /^\/artes\/[a-z0-9-]+\.webp$/i.test(file) ||
    file === '/sons/manifest.json' || /^\/sons\/[a-z0-9-]+\.mp3$/i.test(file);
  const full = path.join(ROOT, path.normalize(file));
  if (!allowed || !full.startsWith(ROOT + path.sep) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
    res.writeHead(404); return res.end('Não encontrado');
  }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(full)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(full).pipe(res);
});

const CONTROL_HTML = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Golem Controle</title>
<style>body{margin:0;font-family:system-ui,sans-serif;background:#160711;color:#f8ecf4;padding:14px}
h1{font-size:20px}h2{font-size:13px;text-transform:uppercase;letter-spacing:1px;color:#f0abfc}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}button{padding:20px 10px;font-size:16px;border-radius:14px;
border:1px solid #47203a;background:#2a1224;color:#f8ecf4}button.on{background:linear-gradient(90deg,#dc2626,#9333ea);font-weight:800}
small{color:#c9a3ba}</style></head><body>
<h1>🎛️ Golem Controle</h1><small id="st">conectando ao estúdio…</small>
<h2>Cenas</h2><div class="grid" id="scenes"></div>
<h2>Overlays</h2><div class="grid" id="layout"></div>
<h2>Ações</h2><div class="grid">
<button onclick="cmd('fx','confete')">🎉 Confete</button><button onclick="cmd('marker','')">🚩 Marcar momento</button>
<button id="recBtn" onclick="cmd('rec','')">⏺ Gravar</button><button id="liveBtn" onclick="cmd('live','')">🔴 Live</button></div>
<script>
async function cmd(a,arg){await fetch('/api/control/cmd',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:a,arg})});setTimeout(load,400)}
async function load(){try{const r=await (await fetch('/api/control/state')).json();const s=r.state;
document.getElementById('st').textContent=s.live?'🔴 AO VIVO':'conectado ao Golem Studio';
const esc=t=>String(t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
document.getElementById('scenes').innerHTML=s.scenes.map((n,i)=>'<button class="'+(i===s.cur?'on':'')+'" onclick="cmd(\'scene\','+i+')">'+esc(n)+'</button>').join('');
document.getElementById('layout').innerHTML=(s.layout||[]).map(x=>'<button class="'+(x.visible?'on':'')+'" data-tid="'+esc(x.id)+'">'+esc(x.name)+'</button>').join('')||'<small>sem layout ainda</small>';
document.querySelectorAll('[data-tid]').forEach(b=>b.onclick=()=>cmd('toggle',b.dataset.tid));
document.getElementById('recBtn').className=s.rec?'on':'';
document.getElementById('liveBtn').className=s.live?'on':'';
}catch(e){document.getElementById('st').textContent='sem conexão com o estúdio'}}
load();setInterval(load,2500);
</script></body></html>`;
const delay = parseInt(process.env.GOLEM_RESTART_DELAY||'0',10)||0;
let listenTries = 0;
server.on('error', e => {
  if (e.code === 'EADDRINUSE' && listenTries < 20) {
    listenTries++;
    setTimeout(() => server.listen(PORT, '0.0.0.0'), 400);
  } else console.error('Golem Studio: erro no motor: ' + e.message);
});
setTimeout(()=>server.listen(PORT, '0.0.0.0', () => {
  console.log('Golem Studio em http://localhost:' + PORT);
  // Ao abrir: registra atualizacao pendente (GitHub ou pasta local); a
  // tela obrigatoria de abertura pede o clique e aplica + reinicia.
  setTimeout(()=>autoUpdateCheck('ao abrir'), 6000);
  setInterval(()=>autoUpdateCheck('periodico'), 5*60*1000);
}), delay);
