import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import type { ColumnDef } from '@tanstack/react-table';
import {
  AlertTriangle,
  ClipboardCheck,
  Eye,
  Info,
  Send,
} from 'lucide-react';
import {
  extractApiTotalCount,
  fetchApprovalUsers,
  fetchDashboard,
  fetchInfoUsers,
  fetchMyRequests,
  mapRequestListItem,
  normalizeServerPageRows,
  parseApiResponse,
  type RequestListItem,
} from '@/services/servicesApi';
import { useDebouncedSearch } from '@/hooks/useDebouncedSearch';
import type Nomination from '@/dataTypes/nomination';
import { formatDateDDMMYYYY, parseDate } from '@/lib/utils';
import { useAuthStore } from '@/store/useAuthStore';
import { renderStatusBadge } from '@/components/shared/StatusBadge';
import { toast } from '@/components/ui/sonner';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ApproverSummaryCards } from './ApproverSummaryCards';
import { RequesterSummaryCards } from './RequesterSummaryCards';
import {
  extractDashboardBuckets,
  type SummaryCountRecord,
} from './summaryCardUtils';
import { DashboardRequestGrid } from './DashboardRequestGrid';

type DashboardTab = 'approve-request' | 'my-request' | 'info';

const getDaysLeft = (deadlineStr?: string) => {
  if (!deadlineStr) return null;
  const target = parseDate(deadlineStr);
  if (!target) return null;
  target.setHours(0, 0, 0, 0);
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - now.getTime()) / 864e5);
};

export const DashboardComponent: React.FC = () => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<DashboardTab>('approve-request');
  const [hasLoadedMyRequests, setHasLoadedMyRequests] = useState(false);

  const [approvalRequests, setApprovalRequests] = useState<Nomination[]>([]);
  const [approvalTotalRecords, setApprovalTotalRecords] = useState(0);
  const [myRequestRecords, setMyRequestRecords] = useState<Nomination[]>([]);
  const [myRequestsTotalRecords, setMyRequestsTotalRecords] = useState(0);
  const [infoRequests, setInfoRequests] = useState<Nomination[]>([]);
  const [infoTotalRecords, setInfoTotalRecords] = useState(0);
  const [approverSummaryRecord, setApproverSummaryRecord] =
    useState<SummaryCountRecord>(null);
  const [requesterSummaryRecord, setRequesterSummaryRecord] =
    useState<SummaryCountRecord>(null);
  const [approvalSearch, setApprovalSearch] = useState('');
  const [myRequestsSearch, setMyRequestsSearch] = useState('');
  const [infoSearch, setInfoSearch] = useState('');
  const [approvalPage, setApprovalPage] = useState(1);
  const [myRequestsPage, setMyRequestsPage] = useState(1);
  const [infoPage, setInfoPage] = useState(1);
  const [approvalPageSize, setApprovalPageSize] = useState(5);
  const [myRequestsPageSize, setMyRequestsPageSize] = useState(5);
  const [infoPageSize, setInfoPageSize] = useState(5);
  const [isApprovalLoading, setIsApprovalLoading] = useState(true);
  const [isMyRequestsLoading, setIsMyRequestsLoading] = useState(false);
  const [isInfoLoading, setIsInfoLoading] = useState(false);
  const [infoError, setInfoError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const approvalFetchSeqRef = useRef(0);
  const myRequestsFetchSeqRef = useRef(0);
  const infoFetchSeqRef = useRef(0);

  const resetApprovalPage = useCallback(() => setApprovalPage(1), []);
  const resetMyRequestsPage = useCallback(() => setMyRequestsPage(1), []);
  const resetInfoPage = useCallback(() => setInfoPage(1), []);
  const debouncedApprovalSearch = useDebouncedSearch(approvalSearch, resetApprovalPage);
  const debouncedMyRequestsSearch = useDebouncedSearch(myRequestsSearch, resetMyRequestsPage);
  const debouncedInfoSearch = useDebouncedSearch(infoSearch, resetInfoPage);

  const authUserId = useAuthStore((state) => state.userId);
  const shouldLoadMyRequests = hasLoadedMyRequests || activeTab === 'my-request';

  const handleTabChange = useCallback((value: string) => {
    const nextTab = value as DashboardTab;
    setActiveTab(nextTab);
    if (nextTab === 'my-request') {
      setHasLoadedMyRequests(true);
    }
  }, []);

  useEffect(() => {
    const handleUpdate = () => {
      setRefreshTick((tick) => tick + 1);
    };
    window.addEventListener('easyapprove_nominations_updated', handleUpdate);
    return () => {
      window.removeEventListener('easyapprove_nominations_updated', handleUpdate);
    };
  }, []);

  // Load Approve Request (ApproverCount) & My Request (RequesterCount) summary card counts once per load/refresh
  useEffect(() => {
    const userID = Number(authUserId || useAuthStore.getState().userId || 0);
    if (!Number.isInteger(userID) || userID <= 0) {
      setApproverSummaryRecord(null);
      setRequesterSummaryRecord(null);
      return;
    }

    let isMounted = true;
    const loadSummary = async () => {
      try {
        const dashboardResult = await fetchDashboard(userID);
        if (!isMounted) return;
        const { approverRecord, requesterRecord } =
          extractDashboardBuckets(dashboardResult);
        setApproverSummaryRecord(approverRecord);
        setRequesterSummaryRecord(requesterRecord);
      } catch (reason) {
        if (!isMounted) return;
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
        setApproverSummaryRecord(null);
        setRequesterSummaryRecord(null);
      }
    };

    void loadSummary();
    return () => {
      isMounted = false;
    };
  }, [authUserId, refreshTick]);

  // Load server-paginated Approval Requests
  useEffect(() => {
    const userID = Number(authUserId || useAuthStore.getState().userId || 0);
    if (!Number.isInteger(userID) || userID <= 0) {
      setApprovalRequests([]);
      setApprovalTotalRecords(0);
      setIsApprovalLoading(false);
      return;
    }

    let isMounted = true;
    const fetchSeq = ++approvalFetchSeqRef.current;

    const loadApprovalRequests = async () => {
      setIsApprovalLoading(true);
      try {
        const response = await fetchApprovalUsers(userID, {
          pageNo: approvalPage,
          recordCount: approvalPageSize,
          ...(debouncedApprovalSearch ? { searchText: debouncedApprovalSearch } : {}),
        });
        if (!isMounted || fetchSeq !== approvalFetchSeqRef.current) return;

        const approvalRecords = parseApiResponse<RequestListItem>(response);
        if (approvalRecords.length === 0 && approvalPage > 1) {
          setApprovalPage(1);
          return;
        }

        const totalCount = extractApiTotalCount(approvalRecords, 0);
        const mapped = approvalRecords.map(mapRequestListItem);
        setApprovalTotalRecords(totalCount);
        setApprovalRequests(normalizeServerPageRows(mapped, approvalPage, approvalPageSize));
      } catch (error) {
        if (!isMounted || fetchSeq !== approvalFetchSeqRef.current) return;
        console.error('Fetch Approval Users Error:', error);
        toast.error('Unable to fetch approval requests.');
        setApprovalRequests([]);
        setApprovalTotalRecords(0);
      } finally {
        if (isMounted && fetchSeq === approvalFetchSeqRef.current) {
          setIsApprovalLoading(false);
        }
      }
    };

    void loadApprovalRequests();
    return () => {
      isMounted = false;
    };
  }, [authUserId, approvalPage, approvalPageSize, debouncedApprovalSearch, refreshTick]);

  // Load server-paginated My Requests lazily when the My Request tab is accessed
  useEffect(() => {
    if (!shouldLoadMyRequests) return;

    const userID = Number(authUserId || useAuthStore.getState().userId || 0);
    if (!Number.isInteger(userID) || userID <= 0) {
      setMyRequestRecords([]);
      setMyRequestsTotalRecords(0);
      setIsMyRequestsLoading(false);
      return;
    }

    let isMounted = true;
    const fetchSeq = ++myRequestsFetchSeqRef.current;

    const loadMyRequests = async () => {
      setIsMyRequestsLoading(true);
      try {
        const response = await fetchMyRequests(userID, {
          pageNo: myRequestsPage,
          recordCount: myRequestsPageSize,
          ...(debouncedMyRequestsSearch ? { searchText: debouncedMyRequestsSearch } : {}),
        });
        if (!isMounted || fetchSeq !== myRequestsFetchSeqRef.current) return;

        const myRequestItems = parseApiResponse<RequestListItem>(response);
        if (myRequestItems.length === 0 && myRequestsPage > 1) {
          setMyRequestsPage(1);
          return;
        }

        const totalCount = extractApiTotalCount(myRequestItems, 0);
        const mapped = myRequestItems.map(mapRequestListItem);
        setMyRequestsTotalRecords(totalCount);
        setMyRequestRecords(normalizeServerPageRows(mapped, myRequestsPage, myRequestsPageSize));
      } catch (error) {
        if (!isMounted || fetchSeq !== myRequestsFetchSeqRef.current) return;
        console.error('Fetch My Requests Error:', error);
        toast.error('Unable to fetch my requests.');
        setMyRequestRecords([]);
        setMyRequestsTotalRecords(0);
      } finally {
        if (isMounted && fetchSeq === myRequestsFetchSeqRef.current) {
          setIsMyRequestsLoading(false);
        }
      }
    };

    void loadMyRequests();
    return () => {
      isMounted = false;
    };
  }, [authUserId, shouldLoadMyRequests, myRequestsPage, myRequestsPageSize, debouncedMyRequestsSearch, refreshTick]);

  // Load server-paginated Info Requests whenever the Info tab is opened
  useEffect(() => {
    if (activeTab !== 'info') return;

    const userID = Number(authUserId || useAuthStore.getState().userId || 0);
    if (!Number.isInteger(userID) || userID <= 0) {
      setInfoRequests([]);
      setInfoTotalRecords(0);
      setInfoError('Unable to fetch info requests: user ID is missing.');
      setIsInfoLoading(false);
      return;
    }

    let isMounted = true;
    const controller = new AbortController();
    const fetchSeq = ++infoFetchSeqRef.current;

    const loadInfoRequests = async () => {
      setIsInfoLoading(true);
      setInfoError(null);
      try {
        const response = await fetchInfoUsers(
          userID,
          {
            pageNo: infoPage,
            recordCount: infoPageSize,
            ...(debouncedInfoSearch ? { searchText: debouncedInfoSearch } : {}),
          },
          controller.signal
        );
        if (!isMounted || fetchSeq !== infoFetchSeqRef.current) return;

        const infoItems = parseApiResponse<RequestListItem>(response);
        if (infoItems.length === 0 && infoPage > 1) {
          setInfoPage(1);
          return;
        }

        const totalCount = extractApiTotalCount(infoItems);
        const mapped = infoItems.map(mapRequestListItem);
        setInfoTotalRecords(totalCount);
        setInfoRequests(normalizeServerPageRows(mapped, infoPage, infoPageSize));
      } catch (error) {
        if (!isMounted || axios.isCancel(error) || fetchSeq !== infoFetchSeqRef.current) {
          return;
        }
        console.error('Fetch Info Users Error:', error);
        toast.error('Unable to fetch info requests.');
        setInfoError('Unable to fetch info requests.');
        setInfoRequests([]);
        setInfoTotalRecords(0);
      } finally {
        if (isMounted && fetchSeq === infoFetchSeqRef.current) {
          setIsInfoLoading(false);
        }
      }
    };

    void loadInfoRequests();
    return () => {
      isMounted = false;
      controller.abort();
    };
  }, [activeTab, authUserId, infoPage, infoPageSize, debouncedInfoSearch, refreshTick]);

  const getValidRequestId = (r: Nomination): number | null => {
    const parsed = Number(r.RequestID);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
  };

  const handleViewApprovalDetails = useCallback((r: Nomination) => {
    const requestId = getValidRequestId(r);
    if (!requestId) {
      toast.error('Invalid request ID.');
      return;
    }
    navigate(`/approvals/${requestId}`);
  }, [navigate]);

  const handleViewMyRequestDetails = useCallback((r: Nomination) => {
    const requestId = getValidRequestId(r);
    if (!requestId) {
      toast.error('Invalid request ID.');
      return;
    }
    navigate(`/my-request/${requestId}`);
  }, [navigate]);

  // Shared columns definition matching Approval Requests and My Requests:
  // ID -> Title -> Type -> Requester Org -> Requested By -> Approver -> Submission Date -> Deadline -> Status -> Actions
  const buildTableColumns = (onViewDetails: (r: Nomination) => void): ColumnDef<Nomination>[] => [
    // {
    //   accessorKey: 'number',
    //   header: 'ID',
    //   cell: ({ row }) => {
    //     const r = row.original;
    //     return (
    //       <button
    //         type="button"
    //         className="link mono font-semibold text-blue-600 hover:text-blue-800 cursor-pointer"
    //         onClick={() => onViewDetails(r)}
    //         title="View complete details"
    //       >
    //         {r.number || ''}
    //       </button>
    //     );
    //   },
    // },
    // {
    //   accessorKey: 'title',
    //   header: 'Title',
    //   cell: ({ row }) => (
    //     <div className="font-semibold text-slate-800 truncate" title={row.original.title}>
    //       {row.original.title}
    //     </div>
    //   ),
    // },
    // {
    //   accessorKey: 'type',
    //   header: 'Type',
    //   cell: ({ row }) => {
    //     const r = row.original;
    //     return (
    //       <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-slate-100 text-slate-700">
    //         {r.type || r.category || ''}
    //       </span>
    //     );
    //   },
    // },
    // {
    //   id: 'requesterOrg',
    //   header: 'Requester Org',
    //   cell: ({ row }) => {
    //     const r = row.original;
    //     return (
    //       <span className="text-xs text-slate-700 font-medium">
    //         {r.department || r.entity || ''}
    //       </span>
    //     );
    //   },
    // },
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
      accessorKey: 'primaryApproverName',
      header: 'Approver',
      cell: ({ row }) => {
        const r = row.original;
        return (
          <div className="font-medium text-slate-800">
            {r.primaryApproverName || ''}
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
      accessorKey: 'expectedAmount',
      header: 'Expected Amount',
      cell: ({ row }) => {
        const amount = row.original.expectedAmount;

        return amount !== null && amount !== undefined && amount !== ''
          ? `₹ ${Number(amount).toLocaleString('en-IN', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}`
          : '-';
      },
    },
    {
      accessorKey: 'allocatedAmount',
      header: 'Allocated Amount',
      cell: ({ row }) => {
        const amount = row.original.allocatedAmount;

        return amount !== null && amount !== undefined && amount !== ''
          ? `₹ ${Number(amount).toLocaleString('en-IN', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}`
          : '-';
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
        return (
          <div className="flex items-center justify-center w-full">
            <button
              type="button"
              onClick={() => onViewDetails(r)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 hover:border-blue-300 text-xs font-semibold transition cursor-pointer shadow-2xs"
              title="View details"
            >
              <Eye className="w-3.5 h-3.5 shrink-0" />
              <span>View</span>
            </button>
          </div>
        );
      },
    },
  ];

  const approvalColumns = useMemo<ColumnDef<Nomination>[]>(
    () => buildTableColumns(handleViewApprovalDetails),
    [handleViewApprovalDetails]
  );

  const myRequestColumns = useMemo<ColumnDef<Nomination>[]>(
    () => buildTableColumns(handleViewMyRequestDetails),
    [handleViewMyRequestDetails]
  );

  const infoColumns = useMemo<ColumnDef<Nomination>[]>(
    () => buildTableColumns(handleViewApprovalDetails),
    [handleViewApprovalDetails]
  );

  const approveRequestGridProps = {
    title: 'Approval Requests',
    icon: <AlertTriangle size={17} />,
    iconContainerClassName: 'bg-rose-50 text-rose-600',
    totalRecords: approvalTotalRecords,
    search: approvalSearch,
    onSearchChange: setApprovalSearch,
    searchPlaceholder: 'Search approval requests',
    searchFocusClassName: 'focus:ring-blue-500/20 focus:border-blue-500',
    viewAllLabel: 'View All Approvals',
    onViewAll: () => navigate('/approvals'),
    columns: approvalColumns,
    data: approvalRequests,
    isLoading: isApprovalLoading,
    page: approvalPage,
    pageSize: approvalPageSize,
    onPageChange: setApprovalPage,
    onPageSizeChange: setApprovalPageSize,
    emptyMessage: 'No approval requests found.',
  };

  const myRequestGridProps = {
    title: 'My Requests',
    icon: <Send size={17} />,
    iconContainerClassName: 'bg-emerald-50 text-emerald-600',
    totalRecords: myRequestsTotalRecords,
    search: myRequestsSearch,
    onSearchChange: setMyRequestsSearch,
    searchPlaceholder: 'Search my requests...',
    searchFocusClassName: 'focus:ring-emerald-500/20 focus:border-emerald-500',
    viewAllLabel: 'View All Requests',
    onViewAll: () => navigate('/my-request'),
    columns: myRequestColumns,
    data: myRequestRecords,
    isLoading: isMyRequestsLoading,
    page: myRequestsPage,
    pageSize: myRequestsPageSize,
    onPageChange: setMyRequestsPage,
    onPageSizeChange: setMyRequestsPageSize,
    emptyMessage: 'No requests found.',
  };

  const infoGridProps = {
    title: 'Info Requests',
    icon: <Info size={17} />,
    iconContainerClassName: 'bg-blue-50 text-blue-600',
    totalRecords: infoTotalRecords,
    search: infoSearch,
    onSearchChange: setInfoSearch,
    searchPlaceholder: 'Search info requests...',
    searchFocusClassName: 'focus:ring-blue-500/20 focus:border-blue-500',
    columns: infoColumns,
    data: infoRequests,
    isLoading: isInfoLoading,
    page: infoPage,
    pageSize: infoPageSize,
    onPageChange: setInfoPage,
    onPageSizeChange: setInfoPageSize,
    emptyMessage: infoError || 'No info requests found.',
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <Tabs value={activeTab} onValueChange={handleTabChange} className="w-full">
        <TabsList className="flex flex-wrap sm:inline-flex sm:flex-nowrap w-full sm:w-auto gap-1">
          <TabsTrigger value="approve-request" className="flex-1 sm:flex-initial">
            <ClipboardCheck className="w-4 h-4 shrink-0" />
            <span>Approve Request</span>
          </TabsTrigger>
          <TabsTrigger value="my-request" className="flex-1 sm:flex-initial">
            <Send className="w-4 h-4 shrink-0" />
            <span>My Request</span>
          </TabsTrigger>
          <TabsTrigger value="info" className="flex-1 sm:flex-initial">
            <Info className="w-4 h-4 shrink-0" />
            <span>Info</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="approve-request" className="space-y-6">
          <ApproverSummaryCards summaryRecord={approverSummaryRecord} />
          <DashboardRequestGrid {...approveRequestGridProps} />
        </TabsContent>

        <TabsContent value="my-request" className="space-y-6">
          <RequesterSummaryCards summaryRecord={requesterSummaryRecord} />
          <DashboardRequestGrid {...myRequestGridProps} />
        </TabsContent>

        <TabsContent value="info">
          <DashboardRequestGrid {...infoGridProps} />
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default DashboardComponent;
