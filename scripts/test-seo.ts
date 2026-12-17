// Automated Technical SEO & Indexability Regression Test Suite
// Verifies HTTP headers, sitemap XML, robots.txt, canonical URLs, JSON-LD schemas, INR / Rs currency defaults, and accessibility anchors

import http from 'http';
import fs from 'fs';
import path from 'path';

interface TestResult {
  suite: string;
  test: string;
  passed: boolean;
  details: string;
}

const results: TestResult[] = [];

function assert(suite: string, test: string, condition: boolean, details: string) {
  results.push({
    suite,
    test,
    passed: Boolean(condition),
    details,
  });
}

function fetchLocal(pathStr: string): Promise<{ statusCode: number; headers: http.IncomingHttpHeaders; body: string }> {
  return new Promise((resolve, reject) => {
    const req = http.get(`http://127.0.0.1:3000${pathStr}`, (res) => {
      let body = '';
      res.on('data', (chunk) => (body += chunk));
      res.on('end', () => {
        resolve({
          statusCode: res.statusCode || 0,
          headers: res.headers,
          body,
        });
      });
    });
    req.on('error', (err) => reject(err));
  });
}

async function runSeoTests() {
  console.log('=== Starting SEST Technical SEO & Remediation Audit ===\n');

  // 1. Robots.txt audit
  try {
    const robotsRes = await fetchLocal('/robots.txt');
    assert('Crawlability', 'robots.txt returns HTTP 200', robotsRes.statusCode === 200, `Status: ${robotsRes.statusCode}`);
    assert('Crawlability', 'robots.txt specifies User-agent *', robotsRes.body.includes('User-agent: *'), 'Contains wildcard agent');
    assert('Crawlability', 'robots.txt references sitemap.xml', robotsRes.body.includes('sitemap.xml'), 'Contains sitemap directive');
    assert('Security & Indexation', 'robots.txt blocks private API and admin paths', robotsRes.body.includes('Disallow: /api/') && robotsRes.body.includes('Disallow: /admin'), 'Protects admin/api');
  } catch (e: any) {
    assert('Crawlability', 'robots.txt accessible', false, e.message);
  }

  // 2. Sitemap.xml audit
  try {
    const sitemapRes = await fetchLocal('/sitemap.xml');
    assert('Sitemap', 'sitemap.xml returns HTTP 200', sitemapRes.statusCode === 200, `Status: ${sitemapRes.statusCode}`);
    assert('Sitemap', 'sitemap.xml has valid xml header', sitemapRes.body.includes('<?xml') && sitemapRes.body.includes('<urlset'), 'Valid XML urlset');
    assert('Sitemap', 'sitemap includes canonical root', sitemapRes.body.includes('<loc>https://maison-sest.luxury/</loc>'), 'Includes canonical domain');
    assert('Sitemap', 'sitemap includes image extension', sitemapRes.body.includes('<image:image>'), 'Includes image tags');
  } catch (e: any) {
    assert('Sitemap', 'sitemap.xml accessible', false, e.message);
  }

  // 3. Security Headers audit on root
  try {
    const rootRes = await fetchLocal('/');
    assert('Security Headers', 'X-Content-Type-Options: nosniff present', rootRes.headers['x-content-type-options'] === 'nosniff', `Found: ${rootRes.headers['x-content-type-options']}`);
    assert('Security Headers', 'Referrer-Policy: strict-origin-when-cross-origin present', rootRes.headers['referrer-policy'] === 'strict-origin-when-cross-origin', `Found: ${rootRes.headers['referrer-policy']}`);
    assert('Security Headers', 'Permissions-Policy present', Boolean(rootRes.headers['permissions-policy']), `Found: ${rootRes.headers['permissions-policy']}`);
  } catch (e: any) {
    assert('Security Headers', 'Root endpoint headers check', false, e.message);
  }

  // 4. Index.html Static Code Audit (Canonical, OpenGraph, Schemas, Rs Currency)
  try {
    const indexPath = path.resolve(process.cwd(), 'index.html');
    const indexContent = fs.readFileSync(indexPath, 'utf-8');

    assert('On-Page SEO', 'index.html has title tag', indexContent.includes('<title>') && indexContent.includes('</title>'), 'Valid Title Tag');
    assert('On-Page SEO', 'index.html has meta description', indexContent.includes('<meta name="description"'), 'Meta description exists');
    assert('Canonical', 'index.html has self-referencing canonical', indexContent.includes('<link rel="canonical" href="https://maison-sest.luxury/"'), 'Self-referencing HTTPS canonical');
    assert('Robots', 'index.html has robots index, follow', indexContent.includes('name="robots" content="index, follow'), 'Index, Follow directive present');
    assert('Social Graph', 'OpenGraph og:title, og:image present', indexContent.includes('property="og:title"') && indexContent.includes('property="og:image"'), 'OpenGraph complete');
    assert('Social Graph', 'Twitter Card summary_large_image present', indexContent.includes('name="twitter:card" content="summary_large_image"'), 'Twitter card present');
    
    // Structured Data (JSON-LD)
    assert('Structured Data', 'JSON-LD graph contains Organization', indexContent.includes('"@type": "Organization"'), 'Organization schema verified');
    assert('Structured Data', 'JSON-LD graph contains WebSite with SearchAction', indexContent.includes('"@type": "WebSite"') && indexContent.includes('"SearchAction"'), 'WebSite SearchAction schema verified');
    assert('Structured Data', 'JSON-LD graph contains BreadcrumbList', indexContent.includes('"@type": "BreadcrumbList"'), 'BreadcrumbList schema verified');
    assert('Structured Data', 'JSON-LD graph contains Product with INR / Rs', indexContent.includes('"priceCurrency": "INR"'), 'Product INR currency verified');
    assert('Structured Data', 'JSON-LD graph contains FAQPage', indexContent.includes('"@type": "FAQPage"'), 'FAQPage schema verified');
  } catch (e: any) {
    assert('On-Page SEO', 'index.html audit', false, e.message);
  }

  // 5. Products & POS Currency Defaults to Rs
  try {
    const defaultProductsPath = path.resolve(process.cwd(), 'src/data/defaultProducts.ts');
    const productsContent = fs.readFileSync(defaultProductsPath, 'utf-8');
    assert('Currency Standard', 'defaultProducts formattedPrice starts with Rs.', productsContent.includes("formattedPrice: 'Rs. "), 'All default products formatted as Rs.');
    
    const billingStudioPath = path.resolve(process.cwd(), 'src/components/BillingInvoicingStudio.tsx');
    const billingContent = fs.readFileSync(billingStudioPath, 'utf-8');
    assert('Currency Standard', 'BillingStudio default currency is INR (Rs.)', billingContent.includes("setCurrency] = useState<'INR' | 'USD' | 'CHF' | 'EUR' | 'GBP'>('INR')"), 'Billing set to INR by default');

    const storefrontPath = path.resolve(process.cwd(), 'src/components/StorefrontSection.tsx');
    const storefrontContent = fs.readFileSync(storefrontPath, 'utf-8');
    assert('Currency Standard', 'StorefrontSection default currency is INR (Rs.)', storefrontContent.includes("setActiveCurrency] = useState<CurrencyId>('INR')"), 'Storefront set to INR by default');
  } catch (e: any) {
    assert('Currency Standard', 'Currency check failed', false, e.message);
  }

  // 6. Ambient 3D Soundscape Audio Context Manager Audit
  try {
    const soundscapePath = path.resolve(process.cwd(), 'src/utils/ambient3dSoundscape.ts');
    const soundscapeExists = fs.existsSync(soundscapePath);
    assert('3D Audio Soundscape', 'ambient3dSoundscape.ts exists', soundscapeExists, 'Soundscape utility file present');

    const threeStagePath = path.resolve(process.cwd(), 'src/components/ThreeStage.tsx');
    const threeStageContent = fs.readFileSync(threeStagePath, 'utf-8');
    assert('3D Audio Soundscape', 'ThreeStage integrates ambient3dSoundscape', threeStageContent.includes('ambient3dSoundscape'), 'Imported and wired into 3D stage');
    assert('3D Audio Soundscape', 'ThreeStage has audio toggle control', threeStageContent.includes('3D Soundscape'), 'Toggle button rendered in PBR stage header');
  } catch (e: any) {
    assert('3D Audio Soundscape', 'Audio soundscape check failed', false, e.message);
  }

  // Output Results Table
  console.log('| Suite | Test Objective | Result | Verification Details |');
  console.log('|---|---|:---:|---|');
  let passCount = 0;
  for (const r of results) {
    if (r.passed) passCount++;
    console.log(`| ${r.suite} | ${r.test} | ${r.passed ? '✅ PASS' : '❌ FAIL'} | ${r.details} |`);
  }
  console.log(`\nAudit Complete: ${passCount} / ${results.length} Tests Passed (${Math.round((passCount / results.length) * 100)}% Success Rate)`);

  if (passCount === results.length) {
    process.exit(0);
  } else {
    process.exit(1);
  }
}

runSeoTests().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
