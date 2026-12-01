import React from 'react';
import {
  buildDynamicSummaryCards,
  type PrimarySummaryCardItem,
  type SecondarySummaryCardItem,
} from './summaryCardUtils';

export type DashboardMetric =
  | 'totalCount'
  | 'pendingCount'
  | 'approvedCount'
  | 'rejectedCount'
  | 'clarificationCount'
  | 'withdrawnCount'
  | 'delegatedCount'
  | 'modificationCount'
  | 'otherCount';

export type DashboardStats = Partial<Record<DashboardMetric, number>>;

interface SummaryCardsGridProps {
  primaryCards: PrimarySummaryCardItem[];
  secondaryCards: SecondarySummaryCardItem[];
}

const SECONDARY_SUBGRID_COLS: Record<number, string> = {
  1: 'grid-cols-1',
  2: 'grid-cols-2',
  3: 'grid-cols-2 sm:grid-cols-3',
  4: 'grid-cols-2',
  5: 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3',
  6: 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3',
};

export const SummaryCardsGrid: React.FC<SummaryCardsGridProps> = ({
  primaryCards,
  secondaryCards,
}) => {
  const secondaryGridClass =
    SECONDARY_SUBGRID_COLS[secondaryCards.length] ??
    'grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
      {/* First 6 Columns: 2 Prominent Primary Cards */}
      <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-3.5 xl:gap-4 h-full">
        {primaryCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.key}
              className={`p-4 sm:p-5 xl:p-6 rounded-2xl border shadow-xs hover:shadow-md transition-all flex items-center justify-between gap-3 h-full ${card.cardClassName}`}
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-700">{card.label}</p>
                <div className="mt-1.5 flex items-baseline gap-2.5 flex-wrap">
                  <span className="text-3xl xl:text-4xl font-bold font-mono tracking-tight text-slate-900">
                    {card.value}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-500">{card.subtitle}</p>
              </div>
              <div
                className={`w-10 h-10 xl:w-12 xl:h-12 shrink-0 rounded-2xl flex items-center justify-center ${card.iconContainerClassName}`}
              >
                <Icon size={20} />
              </div>
            </div>
          );
        })}
      </div>

      {/* Balance 6 Columns: Dynamic Compact Status Cards */}
      <div
        className={`lg:col-span-6 grid auto-rows-fr gap-3 h-full ${secondaryGridClass}`}
      >
        {secondaryCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.key}
              className="p-3 sm:p-3.5 rounded-xl bg-white border border-slate-200/80 shadow-xs hover:shadow-sm transition-all flex items-center justify-between gap-2.5 h-full"
            >
              <div className="min-w-0">
                <span className="block text-xs font-medium text-slate-500 leading-snug">
                  {card.label}
                </span>
                <div className="mt-1">
                  <span className="text-xl sm:text-2xl font-bold font-mono text-slate-900">
                    {card.value}
                  </span>
                </div>
              </div>
              <div
                className={`w-8 h-8 shrink-0 rounded-lg flex items-center justify-center ${card.iconContainerClassName}`}
              >
                <Icon size={16} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

interface DashboardSummaryCardsProps {
  stats: DashboardStats;
}

export const DashboardSummaryCards: React.FC<DashboardSummaryCardsProps> = ({
  stats,
}) => {
  const { primaryCards, secondaryCards } = buildDynamicSummaryCards(
    {
      TotalRequests: stats.totalCount ?? 0,
      Clarification: stats.clarificationCount ?? 0,
      Approved: stats.approvedCount ?? 0,
      Rejected: stats.rejectedCount ?? 0,
      Withdrawn: stats.withdrawnCount ?? 0,
      Pending: stats.pendingCount ?? 0,
      Delegated: stats.delegatedCount ?? 0,
      UnderModification: stats.modificationCount ?? 0,
    },
    {
      totalSubtitle: 'All tracked requests',
      clarificationSubtitle: 'Requests awaiting clarification',
      fallbackKeys: [
        'Approved',
        'Rejected',
        'Withdrawn',
        'Pending',
        'Delegated',
        'UnderModification',
      ],
    }
  );

  return (
    <SummaryCardsGrid
      primaryCards={primaryCards}
      secondaryCards={secondaryCards}
    />
  );
};
