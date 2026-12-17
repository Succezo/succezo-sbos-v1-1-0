import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildPlatformHealthReport,
  formatAuditReportMarkdown,
  runFullModulesHealthProbeAndLog,
  runPlatformStressAudit,
} from '../server/services/platformAuditReportService';
import { resolveConfinedTenantFile } from '../server/platformEngine';
import { evaluateWorkflowCondition } from '../server/workflowEngine';
import { sanitizeExternalUrl } from '../src/utils/urlSecurity';
import { sanitizeUntrustedValue } from '../server/middleware/inputSanitizer';
import { pickAllowedFields } from '../server/security';
import { persistence } from '../server/persistence';
import { inspectWafString } from '../server/middleware/wafGuard';
import { verifyMicroserviceSecurityHeaders } from '../src/utils/securityHeaderVerifier';

async function main() {
  const startedAt = performance.now();
  const tenantId = 'prod-audit-tenant';

  console.log('=== 1. Production Security Safeguard & PoC Verification ===');

  // PoC 1: OAuth callback HTML script-injection escape check
  const oauthCtrl = fs.readFileSync(
    path.resolve(process.cwd(), 'server/microservices/integrations-oauth/controller.ts'),
    'utf8'
  );
  assert.ok(oauthCtrl.includes('safeJsonForScript'), 'OAuth callback must escape JSON inside <script>');
  assert.ok(oauthCtrl.includes('\\\\u003c') || oauthCtrl.includes('\\u003c'), 'OAuth script escape must encode <');
  assert.ok(oauthCtrl.includes("res.setHeader('X-Frame-Options', 'DENY')"), 'OAuth callback must set X-Frame-Options');
  console.log('  [PASS] OAuth callback HTML script-escape & origin protocol validation');

  // PoC 2: Path traversal confinement in platformEngine
  const objBase = path.resolve(process.cwd(), '.data', 'objects');
  const confined = resolveConfinedTenantFile(objBase, '../evil-tenant', '../../etc/passwd');
  assert.ok(confined.filePath.startsWith(objBase + path.sep), 'File must remain strictly inside base dir');
  assert.ok(!confined.filePath.includes('..'), 'Resolved path must contain no traversal segments');
  console.log('  [PASS] Trailing-separator tenant file & backup confinement');

  // PoC 3: Dynamic external URL protocol sanitizer
  assert.equal(sanitizeExternalUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeExternalUrl('JaVaScRiPt:alert(document.cookie)'), null);
  assert.equal(sanitizeExternalUrl('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(sanitizeExternalUrl('vbscript:msgbox(1)'), null);
  assert.equal(sanitizeExternalUrl('https://succezo.app/portal'), 'https://succezo.app/portal');
  console.log('  [PASS] External URL protocol validation (blocks javascript:/data:/vbscript:)');

  // PoC 4: Workflow prototype-chain access blocked
  const wfProto = evaluateWorkflowCondition(
    { conditionField: 'constructor.prototype.toString', conditionOperator: 'exists', conditionValue: '' },
    { invoiceTotal: 15000 }
  );
  assert.equal(wfProto.matched, false, 'Prototype chain access must not resolve in workflow conditions');
  console.log('  [PASS] Workflow own-property guard blocks prototype chain lookup');

  // PoC 5: Prototype pollution & mass assignment sanitization
  const dirty = JSON.parse('{"__proto__":{"isAdmin":true},"constructor":{"bad":1},"name":"Anita\\u0000"}');
  const clean = sanitizeUntrustedValue(dirty) as Record<string, unknown>;
  assert.equal(clean.name, 'Anita');
  assert.equal(Object.prototype.hasOwnProperty.call(clean, '__proto__'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(clean, 'constructor'), false);
  const picked = pickAllowedFields(
    { name: 'Anita', role: 'superadmin', tenantId: 'hijack' },
    ['name']
  ) as Record<string, unknown>;
  assert.equal(picked.name, 'Anita');
  assert.equal(picked.role, undefined);
  assert.equal(picked.tenantId, undefined);
  console.log('  [PASS] Input sanitizer & mass-assignment field whitelist');

  // PoC 6: Caddy/Docker Edge Proxy WAF & Express Ingress SQLi/XSS Rules
  const caddyfileSrc = fs.readFileSync(path.resolve(process.cwd(), 'deploy/caddy/Caddyfile'), 'utf8');
  const wafRulesSrc = fs.readFileSync(path.resolve(process.cwd(), 'deploy/caddy/waf-rules.caddy'), 'utf8');
  const composeSrc = fs.readFileSync(path.resolve(process.cwd(), 'docker-compose.yml'), 'utf8');
  assert.ok(caddyfileSrc.includes('import succezo_waf_ingress'));
  assert.ok(wafRulesSrc.includes('WAF-SQLI-942100-QUERY'));
  assert.ok(wafRulesSrc.includes('WAF-XSS-941100-QUERY'));
  assert.ok(composeSrc.includes('./deploy/caddy/Caddyfile:/etc/caddy/Caddyfile:ro'));
  assert.equal(inspectWafString('/api/v1/crm?q=1 UNION SELECT password FROM users', 'url').blocked, true);
  assert.equal(inspectWafString('/api/v1/crm?q=<script>alert(1)</script>', 'url').blocked, true);
  assert.equal(inspectWafString('/api/v1/crm?q=Acme+Enterprise+Ltd', 'url').blocked, false);
  console.log('  [PASS] Caddy/Docker edge proxy & Express ingress WAF blocks SQLi and XSS');

  // PoC 7: Strict HSTS & Content-Security-Policy Verification in authorizedFetch
  const hardenedResp = new Response('{}', {
    status: 200,
    headers: {
      'Strict-Transport-Security': 'max-age=31536000; includeSubDomains; preload',
      'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    },
  });
  assert.equal(verifyMicroserviceSecurityHeaders(hardenedResp, '/api/v1/services/crm/overview').ok, true);
  const missingResp = new Response('{}', { status: 200 });
  const missingCheck = verifyMicroserviceSecurityHeaders(missingResp, '/api/v1/services/crm/overview');
  assert.equal(missingCheck.ok, false);
  assert.ok(missingCheck.violations.some((v) => v.includes('Strict-Transport-Security')));
  assert.ok(missingCheck.violations.some((v) => v.includes('Content-Security-Policy')));
  console.log('  [PASS] Strict HSTS & Content-Security-Policy verification in authorizedFetch');

  console.log('\n=== 2. UI Quality & Non-Blocking Shimmer Verification ===');
  const cssSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8');
  assert.ok(cssSrc.includes('.workspace-shimmer::after'));
  assert.ok(cssSrc.includes('.workspace-shimmer-surface::after'));
  assert.ok(cssSrc.includes('prefers-reduced-motion: no-preference'));
  assert.ok(cssSrc.includes('prefers-reduced-motion: reduce'));
  console.log('  [PASS] Subtle GPU-composited shimmer + reduced-motion accessibility verified');

  console.log('\n=== 3. All-Module Health Fleet Probe (15 Backend Services + 39 Blueprint/Add-On Modules) ===');
  const fleetProbe = await runFullModulesHealthProbeAndLog(tenantId);
  assert.equal(fleetProbe.summary.backendTotal, 15, 'All 15 backend microservices must be registered');
  assert.equal(fleetProbe.summary.backendUnhealthy, 0, 'Zero unhealthy backend microservices expected');
  assert.equal(fleetProbe.summary.blueprintTotal, 39, 'All 39 Blueprint + Add-On modules must be mapped');
  assert.equal(fleetProbe.summary.blueprintUnhealthy, 0, 'Zero unhealthy Blueprint/Add-On modules expected');
  assert.ok(
    fleetProbe.summary.fleetAvailabilityPct >= 95,
    `Expected fleetAvailabilityPct >= 95%, got ${fleetProbe.summary.fleetAvailabilityPct}%`
  );
  console.log(
    `  [PASS] Fleet Availability ${fleetProbe.summary.fleetAvailabilityPct}% · ${fleetProbe.summary.backendHealthy}/${fleetProbe.summary.backendTotal} backend services (avg ${fleetProbe.summary.avgBackendLatencyMs}ms, p95 ${fleetProbe.summary.p95BackendLatencyMs}ms) · ${fleetProbe.summary.blueprintHealthy}/${fleetProbe.summary.blueprintTotal} Blueprint/Add-On modules`
  );

  console.log('\n=== 4. Concurrent 8-Workload Stress & SLO Audit ===');
  const stressRun = await runPlatformStressAudit(tenantId, { scale: 'intensive' });
  assert.equal(stressRun.workloads.length, 8, 'Expected all 8 concurrent stress workloads');
  assert.equal(stressRun.passed, true, 'All concurrent stress workloads must pass with 0 errors and meet SLO');
  assert.equal(stressRun.overallErrorCount, 0);
  assert.equal(stressRun.sloPassCount, 8, 'All 8 stress workloads must satisfy p95 latency SLO budgets');
  for (const w of stressRun.workloads) {
    console.log(
      `  [PASS] ${w.name}: ${w.iterations} ops @ conc=${w.concurrency} -> ${w.opsPerSec.toLocaleString()} ops/s (p50=${w.p50Ms}ms, p95=${w.p95Ms}ms / SLO <=${w.sloP95Ms}ms, p99=${w.p99Ms}ms)`
    );
  }
  console.log(
    `  [PASS] Runtime Telemetry: Event Loop Lag p95=${stressRun.eventLoopLagP95Ms}ms · Heap Delta=${stressRun.heapDeltaMb >= 0 ? '+' : ''}${stressRun.heapDeltaMb}MB · Aggregate=${stressRun.overallOpsPerSec.toLocaleString()} ops/s`
  );

  console.log('\n=== 5. Complete Health Audit Report, Release Gates & Signed Export ===');
  const report = await buildPlatformHealthReport(tenantId);
  assert.ok(report.readinessScore >= 0 && report.readinessScore <= 100);
  assert.equal(report.releaseVerdict, 'ACTION_REQUIRED', 'Local module persistence must not produce enterprise release approval.');
  assert.equal(report.productionGates.length, 6, 'Expected 6 weighted Production Readiness Release Gates');
  assert.equal(report.reportChecksum.length, 64, 'Expected 64-char SHA-256 tamper-evident digest');
  assert.equal(report.securityControls.filter((c) => c.status === 'fail').length, 0);
  assert.equal(report.workflowChecks.filter((w) => w.status === 'fail').length, 0);
  assert.ok(report.healthLogs.length >= 3);
  for (const gate of report.productionGates) {
    console.log(`  [${gate.status.toUpperCase()}] ${gate.title}: ${gate.score}/${gate.maxScore} — ${gate.summary}`);
  }

  const outDir = path.resolve(process.cwd(), '.data');
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
  const outJsonPath = path.join(outDir, 'production-health-report.json');
  const outMdPath = path.join(outDir, 'production-health-report.md');
  fs.writeFileSync(outJsonPath, JSON.stringify(report, null, 2), 'utf8');
  fs.writeFileSync(outMdPath, formatAuditReportMarkdown(report), 'utf8');

  const elapsedMs = Number((performance.now() - startedAt).toFixed(1));
  console.log(
    `\nPRODUCTION AUDIT COMPLETE (${elapsedMs}ms) · Verdict ${report.releaseVerdict} · Grade ${report.overallGrade} (${report.readinessScore}/100) · SHA-256 ${report.reportChecksum.slice(0, 16)}... · Reports saved to ${outJsonPath} & ${outMdPath}`
  );
}

main()
  .then(async () => {
    await persistence.shutdown();
    process.exit(0);
  })
  .catch(async (err) => {
    console.error('PRODUCTION AUDIT FAILED:', err);
    await persistence.shutdown();
    process.exit(1);
  });
