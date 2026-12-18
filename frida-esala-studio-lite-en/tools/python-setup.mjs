// Frida Esala Studio · installs the skill's Python environment (.venv), on Mac and Windows.
// Run by `npm run python`.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const racine = join(dirname(fileURLToPath(import.meta.url)), '..');
const win = process.platform === 'win32';
const paquets = ['edge-tts'];

function essaie(cmd, args) {
  const r = spawnSync(cmd, [...args, '--version'], { encoding: 'utf8' });
  return r.status === 0 && /Python 3/.test((r.stdout || '') + (r.stderr || ''));
}
const candidats = win ? [['py', ['-3']], ['python', []], ['python3', []]] : [['python3', []], ['python', []]];
const py = candidats.find(([c, a]) => essaie(c, a));
if (!py) {
  console.error(win
    ? 'Python 3 not found. Install it with: winget install Python.Python.3.12 (then reopen the terminal).'
    : 'Python 3 not found. Install it with: brew install python');
  process.exit(1);
}
const venv = join(racine, '.venv');
const pyVenv = win ? join(venv, 'Scripts', 'python.exe') : join(venv, 'bin', 'python3');
if (!existsSync(pyVenv)) {
  console.log('Creating the Python environment…');
  const r = spawnSync(py[0], [...py[1], '-m', 'venv', venv], { stdio: 'inherit' });
  if (r.status !== 0) process.exit(r.status || 1);
}
console.log('Installing: ' + paquets.join(', ') + '…');
const r = spawnSync(pyVenv, ['-m', 'pip', 'install', '--quiet', '--upgrade', 'pip', ...paquets], { stdio: 'inherit' });
if (r.status !== 0) {
  if (!win) console.error('If cairo fails on Mac: brew install cairo pkg-config, then run npm run python again.');
  process.exit(r.status || 1);
}
console.log('Python ready: ' + pyVenv);
