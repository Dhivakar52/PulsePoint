import React from 'react';
import {
  FileText,
  Clock,
  CheckCircle2,
  XCircle,
  HelpCircle,
  Ban,
  FileEdit,
  ArrowRightLeft,
  AlertTriangle,
} from 'lucide-react';

export type SummaryCardIcon = React.ComponentType<{
  size?: number;
  className?: string;
}>;

export interface PrimarySummaryCardItem {
  key: string;
  label: string;
  subtitle: string;
  value: number;
  icon: SummaryCardIcon;
  cardClassName: string;
  iconContainerClassName: string;
}

export interface SecondarySummaryCardItem {
  key: string;
  label: string;
  value: number;
  icon: SummaryCardIcon;
  iconContainerClassName: string;
}

export type SummaryCountRecord = Record<string, unknown> | null;

const SECONDARY_ORDER: Record<string, number> = {
  approved: 1,
  rejected: 2,
  withdrawn: 3,
  pending: 4,
  delegated: 5,
  undermodification: 6,
};

const SECONDARY_META: Record<
  string,
  {
    label: string;
    icon: SummaryCardIcon;
    iconContainerClassName: string;
  }
> = {
  approved: {
    label: 'Approved',
    icon: CheckCircle2,
    iconContainerClassName: 'bg-emerald-50 text-emerald-600',
  },
  rejected: {
    label: 'Rejected',
    icon: XCircle,
    iconContainerClassName: 'bg-rose-50 text-rose-600',
  },
  withdrawn: {
    label: 'Withdrawn',
    icon: Ban,
    iconContainerClassName: 'bg-slate-100 text-slate-600',
  },
  pending: {
    label: 'Pending',
    icon: Clock,
    iconContainerClassName: 'bg-orange-50 text-orange-600',
  },
  delegated: {
    label: 'Delegated',
    icon: ArrowRightLeft,
    iconContainerClassName: 'bg-indigo-50 text-indigo-600',
  },
  undermodification: {
    label: 'Under Modification',
    icon: FileEdit,
    iconContainerClassName: 'bg-purple-50 text-purple-600',
  },
};

export const normalizeSummaryKey = (rawKey: string): string => {
  const withoutApproverPrefix = rawKey.replace(/^approver/i, '');
  return withoutApproverPrefix.toLowerCase().replace(/[^a-z0-9]/g, '');
};

export const formatDynamicStatusLabel = (rawKey: string): string => {
  const withoutPrefix = rawKey.replace(/^approver/i, '');
  const spaced = withoutPrefix
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim();
  return spaced || rawKey;
};

export const toSummaryNumber = (value: unknown): number => {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
};

const unwrapPayloadObject = (data: unknown): Record<string, unknown> | null => {
  let payload: unknown = data;

  for (let depth = 0; depth < 6; depth += 1) {
    if (payload === null || payload === undefined) return null;

    if (typeof payload === 'string') {
      const trimmed = payload.trim();
      if (trimmed === '' || trimmed === '-1' || trimmed === 'null') return null;
      try {
        payload = JSON.parse(trimmed) as unknown;
        continue;
      } catch {
        return null;
      }
    }

    if (Array.isArray(payload)) {
      if (payload.length === 0) return null;
      payload = payload[0];
      continue;
    }

    if (typeof payload === 'object') {
      const record = payload as Record<string, unknown>;
      const wrapperEntry = Object.entries(record).find(
        ([key, val]) =>
          ['data', 'result', 'items'].includes(key.toLowerCase()) && val != null
      );
      if (wrapperEntry) {
        payload = wrapperEntry[1];
        continue;
      }
      return record;
    }

    return null;
  }

  return null;
};

const getCaseInsensitiveProp = (
  record: Record<string, unknown>,
  targetKey: string
): unknown => {
  const lower = targetKey.toLowerCase();
  const entry = Object.entries(record).find(
    ([key]) => key.toLowerCase() === lower
  );
  return entry?.[1];
};

const extractFirstRecord = (bucket: unknown): SummaryCountRecord => {
  let payload: unknown = bucket;
  if (typeof payload === 'string') {
    try {
      payload = JSON.parse(payload) as unknown;
    } catch {
      return null;
    }
  }

  if (Array.isArray(payload)) {
    const first = payload[0];
    return first && typeof first === 'object' && !Array.isArray(first)
      ? (first as Record<string, unknown>)
      : null;
  }

  if (payload && typeof payload === 'object') {
    return payload as Record<string, unknown>;
  }

  return null;
};

export const extractDashboardBuckets = (
  data: unknown
): {
  approverRecord: SummaryCountRecord;
  requesterRecord: SummaryCountRecord;
} => {
  const rootRecord = unwrapPayloadObject(data);
  if (!rootRecord) {
    return { approverRecord: null, requesterRecord: null };
  }

  const approverBucket = getCaseInsensitiveProp(rootRecord, 'ApproverCount');
  const requesterBucket = getCaseInsensitiveProp(rootRecord, 'RequesterCount');

  if (approverBucket !== undefined || requesterBucket !== undefined) {
    return {
      approverRecord: extractFirstRecord(approverBucket),
      requesterRecord: extractFirstRecord(requesterBucket),
    };
  }

  // Fallback for flat legacy summary responses
  return {
    approverRecord: rootRecord,
    requesterRecord: null,
  };
};

interface BuildSummaryCardsOptions {
  totalSubtitle: string;
  clarificationSubtitle: string;
  fallbackKeys: string[];
}

export const buildDynamicSummaryCards = (
  record: SummaryCountRecord,
  options: BuildSummaryCardsOptions
): {
  primaryCards: PrimarySummaryCardItem[];
  secondaryCards: SecondarySummaryCardItem[];
} => {
  const sourceEntries: Array<[string, unknown]> =
    record && Object.keys(record).length > 0
      ? Object.entries(record)
      : [
          ['TotalRequests', 0],
          ['Clarification', 0],
          ...options.fallbackKeys.map((key): [string, unknown] => [key, 0]),
        ];

  const normalizedValues = new Map<string, number>();
  const secondaryCandidates: Array<{
    canonicalKey: string;
    rawKey: string;
    value: number;
    originalIndex: number;
  }> = [];

  sourceEntries.forEach(([rawKey, rawValue], index) => {
    const canonicalKey = normalizeSummaryKey(rawKey);
    if (!canonicalKey) return;
    const numericValue = toSummaryNumber(rawValue);
    normalizedValues.set(canonicalKey, numericValue);

    if (canonicalKey !== 'totalrequests' && canonicalKey !== 'clarification') {
      if (!secondaryCandidates.some((c) => c.canonicalKey === canonicalKey)) {
        secondaryCandidates.push({
          canonicalKey,
          rawKey,
          value: numericValue,
          originalIndex: index,
        });
      }
    }
  });

  secondaryCandidates.sort((a, b) => {
    const orderA = SECONDARY_ORDER[a.canonicalKey] ?? 100 + a.originalIndex;
    const orderB = SECONDARY_ORDER[b.canonicalKey] ?? 100 + b.originalIndex;
    return orderA - orderB;
  });

  const primaryCards: PrimarySummaryCardItem[] = [
    {
      key: 'totalRequests',
      label: 'Total Requests',
      subtitle: options.totalSubtitle,
      value: normalizedValues.get('totalrequests') ?? 0,
      icon: FileText,
      cardClassName:
        'border-blue-200/80 bg-gradient-to-br from-white via-white to-blue-50/45',
      iconContainerClassName: 'bg-blue-50 text-blue-600 ring-1 ring-blue-100',
    },
    {
      key: 'clarification',
      label: 'Clarification',
      subtitle: options.clarificationSubtitle,
      value: normalizedValues.get('clarification') ?? 0,
      icon: HelpCircle,
      cardClassName:
        'border-amber-200/90 bg-gradient-to-br from-white via-white to-amber-50/50',
      iconContainerClassName: 'bg-amber-50 text-amber-600 ring-1 ring-amber-100',
    },
  ];

  const secondaryCards: SecondarySummaryCardItem[] = secondaryCandidates.map(
    ({ canonicalKey, rawKey, value }) => {
      const meta = SECONDARY_META[canonicalKey];
      if (meta) {
        return {
          key: canonicalKey,
          label: meta.label,
          value,
          icon: meta.icon,
          iconContainerClassName: meta.iconContainerClassName,
        };
      }
      return {
        key: canonicalKey,
        label: formatDynamicStatusLabel(rawKey),
        value,
        icon: AlertTriangle,
        iconContainerClassName: 'bg-slate-100 text-slate-600',
      };
    }
  );

  return { primaryCards, secondaryCards };
};
