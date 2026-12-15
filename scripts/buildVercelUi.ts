import { execSync } from 'node:child_process';

const env = { ...process.env, VITE_APP_TARGET: 'vercel' };
execSync('npm --prefix static/app run build && npm --prefix static/issue-panel run build', {
  stdio: 'inherit',
  env,
});
