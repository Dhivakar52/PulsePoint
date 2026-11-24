import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import type { ColumnDef } from '@tanstack/react-table';
import {
  FileText,
  Clock,
  CheckCircle2,
  XCircle,
  HelpCircle,
  Ban,
  FileEdit,
  ChevronRight,
  AlertTriangle,
  Send,
  Search,
} from 'lucide-react';
import { nominationService } from '@/services/nominationService';
import {
  fetchApprovalUsers,
  fetchDashboard,
  fetchMyRequests,
  mapRequestListItem,
  parseApiResponse,
  type RequestListItem,
} from '@/services/servicesApi';
import type Nomination from '@/dataTypes/nomination';
import { DataTable } from '@/common/Datatable';
import { Pagination } from '@/common/Pagination';
import { ActionMenu } from '@/common/ActionMenu';
import { formatDateDDMMYYYY, parseDate } from '@/lib/utils';
import { useAuthStore } from '@/store/useAuthStore';
import { renderStatusBadge } from '@/components/shared/StatusBadge';
import { toast } from '@/components/ui/sonner';

const getDaysLeft = (deadlineStr?: string) => {
  if (!deadlineStr) return null;
  const target = parseDate(deadlineStr);
  if (!target) return null;
  target.setHours(0, 0, 0, 0);
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - now.getTime()) / 864e5);
};

const categorizeStatus = (
  status?: string
): 'pending' | 'approved' | 'rejected' | 'clarification' | 'withdrawn' | 'modification' | 'other' => {
  const s = (status || '').trim().toLowerCase();
  if (!s) return 'other';
  if (s.includes('withdraw')) return 'withdrawn';
  if (s.includes('clarif') || s === 'seek clarification') return 'clarification';
  if (s.includes('modify') || s.includes('modification')) return 'modification';
  if (s === 'approved') return 'approved';
  if (s === 'rejected') return 'rejected';
  if (s === 'pending' || s === 'pending approval' || s === 'in review' || s === 'under review') return 'pending';
  return 'other';
};

type DashboardMetric =
  | 'totalCount'
  | 'pendingCount'
  | 'approvedCount'
  | 'rejectedCount'
  | 'clarificationCount'
  | 'withdrawnCount'
  | 'modificationCount'
  | 'otherCount';

type DashboardStats = Partial<Record<DashboardMetric, number>>;

const metricAliases: Record<DashboardMetric, string[]> = {
  totalCount: ['TotalRequests', 'totalRequests', 'totalCount', 'totalRequest', 'totalRequestCount', 'TotalCount'],
  pendingCount: ['Pending', 'pending', 'pendingCount', 'pendingRequests', 'pendingRequestCount'],
  approvedCount: ['Approved', 'approved', 'approvedCount', 'approvedRequests', 'approvedRequestCount'],
  rejectedCount: ['Rejected', 'rejected', 'rejectedCount', 'rejectedRequests', 'rejectedRequestCount'],
  clarificationCount: ['Clarification', 'clarification', 'clarificationCount', 'clarificationRequests', 'clarificationRequestCount'],
  withdrawnCount: ['Withdrawn', 'withdrawn', 'withdrawnCount', 'withdrawnRequests', 'withdrawnRequestCount'],
  modificationCount: ['modificationCount', 'modificationRequests', 'underModificationCount'],
  otherCount: ['otherCount', 'otherRequests', 'otherRequestCount'],
};

const normalizeKey = (key: string) => key.toLowerCase().replace(/[^a-z0-9]/g, '');

const getNumericValue = (
  record: Record<string, unknown>,
  aliases: string[]
): number | undefined => {
  const normalizedRecord = new Map(
    Object.entries(record).map(([key, value]) => [normalizeKey(key), value])
  );

  for (const alias of aliases) {
    const value = normalizedRecord.get(normalizeKey(alias));
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string' && value.trim() !== '') {
      const parsed = Number(value);
      if (Number.isFinite(parsed)) return parsed;
    }
  }

  return undefined;
};

const getTextValue = (
  record: Record<string, unknown>,
  aliases: string[]
): string | undefined => {
  const normalizedRecord = new Map(
    Object.entries(record).map(([key, value]) => [normalizeKey(key), value])
  );

  for (const alias of aliases) {
    const value = normalizedRecord.get(normalizeKey(alias));
    if (typeof value === 'string' && value.trim() !== '') return value;
  }

  return undefined;
};

/**
 * Safely parses the GET /api/dashboard?userID={id} array response:
 * [
 *   {
 *     "TotalRequests": 7,
 *     "Pending": 5,
 *     "Approved": 1,
 *     "Rejected": 1,
 *     "Clarification": 0,
 *     "Withdrawn": 0
 *   }
 * ]
 */
const parseDashboardSummary = (data: unknown): DashboardStats | null => {
  if (data === null || data === undefined) {
    return {
      totalCount: 0,
      pendingCount: 0,
      approvedCount: 0,
      rejectedCount: 0,
      clarificationCount: 0,
      withdrawnCount: 0,
    };
  }

  let payload: unknown = data;
  while (typeof payload === 'string') {
    const trimmed = payload.trim();
    if (trimmed === '' || trimmed === '-1' || trimmed === 'null') {
      return {
        totalCount: 0,
        pendingCount: 0,
        approvedCount: 0,
        rejectedCount: 0,
        clarificationCount: 0,
        withdrawnCount: 0,
      };
    }
    try {
      payload = JSON.parse(trimmed) as unknown;
    } catch {
      return null;
    }
  }

  // Handle wrapper object e.g. { data: [...] } or { result: [...] }
  if (typeof payload === 'object' && payload !== null && !Array.isArray(payload)) {
    const obj = payload as Record<string, unknown>;
    const wrapper = Object.entries(obj).find(([key, val]) =>
      ['data', 'result', 'items'].includes(key.toLowerCase()) && val != null
    );
    if (wrapper) {
      return parseDashboardSummary(wrapper[1]);
    }
  }

  // If payload is an array, inspect first element
  let summaryRecord: Record<string, unknown> | null = null;
  if (Array.isArray(payload)) {
    if (payload.length === 0) {
      return {
        totalCount: 0,
        pendingCount: 0,
        approvedCount: 0,
        rejectedCount: 0,
        clarificationCount: 0,
        withdrawnCount: 0,
      };
    }
    const first = payload[0];
    if (typeof first === 'object' && first !== null && !Array.isArray(first)) {
      summaryRecord = first as Record<string, unknown>;
    }
  } else if (typeof payload === 'object' && payload !== null) {
    summaryRecord = payload as Record<string, unknown>;
  }

  if (!summaryRecord) return null;

  const normalizedMap = new Map<string, unknown>();
  for (const [key, value] of Object.entries(summaryRecord)) {
    normalizedMap.set(normalizeKey(key), value);
  }

  // Check if at least one expected metric exists
  const hasExpectedKeys = [
    'totalrequests',
    'totalcount',
    'pending',
    'approved',
    'rejected',
    'clarification',
    'withdrawn',
  ].some((k) => normalizedMap.has(k));

  if (!hasExpectedKeys) return null;

  const parseNumber = (val: unknown): number => {
    if (typeof val === 'number' && Number.isFinite(val)) return val;
    if (typeof val === 'string' && val.trim() !== '') {
      const parsed = Number(val);
      if (Number.isFinite(parsed)) return parsed;
    }
    return 0;
  };

  const getMetric = (aliases: string[]): number => {
    for (const alias of aliases) {
      const norm = normalizeKey(alias);
      if (normalizedMap.has(norm)) {
        return parseNumber(normalizedMap.get(norm));
      }
    }
    return 0;
  };

  return {
    totalCount: getMetric(['TotalRequests', 'totalRequests', 'totalCount']),
    pendingCount: getMetric(['Pending', 'pending', 'pendingCount', 'pendingRequests']),
    approvedCount: getMetric(['Approved', 'approved', 'approvedCount', 'approvedRequests']),
    rejectedCount: getMetric(['Rejected', 'rejected', 'rejectedCount', 'rejectedRequests']),
    clarificationCount: getMetric(['Clarification', 'clarification', 'clarificationCount', 'clarificationRequests']),
    withdrawnCount: getMetric(['Withdrawn', 'withdrawn', 'withdrawnCount', 'withdrawnRequests']),
  };
};

const getDashboardRecords = (data: unknown): Record<string, unknown>[] => {
  let payload = data;
  while (typeof payload === 'string') {
    const trimmed = payload.trim();
    if (trimmed === '' || trimmed === '-1' || trimmed === 'null') return [];
    try {
      payload = JSON.parse(trimmed) as unknown;
    } catch (error) {
      console.error('Unable to parse dashboard API response:', error);
      return [];
    }
  }

  if (Array.isArray(payload)) {
    return payload.filter(
      (item): item is Record<string, unknown> =>
        typeof item === 'object' && item !== null && !Array.isArray(item)
    );
  }

  if (typeof payload !== 'object' || payload === null) return [];

  const record = payload as Record<string, unknown>;
  const wrapper = Object.entries(record).find(
    ([key, value]) =>
      ['data', 'result', 'items'].includes(normalizeKey(key)) &&
      (Array.isArray(value) || (typeof value === 'object' && value !== null) || typeof value === 'string')
  );
  if (wrapper) return getDashboardRecords(wrapper[1]);

  return [record];
};

const getDashboardStats = (data: unknown): DashboardStats => {
  const records = getDashboardRecords(data);
  const stats: DashboardStats = {};
  const groupedStatusRecords =
    records.length > 0 &&
    records.every((record) => {
      const hasStatus = Boolean(getTextValue(record, ['RequestStatus', 'Status', 'StatusName']));
      const hasCount =
        getNumericValue(record, ['StatusCount', 'RequestCount', 'Count', 'TotalCount']) !== undefined;
      const hasRequestId = Object.keys(record).some(
        (key) => normalizeKey(key) === 'requestid'
      );
      return hasStatus && hasCount && !hasRequestId;
    });

  for (const metric of Object.keys(metricAliases) as DashboardMetric[]) {
    if (metric === 'totalCount' && groupedStatusRecords) continue;
    for (const record of records) {
      const value = getNumericValue(record, metricAliases[metric]);
      if (value !== undefined) {
        stats[metric] = value;
        break;
      }
    }
  }

  const statusCounts: DashboardStats = {};
  let hasStatusCounts = false;
  for (const record of records) {
    const status = getTextValue(record, ['RequestStatus', 'Status', 'StatusName']);
    const count = getNumericValue(
      record,
      groupedStatusRecords
        ? ['StatusCount', 'RequestCount', 'Count', 'TotalCount']
        : ['StatusCount', 'RequestCount', 'Count']
    );
    if (!status || count === undefined) continue;

    hasStatusCounts = true;
    const metric = `${categorizeStatus(status)}Count` as DashboardMetric;
    statusCounts[metric] = (statusCounts[metric] || 0) + count;
  }

  if (!hasStatusCounts) {
    for (const record of records) {
      const status = getTextValue(record, ['RequestStatus', 'Status', 'StatusName']);
      if (!status) continue;
      const metric = `${categorizeStatus(status)}Count` as DashboardMetric;
      statusCounts[metric] = (statusCounts[metric] || 0) + 1;
    }
  }

  for (const metric of Object.keys(statusCounts) as DashboardMetric[]) {
    stats[metric] ??= statusCounts[metric];
  }

  const hasRequestStatuses = records.some((record) =>
    Boolean(getTextValue(record, ['RequestStatus', 'Status', 'StatusName']))
  );
  if (hasRequestStatuses) {
    for (const metric of [
      'pendingCount',
      'approvedCount',
      'rejectedCount',
      'clarificationCount',
      'withdrawnCount',
      'modificationCount',
      'otherCount',
    ] as const) {
      stats[metric] ??= 0;
    }
  }

  if (stats.totalCount === undefined) {
    stats.totalCount = hasStatusCounts
      ? Object.values(statusCounts).reduce((total, count) => total + (count || 0), 0)
      : hasRequestStatuses
        ? Object.values(statusCounts).reduce((total, count) => total + (count || 0), 0)
        : undefined;
  }

  return stats;
};

export const DashboardComponent: React.FC = () => {
  const navigate = useNavigate();
  const [approvalRequests, setApprovalRequests] = useState<Nomination[]>([]);
  const [myRequestRecords, setMyRequestRecords] = useState<Nomination[]>([]);
  const [dashboardStats, setDashboardStats] = useState<DashboardStats>({});
  const [approvalSearch, setApprovalSearch] = useState('');
  const [myRequestsSearch, setMyRequestsSearch] = useState('');
  const [approvalPage, setApprovalPage] = useState(1);
  const [myRequestsPage, setMyRequestsPage] = useState(1);
  const [approvalPageSize, setApprovalPageSize] = useState(5);
  const [myRequestsPageSize, setMyRequestsPageSize] = useState(5);
  const [isLoading, setIsLoading] = useState(true);

  const authUserId = useAuthStore((state) => state.userId);

  useEffect(() => {
    const userID = Number(authUserId || useAuthStore.getState().userId || 0);
    if (!Number.isInteger(userID) || userID <= 0) {
      console.warn('Unable to fetch dashboard data: invalid or unauthenticated UserID.');
      setIsLoading(false);
      return;
    }

    let isMounted = true;
    const loadDashboardData = async () => {
      setIsLoading(true);
      try {
        const [dashboardResult, approvalResult, myRequestsResult] = await Promise.allSettled([
          fetchDashboard(userID),
          fetchApprovalUsers(userID, { pageNo: 1, recordCount: 1000 }),
          fetchMyRequests(userID, { pageNo: 1, recordCount: 1000 }),
        ]);
        console.log('[Dashboard] All settled results:', {
          dashboardResult,
          approvalResult,
          myRequestsResult,
        });
        if (!isMounted) return;

        let approvalRecords: RequestListItem[] = [];
        let myRequestItems: RequestListItem[] = [];

        if (approvalResult.status === 'fulfilled') {
          approvalRecords = parseApiResponse<RequestListItem>(approvalResult.value);
          setApprovalRequests(approvalRecords.map(mapRequestListItem));
        } else {
          console.error('Fetch Approval Users Error:', approvalResult.reason);
          toast.error('Unable to fetch approval requests.');
          setApprovalRequests([]);
        }

        if (myRequestsResult.status === 'fulfilled') {
          myRequestItems = parseApiResponse<RequestListItem>(myRequestsResult.value);
          setMyRequestRecords(myRequestItems.map(mapRequestListItem));
        } else {
          console.error('Fetch My Requests Error:', myRequestsResult.reason);
          toast.error('Unable to fetch my requests.');
          setMyRequestRecords([]);
        }

        let stats: DashboardStats = {};
        if (dashboardResult.status === 'fulfilled') {
          console.log('[Dashboard] API Response data:', dashboardResult.value);
          const directSummary = parseDashboardSummary(dashboardResult.value);
          if (directSummary) {
            stats = directSummary;
          } else {
            stats = getDashboardStats(dashboardResult.value);
          }
        } else {
          const reason = dashboardResult.reason;
          let status: number | undefined;
          let responseData: unknown;
          if (axios.isAxiosError(reason)) {
            status = reason.response?.status;
            responseData = reason.response?.data;
          }
          console.error('Fetch Dashboard Error:', {
            status,
            data: responseData,
            error: reason,
          });
          toast.error('Unable to fetch dashboard summary.');
        }

        setDashboardStats(stats);
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    void loadDashboardData();

    const handleUpdate = () => {
      void loadDashboardData();
    };
    window.addEventListener('easyapprove_nominations_updated', handleUpdate);

    return () => {
      isMounted = false;
      window.removeEventListener('easyapprove_nominations_updated', handleUpdate);
    };
  }, [authUserId]);

  const filteredApprovalRequests = useMemo(() => {
    const query = approvalSearch.trim().toLowerCase();
    if (!query) return approvalRequests;
    return approvalRequests.filter((request) =>
      [
        request.number,
        request.id,
        request.title,
        request.type,
        request.requesterName,
        request.department,
        request.approverName,
        request.status,
      ].some((value) => value?.toLowerCase().includes(query))
    );
  }, [approvalRequests, approvalSearch]);

  const filteredMyRequests = useMemo(() => {
    const q = myRequestsSearch.trim().toLowerCase();
    if (!q) return myRequestRecords;
    return myRequestRecords.filter((request) =>
      [
        request.title,
        request.number,
        request.id,
        request.approverName,
        request.type,
        request.department,
        request.status,
      ].some((value) => value?.toLowerCase().includes(q))
    );
  }, [myRequestRecords, myRequestsSearch]);

  useEffect(() => setApprovalPage(1), [approvalSearch]);
  useEffect(() => setMyRequestsPage(1), [myRequestsSearch]);

  const paginatedApprovalRequests = useMemo(() => {
    const start = (approvalPage - 1) * approvalPageSize;
    return filteredApprovalRequests.slice(start, start + approvalPageSize);
  }, [filteredApprovalRequests, approvalPage, approvalPageSize]);

  const paginatedMyRequests = useMemo(() => {
    const start = (myRequestsPage - 1) * myRequestsPageSize;
    return filteredMyRequests.slice(start, start + myRequestsPageSize);
  }, [filteredMyRequests, myRequestsPage, myRequestsPageSize]);

  const handleOpenDetails = (r: Nomination) => {
    try {
      sessionStorage.setItem(
        'ea_nav_source',
        JSON.stringify({ page: 'dashboard', label: 'Dashboard', url: '/home' })
      );
    } catch {
      // Ignore storage errors
    }
    const targetId = r.RequestID || r.id;
    navigate(`/my-request/${targetId}`);
  };

  const handleRemindApprover = (r: Nomination) => {
    const result = nominationService.wfRemind(r.id);
    if (result.success) {
      toast.success(`Reminder sent for request ${r.number || r.id}.`);
    } else {
      toast.error(result.error || 'Unable to send reminder.');
    }
  };

  const handleModifyRequest = (r: Nomination) => {
    try {
      sessionStorage.setItem(
        'ea_nav_source',
        JSON.stringify({ page: 'dashboard', label: 'Dashboard', url: '/home' })
      );
    } catch {
      // Ignore storage errors
    }
    const targetId = r.RequestID || r.id;
    navigate(`/modify/${targetId}`);
  };

  const handleWithdrawRequest = (r: Nomination) => {
    const res = nominationService.wfWithdraw(
      r.id,
      'Withdrawn by requester from Dashboard',
      r.nominee || 'Requester'
    );
    if (res.success) {
      toast.warning(`Request ${r.number || r.id} has been withdrawn.`);
    } else {
      toast.error(res.error || 'Withdrawal failed.');
    }
  };

  // Reusable columns definition matching My Requests:
  // ID -> Title -> Type -> Requester Org -> Requested By -> Approver -> Submission Date -> Deadline -> Status -> Actions
  const columns = useMemo<ColumnDef<Nomination>[]>(
    () => [
      {
        accessorKey: 'number',
        header: 'ID',
        cell: ({ row }) => {
          const r = row.original;
          return (
            <button
              type="button"
              className="link mono font-semibold text-blue-600 hover:text-blue-800 cursor-pointer"
              onClick={() => handleOpenDetails(r)}
              title="View complete details"
            >
              {r.number || ''}
            </button>
          );
        },
      },
      {
        accessorKey: 'title',
        header: 'Title',
        cell: ({ row }) => (
          <div className="font-semibold text-slate-800 truncate" title={row.original.title}>
            {row.original.title}
          </div>
        ),
      },
      {
        accessorKey: 'type',
        header: 'Type',
        cell: ({ row }) => {
          const r = row.original;
          return (
            <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-slate-100 text-slate-700">
              {r.type || r.category || ''}
            </span>
          );
        },
      },
      {
        id: 'requesterOrg',
        header: 'Requester Org',
        cell: ({ row }) => {
          const r = row.original;
          return (
            <span className="text-xs text-slate-700 font-medium">
              {r.department || r.entity || ''}
            </span>
          );
        },
      },
      {
        accessorKey: 'requesterName',
        header: 'Requested By',
        cell: ({ row }) => {
          const r = row.original;
          return (
            <div className="font-medium text-slate-800">
              {r.requesterName || r.nominee || ''}
            </div>
          );
        },
      },
      {
        accessorKey: 'approverName',
        header: 'Approver',
        cell: ({ row }) => {
          const r = row.original;
          return (
            <div className="font-medium text-slate-800">
              {r.approverName || r.assignedEmployee || ''}
            </div>
          );
        },
      },
      {
        accessorKey: 'createdAt',
        header: 'Submission Date',
        cell: ({ row }) => (
          <span className="font-mono text-xs text-slate-600 whitespace-nowrap">
            {formatDateDDMMYYYY(row.original.createdAt || row.original.submittedDate)}
          </span>
        ),
      },
      {
        accessorKey: 'deadline',
        header: 'Deadline',
        cell: ({ row }) => {
          const r = row.original;
          const days = getDaysLeft(r.deadline);
          const isOverdue = days !== null && days < 0;
          const isDueSoon = days !== null && days >= 0 && days <= 3;
          return (
            <div className="whitespace-nowrap">
              <div className="font-medium text-slate-700">{formatDateDDMMYYYY(r.deadline)}</div>
              {isOverdue && (
                <div className="mt-1">
                  <span className="chip chip-danger !text-[11px]">
                    <i className="fa-solid fa-triangle-exclamation text-[10px]"></i> Overdue by{' '}
                    {Math.abs(days)} d
                  </span>
                </div>
              )}
              {!isOverdue && isDueSoon && (
                <div className="mt-1">
                  <span className="chip chip-warn !text-[11px]">
                    <i className="fa-solid fa-clock text-[10px]"></i>{' '}
                    {days === 0 ? 'Due today' : days === 1 ? 'Due tomorrow' : `Due in ${days} d`}
                  </span>
                </div>
              )}
            </div>
          );
        },
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => row.original.status ? renderStatusBadge(row.original) : null,
      },
      {
        id: 'actions',
        header: 'Actions',
        cell: ({ row }) => {
          const r = row.original;
          const isPending =
            r.status === 'Pending' || r.status === 'In Review' || r.status === 'Under Review';
          const canWithdraw =
            r.status !== 'Approved' && r.status !== 'Rejected' && (r.status as string) !== 'Withdrawn';

          return (
            <div className="flex items-center justify-center w-full">
              <ActionMenu
                item={r}
                actions={[
                  {
                    label: 'View Details',
                    icon: <i className="fa-solid fa-eye text-blue-600 mr-2"></i>,
                    onClick: () => handleOpenDetails(r),
                  },
                  ...(isPending
                    ? [
                      {
                        label: 'Remind Approver',
                        icon: <i className="fa-regular fa-bell text-slate-500 mr-2"></i>,
                        onClick: () => handleRemindApprover(r),
                      },
                    ]
                    : []),
                  {
                    label: 'Modify Request',
                    icon: <i className="fa-solid fa-pen-to-square text-blue-500 mr-2"></i>,
                    onClick: () => handleModifyRequest(r),
                  },
                  ...(canWithdraw
                    ? [
                      {
                        label: 'Withdraw Request',
                        icon: <i className="fa-solid fa-ban text-rose-500 mr-2"></i>,
                        variant: 'danger' as const,
                        onClick: () => handleWithdrawRequest(r),
                      },
                    ]
                    : []),
                ]}
              />
            </div>
          );
        },
      },
    ],
    []
  );

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6">
      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        {/* Card 1: Total Requests */}
        <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs hover:shadow-md transition">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Total Requests</span>
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <FileText size={18} />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-3xl font-bold font-mono text-slate-900">{dashboardStats.totalCount ?? '—'}</span>
          </div>
        </div>

        {/* Card 2: Pending */}
        <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs hover:shadow-md transition">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Pending</span>
            <div className="w-9 h-9 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center">
              <Clock size={18} />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-3xl font-bold font-mono text-slate-900">{dashboardStats.pendingCount ?? '—'}</span>
          </div>
        </div>

        {/* Card 3: Approved */}
        <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs hover:shadow-md transition">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Approved</span>
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 size={18} />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-3xl font-bold font-mono text-slate-900">{dashboardStats.approvedCount ?? '—'}</span>
          </div>
        </div>

        {/* Card 4: Rejected */}
        <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs hover:shadow-md transition">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Rejected</span>
            <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
              <XCircle size={18} />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-3xl font-bold font-mono text-slate-900">{dashboardStats.rejectedCount ?? '—'}</span>
          </div>
        </div>

        {/* Card 5: Clarification */}
        <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs hover:shadow-md transition">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Clarification</span>
            <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <HelpCircle size={18} />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-3xl font-bold font-mono text-slate-900">{dashboardStats.clarificationCount ?? '—'}</span>
          </div>
        </div>

        {/* Card 6: Withdrawn */}
        <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs hover:shadow-md transition">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Withdrawn</span>
            <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center">
              <Ban size={18} />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-3xl font-bold font-mono text-slate-900">{dashboardStats.withdrawnCount ?? '—'}</span>
          </div>
        </div>

        {/* Card 7: Under Modification (when applicable) */}
        {(dashboardStats.modificationCount ?? 0) > 0 && (
          <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs hover:shadow-md transition">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Under Modification</span>
              <div className="w-9 h-9 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
                <FileEdit size={18} />
              </div>
            </div>
            <div className="mt-3">
              <span className="text-3xl font-bold font-mono text-slate-900">{dashboardStats.modificationCount}</span>
            </div>
          </div>
        )}

        {/* Card 8: Other Statuses (when applicable) */}
        {(dashboardStats.otherCount ?? 0) > 0 && (
          <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs hover:shadow-md transition">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Other</span>
              <div className="w-9 h-9 rounded-xl bg-gray-100 text-gray-600 flex items-center justify-center">
                <AlertTriangle size={18} />
              </div>
            </div>
            <div className="mt-3">
              <span className="text-3xl font-bold font-mono text-slate-900">{dashboardStats.otherCount}</span>
            </div>
          </div>
        )}
      </div>


      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
              <AlertTriangle size={17} />
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h2 className="text-base font-bold text-slate-900">Approval Requests</h2>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                  {filteredApprovalRequests.length} Requests
                </span>
              </div>
              {/* <p className="text-xs text-slate-500 mt-0.5">
                Pending requests whose deadlines have passed, sorted by oldest deadline first.
              </p> */}
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 w-3.5 h-3.5 pointer-events-none" />
              <input
                type="search"
                value={approvalSearch}
                onChange={(event) => setApprovalSearch(event.target.value)}
                placeholder="Search approval requests"
                className="pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 w-44 sm:w-56 transition"
              />
            </div>
            <button
              type="button"
              onClick={() => navigate('/approvals')}
              className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition flex items-center gap-1 cursor-pointer"
            >
              <span>View All Approvals</span>
              <ChevronRight size={14} />
            </button>
          </div>
        </div>

        <DataTable
          columns={columns}
          data={paginatedApprovalRequests}
          isLoading={isLoading}
          skeletonRows={approvalPageSize || 5}
          emptyMessage="No approval requests found."
          tableClassName="tbl"
          headerClassName="bg-[#0B132B]"
          headCellClassName="text-xs font-semibold text-white tracking-normal py-3.5 px-4"
          cellClassName="py-3.5 px-4 text-xs border-b border-slate-100"
          rowClassName="hover:bg-slate-50/80 transition"
        />

        <div className="px-6 pb-4">
          <Pagination
            currentPage={approvalPage}
            pageSize={approvalPageSize}
            totalRecords={filteredApprovalRequests.length}
            onPageChange={setApprovalPage}
            onPageSizeChange={setApprovalPageSize}
            pageSizeOptions={[5, 10, 25, 50]}
          />
        </div>
      </div>


      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Send size={17} />
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h2 className="text-base font-bold text-slate-900">My Requests</h2>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                  {filteredMyRequests.length} Requests
                </span>
              </div>
              {/* <p className="text-xs text-slate-500 mt-0.5">
                Pending requests created by you whose deadlines have passed, sorted by oldest deadline first.
              </p> */}
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 w-3.5 h-3.5 pointer-events-none" />
              <input
                type="search"
                value={myRequestsSearch}
                onChange={(event) => setMyRequestsSearch(event.target.value)}
                placeholder="Search my requests..."
                className="pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 w-44 sm:w-56 transition"
              />
            </div>
            <button
              type="button"
              onClick={() => navigate('/my-request')}
              className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition flex items-center gap-1 cursor-pointer"
            >
              <span>View All Requests</span>
              <ChevronRight size={14} />
            </button>
          </div>
        </div>

        <DataTable
          columns={columns}
          data={paginatedMyRequests}
          isLoading={isLoading}
          skeletonRows={myRequestsPageSize || 5}
          emptyMessage="No requests found."
          tableClassName="tbl"
          headerClassName="bg-[#0B132B]"
          headCellClassName="text-xs font-semibold text-white tracking-normal py-3.5 px-4"
          cellClassName="py-3.5 px-4 text-xs border-b border-slate-100"
          rowClassName="hover:bg-slate-50/80 transition"
        />

        <div className="px-6 pb-4">
          <Pagination
            currentPage={myRequestsPage}
            pageSize={myRequestsPageSize}
            totalRecords={filteredMyRequests.length}
            onPageChange={setMyRequestsPage}
            onPageSizeChange={setMyRequestsPageSize}
            pageSizeOptions={[5, 10, 25, 50]}
          />
        </div>
      </div>
    </div>
  );
};

export default DashboardComponent;
