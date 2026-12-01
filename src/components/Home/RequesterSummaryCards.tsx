import React from 'react';
import { SummaryCardsGrid } from './DashboardSummaryCards';
import {
  buildDynamicSummaryCards,
  type SummaryCountRecord,
} from './summaryCardUtils';

interface RequesterSummaryCardsProps {
  summaryRecord: SummaryCountRecord;
}

const REQUESTER_FALLBACK_KEYS = [
  'Approved',
  'Rejected',
  'Withdrawn',
  'Pending',
  'UnderModification',
];

export const RequesterSummaryCards: React.FC<RequesterSummaryCardsProps> = ({
  summaryRecord,
}) => {
  const { primaryCards, secondaryCards } = buildDynamicSummaryCards(
    summaryRecord,
    {
      totalSubtitle: 'My submitted requests',
      clarificationSubtitle: 'Requests needing clarification',
      fallbackKeys: REQUESTER_FALLBACK_KEYS,
    }
  );

  return (
    <SummaryCardsGrid
      primaryCards={primaryCards}
      secondaryCards={secondaryCards}
    />
  );
};
