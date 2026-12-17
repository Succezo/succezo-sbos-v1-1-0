/**
 * Sitemap XML Generator Utility
 * 
 * Generates a valid sitemap.xml strictly containing indexable public routes,
 * ensuring all URLs use absolute HTTPS paths and excluding private/admin/api routes.
 * Writes ready for deployment to the root/public directory.
 */

import fs from 'fs';
import path from 'path';

export interface SitemapRoute {
  path: string; // e.g. '/', '/#showcase', '/#boutique'
  lastmod?: string; // YYYY-MM-DD
  changefreq?: 'always' | 'hourly' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'never';
  priority?: number; // 0.0 - 1.0
  image?: {
    loc: string;
    title: string;
    caption: string;
  };
}

export interface SitemapGeneratorOptions {
  baseUrl?: string;
  outputFilePath?: string;
  extraRoutes?: SitemapRoute[];
}

// Canonical Public Indexable Routes (no # fragment URLs; valid canonical paths only)
export const PUBLIC_INDEXABLE_ROUTES: SitemapRoute[] = [
  {
    path: '/',
    changefreq: 'daily',
    priority: 1.0,
  },
];

// Patterns that MUST NEVER be indexed in the sitemap
export const DISALLOWED_ROUTE_PATTERNS = [
  /^\/api/i,
  /^\/admin/i,
  /^\/_admin/i,
  /^\/private/i,
  /^\/auth/i,
  /#/i,
  /token=/i,
  /sessionId=/i,
  /secret/i,
  /internal/i,
  /preview=/i,
];

/**
 * Validates whether a candidate route is public and indexable.
 */
export function isRouteIndexable(routePath: string): boolean {
  if (!routePath) return false;
  return !DISALLOWED_ROUTE_PATTERNS.some((pattern) => pattern.test(routePath));
}

/**
 * Builds XML markup for a valid sitemap.xml
 */
export function buildSitemapXml(
  routes: SitemapRoute[] = PUBLIC_INDEXABLE_ROUTES,
  baseUrl: string = process.env.PUBLIC_SITE_URL || 'https://app.succezo.example'
): string {
  // Ensure baseUrl uses https and has no trailing slash
  const cleanBaseUrl = baseUrl.replace(/\/+$/, '').replace(/^http:\/\//i, 'https://');
  const today = new Date().toISOString().split('T')[0];

  const filteredRoutes = routes.filter((r) => isRouteIndexable(r.path));

  const urlsXml = filteredRoutes
    .map((r) => {
      // Ensure absolute HTTPS path
      let fullUrl = r.path.startsWith('http')
        ? r.path
        : `${cleanBaseUrl}${r.path.startsWith('/') ? r.path : `/${r.path}`}`;
      
      // Ensure HTTPS
      fullUrl = fullUrl.replace(/^http:\/\//i, 'https://');

      const lastmod = r.lastmod || today;
      const changefreq = r.changefreq || 'weekly';
      const priority = (r.priority !== undefined ? r.priority : 0.8).toFixed(1);

      let imageBlock = '';
      if (r.image) {
        const cleanLoc = r.image.loc.replace(/&/g, '&amp;');
        const cleanTitle = r.image.title.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const cleanCaption = r.image.caption.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        imageBlock = `
    <image:image>
      <image:loc>${cleanLoc}</image:loc>
      <image:title>${cleanTitle}</image:title>
      <image:caption>${cleanCaption}</image:caption>
    </image:image>`;
      }

      return `  <url>
    <loc>${fullUrl}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>${changefreq}</changefreq>
    <priority>${priority}</priority>${imageBlock}
  </url>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"
        xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urlsXml}
</urlset>
`;
}

/**
 * Generates and writes sitemap.xml to the public/ directory or specified output path.
 * Returns the generated XML string and target path.
 */
export function generateSitemapXml(options: SitemapGeneratorOptions = {}): { xml: string; filePath: string } {
  const baseUrl = options.baseUrl || process.env.PUBLIC_SITE_URL || 'https://app.succezo.example';
  const routes = options.extraRoutes
    ? [...PUBLIC_INDEXABLE_ROUTES, ...options.extraRoutes]
    : PUBLIC_INDEXABLE_ROUTES;

  const xml = buildSitemapXml(routes, baseUrl);

  // Target paths: root public directory
  const targetPath = options.outputFilePath || path.resolve(process.cwd(), 'public', 'sitemap.xml');
  const dir = path.dirname(targetPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  fs.writeFileSync(targetPath, xml, 'utf-8');

  return { xml, filePath: targetPath };
}
