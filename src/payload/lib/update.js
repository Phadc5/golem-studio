'use strict';
// Atualização do Golem Studio sem baixar zip na mão e sem rodar instalador.
// O app consulta um manifesto JSON num endereço configurável:
//   { "version": "0.5.0", "url": "https://.../GolemTTS-0.5.0.zip.b64",
//     "encoding": "base64", "sha256": "<hex do zip>", "size": 123456,
//     "notes": "o que mudou" }
// Fluxo recorrente aprovado: pacote local no proprio PC
// (Downloads/GolemStudio-Atualizacoes) OU GitHub Phadc5/golem-studio
// (atualizacao.json + atualizacoes/GolemStudio-<versao>.zip.b64).
// Cada versao nova publicada la atualiza o PC de quem tiver o app:
// tela obrigatoria na abertura, clique, aplica e reinicia. Sem chaves.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');

function parseVersion(v) {
  return String(v || '0').trim().replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
}
function compareVersion(a, b) {
  const pa = parseVersion(a); const pb = parseVersion(b);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) < (pb[i] || 0) ? -1 : 1;
  }
  return 0;
}

async function fetchJson(url) {
  const r = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(6000) });
  if (!r.ok) throw new Error('endereço de atualização respondeu ' + r.status);
  return r.json();
}


// Pastas locais onde o pacote novo pode estar (nesta ordem).
function localUpdateDirs(baseDir, extraDir) {
  const os = require('os');
  const dirs = [];
  if (extraDir) dirs.push(extraDir);
  const home = os.homedir();
  dirs.push(path.join(home, 'Downloads', 'GolemStudio-Atualizacoes'));
  if (baseDir) dirs.push(path.join(baseDir, 'atualizacoes'));
  return [...new Set(dirs)];
}

function readLocalManifest(dir) {
  try {
    const m = JSON.parse(fs.readFileSync(path.join(dir, 'atualizacao.json'), 'utf8'));
    if (!m || !m.version) return null;
    const fileName = String(m.file || m.url || '').split(/[\\/]/).pop();
    if (!fileName) return null;
    const pkg = path.join(dir, fileName);
    if (!fs.existsSync(pkg)) return null;
    return { manifest: m, dir, pkg };
  } catch (e) { return null; }
}

function manifestInfo(currentVersion, m, source, localPath) {
  return {
    ok: true, configured: true, source, current: currentVersion,
    latest: String(m.version), available: compareVersion(m.version, currentVersion) > 0,
    url: String(m.url || ''), localPath: localPath || '',
    encoding: String(m.encoding || '').toLowerCase(),
    sha256: String(m.sha256 || '').toLowerCase(),
    size: Number(m.size) || 0, notes: String(m.notes || ''),
  };
}

// Local primeiro se for mais novo; senao GitHub (endereco padrao no server).
async function checkUpdate(currentVersion, manifestUrl, opts = {}) {
  const dirs = localUpdateDirs(opts.baseDir, opts.localDir);
  let localFound = null;
  for (const dir of dirs) {
    const found = readLocalManifest(dir);
    if (found) { localFound = manifestInfo(currentVersion, found.manifest, 'local', found.pkg); localFound.localDir = dir; break; }
  }
  if (manifestUrl) {
    try {
      const m = await fetchJson(manifestUrl);
      if (!m || !m.version || !m.url) throw new Error('manifesto de atualização inválido (faltam version/url)');
      const online = manifestInfo(currentVersion, m, 'online', '');
      if (!localFound) return online;
      if (compareVersion(online.latest, localFound.latest) > 0) return online;
      if (localFound.available) return localFound;
      return online.available ? online : localFound;
    } catch (e) { if (!localFound) throw e; }
  }
  if (localFound && localFound.available) return localFound;
  if (localFound) return localFound; // pacote local existe, mas não é mais novo
  return { ok: true, configured: true, source: 'local', current: currentVersion, latest: currentVersion,
    available: false, localDir: dirs[0],
    notes: 'Nenhum pacote novo na pasta local de atualizações ainda.' };
}

const MAX_PACKAGE = 200 * 1024 * 1024;
async function download(url) {
  const r = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error('download da atualização respondeu ' + r.status);
  const len = Number(r.headers.get('content-length')) || 0;
  if (len > MAX_PACKAGE) throw new Error('pacote de atualização grande demais — recusado');
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length > MAX_PACKAGE) throw new Error('pacote de atualização grande demais — recusado');
  return buf;
}

// Leitor de ZIP mínimo (stored + deflate), sem dependências.
function unzipEntries(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('arquivo baixado não é um zip válido');
  const count = buf.readUInt16LE(eocd + 10);
  if (count > 500) throw new Error('pacote de atualização com arquivos demais — recusado');
  let off = buf.readUInt32LE(eocd + 16);
  const entries = [];
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(off) !== 0x02014b50) throw new Error('zip corrompido (diretório central)');
    const method = buf.readUInt16LE(off + 10);
    const compSize = buf.readUInt32LE(off + 20);
    const nameLen = buf.readUInt16LE(off + 28);
    const extraLen = buf.readUInt16LE(off + 30);
    const commentLen = buf.readUInt16LE(off + 32);
    const localOff = buf.readUInt32LE(off + 42);
    const name = buf.toString('utf8', off + 46, off + 46 + nameLen).replace(/\\/g, '/');
    entries.push({ name, method, compSize, localOff });
    off += 46 + nameLen + extraLen + commentLen;
  }
  return entries.map((e) => {
    if (e.name.endsWith('/')) return { name: e.name, data: null };
    if (buf.readUInt32LE(e.localOff) !== 0x04034b50) throw new Error('zip corrompido (arquivo local)');
    const nameLen = buf.readUInt16LE(e.localOff + 26);
    const extraLen = buf.readUInt16LE(e.localOff + 28);
    const start = e.localOff + 30 + nameLen + extraLen;
    if (e.compSize > 50 * 1024 * 1024) throw new Error('arquivo grande demais no pacote — recusado');
    const comp = buf.subarray(start, start + e.compSize);
    let data;
    if (e.method === 0) data = Buffer.from(comp);
    else if (e.method === 8) data = zlib.inflateRawSync(comp);
    else throw new Error('zip com método de compressão não suportado: ' + e.method);
    return { name: e.name, data };
  });
}

// config do usuário e a casca nativa (exe em uso fica travado no Windows;
// ela só troca pelo instalador, o botão Atualizar mexe no app/motor).
const PRESERVE = new Set(['config.json', 'GolemStudio.exe','motor.pid','motor.log','motor-erro.log', 'resources.neu', 'capture-debug.log']);
function isPreserved(rel) {
  const parts = rel.split('/');
  return PRESERVE.has(rel) || parts[0] === 'node_modules' || parts[0].startsWith('.backup') || parts[0] === '.update' || parts[0] === '.config-backups';
}

// Acha a raiz do app dentro do zip: aceita zip com arquivos na raiz,
// com pasta única, ou com payload/ (formato do instalador).
function findRoot(entries) {
  const names = entries.filter((e) => e.data).map((e) => e.name);
  if (names.includes('server.js')) return '';
  if (names.includes('payload/server.js')) return 'payload/';
  const tops = [...new Set(names.map((n) => n.split('/')[0]))];
  if (tops.length === 1 && names.includes(tops[0] + '/server.js')) return tops[0] + '/';
  if (tops.length === 1 && names.includes(tops[0] + '/payload/server.js')) return tops[0] + '/payload/';
  throw new Error('pacote de atualização sem server.js reconhecível');
}

function copyTree(src, dst, skip) {
  for (const ent of fs.readdirSync(src, { withFileTypes: true })) {
    const rel = path.relative(skip.base, path.join(src, ent.name)).split(path.sep).join('/');
    if (skip.fn(rel)) continue;
    const s = path.join(src, ent.name); const d = path.join(dst, ent.name);
    if (ent.isDirectory()) { fs.mkdirSync(d, { recursive: true }); copyTree(s, d, skip); }
    else if (ent.isFile()) { fs.mkdirSync(path.dirname(d), { recursive: true }); fs.copyFileSync(s, d); }
  }
}

/**
 * Baixa, valida e aplica a atualização sobre baseDir.
 * Retorna {version, backupDir}. Lança erro sem aplicar nada se a validação
 * falhar; se a cópia falhar no meio, restaura o backup antes de lançar.
 */
async function applyUpdate({ baseDir, manifest, fetchImpl = download }) {
  if (!manifest || (!manifest.url && !manifest.localPath)) throw new Error('manifesto sem pacote para aplicar');
  if (!/^[a-f0-9]{64}$/.test(manifest.sha256 || '')) throw new Error('manifesto sem sha256 válido — atualização recusada por segurança');
  if (manifest.localPath && fs.statSync(manifest.localPath).size > MAX_PACKAGE) {
    throw new Error('pacote de atualização grande demais — recusado');
  }
  let buf = manifest.localPath ? fs.readFileSync(manifest.localPath) : await fetchImpl(manifest.url);
  // Trava contra decodificacao em dobro (erro dos 75 bytes, 2026-12-24):
  // se os bytes ja sao um zip (PK\x03\x04), nao decodifica de novo,
  // mesmo que a URL termine em .b64.
  const jaZip = buf.length > 4 && buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 3 && buf[3] === 4;
  if (!jaZip && (manifest.encoding === 'base64' || /\.b64($|\?)/.test(manifest.url || '') ||
      /\.b64$/i.test(manifest.localPath || ''))) {
    buf = Buffer.from(buf.toString('utf8').replace(/\s+/g, ''), 'base64');
  }
  if (manifest.size && buf.length !== manifest.size) {
    throw new Error(`tamanho baixado (${buf.length}) difere do manifesto (${manifest.size}) — nada foi aplicado`);
  }
  const hash = crypto.createHash('sha256').update(buf).digest('hex');
  if (hash !== manifest.sha256) throw new Error('SHA-256 não confere — pacote recusado, nada foi aplicado');

  const entries = unzipEntries(buf);
  const root = findRoot(entries);
  const files = entries.filter((e) => e.data && e.name.startsWith(root))
    .map((e) => ({ rel: e.name.slice(root.length), data: e.data }))
    .filter((f) => f.rel && !f.rel.split('/').includes('..') && !path.isAbsolute(f.rel) &&
      !/^[a-zA-Z]:/.test(f.rel) && !f.rel.startsWith('/') && !isPreserved(f.rel));
  if (!files.some((f) => f.rel === 'server.js') || !files.some((f) => f.rel === 'index.html')) {
    throw new Error('pacote incompleto (faltam server.js/index.html) — nada foi aplicado');
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupDir = path.join(baseDir, '.backup-' + stamp);
  fs.mkdirSync(backupDir, { recursive: true });
  copyTree(baseDir, backupDir, { base: baseDir, fn: isPreserved });

  try {
    for (const f of files) {
      const dest = path.join(baseDir, f.rel);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, f.data);
    }
  } catch (err) {
    // Volta atrás: restaura o backup por cima.
    try { copyTree(backupDir, baseDir, { base: backupDir, fn: () => false }); } catch {}
    throw new Error('falha ao aplicar (' + err.message + '); versão anterior restaurada do backup');
  }
  // Poda backups antigos (mantem os 3 mais novos) para nao encher o disco.
  try {
    const olds = fs.readdirSync(baseDir).filter((n) => n.startsWith('.backup-')).sort();
    for (const n of olds.slice(0, Math.max(0, olds.length - 3))) {
      fs.rmSync(path.join(baseDir, n), { recursive: true, force: true });
    }
  } catch {}
  return { version: manifest.version || manifest.latest, backupDir, files: files.length };
}

module.exports = { parseVersion, compareVersion, checkUpdate, applyUpdate, unzipEntries, findRoot, localUpdateDirs };
