// Local focus room (SPEC §14, phase 13): the Worker on :8787 with made-up logins,
// the page on :5174 with hot reload. Open e.g.
//   http://localhost:5174/?name=Ann   and   http://localhost:5174/?name=Bo
// Set ROOM_FOCUS_SECONDS=20 for a 20-second pomodoro.
import { spawn } from 'node:child_process';

const vars = ['--var', 'DEV_MODE:1'];
if (process.env.ROOM_FOCUS_SECONDS) vars.push('--var', `DEV_FOCUS_SECONDS:${process.env.ROOM_FOCUS_SECONDS}`);
const run = (args) => spawn(process.execPath, args, { stdio: 'inherit' });
const children = [
  run(['node_modules/wrangler/bin/wrangler.js', 'dev', '-c', 'worker/wrangler.jsonc', '--port', '8787', ...vars]),
  run(['node_modules/vite/bin/vite.js', '-c', 'vite.activity.config.ts']),
];
const stop = () => children.forEach((c) => c.kill());
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
children.forEach((c) => c.on('exit', stop));
