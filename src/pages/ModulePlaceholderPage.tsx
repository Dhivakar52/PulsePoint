import React from 'react';
import type { ElementType } from 'react';

export interface ModulePlaceholderPageProps {
  title: string;
  section: string;
  icon: ElementType;
}

const ModulePlaceholderPage: React.FC<ModulePlaceholderPageProps> = ({
  title,
  section,
  icon: Icon,
}) => {
  return (
    <div className="p-3.5 sm:p-5 md:p-6 space-y-5">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 border border-emerald-200/70 text-[#08805e] shrink-0">
          <Icon className="h-5 w-5" />
        </div>
        <div>
          <span className="inline-block text-[11px] font-semibold uppercase tracking-wider text-[#1861ae]">
            {section}
          </span>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            {title}
          </h2>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <p className="text-sm text-slate-600">
          This {title} page is a placeholder and is ready for future implementation.
        </p>
      </div>
    </div>
  );
};

export default ModulePlaceholderPage;
