import React from 'react';
import { BrandingConfig } from '../types';
import { Shield, Camera as Instagram, MessageSquare, BriefcaseBusiness as Linkedin, AtSign as Twitter, CreditCard, Globe } from 'lucide-react';
import { sanitizeHeaderNavLinks } from '../utils/brandingTheme';
import { sanitizeExternalUrl } from '../utils/urlSecurity';

interface FooterProps {
  branding: BrandingConfig;
  onOpenAdmin: () => void;
}

export const Footer: React.FC<FooterProps> = ({ branding, onOpenAdmin }) => {
  const navLinks = sanitizeHeaderNavLinks(branding.headerNavLinks);
  const social = branding.socialLinks || {};
  const instagramHandle = social.instagramHandle || '@succezo.os';
  const instagramUrl = sanitizeExternalUrl(social.instagramUrl, { fallback: 'https://instagram.com' }) || 'https://instagram.com';
  const whatsappNumber = (social.whatsappNumber || '919820044000').replace(/[^0-9]/g, '');
  const whatsappLabel = social.whatsappLabel || 'WhatsApp Direct';
  const linkedinUrl = sanitizeExternalUrl(social.linkedinUrl, { fallback: 'https://linkedin.com' });
  const linkedinLabel = social.linkedinLabel || 'LinkedIn';
  const twitterHandle = social.twitterHandle || '@SuccezoOS';
  const twitterUrl = sanitizeExternalUrl(social.twitterUrl, { fallback: 'https://x.com' }) || 'https://x.com';
  const safeWebsiteUrl = sanitizeExternalUrl(social.websiteUrl);
  const footerLocations =
    branding.footerLocations || 'Bengaluru · Mumbai · Chennai · Singapore · Zurich';
  const footerBadge =
    branding.footerBadgeText || 'Razorpay · Cashfree · PayU · UPI 2.0 · RuPay · Stripe';
  const footerCopyright =
    branding.footerCopyright || `© ${new Date().getFullYear()} ${branding.brandName}. All rights reserved.`;

  const logoShapeClass =
    branding.logoShape === 'circle'
      ? 'rounded-full'
      : branding.logoShape === 'square'
      ? 'rounded-none'
      : branding.logoShape === 'none'
      ? ''
      : 'rounded-md';

  return (
    <footer className="w-full border-t border-blue-200/70 dark:border-sky-300/15 bg-transparent py-14 space-y-8 transition-colors">
      <div className="max-w-7xl mx-auto px-6 flex flex-col md:flex-row items-center justify-between gap-8">
        {/* Brand Zone */}
        <div className="flex flex-col items-center md:items-start gap-1.5">
          <div className="flex items-center gap-2.5">
            {branding.logoUrl && (
              <img
                src={branding.logoUrl}
                alt={branding.logoAlt || branding.brandName}
                style={{ height: `${Math.min(40, branding.logoHeightPx || 28)}px` }}
                className={`w-auto max-w-[140px] object-contain ${logoShapeClass}`}
              />
            )}
            <span className="text-base font-bold text-slate-950 dark:text-white tracking-tight">
              {branding.brandName}
            </span>
          </div>
          <span className="text-xs italic sz-metric-corenge font-medium">
            {branding.footerDescription || branding.tagline}
          </span>
          <div className="text-[11px] font-mono text-slate-600 dark:text-sky-200/65 mt-1">
            {footerLocations}
          </div>
        </div>

        {/* Quiet Nav Mirror & Social Media Channels */}
        <div className="flex flex-col items-center gap-4">
          <div className="flex flex-wrap items-center justify-center gap-6 text-xs text-neutral-600 dark:text-neutral-400">
            {navLinks.map((link) => (
              <a
                key={link.id}
                href={link.href}
                className="hover:text-neutral-950 dark:hover:text-neutral-200 transition-colors"
              >
                {link.label}
              </a>
            ))}
            <a href="#contact" className="hover:text-neutral-950 dark:hover:text-neutral-200 transition-colors">
              Contact
            </a>
            <button
              onClick={onOpenAdmin}
              className="hover:text-neutral-950 dark:hover:text-neutral-200 transition-colors cursor-pointer flex items-center gap-1 text-neutral-600 dark:text-neutral-500"
            >
              <Shield className="w-3 h-3" />
              <span>Admin Studio</span>
            </button>
          </div>

          {/* Social Media Integration Channels */}
          <div className="flex items-center gap-3 text-xs flex-wrap justify-center">
            {instagramHandle && (
              <a
                href={instagramUrl}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1.5 px-3 py-1 bg-white dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800 border border-neutral-200 dark:border-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-700 text-neutral-800 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-neutral-100 rounded-md transition-colors shadow-sm dark:shadow-none"
              >
                <Instagram className="w-3.5 h-3.5 text-pink-600 dark:text-pink-400" />
                <span>{instagramHandle}</span>
              </a>
            )}
            {whatsappNumber && (
              <a
                href={`https://wa.me/${whatsappNumber}?text=${encodeURIComponent(`Hello ${branding.brandName}`)}`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1.5 px-3 py-1 bg-white dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800 border border-neutral-200 dark:border-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-700 text-neutral-800 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-neutral-100 rounded-md transition-colors shadow-sm dark:shadow-none"
              >
                <MessageSquare className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>{whatsappLabel}</span>
              </a>
            )}
            {linkedinUrl && (
              <a
                href={linkedinUrl}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1.5 px-3 py-1 bg-white dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800 border border-neutral-200 dark:border-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-700 text-neutral-800 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-neutral-100 rounded-md transition-colors shadow-sm dark:shadow-none"
              >
                <Linkedin className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>{linkedinLabel}</span>
              </a>
            )}
            {twitterHandle && (
              <a
                href={twitterUrl}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1.5 px-3 py-1 bg-white dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800 border border-neutral-200 dark:border-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-700 text-neutral-800 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-neutral-100 rounded-md transition-colors shadow-sm dark:shadow-none"
              >
                <Twitter className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                <span>{twitterHandle}</span>
              </a>
            )}
            {safeWebsiteUrl && (
              <a
                href={safeWebsiteUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1.5 px-3 py-1 bg-white dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800 border border-neutral-200 dark:border-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-700 text-neutral-800 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-neutral-100 rounded-md transition-colors shadow-sm dark:shadow-none"
              >
                <Globe className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span>Website</span>
              </a>
            )}
          </div>
        </div>

        {/* Legal & Trust */}
        <div className="text-xs text-neutral-600 dark:text-neutral-500 text-center md:text-right font-mono space-y-1">
          <div>{footerCopyright}</div>
          <div className="text-[10px] text-neutral-500 dark:text-neutral-600 flex items-center justify-center md:justify-end gap-1.5">
            <CreditCard className="w-3 h-3" style={{ color: branding.accentColor }} />
            <span>{footerBadge}</span>
          </div>
        </div>
      </div>
    </footer>
  );
};
