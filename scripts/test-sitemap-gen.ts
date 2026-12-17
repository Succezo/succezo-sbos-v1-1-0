// Test the sitemapGenerator utility to verify route filtering, absolute HTTPS paths, and exclusion of private routes

import { generateSitemapXml, isRouteIndexable, buildSitemapXml } from '../src/utils/sitemapGenerator';

function testSitemapGenerator() {
  console.log('Testing Sitemap Generator Utility...');

  // 1. Check indexability filter
  console.assert(isRouteIndexable('/') === true, 'Root route must be indexable');
  console.assert(isRouteIndexable('/#showcase') === true, 'Showcase must be indexable');
  console.assert(isRouteIndexable('/#boutique') === true, 'Boutique must be indexable');
  console.assert(isRouteIndexable('/api/orders') === false, '/api routes must be blocked');
  console.assert(isRouteIndexable('/admin/dashboard') === false, '/admin routes must be blocked');
  console.assert(isRouteIndexable('/_admin') === false, '/_admin routes must be blocked');
  console.assert(isRouteIndexable('/private/vault') === false, '/private routes must be blocked');
  console.assert(isRouteIndexable('/checkout?token=123') === false, 'Token query params must be blocked');

  // 2. Generate XML
  const { xml, filePath } = generateSitemapXml();
  console.assert(xml.includes('<?xml version="1.0" encoding="UTF-8"?>'), 'Must include XML declaration');
  console.assert(xml.includes('<urlset'), 'Must include urlset');
  console.assert(xml.includes('<loc>https://maison-sest.luxury/</loc>'), 'Must include absolute HTTPS root URL');
  console.assert(!xml.includes('/api/'), 'Must not contain any api routes');
  console.assert(!xml.includes('/admin'), 'Must not contain any admin routes');
  console.assert(xml.startsWith('<?xml'), 'Must start with XML declaration');

  console.log('Sitemap Generator verified successfully. File generated at:', filePath);
}

testSitemapGenerator();
