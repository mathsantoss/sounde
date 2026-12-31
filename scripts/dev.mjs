import { spawn } from 'node:child_process';

const services = [
  {
    name: 'API',
    color: '\x1b[35m',
    command: 'npm',
    args: ['run', 'dev', '--workspace=@sounde/backend'],
  },
  {
    name: 'WEB',
    color: '\x1b[36m',
    command: 'npm',
    args: ['run', 'dev', '--workspace=@sounde/frontend'],
  },
];

const reset = '\x1b[0m';
const children = [];
let shuttingDown = false;

function prefixStream(stream, label, color, output) {
  let buffer = '';
  stream.on('data', (chunk) => {
    buffer += chunk.toString();
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      output.write(`${color}[${label}]${reset} ${line}\n`);
    }
  });
  stream.on('end', () => {
    if (buffer.length > 0) {
      output.write(`${color}[${label}]${reset} ${buffer}\n`);
    }
  });
}

function shutdown(exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) {
    if (!child.killed) {
      child.kill('SIGTERM');
    }
  }
  setTimeout(() => process.exit(exitCode), 250).unref();
}

for (const svc of services) {
  const child = spawn(svc.command, svc.args, {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, FORCE_COLOR: '1' },
  });

  prefixStream(child.stdout, svc.name, svc.color, process.stdout);
  prefixStream(child.stderr, svc.name, svc.color, process.stderr);

  child.on('exit', (code) => {
    if (!shuttingDown && code !== 0) {
      process.stderr.write(`${svc.color}[${svc.name}]${reset} encerrou com código ${code}\n`);
      shutdown(code ?? 1);
    }
  });

  children.push(child);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
