import React from 'react';
import { IndustryTemplateId } from '../types';
import { Layers, Building, Palette, Gem, Cpu, Watch, Plane, Sparkles, Anchor, SunMedium } from 'lucide-react';

interface TemplateSwitcherProps {
  currentTemplateId: IndustryTemplateId;
  onSelectTemplate: (id: IndustryTemplateId) => void;
}

export const TemplateSwitcher: React.FC<TemplateSwitcherProps> = ({
  currentTemplateId,
  onSelectTemplate,
}) => {
  const templates: { id: IndustryTemplateId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'saas', label: 'Enterprise SaaS', icon: Cpu },
    { id: 'horology', label: 'Haute Horlogerie', icon: Watch },
    { id: 'realestate', label: 'Luxury Real Estate', icon: Building },
    { id: 'aviation', label: 'Private Aviation', icon: Plane },
    { id: 'fineart', label: 'Fine Art Monograph', icon: Sparkles },
    { id: 'hospitality', label: 'Island Sanctuaries', icon: SunMedium },
    { id: 'superyacht', label: 'Superyachts', icon: Anchor },
    { id: 'couture', label: 'Haute Couture', icon: Gem },
    { id: 'agency', label: 'Creative Studio', icon: Palette },
  ];

  return (
    <div className="fixed top-20 right-6 z-30 hidden lg:flex flex-col items-end">
      <div className="flex items-center gap-1.5 p-1.5 bg-white/90 dark:bg-[#071636]/90 backdrop-blur-md border border-blue-200/80 dark:border-sky-300/25 rounded-xl shadow-xl">
        <div className="px-2 py-1 text-[11px] font-mono tracking-wider text-slate-600 dark:text-sky-200/75 flex items-center gap-1 border-r border-blue-200/80 dark:border-sky-300/20 pr-2">
          <Layers className="w-3 h-3 text-[#FF6B1A]" />
          <span>SZ Glassed</span>
        </div>
        {templates.map((t) => {
          const Icon = t.icon;
          const isActive = currentTemplateId === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onSelectTemplate(t.id)}
              className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                isActive
                  ? 'sz-btn-corenge font-semibold'
                  : 'text-slate-600 dark:text-sky-100/75 hover:text-slate-950 dark:hover:text-white hover:bg-blue-50/70 dark:hover:bg-[#102960]/60'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-white' : 'text-slate-500 dark:text-sky-300/75'}`} />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
