import { validate } from '@forge/manifest';
import { lint, problemCount } from '@forge/lint';
import fs from 'node:fs';
import path from 'node:path';

async function main() {
  const manifestPath = path.resolve('manifest.yml');
  const manifestResult = await validate(false, manifestPath);
  if (!manifestResult.success || !manifestResult.manifestObject?.typedContent) {
    console.error('Manifest validation failed:', JSON.stringify(manifestResult.errors, null, 2));
    process.exit(1);
  }
  const manifestWarnings = (manifestResult.errors ?? []).filter((e) => e.level === 'warning');
  const manifestErrors = (manifestResult.errors ?? []).filter((e) => e.level === 'error');
  console.info(
    `Manifest schema check passed (${manifestErrors.length} errors, ${manifestWarnings.length} warnings).`,
  );
  for (const w of manifestWarnings) {
    console.warn(`[manifest warning] ${w.message}`);
  }

  const tsFiles: string[] = [];
  const walk = (dir: string) => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.ts') && !entry.name.endsWith('.d.ts')) {
        tsFiles.push(path.relative(process.cwd(), full).replaceAll('\\', '/'));
      }
    }
  };
  walk('src');

  if (tsFiles.length > 0) {
    const logger = {
      info: (msg: string) => console.info(msg),
      warn: (msg: string) => console.warn(msg),
      error: (msg: string) => console.error(msg),
      debug: () => undefined,
      trace: () => undefined,
    };
    const statsigService = {
      getFeatureFlag: async () => false,
      isFeatureEnabled: async () => false, getDeprecatedRuntimes: async () => [],
    };
    const results = await lint(
      tsFiles,
      manifestResult.manifestObject.typedContent,
      'development',
      logger as never,
      statsigService as never,
      { linter: { mode: 'client-side' } },
    );
    const counts = problemCount(results);
    for (const r of results) {
      for (const err of r.errors) {
        console.error(`[forge-lint error] ${r.file}:${err.line}:${err.column} ${err.message}`);
      }
      for (const warn of r.warnings) {
        console.warn(`[forge-lint warning] ${r.file}:${warn.line}:${warn.column} ${warn.message}`);
      }
    }
    console.info(
      `Forge client-side lint: ${counts.errors} errors, ${counts.warnings} warnings, ${counts.approvals} approvals across ${tsFiles.length} files.`,
    );
    if (counts.errors > 0) {
      process.exit(1);
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
