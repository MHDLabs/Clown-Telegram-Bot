import { readdir, readFile, stat } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = fileURLToPath(new URL('../', import.meta.url));
const runtimeRoot = join(root, 'tgcloud');
const runtimeFiles = [];

async function walk(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) await walk(path);
    else if (entry.isFile()) runtimeFiles.push(path);
  }
}

await walk(runtimeRoot);
if (!runtimeFiles.length) throw new Error('No Telegram Serverless runtime modules found.');

for (const path of runtimeFiles) {
  const name = relative(root, path);
  if (!name.endsWith('.js')) throw new Error('Runtime files must be plain JavaScript: ' + name);
  const code = await readFile(path, 'utf8');

  if (/\b(?:process|Buffer|require|setTimeout|setInterval|globalThis|Deno|Bun)\b/.test(code)) {
    throw new Error('Unsupported runtime API in ' + name);
  }
  if (/\bimport\s*\(/.test(code)) {
    throw new Error('Dynamic imports are not supported in Telegram runtime modules: ' + name);
  }

  const imports = [
    ...code.matchAll(/\bfrom\s*['"]([^'"]+)['"]|\bimport\s*['"]([^'"]+)['"]/g),
  ];
  for (const match of imports) {
    const specifier = match[1] ?? match[2];
    if (specifier === 'sdk' || specifier.startsWith('sdk/')) continue;
    if (!specifier.startsWith('./') && !specifier.startsWith('../')) {
      throw new Error('Unsupported runtime dependency "' + specifier + '" in ' + name);
    }
    const target = resolve(dirname(path), specifier);
    if (!target.startsWith(runtimeRoot + '/') || !target.endsWith('.js')) {
      throw new Error('Runtime imports must stay inside tgcloud and end in .js: ' + name);
    }
    try {
      await stat(target);
    } catch {
      throw new Error('Missing runtime import "' + specifier + '" in ' + name);
    }
  }

  const result = spawnSync(process.execPath, ['--check', path], { encoding: 'utf8' });
  if (result.status !== 0) {
    throw new Error('JavaScript syntax check failed for ' + name + '\n' + result.stderr);
  }
}

for (const directory of ['handlers', 'tasks']) {
  for (const entry of await readdir(join(runtimeRoot, directory), { withFileTypes: true })) {
    if (entry.isDirectory()) throw new Error('Telegram ' + directory + ' modules must be flat.');
  }
}

console.log('Validated ' + runtimeFiles.length + ' Telegram Serverless JavaScript modules.');
