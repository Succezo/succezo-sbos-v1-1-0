import React, { useState, useEffect } from 'react';
import { Send, CheckCircle2, ShieldCheck } from 'lucide-react';
import { BrandingConfig, LeadSubmission, IndustryTemplateId, LandingBlockCustomization } from '../types';
import { getContrastingTextColor } from '../utils/brandingTheme';
import { getButtonVariantClasses, resolveDesignSystem } from '../utils/designSystemEngine';
import { resolveBlockCustomization } from '../utils/landingBlockEngine';
import { isValidEmail } from '../utils/fieldValidation';

interface ContactSectionProps {
  title: string;
  subtitle: string;
  branding: BrandingConfig;
  templateId: IndustryTemplateId;
  onSubmitLead: (lead: Omit<LeadSubmission, 'id' | 'submittedAt'>) => void;
  prefilledInterest?: string;
  blockCustomization?: LandingBlockCustomization;
}

export const ContactSection: React.FC<ContactSectionProps> = ({
  title,
  subtitle,
  branding,
  templateId,
  onSubmitLead,
  prefilledInterest = '',
  blockCustomization,
}) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [company, setCompany] = useState('');
  const [interest, setInterest] = useState(prefilledInterest);
  const [budget, setBudget] = useState('Rs. 50,00,000 – Rs. 1,50,00,000 (₹50L – ₹1.5 Cr)');
  const [message, setMessage] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (prefilledInterest) {
      setInterest(prefilledInterest);
    }
  }, [prefilledInterest]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanEmail = email.trim();
    const cleanCompany = company.trim();
    const cleanMessage = message.trim();

    if (!cleanName || cleanName.length > 120) {
      setError('Please provide your full name (max 120 characters).');
      return;
    }
    if (!isValidEmail(cleanEmail)) {
      setError('Please provide a valid corporate or private email address.');
      return;
    }
    if (cleanCompany.length > 120) {
      setError('Organization name must be 120 characters or fewer.');
      return;
    }
    if (cleanMessage.length > 2000) {
      setError('Mandate message must be 2000 characters or fewer.');
      return;
    }

    setError('');
    onSubmitLead({
      name: cleanName,
      email: cleanEmail,
      company: cleanCompany,
      interest: (interest || 'General Advisory & Acquisition').trim().slice(0, 150),
      budget: budget.slice(0, 80),
      message: cleanMessage,
      templateId,
    });
    setSubmitted(true);
  };

  const getHeaderFont = () => {
    switch (branding.fontFamily) {
      case 'cinzel':
        return 'font-cinzel tracking-wider';
      case 'cormorant':
        return 'font-cormorant';
      case 'serif':
        return 'font-serif-luxury';
      case 'sans':
      default:
        return 'font-sans-modern font-bold tracking-tight';
    }
  };

  const ds = resolveDesignSystem(branding);
  const btnClasses = getButtonVariantClasses(ds.button.styleVariant, ds.button.hoverEffect);
  const blockResolved = resolveBlockCustomization(
    'contact',
    blockCustomization,
    branding,
    branding.themeMode || 'dark'
  );
  const blockCfg = blockResolved.config;
  const isSplitBlock = blockCfg.layoutVariant === 'split' || blockCfg.layoutVariant === 'asymmetric';
  const contactAccent = blockCfg.colors.overrideEnabled
    ? blockResolved.cssVars['--block-accent']
    : branding.accentColor;

  return (
    <section id="contact" className={`${blockResolved.paddingClass} border-b border-blue-200/70 dark:border-sky-300/15 bg-transparent transition-colors`}>
      <div className={blockCfg.containerWidth === 'standard' && isSplitBlock ? 'max-w-7xl mx-auto px-4 sm:px-6' : blockResolved.containerClass}>
        <div className={isSplitBlock ? 'grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start' : ''}>
          <div className={isSplitBlock ? 'lg:col-span-5 text-left mb-6 lg:mb-0' : `${blockCfg.textAlign === 'left' ? 'text-left' : blockCfg.textAlign === 'right' ? 'text-right' : 'text-center'} mb-12`}>
            <div className="text-xs font-mono font-bold uppercase mb-2.5 sz-kicker">
              {blockCfg.typography.kickerOverride || 'Direct Briefing & Mandates'}
            </div>
            <h2
              className={`ds-block-heading-override text-3xl sm:text-4xl lg:text-[2.65rem] text-slate-950 dark:text-white font-bold mb-4 leading-tight ${getHeaderFont()} ${
                blockCfg.typography.headingGradient ? 'ds-gradient-heading' : ''
              }`}
              style={{
                textWrap: 'balance',
                ...(blockCfg.typography.headingGradient
                  ? {
                      backgroundImage: `linear-gradient(120deg, ${blockResolved.cssVars['--block-heading']}, ${blockResolved.cssVars['--block-accent']})`,
                    }
                  : {}),
              }}
            >
              {title}
            </h2>
            <p className={`text-slate-700 dark:text-sky-100/80 text-base sm:text-lg max-w-xl leading-relaxed ${!isSplitBlock && blockCfg.textAlign === 'center' ? 'mx-auto' : ''}`}>
              {subtitle}
            </p>
          </div>

          <div
            style={{ borderRadius: `${blockCfg.cardAndBorder.radiusPx ?? ds.spatial3d.cardRadiusPx}px` }}
            className={`${isSplitBlock ? 'lg:col-span-7' : ''} ${blockResolved.cardClass} sz-glass-panel border rounded-2xl p-8 sm:p-12 relative`}
          >
          {submitted ? (
            <div className="py-12 flex flex-col items-center text-center">
              <CheckCircle2 className="w-16 h-16 text-emerald-600 dark:text-emerald-400 mb-6" />
              <h3 className="text-2xl font-bold text-neutral-950 dark:text-neutral-100 mb-2">Inquiry Confirmed</h3>
              <p className="text-neutral-700 dark:text-neutral-400 max-w-md text-sm leading-relaxed mb-8">
                Your mandate has been securely logged into our confidential registry. A managing director will reach out within 24 business hours.
              </p>
              <button
                onClick={() => {
                  setSubmitted(false);
                  setName('');
                  setEmail('');
                  setMessage('');
                }}
                className="px-5 py-2 text-xs font-semibold text-neutral-900 dark:text-neutral-300 hover:text-black dark:hover:text-white bg-neutral-200 dark:bg-neutral-800 rounded-md cursor-pointer transition-colors"
              >
                Submit Additional Inquiry
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-6">
              {error && (
                <div className="p-3 text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800/60 rounded-md">
                  {error}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div>
                  <label className="block text-xs font-semibold text-slate-800 dark:text-sky-100 mb-2">
                    Full Name <span className="sz-metric-corenge">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Eleanor Vance"
                    className="w-full px-4 py-2.5 bg-white/90 dark:bg-[#071636]/90 border border-blue-200 dark:border-sky-300/25 rounded-lg text-sm text-slate-950 dark:text-white placeholder-slate-400 dark:placeholder-sky-200/45 focus:outline-none focus:border-orange-500 transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-800 dark:text-sky-100 mb-2">
                    Direct Email <span className="sz-metric-corenge">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    maxLength={150}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@organization.com"
                    className="w-full px-4 py-2.5 bg-white/90 dark:bg-[#071636]/90 border border-blue-200 dark:border-sky-300/25 rounded-lg text-sm text-slate-950 dark:text-white placeholder-slate-400 dark:placeholder-sky-200/45 focus:outline-none focus:border-orange-500 transition-colors"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div>
                  <label className="block text-xs font-semibold text-slate-800 dark:text-sky-100 mb-2">
                    Organization / Family Office
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                    placeholder="e.g. Vance Holdings"
                    className="w-full px-4 py-2.5 bg-white/90 dark:bg-[#071636]/90 border border-blue-200 dark:border-sky-300/25 rounded-lg text-sm text-slate-950 dark:text-white placeholder-slate-400 dark:placeholder-sky-200/45 focus:outline-none focus:border-orange-500 transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-800 dark:text-sky-100 mb-2">
                    Anticipated Capital Commitment
                  </label>
                  <select
                    value={budget}
                    onChange={(e) => setBudget(e.target.value)}
                    className="w-full px-4 py-2.5 bg-white/90 dark:bg-[#071636]/90 border border-blue-200 dark:border-sky-300/25 rounded-lg text-sm text-slate-950 dark:text-white focus:outline-none focus:border-orange-500 transition-colors"
                  >
                    <option value="Rs. 25,00,000 – Rs. 50,00,000 (₹25L – ₹50L)">Rs. 25,00,000 – Rs. 50,00,000 (₹25L – ₹50L)</option>
                    <option value="Rs. 50,00,000 – Rs. 1,50,00,000 (₹50L – ₹1.5 Cr)">Rs. 50,00,000 – Rs. 1,50,00,000 (₹50L – ₹1.5 Cr)</option>
                    <option value="Rs. 1,50,00,000 – Rs. 5,00,00,000 (₹1.5 Cr – ₹5 Cr)">Rs. 1,50,00,000 – Rs. 5,00,00,000 (₹1.5 Cr – ₹5 Cr)</option>
                    <option value="Rs. 5,00,00,000+ (₹5 Cr+ Sovereign / Bespoke)">Rs. 5,00,00,000+ (₹5 Cr+ Sovereign / Bespoke)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-sky-100 mb-2">
                  Mandate Context & Specific Requirements
                </label>
                <textarea
                  rows={4}
                  maxLength={2000}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Share details regarding your operational parameters, timelines, and discrete milestones..."
                  className="w-full px-4 py-3 bg-white/90 dark:bg-[#071636]/90 border border-blue-200 dark:border-sky-300/25 rounded-lg text-sm text-slate-950 dark:text-white placeholder-slate-400 dark:placeholder-sky-200/45 focus:outline-none focus:border-orange-500 transition-colors resize-none"
                />
              </div>

              <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-sky-100/75">
                  <ShieldCheck className="w-4 h-4 text-teal-600 dark:text-teal-300" />
                  <span>Encrypted communication & mutual non-disclosure protected</span>
                </div>

                <button
                  type="submit"
                  style={{
                    backgroundColor: contactAccent,
                    color:
                      branding.colorScheme?.buttonTextColor ||
                      getContrastingTextColor(contactAccent),
                  }}
                  className={`${btnClasses} ds-btn-primary sz-btn-corenge w-full sm:w-auto px-8 py-3.5 text-xs font-bold rounded-xl hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap`}
                >
                  <span>Transmit Confidential Inquiry</span>
                  <Send className="w-3.5 h-3.5" />
                </button>
              </div>
            </form>
          )}
        </div>
        </div>
      </div>
    </section>
  );
};
