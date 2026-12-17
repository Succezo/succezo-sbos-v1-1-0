import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

interface StepMetrics {
  requests: number;
  concurrency: number;
  durationMs: number;
  rps: number;
  p50Ms: number;
  p95Ms: number;
  p99Ms: number;
  maxMs: number;
  errorRatePercent: number;
  statusCounts: Record<string, number>;
  rssMbAfter: number;
  heapUsedMbAfter: number;
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Number(sorted[idx].toFixed(2));
}

async function waitForServerReady(baseUrl: string, timeoutMs = 20_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const resp = await fetch(`${baseUrl}/api/ready`, { signal: AbortSignal.timeout(1500) });
      if (resp.ok) return;
    } catch {
      // retry until timeout
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Benchmark target ${baseUrl}/api/ready did not become ready within ${timeoutMs}ms`);
}

async function runBurst(baseUrl: string, totalRequests: number, concurrency: number): Promise<StepMetrics> {
  const latencies: number[] = [];
  const statusCounts: Record<string, number> = {};
  let errors = 0;

  // Mixed workload matching production traffic patterns (readiness, analytics snapshot, AI gateway status, capability registry, unauth guard)
  const endpoints = [
    { method: 'GET', path: '/api/health' },
    { method: 'GET', path: '/api/ready' },
    { method: 'GET', path: '/api/analytics/business-insights' },
    { method: 'GET', path: '/api/ai/gateway/status' },
    { method: 'GET', path: '/api/capabilities' },
  ];

  let nextIdx = 0;
  const startedAt = performance.now();

  const worker = async () => {
    while (true) {
      const current = nextIdx++;
      if (current >= totalRequests) break;
      const target = endpoints[current % endpoints.length];
      const t0 = performance.now();
      try {
        const resp = await fetch(`${baseUrl}${target.path}`, {
          method: target.method,
          signal: AbortSignal.timeout(10_000),
        });
        await resp.arrayBuffer();
        const elapsed = performance.now() - t0;
        latencies.push(elapsed);
        const key = String(resp.status);
        statusCounts[key] = (statusCounts[key] || 0) + 1;
        if (resp.status >= 500) {
          errors++;
        }
      } catch {
        const elapsed = performance.now() - t0;
        latencies.push(elapsed);
        statusCounts['net_err'] = (statusCounts['net_err'] || 0) + 1;
        errors++;
      }
    }
  };

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  const durationMs = Math.max(1, performance.now() - startedAt);
  latencies.sort((a, b) => a - b);

  const mem = process.memoryUsage();
  return {
    requests: totalRequests,
    concurrency,
    durationMs: Number(durationMs.toFixed(1)),
    rps: Number(((totalRequests / durationMs) * 1000).toFixed(1)),
    p50Ms: percentile(latencies, 50),
    p95Ms: percentile(latencies, 95),
    p99Ms: percentile(latencies, 99),
    maxMs: Number((latencies[latencies.length - 1] || 0).toFixed(2)),
    errorRatePercent: Number(((errors / totalRequests) * 100).toFixed(2)),
    statusCounts,
    rssMbAfter: Number((mem.rss / 1024 / 1024).toFixed(1)),
    heapUsedMbAfter: Number((mem.heapUsed / 1024 / 1024).toFixed(1)),
  };
}

async function main() {
  let targetUrl = (process.env.BENCHMARK_TARGET_URL || '').replace(/\/+$/, '');
  let childProc: ChildProcess | null = null;

  if (!targetUrl) {
    const port = Number(process.env.BENCHMARK_PORT || 3199);
    targetUrl = `http://127.0.0.1:${port}`;
    const distServerPath = path.resolve(process.cwd(), 'dist-server/server.mjs');
    const useBuilt = fs.existsSync(distServerPath) && fs.existsSync(path.resolve(process.cwd(), 'dist/index.html'));

    const cmd = useBuilt ? 'node' : 'npx';
    const cmdArgs = useBuilt ? [distServerPath] : ['tsx', 'server.ts'];
    console.log(`Spawning ephemeral benchmark server (${useBuilt ? 'production dist-server/server.mjs' : 'tsx server.ts'}) on ${targetUrl}...`);

    childProc = spawn(cmd, cmdArgs, {
      cwd: process.cwd(),
      env: {
        ...process.env,
        PORT: String(port),
        NODE_ENV: useBuilt ? 'production' : 'development',
        SUCCEZO_WAL_PATH: path.resolve(process.cwd(), '.data/benchmark-wal.json'),
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    await waitForServerReady(targetUrl, 25_000);
  } else {
    await waitForServerReady(targetUrl, 10_000);
  }

  const cpus = os.cpus();
  const hardware = {
    nodeVersion: process.version,
    platform: `${os.platform()} ${os.arch()}`,
    cpuModel: cpus[0]?.model || 'unknown',
    cpuCores: cpus.length,
    totalRamGb: Number((os.totalmem() / 1024 / 1024 / 1024).toFixed(2)),
  };

  console.log('\n=== Hardware & Runtime Environment ===');
  console.log(JSON.stringify(hardware, null, 2));

  // Progressive ramp steps: 100 -> 250 -> 500 -> 1000 -> 2500 -> 5000
  const plan: Array<{ requests: number; concurrency: number }> = [
    { requests: 100, concurrency: 25 },
    { requests: 250, concurrency: 50 },
    { requests: 500, concurrency: 100 },
    { requests: 1000, concurrency: 150 },
    { requests: 2500, concurrency: 200 },
    { requests: 5000, concurrency: 250 },
  ];

  const results: StepMetrics[] = [];
  for (const step of plan) {
    const metrics = await runBurst(targetUrl, step.requests, step.concurrency);
    results.push(metrics);
    console.log(
      `Step ${metrics.requests} reqs @ ${metrics.concurrency} conc -> ` +
        `RPS=${metrics.rps} | p50=${metrics.p50Ms}ms | p95=${metrics.p95Ms}ms | p99=${metrics.p99Ms}ms | err=${metrics.errorRatePercent}%`
    );
  }

  const report = {
    executedAt: new Date().toISOString(),
    targetUrl,
    hardware,
    steps: results,
  };

  const outDir = path.resolve(process.cwd(), '.data');
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, 'benchmark-report.json');
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2), 'utf-8');
  console.log(`\nSaved benchmark report to ${outPath}`);

  if (childProc) {
    childProc.kill('SIGTERM');
    await new Promise((r) => setTimeout(r, 300));
  }
  const walTmp = path.resolve(process.cwd(), '.data/benchmark-wal.json');
  if (fs.existsSync(walTmp)) fs.unlinkSync(walTmp);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Benchmark failed:', err);
    process.exit(1);
  });
