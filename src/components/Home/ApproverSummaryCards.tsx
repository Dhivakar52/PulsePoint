import React from 'react';
import { SummaryCardsGrid } from './DashboardSummaryCards';
import {
  buildDynamicSummaryCards,
  type SummaryCountRecord,
} from './summaryCardUtils';

interface ApproverSummaryCardsProps {
  summaryRecord: SummaryCountRecord;
}

const APPROVER_FALLBACK_KEYS = [
  'ApproverApproved',
  'ApproverRejected',
  'ApproverPending',
  'ApproverDelegated',
  'ApproverUnderModification',
];

export const ApproverSummaryCards: React.FC<ApproverSummaryCardsProps> = ({
  summaryRecord,
}) => {
  const { primaryCards, secondaryCards } = buildDynamicSummaryCards(
    summaryRecord,
    {
      totalSubtitle: 'Approval requests assigned',
      clarificationSubtitle: 'Requests awaiting clarification',
      fallbackKeys: APPROVER_FALLBACK_KEYS,
    }
  );

  return (
    <SummaryCardsGrid
      primaryCards={primaryCards}
      secondaryCards={secondaryCards}
    />
  );
};
