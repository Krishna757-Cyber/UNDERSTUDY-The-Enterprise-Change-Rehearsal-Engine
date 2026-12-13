import fs from 'node:fs';
import path from 'node:path';
import { runOfflineDeterministicBenchmark } from '../src/engines/benchmarkEngine';

async function main() {
  const run = await runOfflineDeterministicBenchmark({
    startedBy: 'offline-benchmark-cli',
    repeats: 5,
  });
  const outDir = path.resolve('benchmark/results');
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, 'offline-latest.json');
  fs.writeFileSync(outPath, JSON.stringify(run, null, 2), 'utf8');
  console.info('Offline Deterministic Benchmark completed:');
  console.info(JSON.stringify(run.metrics, null, 2));
  console.info(`Saved to ${outPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});