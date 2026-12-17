import React, { useState } from 'react';
import {
  ShieldCheck,
  Lock,
  LogIn,
  LogOut,
  User,
  ShoppingBag,
  Crown,
  Search,
  Layers,
  Calendar,
  CheckSquare,
  Users,
  LifeBuoy,
  Store,
  Receipt,
  Building2,
  MessageSquare,
  Sparkles,
  Menu,
  X,
  BarChart3,
  Server,
  Sun,
  Moon,
  Compass,
  GraduationCap,
  Palette,
} from 'lucide-react';
import { BrandingConfig, UserRole } from '../types';
import { luxuryFeedback } from '../utils/hapticsAndAudio';
import { ThemeMode, useTheme } from '../utils/themeManager';
import { CurrencySwitcher } from './CurrencySwitcher';
import { PWAInstallButton } from './PWAInstallButton';
import { OfflineIndicator } from './OfflineIndicator';
import { getContrastingTextColor, sanitizeHeaderNavLinks } from '../utils/brandingTheme';
import {
  getButtonVariantClasses,
  getNavSurfaceStyles,
  resolveDesignSystem,
} from '../utils/designSystemEngine';

interface NavbarProps {
  branding: BrandingConfig;
  theme?: ThemeMode;
  onToggleTheme?: () => void;
  onOpenAdmin: () => void;
  onOpenContact: () => void;
  onOpenRbacPortal: () => void;
  onOpenCart: () => void;
  cartItemCount: number;
  activeRole: UserRole;
  isAdminLoggedIn: boolean;
  currentUser: { email: string | null; displayName: string | null; photoURL: string | null } | null;
  onGoogleSignIn: () => void;
  onSignOut: () => void;
  onOpenClientPortal?: () => void;
  onOpenCommandCenter?: () => void;
  onOpenModule?: (mod: string) => void;
  onOpenDeploymentGuide?: () => void;
  onOpenBusinessOs?: () => void;
  onOpenLms?: () => void;
  onOpenDesignStudio?: () => void;
  hideOnDesktopRailOnly?: boolean;
  tenantId?: string;
}

export const Navbar: React.FC<NavbarProps> = ({
  branding,
  theme: propTheme,
  onToggleTheme: propOnToggleTheme,
  onOpenAdmin,
  onOpenContact,
  onOpenRbacPortal,
  onOpenCart,
  cartItemCount,
  activeRole,
  isAdminLoggedIn,
  currentUser,
  onGoogleSignIn,
  onSignOut,
  onOpenClientPortal,
  onOpenCommandCenter,
  onOpenModule,
  onOpenDeploymentGuide,
  onOpenBusinessOs,
  onOpenLms,
  onOpenDesignStudio,
  hideOnDesktopRailOnly = false,
  tenantId,
}) => {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const { theme: hookTheme, toggleTheme: hookToggleTheme } = useTheme();
  const activeTheme = propTheme || hookTheme;
  const handleToggleTheme = () => {
    luxuryFeedback.feedback('tap', 'light');
    if (propOnToggleTheme) {
      propOnToggleTheme();
    } else {
      hookToggleTheme();
    }
  };

  const getBrandFontClass = () => {
    switch (branding.fontFamily) {
      case 'cinzel':
        return 'font-cinzel tracking-wider';
      case 'cormorant':
        return 'font-cormorant tracking-wide text-xl';
      case 'serif':
        return 'font-serif-luxury tracking-tight';
      case 'sans':
      default:
        return 'font-sans-modern font-bold tracking-tight';
    }
  };

  const getRoleBadgeStyle = (role: UserRole) => {
    switch (role) {
      case 'superadmin':
        return 'border-amber-600/40 text-amber-800 bg-amber-50 dark:border-amber-400/50 dark:text-amber-400 dark:bg-amber-950/40';
      case 'admin':
        return 'border-blue-600/40 text-blue-800 bg-blue-50 dark:border-blue-400/50 dark:text-blue-400 dark:bg-blue-950/40';
      case 'agency':
        return 'border-purple-600/40 text-purple-800 bg-purple-50 dark:border-purple-400/50 dark:text-purple-400 dark:bg-purple-950/40';
      case 'staff':
        return 'border-emerald-600/40 text-emerald-800 bg-emerald-50 dark:border-emerald-400/50 dark:text-emerald-400 dark:bg-emerald-950/40';
      case 'client':
      default:
        return 'border-neutral-300 text-neutral-800 bg-neutral-100 dark:border-neutral-700 dark:text-neutral-300 dark:bg-neutral-900';
    }
  };

  const navLinks = sanitizeHeaderNavLinks(branding.headerNavLinks);
  const logoShapeClass =
    branding.logoShape === 'circle'
      ? 'rounded-full'
      : branding.logoShape === 'square'
      ? 'rounded-none'
      : branding.logoShape === 'none'
      ? ''
      : 'rounded-md';
  const showWordmark = !branding.logoUrl || branding.showBrandTextWithLogo !== false;
  const ctaTextColor =
    branding.colorScheme?.buttonTextColor || getContrastingTextColor(branding.accentColor);
  const designSystem = resolveDesignSystem(branding);
  const navSurface = getNavSurfaceStyles(
    designSystem.navigation,
    activeTheme,
    branding.accentColor
  );
  const btnClasses = getButtonVariantClasses(
    designSystem.button.styleVariant,
    designSystem.button.hoverEffect
  );

  return (
    <header
      style={navSurface.style as React.CSSProperties}
      className={`sticky top-0 z-40 w-full border-b border-blue-200/70 dark:border-sky-300/20 transition-colors duration-200 ${
        navSurface.className
      } ${hideOnDesktopRailOnly ? 'lg:hidden' : ''}`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 sm:h-18 flex items-center justify-between gap-3 sm:gap-4">
        {/* Zone 1: Custom Uploaded Logo + Brand Wordmark */}
        <a
          href="#"
          className={`flex items-center gap-2.5 text-lg font-semibold text-neutral-950 dark:text-neutral-100 whitespace-nowrap shrink-0 transition-opacity hover:opacity-85 ${getBrandFontClass()}`}
        >
          {branding.logoUrl && (
            <img
              src={branding.logoUrl}
              alt={branding.logoAlt || branding.brandName}
              style={{ height: `${branding.logoHeightPx || 32}px` }}
              className={`w-auto max-w-[160px] object-contain shrink-0 ${logoShapeClass}`}
            />
          )}
          {showWordmark && <span>{branding.brandName}</span>}
        </a>

        {/* Zone 2: Clean Single-Line Nav Links */}
        <nav className="hidden lg:flex items-center gap-5 text-sm font-medium text-neutral-600 dark:text-neutral-400">
          {navLinks.map((link) => (
            <a
              key={link.id}
              href={link.href}
              className="hover:text-neutral-950 dark:hover:text-neutral-100 transition-colors whitespace-nowrap shrink-0"
            >
              {link.label}
            </a>
          ))}
        </nav>

        {/* Zone 3: Theme Toggle + Actions + Bag + RBAC Matrix + Admin Studio */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Global Theme Mode Toggle (Dark <-> High-Contrast Light) */}
          <button
            type="button"
            onClick={handleToggleTheme}
            className="flex items-center gap-1.5 px-2.5 py-1.5 bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-900/90 dark:hover:bg-neutral-800 border border-neutral-300 dark:border-neutral-800 hover:border-neutral-400 dark:hover:border-neutral-700 rounded-md text-xs font-mono font-semibold text-neutral-900 dark:text-neutral-200 transition-all cursor-pointer shadow-sm whitespace-nowrap shrink-0"
            aria-label={activeTheme === 'dark' ? 'Switch to High-Contrast Light Mode' : 'Switch to Default Dark Mode'}
            title={activeTheme === 'dark' ? 'Switch to High-Contrast Light Mode' : 'Switch to Default Dark Mode'}
            data-testid="global-theme-toggle"
          >
            {activeTheme === 'dark' ? (
              <>
                <Sun className="w-3.5 h-3.5 text-amber-400" />
                <span className="hidden xl:inline">Light</span>
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5 text-neutral-900" />
                <span className="hidden xl:inline">Dark</span>
              </>
            )}
          </button>

          {/* Universal Currency Switcher (Default: ₹ INR / Rs.) */}
          <CurrencySwitcher variant="compact" />

          {/* Quick Search & Command Palette Trigger (Cmd+K) */}
          {onOpenCommandCenter && (
            <button
              onClick={() => {
                luxuryFeedback.feedback('whoosh', 'light');
                onOpenCommandCenter();
              }}
              className="flex items-center gap-1.5 px-2.5 py-1.5 bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-900/90 dark:hover:bg-neutral-800 border border-neutral-300 dark:border-neutral-800 hover:border-neutral-400 dark:hover:border-neutral-700 rounded-md text-xs text-neutral-800 hover:text-neutral-950 dark:text-neutral-300 dark:hover:text-white transition-all cursor-pointer shadow-sm"
              title="Open Universal Command Palette (Cmd+K)"
            >
              <Search className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span className="hidden sm:inline text-neutral-800 dark:text-neutral-200 font-medium">Search</span>
              <kbd className="hidden md:inline px-1 py-0.2 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 rounded text-[9px] font-mono text-neutral-700 dark:text-neutral-400">
                ⌘K
              </kbd>
            </button>
          )}

          {/* Academy LMS Portal Trigger */}
          {onOpenLms && (
            <button
              type="button"
              onClick={() => {
                luxuryFeedback.feedback('tap', 'light');
                onOpenLms();
              }}
              className="hidden md:flex items-center gap-1.5 px-2.5 py-1.5 bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-900 dark:hover:bg-neutral-800 border border-neutral-300 dark:border-neutral-800 rounded-md text-xs font-mono font-semibold text-neutral-900 dark:text-neutral-200 transition-all cursor-pointer whitespace-nowrap shrink-0"
              title="Open Academy LMS (#lms)"
            >
              <GraduationCap className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>Academy LMS</span>
            </button>
          )}

          {/* Succezo Business OS Workspace Trigger */}
          {onOpenBusinessOs && isAdminLoggedIn && (
            <button
              type="button"
              onClick={() => {
                luxuryFeedback.feedback('tap', 'light');
                onOpenBusinessOs();
              }}
              className={`${btnClasses} ds-btn-primary sz-btn-corenge hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-mono font-bold transition-all cursor-pointer whitespace-nowrap shrink-0`}
              title="Open Succezo Business OS Workspace (#os/cockpit)"
            >
              <Compass className="w-3.5 h-3.5 text-white" />
              <span>Succezo OS</span>
            </button>
          )}

          <div className="hidden sm:inline-flex">
            <OfflineIndicator tenantId={tenantId} />
          </div>

          <PWAInstallButton compact />

          {/* Operations Hub Quick Switcher Dropdown */}
          {onOpenModule && (
            <div className="relative group">
              <button
                onClick={() => luxuryFeedback.feedback('tap', 'light')}
                className="flex items-center gap-1.5 px-2.5 py-1.5 bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-900 dark:hover:bg-neutral-800 border border-neutral-300 dark:border-neutral-800 rounded-md text-xs font-mono text-neutral-800 hover:text-neutral-950 dark:text-neutral-300 dark:hover:text-white transition-all cursor-pointer"
                title="Open Operations Suite"
              >
                <Layers className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span className="hidden lg:inline">Operations</span>
              </button>

              <div className="absolute right-0 top-full mt-1.5 w-64 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl shadow-2xl p-1.5 hidden group-hover:block z-50 animate-fade-in text-xs space-y-0.5 max-h-[80vh] overflow-y-auto">
                <div className="px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider text-neutral-500 dark:text-neutral-500">
                  Business Operations Suite
                </div>
                <button
                  onClick={() => onOpenModule('pos')}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-left text-neutral-800 hover:text-neutral-950 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:text-white dark:hover:bg-neutral-900 transition-colors cursor-pointer"
                >
                  <Store className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  <span>POS Inventory & Scanner</span>
                </button>
                <button
                  onClick={() => onOpenModule('billing')}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-left text-neutral-800 hover:text-neutral-950 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:text-white dark:hover:bg-neutral-900 transition-colors cursor-pointer"
                >
                  <Receipt className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Billing & Indian GST Studio</span>
                </button>
                <button
                  onClick={() => onOpenModule('appointments')}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-left text-neutral-800 hover:text-neutral-950 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:text-white dark:hover:bg-neutral-900 transition-colors cursor-pointer"
                >
                  <Calendar className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                  <span>Appointments & Bookings</span>
                </button>
                <button
                  onClick={() => onOpenModule('hrms')}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-left text-neutral-800 hover:text-neutral-950 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:text-white dark:hover:bg-neutral-900 transition-colors cursor-pointer"
                >
                  <Users className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                  <span>HRMS & Indian Payroll</span>
                </button>
                <button
                  onClick={() => onOpenModule('tasks')}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-left text-neutral-800 hover:text-neutral-950 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:text-white dark:hover:bg-neutral-900 transition-colors cursor-pointer"
                >
                  <CheckSquare className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  <span>Projects & Agile Tasks</span>
                </button>
                <button
                  onClick={() => onOpenModule('support')}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-left text-neutral-800 hover:text-neutral-950 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:text-white dark:hover:bg-neutral-900 transition-colors cursor-pointer"
                >
                  <LifeBuoy className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400" />
                  <span>Customer Support Desk</span>
                </button>
                <button
                  onClick={() => onOpenModule('suppliers')}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-left text-neutral-800 hover:text-neutral-950 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:text-white dark:hover:bg-neutral-900 transition-colors cursor-pointer"
                >
                  <Building2 className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                  <span>Supplier & Procurement Hub</span>
                </button>
                <button
                  onClick={() => onOpenModule('whatsapp')}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-left text-neutral-800 hover:text-neutral-950 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:text-white dark:hover:bg-neutral-900 transition-colors cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5 text-green-600 dark:text-green-400" />
                  <span>WhatsApp Business CRM</span>
                </button>
                <button
                  onClick={() => onOpenModule('ai_copy')}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-left text-neutral-800 hover:text-neutral-950 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:text-white dark:hover:bg-neutral-900 transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-300" />
                  <span>AI Copy Assistant (Gemini)</span>
                </button>
                <button
                  onClick={() => onOpenModule('integrations')}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-left text-neutral-800 hover:text-neutral-950 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:text-white dark:hover:bg-neutral-900 transition-colors cursor-pointer"
                >
                  <Layers className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                  <span>Integrations & Webhooks</span>
                </button>
                <button
                  onClick={() => onOpenModule('lms')}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-left text-neutral-800 hover:text-neutral-950 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:text-white dark:hover:bg-neutral-900 transition-colors cursor-pointer"
                >
                  <GraduationCap className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  <span>Academy LMS & Learning Paths</span>
                </button>
                <button
                  onClick={() => onOpenModule('performance_analytics')}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-left text-amber-800 hover:text-amber-950 hover:bg-amber-50 dark:text-amber-300 dark:hover:text-white dark:hover:bg-neutral-900 transition-colors cursor-pointer"
                >
                  <BarChart3 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  <span>Performance Analytics (Superadmin)</span>
                </button>
                <button
                  onClick={() => {
                    if (onOpenDeploymentGuide) {
                      onOpenDeploymentGuide();
                    } else if (onOpenModule) {
                      onOpenModule('deploy');
                    }
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-left text-emerald-800 hover:text-emerald-950 hover:bg-emerald-50 dark:text-emerald-300 dark:hover:text-white dark:hover:bg-neutral-900 transition-colors cursor-pointer border-t border-neutral-200 dark:border-neutral-800/80 mt-1 pt-2"
                >
                  <Server className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Production Deployment Guide</span>
                </button>
              </div>
            </div>
          )}

          {/* Shopping Bag Button with Badge */}
          <button
            onClick={onOpenCart}
            className="relative p-2 text-neutral-800 hover:text-neutral-950 bg-neutral-100 hover:bg-neutral-200 border-neutral-300 dark:text-neutral-300 dark:hover:text-white dark:bg-neutral-900 dark:hover:bg-neutral-800 border dark:border-neutral-800 rounded-md transition-colors cursor-pointer"
            title="Open Acquisition Bag"
          >
            <ShoppingBag className="w-4 h-4" />
            {cartItemCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-amber-500 dark:bg-amber-400 text-white dark:text-neutral-950 text-[10px] font-bold flex items-center justify-center font-mono">
                {cartItemCount}
              </span>
            )}
          </button>

          {/* RBAC Portal Trigger */}
          <button
            onClick={onOpenRbacPortal}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs font-mono capitalize transition-all cursor-pointer whitespace-nowrap ${getRoleBadgeStyle(
              activeRole
            )}`}
            title="Switch or open RBAC role portal"
          >
            <Crown className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Role: {activeRole}</span>
          </button>

          {/* Client & Patron Portal Trigger */}
          {onOpenClientPortal && (
            <button
              onClick={onOpenClientPortal}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-amber-600/40 dark:border-amber-500/40 text-amber-900 dark:text-amber-300 hover:text-amber-950 dark:hover:text-white bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/20 dark:hover:bg-amber-950/40 text-xs font-mono transition-all cursor-pointer whitespace-nowrap shrink-0"
              title="Open Client Portal: Order History & Loyalty Rewards"
            >
              <Crown className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span className="hidden sm:inline">Client Portal</span>
            </button>
          )}

          {/* Google Auth Status */}
          {currentUser ? (
            <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 bg-neutral-100 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-md text-xs text-neutral-800 dark:text-neutral-300">
              {currentUser.photoURL ? (
                <img
                  src={currentUser.photoURL}
                  alt={currentUser.displayName || 'User'}
                  className="w-4 h-4 rounded-full object-cover"
                />
              ) : (
                <User className="w-3.5 h-3.5 text-neutral-600 dark:text-neutral-400" />
              )}
              <span className="max-w-[80px] truncate">{currentUser.displayName || currentUser.email}</span>
            </div>
          ) : (
            <button
              onClick={onGoogleSignIn}
              className="hidden sm:flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-neutral-800 hover:text-neutral-950 dark:text-neutral-300 dark:hover:text-white bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-md transition-colors cursor-pointer whitespace-nowrap"
              title="Sign in with Google"
            >
              <LogIn className="w-3 h-3 text-amber-600 dark:text-amber-400" />
              <span>Login</span>
            </button>
          )}

          {onOpenDesignStudio && (
            <button
              type="button"
              data-testid="navbar-open-design-studio-btn"
              onClick={() => {
                luxuryFeedback.feedback('tap', 'light');
                onOpenDesignStudio();
              }}
              title="Open Live Design & Layout Studio (Buttons, H1-H5 Fonts, Colors, Navigation)"
              className={`${btnClasses} hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-neutral-800 hover:text-neutral-950 bg-neutral-100 hover:bg-neutral-200 border-neutral-300 dark:text-neutral-200 dark:hover:text-white dark:bg-neutral-900 dark:hover:bg-neutral-800 border dark:border-neutral-800 cursor-pointer whitespace-nowrap shrink-0`}
            >
              <Palette className="w-3.5 h-3.5" style={{ color: branding.accentColor }} />
              <span className="hidden xl:inline">Design</span>
            </button>
          )}

          {/* Admin Studio Trigger */}
          <button
            onClick={onOpenAdmin}
            title={isAdminLoggedIn ? 'Open Visual CMS Studio' : 'Admin Panel'}
            className={`${btnClasses} flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-neutral-800 hover:text-neutral-950 bg-neutral-100 hover:bg-neutral-200 border-neutral-300 dark:text-neutral-300 dark:hover:text-white dark:bg-neutral-900 dark:hover:bg-neutral-800 border dark:border-neutral-800 transition-colors cursor-pointer whitespace-nowrap shrink-0`}
          >
            {isAdminLoggedIn ? (
              <>
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span className="hidden sm:inline">Studio</span>
              </>
            ) : (
              <>
                <Lock className="w-3.5 h-3.5 text-neutral-600 dark:text-neutral-400" />
                <span className="hidden sm:inline">CMS</span>
              </>
            )}
          </button>

          <button
            onClick={onOpenContact}
            style={{
              backgroundColor: branding.accentColor,
              color: ctaTextColor,
            }}
            className={`${btnClasses} ds-btn-primary sz-btn-corenge px-4 py-1.5 text-xs font-bold hover:brightness-110 transition-all cursor-pointer whitespace-nowrap shrink-0`}
          >
            Inquire
          </button>

          {/* Mobile Hamburger Menu Toggle Button (< lg) */}
          <button
            onClick={() => {
              luxuryFeedback.feedback('tap', 'light');
              setIsMobileMenuOpen((prev) => !prev);
            }}
            className="lg:hidden p-2 text-neutral-800 hover:text-neutral-950 bg-neutral-100 hover:bg-neutral-200 border-neutral-300 dark:text-neutral-300 dark:hover:text-white dark:bg-neutral-900 dark:hover:bg-neutral-800 border dark:border-neutral-800 rounded-md transition-colors cursor-pointer shrink-0 ml-1"
            aria-label={isMobileMenuOpen ? 'Close Navigation Menu' : 'Open Navigation Menu'}
            title={isMobileMenuOpen ? 'Close Menu' : 'Open Menu'}
          >
            {isMobileMenuOpen ? (
              <X className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            ) : (
              <Menu className="w-4 h-4 text-neutral-800 dark:text-neutral-300" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {isMobileMenuOpen && (
        <div className="lg:hidden border-t border-neutral-200 dark:border-neutral-800 bg-white/98 dark:bg-neutral-950/98 backdrop-blur-xl px-6 py-5 max-h-[calc(100vh-4.5rem)] overflow-y-auto animate-fade-in space-y-6">
          {/* Navigation Links */}
          <div>
            <div className="text-[10px] font-mono uppercase tracking-widest text-neutral-500 mb-3 flex items-center justify-between">
              <span>Navigation</span>
              <OfflineIndicator tenantId={tenantId} />
            </div>
            <div className="grid grid-cols-2 gap-2 text-sm font-medium">
              {navLinks.map((link) => (
                <a
                  key={link.id}
                  href={link.href}
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="px-3 py-2 bg-neutral-100 hover:bg-neutral-200 border-neutral-200 text-neutral-900 dark:bg-neutral-900/60 dark:hover:bg-neutral-800/80 border dark:border-neutral-800/70 rounded-md dark:text-neutral-200 transition-colors"
                >
                  {link.label}
                </a>
              ))}
            </div>
          </div>

          {/* Operations Quick Links */}
          {onOpenModule && (
            <div>
              <div className="text-[10px] font-mono uppercase tracking-widest text-neutral-500 mb-3 flex items-center justify-between">
                <span>Operations Suite</span>
                <span className="text-[9px] text-amber-700 dark:text-amber-400">12 Engines</span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <button
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    onOpenModule('pos');
                  }}
                  className="flex items-center gap-2 px-3 py-2 bg-neutral-100 hover:bg-neutral-200 border-neutral-200 text-neutral-900 dark:bg-neutral-900/50 dark:hover:bg-neutral-800 border dark:border-neutral-800 rounded-md dark:text-neutral-300 text-left cursor-pointer"
                >
                  <Store className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span className="truncate">POS Scanner</span>
                </button>
                <button
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    onOpenModule('billing');
                  }}
                  className="flex items-center gap-2 px-3 py-2 bg-neutral-100 hover:bg-neutral-200 border-neutral-200 text-neutral-900 dark:bg-neutral-900/50 dark:hover:bg-neutral-800 border dark:border-neutral-800 rounded-md dark:text-neutral-300 text-left cursor-pointer"
                >
                  <Receipt className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span className="truncate">GST Billing</span>
                </button>
                <button
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    onOpenModule('appointments');
                  }}
                  className="flex items-center gap-2 px-3 py-2 bg-neutral-100 hover:bg-neutral-200 border-neutral-200 text-neutral-900 dark:bg-neutral-900/50 dark:hover:bg-neutral-800 border dark:border-neutral-800 rounded-md dark:text-neutral-300 text-left cursor-pointer"
                >
                  <Calendar className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                  <span className="truncate">Bookings</span>
                </button>
                <button
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    onOpenModule('hrms');
                  }}
                  className="flex items-center gap-2 px-3 py-2 bg-neutral-100 hover:bg-neutral-200 border-neutral-200 text-neutral-900 dark:bg-neutral-900/50 dark:hover:bg-neutral-800 border dark:border-neutral-800 rounded-md dark:text-neutral-300 text-left cursor-pointer"
                >
                  <Users className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
                  <span className="truncate">HRMS & Payroll</span>
                </button>
                <button
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    onOpenModule('tasks');
                  }}
                  className="flex items-center gap-2 px-3 py-2 bg-neutral-100 hover:bg-neutral-200 border-neutral-200 text-neutral-900 dark:bg-neutral-900/50 dark:hover:bg-neutral-800 border dark:border-neutral-800 rounded-md dark:text-neutral-300 text-left cursor-pointer"
                >
                  <CheckSquare className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                  <span className="truncate">Agile Tasks</span>
                </button>
                <button
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    onOpenModule('whatsapp');
                  }}
                  className="flex items-center gap-2 px-3 py-2 bg-neutral-100 hover:bg-neutral-200 border-neutral-200 text-neutral-900 dark:bg-neutral-900/50 dark:hover:bg-neutral-800 border dark:border-neutral-800 rounded-md dark:text-neutral-300 text-left cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5 text-green-600 dark:text-green-400 shrink-0" />
                  <span className="truncate">WhatsApp CRM</span>
                </button>
                <button
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    onOpenModule('support');
                  }}
                  className="flex items-center gap-2 px-3 py-2 bg-neutral-100 hover:bg-neutral-200 border-neutral-200 text-neutral-900 dark:bg-neutral-900/50 dark:hover:bg-neutral-800 border dark:border-neutral-800 rounded-md dark:text-neutral-300 text-left cursor-pointer"
                >
                  <LifeBuoy className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400 shrink-0" />
                  <span className="truncate">Support Desk</span>
                </button>
                <button
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    onOpenModule('integrations');
                  }}
                  className="flex items-center gap-2 px-3 py-2 bg-neutral-100 hover:bg-neutral-200 border-neutral-200 text-neutral-900 dark:bg-neutral-900/50 dark:hover:bg-neutral-800 border dark:border-neutral-800 rounded-md dark:text-neutral-300 text-left cursor-pointer"
                >
                  <Layers className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0" />
                  <span className="truncate">Integrations Hub</span>
                </button>
                <button
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    onOpenModule('suppliers');
                  }}
                  className="flex items-center gap-2 px-3 py-2 bg-neutral-100 hover:bg-neutral-200 border-neutral-200 text-neutral-900 dark:bg-neutral-900/50 dark:hover:bg-neutral-800 border dark:border-neutral-800 rounded-md dark:text-neutral-300 text-left cursor-pointer"
                >
                  <Building2 className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                  <span className="truncate">Suppliers Hub</span>
                </button>
                <button
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    onOpenModule('performance_analytics');
                  }}
                  className="flex items-center gap-2 px-3 py-2 bg-amber-50 hover:bg-amber-100 border-amber-200 text-amber-900 dark:bg-neutral-900/50 dark:hover:bg-neutral-800 border dark:border-neutral-800 rounded-md dark:text-amber-300 text-left cursor-pointer"
                >
                  <BarChart3 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span className="truncate">Analytics BI</span>
                </button>
                <button
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    onOpenModule('ai_copy');
                  }}
                  className="flex items-center gap-2 px-3 py-2 bg-neutral-100 hover:bg-neutral-200 border-neutral-200 text-neutral-900 dark:bg-neutral-900/50 dark:hover:bg-neutral-800 border dark:border-neutral-800 rounded-md dark:text-neutral-300 text-left cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-300 shrink-0" />
                  <span className="truncate">AI Copy Studio</span>
                </button>
                <button
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    if (onOpenLms) onOpenLms();
                    else onOpenModule('lms');
                  }}
                  className="flex items-center gap-2 px-3 py-2 bg-amber-50 hover:bg-amber-100 border-amber-200 text-amber-900 dark:bg-neutral-900/50 dark:hover:bg-neutral-800 border dark:border-neutral-800 rounded-md dark:text-amber-300 text-left cursor-pointer"
                >
                  <GraduationCap className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span className="truncate">Academy LMS</span>
                </button>
                <button
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    if (onOpenDeploymentGuide) onOpenDeploymentGuide();
                    else if (onOpenModule) onOpenModule('deploy');
                  }}
                  className="flex items-center gap-2 px-3 py-2 bg-emerald-50 hover:bg-emerald-100 border-emerald-200 text-emerald-900 dark:bg-neutral-900/50 dark:hover:bg-neutral-800 border dark:border-emerald-800/60 rounded-md dark:text-emerald-300 text-left cursor-pointer col-span-2"
                >
                  <Server className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span className="truncate">Cloud & Shared Hosting Deployment</span>
                </button>
              </div>
            </div>
          )}

          {/* Mobile Theme & Currency Selectors */}
          <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800/80 space-y-4">
            <div className="flex items-center justify-between">
              <div className="text-[10px] font-mono uppercase tracking-widest text-neutral-500">
                Interface Theme
              </div>
              <button
                type="button"
                onClick={handleToggleTheme}
                className="flex items-center gap-2 px-3 py-1.5 bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-900 dark:hover:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 rounded-md text-xs font-mono font-semibold text-neutral-900 dark:text-neutral-200 cursor-pointer"
              >
                {activeTheme === 'dark' ? (
                  <>
                    <Sun className="w-3.5 h-3.5 text-amber-400" />
                    <span>Switch to Light Mode</span>
                  </>
                ) : (
                  <>
                    <Moon className="w-3.5 h-3.5 text-neutral-900" />
                    <span>Switch to Dark Mode</span>
                  </>
                )}
              </button>
            </div>

            {onOpenDesignStudio && (
              <button
                type="button"
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  onOpenDesignStudio();
                }}
                className="w-full flex items-center justify-center gap-2 px-3 py-2.5 bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-900 dark:hover:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 rounded-md text-xs font-semibold text-neutral-900 dark:text-neutral-100 cursor-pointer"
              >
                <Palette className="w-3.5 h-3.5" style={{ color: branding.accentColor }} />
                <span>Customize Fonts, Buttons, Colors &amp; Navigation</span>
              </button>
            )}

            <div>
              <div className="text-[10px] font-mono uppercase tracking-widest text-neutral-500 mb-2">
                Currency (Default: ₹ INR / Rs.)
              </div>
              <CurrencySwitcher variant="inline" />
            </div>
          </div>

          {/* User / Portal Row */}
          <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800/80 flex items-center justify-between gap-3">
            {onOpenClientPortal && (
              <button
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  onOpenClientPortal();
                }}
                className="flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-md border border-amber-500/40 bg-amber-50 text-amber-900 hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-950/20 text-xs font-mono dark:text-amber-300 dark:hover:text-white transition-colors cursor-pointer"
              >
                <Crown className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span>Client Portal</span>
              </button>
            )}

            {currentUser ? (
              <button
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  onSignOut();
                }}
                className="flex items-center gap-1.5 px-3 py-2 bg-neutral-100 hover:bg-neutral-200 border-neutral-300 text-neutral-900 dark:bg-neutral-900 dark:hover:bg-neutral-800 border dark:border-neutral-800 rounded-md text-xs dark:text-neutral-300 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                <span>Sign Out</span>
              </button>
            ) : (
              <button
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  onGoogleSignIn();
                }}
                className="flex items-center gap-1.5 px-3 py-2 bg-neutral-100 hover:bg-neutral-200 border-neutral-300 text-neutral-900 dark:bg-neutral-900 dark:hover:bg-neutral-800 border dark:border-neutral-800 rounded-md text-xs dark:text-neutral-300 transition-colors cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span>Login</span>
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
