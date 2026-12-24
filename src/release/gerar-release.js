'use strict';
// Gera o pacote de atualização do Golem Studio (mesmo mecanismo do Golem TTS).
// Uso LOCAL (padrão, sem publicar): node gerar-release.js local ["notas"]
//   -> release/dist-local/atualizacao.json + GolemStudio-<versão>.zip
//      (copiar os dois para Downloads/GolemStudio-Atualizacoes;
//       o usuario so aperta Atualizar no app)
// Uso online (SO com aprovacao do mantenedor): node gerar-release.js <owner/repo> ["notas"]
// Saída em release/dist/: GolemStudio-<versão>.zip + .zip.b64 + atualizacao.json
// Publicação (SO com aprovacao do mantenedor e repositório que ele disser):
// subir atualizacao.json (raiz) e atualizacoes/GolemStudio-<versão>.zip.b64
// pela conexão oficial do GitHub (só sobe texto, por isso base64).
// O botão "Atualizar" lê o endereço salvo em Ajustes, ex.:
// https://raw.githubusercontent.com/<owner>/<repo>/main/atualizacao.json
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const repo = process.argv[2] || 'local';
const local = repo === 'local';
if (!local && !/^[\w.-]+\/[\w.-]+$/.test(repo)) {
  console.error('Uso: node gerar-release.js local ["notas"]  (ou <owner/repo>, so com aprovacao do mantenedor)');
  process.exit(1);
}
const notes = process.argv[3] || '';
const base = path.join(__dirname, '..');
const payload = path.join(base, 'payload');
const version = (fs.readFileSync(path.join(payload, 'server.js'), 'utf8').match(/const VERSION = '([^']+)'/) || [])[1];
if (!version) { console.error('Versão não encontrada em payload/server.js'); process.exit(1); }
const dist = path.join(__dirname, local ? 'dist-local' : 'dist');
fs.mkdirSync(dist, { recursive: true });

const zipName = `GolemStudio-${version}.zip`;
const zipPath = path.join(dist, zipName);
try { fs.unlinkSync(zipPath); } catch {}
// Zip só com o app (sem config do usuário, sem casca, sem backups/logs).
execFileSync('zip', ['-qr', zipPath, '.', '-x', 'config.json', 'node_modules/*', '.backup-*/*', 'GolemStudio.exe', 'resources.neu', 'motor.pid', 'motor.log', 'motor-erro.log'], { cwd: payload });

const buf = fs.readFileSync(zipPath);
if (!local) fs.writeFileSync(zipPath + '.b64', buf.toString('base64').replace(/(.{76})/g, '$1\n') + '\n');
const manifest = {
  version,
  ...(local ? { file: zipName } : { url: `https://raw.githubusercontent.com/${repo}/main/atualizacoes/${zipName}.b64`, encoding: 'base64' }),
  sha256: crypto.createHash('sha256').update(buf).digest('hex'),
  size: buf.length,
  notes,
};
fs.writeFileSync(path.join(dist, 'atualizacao.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log('Pacote v' + version + ' pronto em ' + dist);
console.log(' - ' + zipName + ' (' + buf.length + ' bytes)' + (local ? '' : ' + .b64'));
console.log(' - atualizacao.json (sha256 ' + manifest.sha256.slice(0, 12) + '…)');
console.log(local ? 'Copiar os dois para Downloads/GolemStudio-Atualizacoes no PC dele; o usuario so aperta Atualizar.' : 'Endereco para colar em Ajustes: https://raw.githubusercontent.com/' + repo + '/main/atualizacao.json');
