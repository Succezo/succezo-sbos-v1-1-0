import React from 'react';

interface ShimmerBlockProps {
  className: string;
}

/**
 * Reusable GPU-composited shimmer placeholder surface.
 * Uses `.workspace-shimmer` (`translate3d` sweep on `::after`, disabled under `prefers-reduced-motion`)
 * with crisp light/dark neutral tones.
 */
const ShimmerBlock: React.FC<ShimmerBlockProps> = ({ className }) => (
  <div
    aria-hidden="true"
    className={`workspace-shimmer bg-slate-200/75 dark:bg-slate-800/75 ${className}`}
  />
);

interface WorkspaceHydrationBarProps {
  active: boolean;
  accentColor?: string;
  label?: string;
}

/**
 * Ultra-thin, non-blocking top hydration indicator bar.
 * Uses a compositor-only horizontal sweep so navigation and already-hydrated views
 * remain fully interactive during background revalidation.
 */
export const WorkspaceHydrationBar: React.FC<WorkspaceHydrationBarProps> = ({
  active,
  accentColor = '#FF6B1A',
  label = 'Synchronizing workspace data',
}) => {
  if (!active) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label}
      data-testid="workspace-hydration-bar"
      className="relative w-full h-0.5 overflow-hidden bg-slate-200/80 dark:bg-slate-800/80 shrink-0"
    >
      <div
        className="h-full w-2/5 rounded-full workspace-bar-sweep"
        style={{ backgroundColor: accentColor }}
      />
    </div>
  );
};

interface WorkspaceModuleSkeletonProps {
  /** Number of KPI cards in the top metric strip (default 6 to match HR/HCM & Business OS modules) */
  kpiCount?: number;
  /** Number of compact table rows to mirror high-density grids */
  rowCount?: number;
  /** Optional header placeholder when the parent module does not render its own static header */
  includeHeader?: boolean;
  testId?: string;
}

/**
 * Geometry-matched, non-blocking shimmer skeleton screen for Business OS workspace modules
 * during initial data hydration. Uses single-elevation 1px hairline borders and dual-theme surfaces.
 */
export const WorkspaceModuleSkeleton: React.FC<WorkspaceModuleSkeletonProps> = ({
  kpiCount = 6,
  rowCount = 5,
  includeHeader = true,
  testId = 'workspace-hydration-skeleton',
}) => {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading workspace content"
      data-testid={testId}
      data-skeleton-variant="shimmer"
      className="space-y-6 select-none"
    >
      <span className="sr-only">Loading workspace data...</span>

      {includeHeader && (
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div className="space-y-2 max-w-2xl w-full">
            <ShimmerBlock className="h-3 w-48 rounded" />
            <ShimmerBlock className="h-6 w-72 rounded" />
            <ShimmerBlock className="h-3.5 w-full max-w-xl rounded" />
          </div>
          <ShimmerBlock className="h-9 w-24 rounded-lg shrink-0" />
        </div>
      )}

      {/* KPI Metric Strip — exact height & grid geometry match */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {Array.from({ length: kpiCount }).map((_, idx) => (
          <div
            key={idx}
            className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5"
          >
            <ShimmerBlock className="h-3 w-20 rounded" />
            <ShimmerBlock className="h-6 w-12 rounded" />
            <ShimmerBlock className="h-3 w-24 rounded" />
          </div>
        ))}
      </div>

      {/* Primary 2/3 Data Table + 1/3 Detail Panel Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="space-y-2">
            <ShimmerBlock className="h-4 w-56 rounded" />
            <ShimmerBlock className="h-3 w-80 max-w-full rounded" />
          </div>

          <div className="border-t border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800/80">
            {Array.from({ length: rowCount }).map((_, idx) => (
              <div key={idx} className="h-10 flex items-center justify-between gap-4 py-2">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <ShimmerBlock className="h-3.5 w-32 rounded" />
                  <ShimmerBlock className="h-3 w-24 rounded hidden sm:block" />
                </div>
                <ShimmerBlock className="h-3.5 w-16 rounded shrink-0" />
                <ShimmerBlock className="h-3.5 w-20 rounded shrink-0" />
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="space-y-2">
            <ShimmerBlock className="h-4 w-40 rounded" />
            <ShimmerBlock className="h-3 w-52 max-w-full rounded" />
          </div>
          <div className="space-y-3 pt-1">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div
                key={idx}
                className="p-3 rounded-lg border border-slate-100 dark:border-slate-800/80 space-y-2"
              >
                <ShimmerBlock className="h-3.5 w-36 rounded" />
                <ShimmerBlock className="h-3 w-24 rounded" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export type HrHcmSkeletonTab =
  | 'people_org'
  | 'attendance_leave'
  | 'performance_comp'
  | 'workforce_ess';

interface HrHcmModuleShimmerSkeletonProps {
  activeTab: HrHcmSkeletonTab;
  testId?: string;
}

/**
 * Tab-aware shimmer skeleton tailored to HR/HCM module surfaces (`people_org`,
 * `attendance_leave`, `performance_comp`, `workforce_ess`) so initial hydration
 * preserves exact KPI card, data table column, and split-panel geometry.
 */
export const HrHcmModuleShimmerSkeleton: React.FC<HrHcmModuleShimmerSkeletonProps> = ({
  activeTab,
  testId = 'hr-hcm-hydration-skeleton',
}) => {
  const isTwoColSplit = activeTab === 'attendance_leave' || activeTab === 'workforce_ess';

  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading HR and workforce overview"
      data-testid={testId}
      data-skeleton-variant="shimmer"
      className="space-y-6 select-none"
    >
      <span className="sr-only">Loading HR and workforce records...</span>

      {/* 6-Card HR/HCM KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div
            key={idx}
            className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5"
          >
            <ShimmerBlock className="h-3 w-24 rounded" />
            <ShimmerBlock className="h-6 w-12 rounded" />
            <ShimmerBlock className="h-3 w-20 rounded" />
          </div>
        ))}
      </div>

      {isTwoColSplit ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {Array.from({ length: 2 }).map((_, panelIdx) => (
            <div
              key={panelIdx}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="space-y-2">
                  <ShimmerBlock className="h-4 w-48 rounded" />
                  <ShimmerBlock className="h-3 w-64 max-w-full rounded" />
                </div>
                <ShimmerBlock className="h-8 w-24 rounded-lg shrink-0" />
              </div>

              <div className="border-t border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800/80">
                {Array.from({ length: 5 }).map((_, rowIdx) => (
                  <div key={rowIdx} className="h-10 flex items-center justify-between gap-3 py-2">
                    <ShimmerBlock className="h-3.5 w-36 rounded" />
                    <ShimmerBlock className="h-3 w-24 rounded hidden sm:block" />
                    <ShimmerBlock className="h-3.5 w-16 rounded shrink-0" />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* 2/3 High-Density Employee / Calibration Table */}
          <div className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="space-y-2">
              <ShimmerBlock className="h-4 w-64 rounded" />
              <ShimmerBlock className="h-3 w-80 max-w-full rounded" />
            </div>

            {/* Table Column Header Shimmer */}
            <div className="grid grid-cols-4 gap-4 pb-2.5 border-b border-slate-200 dark:border-slate-800">
              <ShimmerBlock className="h-3 w-20 rounded" />
              <ShimmerBlock className="h-3 w-24 rounded" />
              <ShimmerBlock className="h-3 w-16 rounded" />
              <ShimmerBlock className="h-3 w-20 rounded justify-self-end" />
            </div>

            {/* Compact 40px Data Rows */}
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {Array.from({ length: 5 }).map((_, rowIdx) => (
                <div key={rowIdx} className="h-10 grid grid-cols-4 items-center gap-4">
                  <div className="space-y-1.5">
                    <ShimmerBlock className="h-3.5 w-28 rounded" />
                    <ShimmerBlock className="h-2.5 w-20 rounded" />
                  </div>
                  <ShimmerBlock className="h-3 w-28 rounded" />
                  <ShimmerBlock className="h-3 w-16 rounded" />
                  <ShimmerBlock className="h-3.5 w-20 rounded justify-self-end" />
                </div>
              ))}
            </div>
          </div>

          {/* 1/3 Org Hierarchy / Compliance / Compensation Stack */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="space-y-2">
              <ShimmerBlock className="h-4 w-44 rounded" />
              <ShimmerBlock className="h-3 w-52 max-w-full rounded" />
            </div>
            <div className="space-y-3 pt-1">
              {Array.from({ length: 4 }).map((_, cardIdx) => (
                <div
                  key={cardIdx}
                  className="p-3 rounded-lg border border-slate-100 dark:border-slate-800/80 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <ShimmerBlock className="h-3.5 w-32 rounded" />
                    <ShimmerBlock className="h-3 w-12 rounded" />
                  </div>
                  <ShimmerBlock className="h-3 w-44 max-w-full rounded" />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

interface PayrollModuleShimmerSkeletonProps {
  /** Include the Payroll header & segmented mode tabs placeholder during workspace-level entitlement hydration */
  includeHeader?: boolean;
  testId?: string;
}

/**
 * Geometry-matched, non-blocking shimmer skeleton for Payroll & Statutory Tax workspace panels
 * (employee selector rail + salary breakdown strip + statutory inputs + calculation CTA).
 */
export const PayrollModuleShimmerSkeleton: React.FC<PayrollModuleShimmerSkeletonProps> = ({
  includeHeader = false,
  testId = 'payroll-hydration-skeleton',
}) => {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading payroll and statutory workspace"
      data-testid={testId}
      data-skeleton-variant="shimmer"
      className="bg-white dark:bg-neutral-950 rounded-xl border border-neutral-200 dark:border-neutral-800 p-6 space-y-6 select-none"
    >
      <span className="sr-only">Loading payroll roster and statutory parameters...</span>

      {includeHeader && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-neutral-200 dark:border-neutral-800">
          <div className="space-y-2 max-w-xl w-full">
            <div className="flex items-center gap-2">
              <ShimmerBlock className="h-4 w-24 rounded" />
              <ShimmerBlock className="h-6 w-64 rounded" />
            </div>
            <ShimmerBlock className="h-3 w-80 max-w-full rounded" />
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <ShimmerBlock className="h-8 w-36 rounded-lg" />
            <ShimmerBlock className="h-8 w-24 rounded-lg" />
          </div>
        </div>
      )}

      {/* 3-Column Payroll Calculator & Statutory Workbench Geometry */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Rail: Employee Selector Cards */}
        <div className="lg:col-span-1 space-y-3">
          <ShimmerBlock className="h-3 w-32 rounded" />
          <div className="space-y-2">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div
                key={idx}
                className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/40 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <ShimmerBlock className="h-3.5 w-32 rounded" />
                  <ShimmerBlock className="h-3 w-16 rounded" />
                </div>
                <ShimmerBlock className="h-3 w-40 rounded" />
                <ShimmerBlock className="h-3 w-28 rounded" />
              </div>
            ))}
          </div>
        </div>

        {/* Right 2/3 Panel: Salary Breakdown, Attendance/TDS Inputs & Statutory Controls */}
        <div className="lg:col-span-2 bg-neutral-50/70 dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 space-y-5">
          <div className="flex items-center justify-between gap-4 pb-3 border-b border-neutral-200 dark:border-neutral-800">
            <div className="space-y-2">
              <ShimmerBlock className="h-4 w-56 rounded" />
              <ShimmerBlock className="h-3 w-72 max-w-full rounded" />
            </div>
            <ShimmerBlock className="h-5 w-28 rounded shrink-0" />
          </div>

          {/* Basic / HRA / Special Allowance Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div
                key={idx}
                className="bg-white dark:bg-neutral-950/70 p-3 rounded border border-neutral-200 dark:border-neutral-800 space-y-2"
              >
                <ShimmerBlock className="h-3 w-24 rounded" />
                <ShimmerBlock className="h-5 w-20 rounded" />
              </div>
            ))}
          </div>

          {/* Days Worked & TDS Inputs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            <div className="space-y-2">
              <ShimmerBlock className="h-3 w-48 rounded" />
              <ShimmerBlock className="h-9 w-full rounded" />
            </div>
            <div className="space-y-2">
              <ShimmerBlock className="h-3 w-44 rounded" />
              <ShimmerBlock className="h-9 w-full rounded" />
            </div>
          </div>

          {/* Statutory Compliance Summary Strip */}
          <div className="flex flex-wrap gap-2 pt-1">
            <ShimmerBlock className="h-6 w-44 rounded" />
            <ShimmerBlock className="h-6 w-48 rounded" />
            <ShimmerBlock className="h-6 w-36 rounded" />
          </div>

          <div className="pt-4 border-t border-neutral-200 dark:border-neutral-800 flex justify-end">
            <ShimmerBlock className="h-9 w-56 rounded-lg" />
          </div>
        </div>
      </div>
    </div>
  );
};

