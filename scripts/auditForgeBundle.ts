import fs from 'node:fs';
import path from 'node:path';

const FORBIDDEN = ['LocalSandboxHarness', 'local-resolver', 'localHarness', '__local_resolver'];
const dirs = ['static/app/build/assets', 'static/issue-panel/build/assets'];

for (const dir of dirs) {
  if (!fs.existsSync(dir)) {
    throw new Error(`Missing Forge build directory: ${dir}. Run npm run build:ui first.`);
  }
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.js'));
  for (const file of files) {
    const content = fs.readFileSync(path.join(dir, file), 'utf8');
    for (const marker of FORBIDDEN) {
      if (content.includes(marker)) {
        throw new Error(
          `Sandbox marker "${marker}" leaked into Forge production bundle: ${path.join(dir, file)}`,
        );
      }
    }
  }
}
console.info('Forge bundle grep audit passed: zero sandbox markers in static/app/build & static/issue-panel/build.');
