import React, { useState, useRef, useEffect, useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Paperclip,
  X,
  UploadCloud,
  ArrowLeft,
  Eye,
  Check,
  Download,
} from 'lucide-react';
import AttachmentPreviewModal from '@/components/shared/AttachmentPreviewModal';
import {
  canDownloadAttachment,
  downloadAttachmentDocument,
  partitionFilesBySize,
} from '@/lib/attachmentUtils';
import {
  type BudgetOption,
  formatINR,
  getMinDeadlineDate,
} from '@/config/approval.config';
import { nominationService } from '@/services/nominationService';
import type { SupportingDocument, NominationType, Nomination } from '@/dataTypes/nomination';
import { toast } from '@/components/ui/sonner';
import { DatePicker } from '@/components/ui/date-picker';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { formatToISO, parseDate } from '@/lib/utils';
import { REQUEST_FIELD_IDS } from '@/constants/requestFieldConstants';
import {
  ALLOWED_EMAIL_DOMAINS,
  ALLOWED_EMAIL_DOMAIN_ERROR,
  MAX_SUPPORTING_FILE_SIZE_BYTES,
  MAX_SUPPORTING_FILE_SIZE_ERROR,
  MAX_SUPPORTING_FILE_SIZE_HELPER,
  validateAllowedEmail,
} from '@/constants/requestActionConstants';
import {
  fetchTenants,
  fetchUsers,
  fetchUsersCC,
  fetchDropdown,
  fetchRequests,
  getModificationCountFromVersionNo,
  saveRequest,
  updateRequest,
  parseApiResponse,
  isApiMutationFailure,
  uploadFiles,
  type DropdownItem,
  type SaveRequestModel,
  type ApiTenant,
} from '@/services/servicesApi';
import { useAuthStore } from '@/store/useAuthStore';

export default function SelfNominationComponent() {
  const { id } = useParams<{ id?: string }>();
  const navigate = useNavigate();
  const authUserId = useAuthStore((state) => state.userId);
  const authTenantId = useAuthStore((state) => state.tenantId);
  const [defaultTenantId, setDefaultTenantId] = useState<number | null>(authTenantId);

  const [editReq, setEditReq] = useState<Nomination | null>(null);
  const isEditMode = Boolean(id && editReq);
  const isModifyMode = Boolean(id);

  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else if (editReq) {
      const targetId = editReq.RequestID || id || editReq.id;
      navigate(`/my-request/${targetId}`);
    } else {
      navigate('/my-request');
    }
  };

  // Form State: 11 Fields
  // 1. Group
  const [group, setGroup] = useState('');
  const [groupName, setGroupName] = useState('');
  // 2. To (Recipient Text Input)
  const [toInput, setToInput] = useState('');
  const [toUserID, setToUserID] = useState(0);
  const [isToValid, setIsToValid] = useState(false);
  const [toSearchResults, setToSearchResults] = useState<
    Array<{ UserID: number; UserName: string; Email: string; TenantName: string }>
  >([]);
  const [isSearchingTo, setIsSearchingTo] = useState(false);
  const [secondaryInput, setSecondaryInput] = useState('');
  const [secondaryUserID, setSecondaryUserID] = useState(0);
  const [isSecondaryValid, setIsSecondaryValid] = useState(false);
  const [secondarySearchResults, setSecondarySearchResults] = useState<
    Array<{ UserID: number; UserName: string; Email: string; TenantName: string }>
  >([]);
  const [isSearchingSecondary, setIsSearchingSecondary] = useState(false);
  void secondaryInput;
  void isSecondaryValid;
  void secondarySearchResults;
  void isSearchingSecondary;
  // 3. Cc
  const [ccEmails, setCcEmails] = useState<string[]>([]);
  const [ccUsers, setCcUsers] = useState<Array<{ Email: string; UserID: number; RequestCCID?: number | null; isExisting?: boolean }>>([]);
  const [existingCcUserIds, setExistingCcUserIds] = useState<number[]>([]);
  const [customCcInput, setCustomCcInput] = useState('');
  const latestToUserIdRef = useRef<number>(toUserID);
  latestToUserIdRef.current = toUserID;
  const latestCcUsersRef = useRef(ccUsers);
  latestCcUsersRef.current = ccUsers;
  const inFlightCcEmailsRef = useRef<Set<string>>(new Set());
  // 4. Request Title
  const [title, setTitle] = useState('');
  // 5. Request Details
  const [details, setDetails] = useState('');
  // Promised / Expected Deliverable
  const [promisedDeliverable, setPromisedDeliverable] = useState('');
  // 6. Request Reason
  const [reason, setReason] = useState('');
  // 7. Request Category
  const [approvalType, setApprovalType] = useState('');
  const [categoryID, setCategoryID] = useState<number>(0);
  // 8. Expected Amount
  const [amount, setAmount] = useState<string>('');
  // 9. Is This Budgeted in FY Allocation?
  const [budgeted, setBudgeted] = useState<BudgetOption | ''>('');
  const [budgetedID, setBudgetedID] = useState<number>(0);
  // 10. Amount Budgeted (INR)
  const [amountBudgeted, setAmountBudgeted] = useState<string>('');
  // Reason for Extra Expense
  const [extraReason, setExtraReason] = useState<string>('');
  // Budget Segment (UI-only field)
  const [budgetSegment, setBudgetSegment] = useState<string>('');
  // Deadline
  const [deadline, setDeadline] = useState(getMinDeadlineDate(2));
  // 11. Supporting Files
  const [files, setFiles] = useState<SupportingDocument[]>([]);
  const [previewDoc, setPreviewDoc] = useState<SupportingDocument | null>(null);
  const [isUploadingFiles, setIsUploadingFiles] = useState(false);

  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Deadline bounds (local today through +20 years for month/year calendar navigation)
  const todayISO = formatToISO(new Date());
  const deadlineCalendarBounds = useMemo(() => {
    const todayDate = parseDate(todayISO) ?? new Date();
    return {
      minDate: todayISO,
      startMonth: new Date(todayDate.getFullYear(), todayDate.getMonth(), 1),
      endMonth: new Date(todayDate.getFullYear() + 20, 11, 1),
    };
  }, [todayISO]);

  // Validation Errors & Submitting state
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Dynamic dropdown lists from backend APIs
  const [groupsList, setGroupsList] = useState<ApiTenant[]>([]);
  const [isGroupsLoading, setIsGroupsLoading] = useState(false);
  const [groupsError, setGroupsError] = useState<string | null>(null);
  const [usersCCList, setUsersCCList] = useState<Array<{ UserID: number; UserName: string; Email: string; TenantName: string }>>([]);
  const [statusOptions, setStatusOptions] = useState<DropdownItem[]>([]);
  const [statusID, setStatusID] = useState<number>(0);
  const [categoryOptions, setCategoryOptions] = useState<DropdownItem[]>([]);
  const [budgetOptions, setBudgetOptions] = useState<DropdownItem[]>([]);
  const [toSearchText, setToSearchText] = useState('');
  const [secondarySearchText, setSecondarySearchText] = useState('');
  const [ccSearchText, setCcSearchText] = useState('');

  // Load dropdown data from backend APIs on mount
  useEffect(() => {
    let isMounted = true;
    const loadDropdownData = async () => {
      setIsGroupsLoading(true);
      setGroupsError(null);
      try {
        const [groupsRes, statusRes, catRes, budgetRes] = await Promise.allSettled([
          fetchTenants({ pageNo: 1, recordCount: 100 }),
          fetchDropdown(REQUEST_FIELD_IDS.STATUS),
          fetchDropdown(REQUEST_FIELD_IDS.REQUEST_CATEGORY),
          fetchDropdown(REQUEST_FIELD_IDS.BUDGETED_STATUS),
        ]);
        if (!isMounted) return;

        if (groupsRes.status === 'fulfilled') {
          const parsedGroups = parseApiResponse<Record<string, unknown>>(groupsRes.value)
            .map((tenant) => ({
              ...tenant,
              TenantID: Number(tenant.TenantID ?? tenant.tenantID ?? tenant.tenantId ?? tenant.id ?? tenant.ID),
              TenantName: String(tenant.TenantName ?? tenant.tenantName ?? tenant.name ?? tenant.Name ?? '').trim(),
            }))
            .filter((tenant) => Number.isInteger(tenant.TenantID) && tenant.TenantID > 0 && tenant.TenantName);
          setGroupsList(parsedGroups);
        } else {
          console.error("Failed to load tenants:", groupsRes.reason);
          setGroupsError("Unable to load groups.");
          toast.error("Unable to load groups.");
        }

        if (statusRes.status === 'fulfilled') {
          const parsedStatuses = parseApiResponse<DropdownItem>(statusRes.value);
          if (parsedStatuses.length > 0) {
            setStatusOptions(parsedStatuses);
          }
        } else {
          console.error("Failed to load status dropdown:", statusRes.reason);
        }

        if (catRes.status === 'fulfilled') {
          const parsedCats = parseApiResponse<DropdownItem>(catRes.value);
          if (parsedCats.length > 0) {
            setCategoryOptions(parsedCats);
          }
        } else {
          console.error("Failed to load category dropdown:", catRes.reason);
        }

        if (budgetRes.status === 'fulfilled') {
          const parsedBudgets = parseApiResponse<DropdownItem>(budgetRes.value);
          if (parsedBudgets.length > 0) {
            setBudgetOptions(parsedBudgets);
          }
        } else {
          console.error("Failed to load budget dropdown:", budgetRes.reason);
        }
      } catch (err) {
        console.error("Failed to load nomination form dropdowns:", err);
      } finally {
        if (isMounted) {
          setIsGroupsLoading(false);
        }
      }
    };
    loadDropdownData();
    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    if (authTenantId != null) {
      setDefaultTenantId(authTenantId);
      return;
    }
    if (id || authUserId == null) return;

    let isMounted = true;
    const loadCurrentUserTenant = async () => {
      try {
        const users = parseApiResponse<Record<string, unknown>>(
          await fetchUsers({ userID: authUserId, pageNo: 1, recordCount: 1 })
        );
        const currentUser = users.find(
          (user) => Number(user.UserID ?? user.userID) === authUserId
        );
        const tenantId = Number(
          currentUser?.tenanId ??
          currentUser?.TenantID ??
          currentUser?.tenantID ??
          currentUser?.tenantId
        );
        if (isMounted && Number.isInteger(tenantId) && tenantId > 0) {
          setDefaultTenantId(tenantId);
        } else if (isMounted) {
          console.error('Unable to resolve the logged-in user tenant.');
        }
      } catch (error) {
        if (isMounted) console.error('Failed to load logged-in user tenant:', error);
      }
    };

    loadCurrentUserTenant();
    return () => {
      isMounted = false;
    };
  }, [authTenantId, authUserId, id]);

  useEffect(() => {
    if (!groupName) return;
    const matched = groupsList.find(
      (tenant) => tenant.TenantName.toLowerCase() === groupName.toLowerCase()
    );
    if (matched) setGroup(String(matched.TenantID));
  }, [groupsList, groupName]);

  useEffect(() => {
    if (id || defaultTenantId == null || groupsList.length === 0) return;
    const matchedTenant = groupsList.find(
      (tenant) => Number(tenant.TenantID) === defaultTenantId
    );
    if (!matchedTenant) return;
    setGroup(String(matchedTenant.TenantID));
    setGroupName(matchedTenant.TenantName);
  }, [defaultTenantId, groupsList, id]);

  useEffect(() => {
    if ((!approvalType && !categoryID) || categoryOptions.length === 0) return;
    const matched = categoryOptions.find(
      (option) =>
        (categoryID > 0 && option.ID === categoryID) ||
        (approvalType && option.Name.toLowerCase() === approvalType.toLowerCase())
    );
    if (matched) {
      setCategoryID(matched.ID);
      setApprovalType(matched.Name);
    }
  }, [categoryOptions, approvalType, categoryID]);

  useEffect(() => {
    if ((!budgeted && !budgetedID) || budgetOptions.length === 0) return;
    const matched = budgetOptions.find(
      (option) =>
        (budgetedID > 0 && option.ID === budgetedID) ||
        (budgeted && option.Name.toLowerCase() === budgeted.toLowerCase())
    );
    if (matched) {
      setBudgetedID(matched.ID);
      setBudgeted(matched.Name as BudgetOption);
    }
  }, [budgetOptions, budgeted, budgetedID]);

  // Handle typing in To field
  const handleToInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setToInput(val);
    setToSearchText(val);
    const selectedUser = toSearchResults.find(
      (user) => user.Email.toLowerCase() === val.trim().toLowerCase()
    );
    if (
      selectedUser &&
      selectedUser.UserID > 0 &&
      ccUsers.some(
        (cc) => Number(cc.UserID) > 0 && Number(cc.UserID) === Number(selectedUser.UserID)
      )
    ) {
      const conflictMsg = 'User already added to Info cannot be selected as Primary Approver.';
      setToUserID(0);
      setIsToValid(false);
      setErrors((prev) => ({ ...prev, to: conflictMsg }));
      toast.error(conflictMsg);
      return;
    }
    setToUserID(selectedUser?.UserID || 0);
    setIsToValid(Boolean(selectedUser));
    if (errors.to || (errors.cc && errors.cc.toLowerCase().includes('primary approver'))) {
      setErrors((prev) => ({
        ...prev,
        ...(prev.to ? { to: '' } : {}),
        ...(prev.cc && prev.cc.toLowerCase().includes('primary approver') ? { cc: '' } : {}),
      }));
    }
  };

  // Debounced recipient search for To field
  useEffect(() => {
    const query = toSearchText.trim();
    if (!group || query.length < 2) {
      setToSearchResults([]);
      setIsSearchingTo(false);
      return;
    }

    let isMounted = true;
    setIsSearchingTo(true);
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetchUsersCC({
          searchText: query,
          pageNo: 1,
          recordCount: 100,
          tenantID: group ? Number(group) : undefined,
        });
        if (!isMounted) return;
        const users = parseApiResponse<Record<string, unknown>>(response)
          .map((user) => {
            const userName = String(user.UserName ?? user.userName ?? user.Name ?? '').trim();
            const directEmail = String(user.Email ?? user.email ?? user.UserEmail ?? user.userEmail ?? '').trim();
            const emailFromUserName =
              userName.match(/<([^>]+)>/)?.[1] ||
              userName.match(/\(([^()]*@[^()]*)\)/)?.[1] ||
              '';
            return {
              UserID: Number(user.UserID ?? user.userID ?? user.userId ?? 0),
              UserName: userName,
              Email: directEmail || emailFromUserName,
              TenantName: String(user.TenantName ?? user.tenantName ?? ''),
            };
          })
          .filter((user) => user.UserID > 0 && user.Email.trim() !== '');

        setToSearchResults(users);
      } catch (error) {
        console.error('Failed to search recipients for To:', error);
        if (isMounted) setToSearchResults([]);
      } finally {
        if (isMounted) setIsSearchingTo(false);
      }
    }, 300);

    return () => {
      isMounted = false;
      window.clearTimeout(timer);
    };
  }, [toSearchText, group]);

  useEffect(() => {
    const query = secondarySearchText.trim();
    if (!group || query.length < 2) {
      setSecondarySearchResults([]);
      setIsSearchingSecondary(false);
      return;
    }

    let isMounted = true;
    setIsSearchingSecondary(true);
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetchUsersCC({
          searchText: query,
          pageNo: 1,
          recordCount: 100,
          tenantID: group ? Number(group) : undefined,
        });
        if (!isMounted) return;
        const users = parseApiResponse<Record<string, unknown>>(response)
          .map((user) => {
            const userName = String(user.UserName ?? user.userName ?? user.Name ?? '').trim();
            const directEmail = String(user.Email ?? user.email ?? user.UserEmail ?? user.userEmail ?? '').trim();
            const emailFromUserName =
              userName.match(/<([^>]+)>/)?.[1] ||
              userName.match(/\(([^()]*@[^()]*)\)/)?.[1] ||
              '';
            return {
              UserID: Number(user.UserID ?? user.userID ?? user.userId ?? 0),
              UserName: userName,
              Email: directEmail || emailFromUserName,
              TenantName: String(user.TenantName ?? user.tenantName ?? ''),
            };
          })
          .filter((user) => user.UserID > 0 && user.Email.trim() !== '');

        setSecondarySearchResults(users);
      } catch (error) {
        console.error('Failed to search recipients for secondary approver:', error);
        if (isMounted) setSecondarySearchResults([]);
      } finally {
        if (isMounted) setIsSearchingSecondary(false);
      }
    }, 300);

    return () => {
      isMounted = false;
      window.clearTimeout(timer);
    };
  }, [secondarySearchText, group]);

  // Debounced search for CC field
  useEffect(() => {
    const searchText = ccSearchText.trim();
    if (!group || searchText.length < 2) {
      setUsersCCList([]);
      return;
    }

    let isMounted = true;
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetchUsersCC({
          searchText,
          pageNo: 1,
          recordCount: 100,
          // tenantID: group ? Number(group) : undefined,
        });
        if (!isMounted) return;
        const users = parseApiResponse<Record<string, unknown>>(response).map((user) => {
          const userName = String(user.UserName ?? user.userName ?? user.Name ?? '').trim();
          const directEmail = String(user.Email ?? user.email ?? '').trim();
          const emailFromUserName = userName.match(/<([^>]+)>/)?.[1]
            || userName.match(/\(([^()]*@[^()]*)\)/)?.[1]
            || '';
          return {
            UserID: Number(user.UserID ?? user.userID ?? user.userId ?? 0),
            UserName: userName,
            Email: directEmail || emailFromUserName,
            TenantName: String(user.TenantName ?? user.tenantName ?? ''),
          };
        }).filter((user) => user.UserID > 0 && (user.Email.trim() !== '' || user.UserName.trim() !== ''));
        setUsersCCList(users);
      } catch (error) {
        console.error("Failed to search users for CC:", error);
        if (isMounted) setUsersCCList([]);
      }
    }, 300);

    return () => {
      isMounted = false;
      window.clearTimeout(timer);
    };
  }, [ccSearchText, group]);

  // Filter CC suggestions by excluding Primary Approver and already-added CC users by UserID
  const excludedCcUserIds = useMemo(() => {
    const ids = new Set<number>();
    if (toUserID > 0) ids.add(Number(toUserID));
    ccUsers.forEach((user) => {
      const uid = Number(user.UserID);
      if (Number.isInteger(uid) && uid > 0) ids.add(uid);
    });
    return ids;
  }, [toUserID, ccUsers]);

  const filteredUsers = useMemo(() => {
    return usersCCList.filter((user) => !excludedCcUserIds.has(Number(user.UserID)));
  }, [usersCCList, excludedCcUserIds]);

  // Load existing request data if in edit mode (via URL params :id)
  useEffect(() => {
    if (!id) {
      // Clean create mode
      setEditReq(null);
      setGroup('');
      setGroupName('');
      setToInput('');
      setToUserID(0);
      setIsToValid(false);
      setToSearchResults([]);
      setSecondaryInput('');
      setSecondaryUserID(0);
      setIsSecondaryValid(false);
      setSecondarySearchResults([]);
      setSecondarySearchText('');
      setDeadline(getMinDeadlineDate(2));
      setCcEmails([]);
      setCcUsers([]);
      setExistingCcUserIds([]);
      setCustomCcInput('');
      setTitle('');
      setDetails('');
      setPromisedDeliverable('');
      setReason('');
      setApprovalType('');
      setCategoryID(0);
      setAmount('');
      setBudgeted('');
      setBudgetedID(0);
      setStatusID(0);
      setAmountBudgeted('');
      setExtraReason('');
      setBudgetSegment('');
      setFiles([]);
      setErrors({});
      return;
    }

    let isMounted = true;
    const requestId = Number(id);
    const userId = Number(authUserId || 0);

    if (!Number.isInteger(requestId) || requestId <= 0) {
      toast.error('Invalid request ID.');
      navigate('/my-request');
      return;
    }
    if (!Number.isInteger(userId) || userId <= 0) {
      toast.error('Missing or invalid logged-in user ID.');
      navigate('/my-request');
      return;
    }

    const loadRequest = async () => {
      try {
        const response = await fetchRequests(userId, requestId);
        if (!isMounted) return;

        let parsed: unknown = response;
        if (typeof parsed === 'string') {
          parsed = JSON.parse(parsed);
        }
        if (Array.isArray(parsed)) parsed = parsed[0];
        if (!parsed || typeof parsed !== 'object') {
          throw new Error('Invalid request response.');
        }

        let root = parsed as Record<string, unknown>;
        for (const key of ['data', 'Data', 'result', 'Result']) {
          if (root[key] && typeof root[key] === 'object') {
            root = root[key] as Record<string, unknown>;
            break;
          }
        }

        const requestRecord =
          root.Request && typeof root.Request === 'object'
            ? root.Request as Record<string, unknown>
            : (root.request && typeof root.request === 'object'
              ? root.request as Record<string, unknown>
              : root);

        const getValue = (...keys: string[]) => {
          for (const key of keys) {
            if (requestRecord[key] !== undefined && requestRecord[key] !== null) {
              return requestRecord[key];
            }
            if (root[key] !== undefined && root[key] !== null) {
              return root[key];
            }
          }
          return undefined;
        };

        const versionNo = String(getValue('VersionNo', 'versionNo') ?? '');
        const parsedVersion = Number(versionNo.match(/\d+/)?.[0] ?? 1);
        const version = Number.isInteger(parsedVersion) && parsedVersion > 0 ? parsedVersion : 1;
        const requestCategoryId = Number(getValue('RequestCategoryID', 'CategoryID', 'categoryID', 'categoryId') ?? 0);
        const budgetedId = Number(getValue('BudgetedID', 'budgetedID', 'budgetedId') ?? 0);
        const reassignmentResponse =
          (root.RessignmentDetails || root.ReassignmentDetails || root.RessignmentDetails || []) as unknown[];
        const reassignmentItems = Array.isArray(reassignmentResponse) ? reassignmentResponse : [];
        const reassignmentAssignedToId = reassignmentItems
          .map((item) => {
            if (!item || typeof item !== 'object') return 0;
            const reassignment = item as Record<string, unknown>;
            return Number(reassignment.AssignedToID ?? reassignment.assignedToID ?? 0);
          })
          .find((value) => value > 0) ?? 0;
        const assignedToId =
          Number(getValue('PrimaryApproverID', 'AssignedToID', 'AssignedUserID') ?? 0) ||
          reassignmentAssignedToId;
        const title = String(getValue('Title') ?? '');
        const details = String(getValue('RequestDetails', 'Details') ?? '');
        const description = String(getValue('Description') ?? '');
        const promised = String(getValue('PromisedDeliverable', 'ExpectedDeliverable') ?? description);
        const reason = String(getValue('RequestReason', 'Reason') ?? '');
        const amount = getValue('ExpectedAmount', 'Amount');
        const allocated = getValue('AllocatedAmount', 'AmountBudgeted', 'BudgetAllocated');
        const loadedBudgetSegment = String(getValue('budgetSegment', 'BudgetSegment') ?? '');
        const extraReason = String(getValue('ExtraExpenseReason', 'ReasonForExtraExpense') ?? '');
        const deadline = String(getValue('DeadlineDate', 'Deadline') ?? '');
        const categoryName = String(getValue('RequestCategory', 'Category', 'RequestCategoryName') ?? '');
        const budgetName = String(
          getValue('BudgetValue', 'Budgeted', 'BudgetedStatus', 'BudgetedName', 'BudgetStatus') ?? ''
        );
        const tenantName = String(getValue('TenantName', 'Department', 'Entity', 'RequesterOrg') ?? '');
        const assignedName = String(getValue('PrimaryApproverName', 'PrimaryApprover', 'AssignedTo', 'AssignedToName', 'AssignedToUserName', 'ApproverName') ?? '');
        const assignedEmail = String(getValue('PrimaryApproverEmail', 'AssignedToEmail', 'ApproverEmail') ?? '');
        const secondaryName = String(getValue('SecondaryApproverName', 'SecondaryApprover') ?? '');
        const secondaryEmail = String(getValue('SecondaryApproverEmail') ?? '');
        const secondaryApproverId = Number(getValue('SecondaryApproverID') ?? 0);

        setEditReq({
          id: String(requestId),
          number: String(getValue('RequestNo') ?? ''),
          title,
          category: categoryName,
          type: categoryName,
          status: String(getValue('RequestStatus', 'Status') ?? 'Pending') as Nomination['status'],
          amount: Number(amount ?? 0),
          amountBudgeted: Number(allocated ?? 0),
          budgetAllocated: Number(allocated ?? 0),
          budgeted: budgetName,
          isBudgeted: budgetName,
          budgetSegment: loadedBudgetSegment,
          details,
          promisedDeliverable: promised,
          reason,
          extraReason,
          reasonForExtraExpense: extraReason,
          deadline,
          department: tenantName,
          entity: tenantName,
          approverName: assignedName,
          approverEmail: assignedEmail,
          managerEmail: assignedEmail,
          RequestID: requestId,
          RequestCategoryID: requestCategoryId,
          version,
          versionNo,
          modificationCount: getModificationCountFromVersionNo(versionNo || undefined),
        });

        setGroupName(tenantName);
        setToInput(assignedName || assignedEmail || (assignedToId > 0 ? `Approver #${assignedToId}` : ''));
        setToUserID(assignedToId);
        setIsToValid(Boolean(assignedToId > 0));
        setSecondaryInput(
          secondaryName || secondaryEmail || (secondaryApproverId > 0 ? `Approver #${secondaryApproverId}` : '')
        );
        setSecondaryUserID(secondaryApproverId);
        setIsSecondaryValid(secondaryApproverId > 0);
        setSecondarySearchText('');
        if (assignedEmail) {
          try {
            const assignedResponse = await fetchUsersCC({
              searchText: assignedEmail,
              pageNo: 1,
              recordCount: 100,
            });
            const assignedUsers = parseApiResponse<Record<string, unknown>>(assignedResponse)
              .map((user) => {
                const userName = String(user.UserName ?? user.userName ?? user.Name ?? '').trim();
                const emailFromName =
                  userName.match(/<([^>]+)>/)?.[1]
                  || userName.match(/\(([^()]*@[^()]*)\)/)?.[1]
                  || '';
                return {
                  UserID: Number(user.UserID ?? user.userID ?? user.userId ?? 0),
                  UserName: userName,
                  Email: String(user.Email ?? user.email ?? emailFromName).trim(),
                  TenantName: String(user.TenantName ?? user.tenantName ?? '').trim(),
                };
              })
              .filter((user) => user.UserID > 0);
            const exactAssigned = assignedUsers.find(
              (user) => user.Email.toLowerCase() === assignedEmail.toLowerCase()
            ) ?? assignedUsers[0];
            if (exactAssigned) {
              setToUserID(exactAssigned.UserID);
              setIsToValid(true);
              if (exactAssigned.UserName) {
                setToInput(exactAssigned.UserName);
              }
              if (exactAssigned.TenantName) {
                setGroupName(exactAssigned.TenantName);
                const tenant = groupsList.find(
                  (item) => item.TenantName.toLowerCase() === exactAssigned.TenantName.toLowerCase()
                );
                if (tenant) setGroup(String(tenant.TenantID));
                else {
                  try {
                    const tenantsResponse = await fetchTenants();
                    const tenants = parseApiResponse<{ TenantID: number; TenantName: string }>(tenantsResponse);
                    const matchedTenant = tenants.find(
                      (item) => item.TenantName.toLowerCase() === exactAssigned.TenantName.toLowerCase()
                    );
                    if (matchedTenant) setGroup(String(matchedTenant.TenantID));
                  } catch (error) {
                    console.error('Failed to resolve assigned tenant:', error);
                  }
                }
                if (secondaryEmail) {
                  try {
                    const secondaryResponse = await fetchUsersCC({
                      searchText: secondaryEmail,
                      pageNo: 1,
                      recordCount: 100,
                    });
                    const secondaryUsers = parseApiResponse<Record<string, unknown>>(secondaryResponse)
                      .map((user) => {
                        const userName = String(user.UserName ?? user.userName ?? user.Name ?? '').trim();
                        const emailFromName =
                          userName.match(/<([^>]+)>/)?.[1]
                          || userName.match(/\(([^()]*@[^()]*)\)/)?.[1]
                          || '';
                        return {
                          UserID: Number(user.UserID ?? user.userID ?? user.userId ?? 0),
                          UserName: userName,
                          Email: String(user.Email ?? user.email ?? emailFromName).trim(),
                          TenantName: String(user.TenantName ?? user.tenantName ?? '').trim(),
                        };
                      })
                      .filter((user) => user.UserID > 0);
                    const exactSecondary = secondaryUsers.find(
                      (user) => user.Email.toLowerCase() === secondaryEmail.toLowerCase()
                    ) ?? secondaryUsers[0];
                    if (exactSecondary) {
                      setSecondaryUserID(secondaryApproverId || exactSecondary.UserID);
                      setIsSecondaryValid(true);
                      setSecondarySearchResults(secondaryUsers);
                      if (!secondaryName && exactSecondary.UserName) {
                        setSecondaryInput(exactSecondary.UserName);
                      }
                    }
                  } catch (error) {
                    console.error('Failed to resolve secondary approver ID:', error);
                  }
                }
              }
            }
          } catch (error) {
            console.error('Failed to resolve assigned user ID:', error);
          }
        }
        if (deadline) {
          const parsedDeadline = parseDate(deadline);
          setDeadline(parsedDeadline ? formatToISO(parsedDeadline) : getMinDeadlineDate(2));
        } else {
          setDeadline(getMinDeadlineDate(2));
        }
        setTitle(title);
        setDetails(details);
        setPromisedDeliverable(promised);
        setReason(reason);
        setAmount(amount === undefined || amount === null ? '' : String(amount));
        setAmountBudgeted(allocated === undefined || allocated === null ? '' : String(allocated));
        setBudgetSegment(loadedBudgetSegment);
        setExtraReason(extraReason);
        setCategoryID(requestCategoryId);
        if (categoryName) setApprovalType(categoryName);
        setBudgetedID(budgetedId);
        if (budgetName) setBudgeted(budgetName as BudgetOption);
        const loadedStatusId = Number(getValue('StatusID', 'Status', 'statusID', 'statusId') ?? 0);
        if (loadedStatusId > 0) setStatusID(loadedStatusId);

        const ccResponse =
          (root.CCDetails || root.ccDetails || root.RequestCC || root.requestCC || root.RequestCc || []) as unknown[];
        const ccItems = Array.isArray(ccResponse) ? ccResponse : [];
        const rawCcValues = ccItems
          .map((item) => {
            if (!item || typeof item !== 'object') return null;
            const cc = item as Record<string, unknown>;
            const email = String(cc.Email ?? cc.email ?? cc.CCEmail ?? cc.ccEmail ?? '').trim();
            const userName = String(cc.UserName ?? cc.userName ?? cc.CCName ?? cc.ccName ?? '').trim();
            const emailMatch = userName.match(/\(([^()]*@[^()]*)\)/)?.[1] ?? '';
            const resolvedEmail = email || emailMatch;
            const resolvedUserId = Number(
              cc.CCUserID ?? cc.ccUserID ?? cc.ccUserId ?? cc.UserID ?? cc.userID ?? cc.userId ?? 0
            );
            return resolvedEmail
              ? {
                email: resolvedEmail,
                userId: Number.isInteger(resolvedUserId) && resolvedUserId > 0 ? resolvedUserId : 0,
              }
              : null;
          })
          .filter((item): item is { email: string; userId: number } => Boolean(item?.email));

        const resolvedCcValues = await Promise.all(
          rawCcValues.map(async (entry) => {
            if (entry.userId > 0) return entry;
            try {
              const ccLookup = await fetchUsersCC({
                searchText: entry.email,
                pageNo: 1,
                recordCount: 20,
              });
              const matched = parseApiResponse<Record<string, unknown>>(ccLookup).find((user) => {
                const candidateEmail = String(user.Email ?? user.email ?? '').trim().toLowerCase();
                return candidateEmail === entry.email.toLowerCase();
              });
              const matchedId = Number(matched?.UserID ?? matched?.userID ?? matched?.userId ?? 0);
              return matchedId > 0 ? { ...entry, userId: matchedId } : entry;
            } catch {
              return entry;
            }
          })
        );
        if (!isMounted) return;

        const dedupedCcValues: Array<{ email: string; userId: number }> = [];
        const seenLoadedIds = new Set<number>();
        const seenLoadedEmails = new Set<string>();
        resolvedCcValues.forEach((entry) => {
          const normalizedEmail = entry.email.toLowerCase();
          if (entry.userId > 0) {
            if (seenLoadedIds.has(entry.userId)) return;
            seenLoadedIds.add(entry.userId);
          } else {
            if (seenLoadedEmails.has(normalizedEmail)) return;
            seenLoadedEmails.add(normalizedEmail);
          }
          dedupedCcValues.push(entry);
        });

        setCcEmails(dedupedCcValues.map((item) => item.email));
        setCcUsers(
          dedupedCcValues.map((item) => ({
            Email: item.email,
            UserID: item.userId,
            isExisting: true,
          }))
        );
        setExistingCcUserIds(
          dedupedCcValues
            .map((item) => item.userId)
            .filter((uid) => Number.isInteger(uid) && uid > 0)
        );

        const attachmentResponse =
          (root.SupportingDocuments || root.supportingDocuments || root.Attachments || root.attachments || []) as unknown[];
        const attachmentItems = Array.isArray(attachmentResponse) ? attachmentResponse : [];
        setFiles(attachmentItems
          .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
          .map((item, index) => ({
            id: String(item.AttachmentID ?? item.attachmentID ?? `attachment-${index}`),
            fileNameGUID: String(item.AttachmentNameGUID ?? item.attachmentNameGUID ?? item.fileNameGUID ?? ''),
            name: String(item.OriginalAttachmentName ?? item.AttachmentName ?? item.Name ?? 'Attachment'),
            size: Number(String(item.AttachmentSize ?? '0').replace(/[^0-9.]/g, '') || 0) * 1024,
            type: String(item.AttachmentFileType ?? ''),
            url: String(item.AttachmentPath ?? item.Path ?? ''),
          })));
        setErrors({});
      } catch (error) {
        console.error('Failed to load request for modify:', error);
        toast.error(error instanceof Error ? error.message : 'Unable to load request.');
        navigate('/my-request');
      }
    };

    loadRequest();
    return () => {
      isMounted = false;
    };
  }, [id, navigate, authUserId]);

  // Group change handler (Dependent dropdown logic)
  const handleGroupChange = (selectedGroup: string) => {
    const selectedTenant = groupsList.find(
      (tenant) => String(tenant.TenantID) === selectedGroup || tenant.TenantName.toLowerCase() === selectedGroup.toLowerCase()
    );
    setGroup(selectedGroup);
    setGroupName(selectedTenant?.TenantName || selectedGroup);
    if (errors.group) setErrors((prev) => ({ ...prev, group: '' }));
  };

  // CC handlers
  const addCustomCc = async (valueToAdd?: string) => {
    const raw = (valueToAdd !== undefined ? valueToAdd : customCcInput).trim();
    if (!raw) return;

    const parts = raw.split(/[,\s]+/).map((p) => p.trim()).filter(Boolean);

    const newEntries: Array<{ Email: string; UserID: number; isExisting?: boolean }> = [];
    const rejectedParts: string[] = [];
    let ccValidationError = '';

    for (const part of parts) {
      const validation = validateAllowedEmail(part, ALLOWED_EMAIL_DOMAINS);

      if (!validation.isValid) {
        rejectedParts.push(part);
        const errorMsg =
          validation.error || `"${part}" is not a valid email address.`;
        if (!ccValidationError) ccValidationError = errorMsg;
        toast.error(errorMsg);
        continue;
      }

      const email = validation.normalizedEmail;
      if (inFlightCcEmailsRef.current.has(email)) {
        continue;
      }
      inFlightCcEmailsRef.current.add(email);

      try {
        // Resolve UserID first from local lists or API so all checks compare by UserID
        let matchedUser =
          usersCCList.find((user) => user.Email.toLowerCase() === email) ??
          toSearchResults.find((user) => user.Email.toLowerCase() === email);

        if (!matchedUser) {
          try {
            const response = await fetchUsersCC({
              searchText: email,
              pageNo: 1,
              recordCount: 100,
            });

            const fetchedUsers = parseApiResponse<Record<string, unknown>>(response)
              .map((user) => {
                const userName = String(
                  user.UserName ?? user.userName ?? user.Name ?? ''
                ).trim();

                const emailFromName =
                  userName.match(/<([^>]+)>/)?.[1] ||
                  userName.match(/\(([^()]*@[^()]*)\)/)?.[1] ||
                  '';

                return {
                  UserID: Number(
                    user.UserID ?? user.userID ?? user.userId ?? 0
                  ),
                  UserName: userName,
                  Email: String(
                    user.Email ?? user.email ?? emailFromName
                  ).trim(),
                  TenantName: String(
                    user.TenantName ?? user.tenantName ?? ''
                  ),
                };
              })
              .filter((user) => user.UserID > 0 && user.Email);

            matchedUser = fetchedUsers.find(
              (user) => user.Email.toLowerCase() === email
            );

            if (fetchedUsers.length > 0) {
              setUsersCCList((prev) => {
                const merged = [...prev];

                fetchedUsers.forEach((user) => {
                  if (!merged.some((x) => x.UserID === user.UserID)) {
                    merged.push(user);
                  }
                });

                return merged;
              });
            }
          } catch (error) {
            console.error('Failed to fetch CC user:', error);
          }
        }

        const resolvedUserId = Number(matchedUser?.UserID || 0);
        const activePrimaryApproverId = Number(latestToUserIdRef.current || 0);
        const activeCcUsers = latestCcUsersRef.current;

        if (
          activePrimaryApproverId > 0 &&
          resolvedUserId > 0 &&
          resolvedUserId === activePrimaryApproverId
        ) {
          const conflictMsg = 'Primary Approver cannot be added to Info.';
          if (!ccValidationError) ccValidationError = conflictMsg;
          toast.error(conflictMsg);
          continue;
        }

        const isDuplicateUser =
          resolvedUserId > 0
            ? activeCcUsers.some((user) => Number(user.UserID) === resolvedUserId) ||
              newEntries.some((entry) => Number(entry.UserID) === resolvedUserId)
            : activeCcUsers.some((user) => user.Email.toLowerCase() === email) ||
              newEntries.some((entry) => entry.Email.toLowerCase() === email);

        if (isDuplicateUser) {
          const duplicateMsg = 'This user has already been added to Info.';
          if (!ccValidationError) ccValidationError = duplicateMsg;
          toast.error(duplicateMsg);
          continue;
        }

        newEntries.push({
          Email: email,
          UserID: resolvedUserId,
          isExisting: false,
        });
      } finally {
        inFlightCcEmailsRef.current.delete(email);
      }
    }

    if (newEntries.length > 0) {
      const acceptedEntries = newEntries.filter((entry) => {
        if (
          entry.UserID > 0 &&
          Number(latestToUserIdRef.current || 0) === entry.UserID
        ) {
          return false;
        }
        return entry.UserID > 0
          ? !latestCcUsersRef.current.some((u) => Number(u.UserID) === entry.UserID)
          : !latestCcUsersRef.current.some(
              (u) => u.Email.toLowerCase() === entry.Email.toLowerCase()
            );
      });

      if (acceptedEntries.length > 0) {
        const nextCcUsers = [...latestCcUsersRef.current, ...acceptedEntries];
        latestCcUsersRef.current = nextCcUsers;
        setCcUsers((prev) => {
          const merged = [...prev];
          acceptedEntries.forEach((entry) => {
            const exists =
              entry.UserID > 0
                ? merged.some((u) => Number(u.UserID) === entry.UserID)
                : merged.some((u) => u.Email.toLowerCase() === entry.Email.toLowerCase());
            if (!exists) merged.push(entry);
          });
          return merged;
        });
        setCcEmails((prev) => {
          const merged = [...prev];
          acceptedEntries.forEach((entry) => {
            if (!merged.some((e) => e.toLowerCase() === entry.Email.toLowerCase())) {
              merged.push(entry.Email);
            }
          });
          return merged;
        });
      }
    }

    setCustomCcInput(rejectedParts.join(', '));
    if (rejectedParts.length === 0) {
      setCcSearchText('');
    }

    if (ccValidationError) {
      setErrors((prev) => ({ ...prev, cc: ccValidationError }));
    } else if (rejectedParts.length === 0) {
      setErrors((prev) => ({ ...prev, cc: '' }));
    }
  };
  // const addCustomCc = async (valueToAdd?: string) => {
  //   const raw = (valueToAdd !== undefined ? valueToAdd : customCcInput).trim();
  //   if (!raw) return;

  //   const parts = raw.split(/[,\s]+/).map((p) => p.trim()).filter(Boolean);
  //   const newValidEmails: string[] = [];
  //   const newValidUserIDs: number[] = [];
  //   const rejectedParts: string[] = [];
  //   let firstErrorMessage = '';

  //   for (const part of parts) {
  //     const validation = validateAllowedEmail(part, ALLOWED_EMAIL_DOMAINS);
  //     if (!validation.isValid) {
  //       rejectedParts.push(part);
  //       const errorMessage =
  //         validation.error === ALLOWED_EMAIL_DOMAIN_ERROR
  //           ? ALLOWED_EMAIL_DOMAIN_ERROR
  //           : `"${part}" is not a valid email address.`;
  //       if (!firstErrorMessage) {
  //         firstErrorMessage = errorMessage;
  //       }
  //       toast.error(errorMessage);
  //       continue;
  //     }

  //     const normalizedPart = validation.normalizedEmail;
  //     let matchedUser = usersCCList.find(
  //       (user) => user.Email.toLowerCase() === normalizedPart
  //     );
  //     if (!matchedUser) {
  //       try {
  //         const response = await fetchUsersCC({
  //           searchText: normalizedPart,
  //           pageNo: 1,
  //           recordCount: 100,
  //           // tenantID: group ? Number(group) : undefined,
  //         });
  //         const fetchedUsers = parseApiResponse<Record<string, unknown>>(response)
  //           .map((user) => {
  //             const userName = String(user.UserName ?? user.userName ?? user.Name ?? '').trim();
  //             const directEmail = String(user.Email ?? user.email ?? '').trim();
  //             const emailFromUserName = userName.match(/<([^>]+)>/)?.[1]
  //               || userName.match(/\(([^()]*@[^()]*)\)/)?.[1]
  //               || '';
  //             return {
  //               UserID: Number(user.UserID ?? user.userID ?? user.userId ?? 0),
  //               UserName: userName,
  //               Email: directEmail || emailFromUserName,
  //               TenantName: String(user.TenantName ?? user.tenantName ?? ''),
  //             };
  //           })
  //           .filter((user) => user.UserID > 0 && user.Email.trim() !== '');
  //         matchedUser = fetchedUsers.find(
  //           (user) => user.Email.toLowerCase() === normalizedPart
  //         );
  //         if (fetchedUsers.length > 0) {
  //           setUsersCCList((prev) => {
  //             const merged = [...prev];
  //             fetchedUsers.forEach((user) => {
  //               if (!merged.some((existing) => existing.UserID === user.UserID)) {
  //                 merged.push(user);
  //               }
  //             });
  //             return merged;
  //           });
  //         }
  //       } catch (error) {
  //         console.error("Failed to fetch exact CC email:", error);
  //       }
  //     }
  //     if (!ccEmails.includes(normalizedPart) && !newValidEmails.includes(normalizedPart)) {
  //       newValidEmails.push(normalizedPart);
  //       newValidUserIDs.push(matchedUser?.UserID || 0);
  //     }
  //   }

  //   if (newValidEmails.length > 0) {
  //     setCcEmails((prev) => [...prev, ...newValidEmails]);
  //     setCcUsers((prev) => [
  //       ...prev,
  //       ...newValidEmails.map((email, index) => ({
  //         Email: email,
  //         UserID: newValidUserIDs[index] || 0,
  //       })),
  //     ]);
  //   }

  //   if (firstErrorMessage) {
  //     setErrors((prev) => ({ ...prev, cc: firstErrorMessage }));
  //     setCustomCcInput(rejectedParts.join(', '));
  //   } else {
  //     if (errors.cc) {
  //       setErrors((prev) => ({ ...prev, cc: '' }));
  //     }
  //     setCustomCcInput('');
  //   }
  // };

  const existingCcUserIdSet = useMemo(() => {
    return new Set<number>(existingCcUserIds);
  }, [existingCcUserIds]);

  const isExistingCcUser = (email: string): boolean => {
    if (!isModifyMode) return false;
    const normalized = email.trim().toLowerCase();
    const matchedUser = ccUsers.find(
      (user) => user.Email.trim().toLowerCase() === normalized
    );
    if (!matchedUser) return false;
    if (matchedUser.UserID > 0) {
      return existingCcUserIdSet.has(matchedUser.UserID);
    }
    return Boolean(matchedUser.isExisting);
  };

  const removeCcEmail = (emailToRemove: string) => {
    if (isExistingCcUser(emailToRemove)) {
      toast.info('Existing Info (CC) users cannot be removed while editing a request.');
      return;
    }
    setCcEmails((prev) => prev.filter((e) => e !== emailToRemove));
    setCcUsers((prev) => {
      const next = prev.filter(
        (user) => user.Email.toLowerCase() !== emailToRemove.toLowerCase()
      );
      latestCcUsersRef.current = next;
      return next;
    });
    if (errors.cc) {
      setErrors((prev) => ({ ...prev, cc: '' }));
    }
  };

  // Budget change handler
  const handleBudgetedChange = (val: BudgetOption) => {
    setBudgeted(val);
    if (errors.budgeted) setErrors((prev) => ({ ...prev, budgeted: '' }));
    if (val !== 'Yes') {
      setBudgetSegment('');
    }
    if (val === 'No') {
      setAmountBudgeted('0');
      setExtraReason('');
      if (errors.amountBudgeted) setErrors((prev) => ({ ...prev, amountBudgeted: '' }));
      if (errors.extraReason) setErrors((prev) => ({ ...prev, extraReason: '' }));
    } else if (amountBudgeted === '0') {
      setAmountBudgeted('');
    }
  };

  const isBudgetedOption = budgeted === 'Yes' || budgeted === 'Partially';
  const isYesBudgeted = budgeted.trim().toLowerCase() === 'yes';
  const parsedExpectedAmount = Number(amount);
  const parsedBudgetAmount = Number(amountBudgeted);
  const isExtraExpenseRequired =
    isBudgetedOption &&
    amount.trim() !== '' &&
    !isNaN(parsedExpectedAmount) &&
    amountBudgeted.trim() !== '' &&
    !isNaN(parsedBudgetAmount) &&
    parsedBudgetAmount < parsedExpectedAmount;

  // File Upload Handlers
  const handleProcessFiles = async (fileList: FileList | File[]) => {
    if (isUploadingFiles) return;

    const { validFiles, hasOversizedFile } = partitionFilesBySize(
      fileList,
      MAX_SUPPORTING_FILE_SIZE_BYTES
    );

    if (hasOversizedFile) {
      setErrors((prev) => ({
        ...prev,
        files: MAX_SUPPORTING_FILE_SIZE_ERROR,
      }));
      toast.error(MAX_SUPPORTING_FILE_SIZE_ERROR);
    } else {
      setErrors((prev) => ({
        ...prev,
        files: '',
      }));
    }

    if (validFiles.length === 0) return;

    if (files.length + validFiles.length > 4) {
      toast.error('You can upload a maximum of 4 files.');
      return;
    }

    setIsUploadingFiles(true);

    try {
      const uploadedFiles = await uploadFiles(validFiles);

      const newDocs: SupportingDocument[] = uploadedFiles.map(
        (uploadedFile, index) => ({
          id: uploadedFile.fileNameGUID,
          fileNameGUID: uploadedFile.fileNameGUID,
          name: uploadedFile.originalFileName || validFiles[index].name,
          size: uploadedFile.fileSize || validFiles[index].size,
          type: uploadedFile.fileType || validFiles[index].type || 'application/octet-stream',
          uploadedAt: new Date().toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          }),
          url: uploadedFile.fileUrl,
          rawFile: validFiles[index],
        })
      );

      setFiles((prev) => [...prev, ...newDocs]);
      toast.success(`Uploaded ${newDocs.length} file${newDocs.length === 1 ? '' : 's'}.`);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Failed to upload files.'
      );
    } finally {
      setIsUploadingFiles(false);
    }
  };

  const removeFile = (docId?: string) => {
    if (previewDoc && (previewDoc.id === docId || previewDoc.name === docId)) {
      setPreviewDoc(null);
    }
    setFiles(files.filter((f) => f.id !== docId && f.name !== docId));
  };

  // Form Validation & Submit
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const newErrors: Record<string, string> = {};
    const isModifyRequest = Boolean(id);
    if (isModifyRequest) {
      if (!editReq || editReq.modificationCount === undefined) {
        toast.error("Unable to verify the modification limit. Please refresh and try again.");
        return;
      }
      if (editReq.modificationCount >= 4) {
        toast.error("This request has reached the maximum of 4 modification attempts.");
        return;
      }
    }

    if (!group && !isModifyRequest) newErrors.group = 'Select a Group.';
    if (!toInput.trim()) {
      newErrors.to = 'Enter recipient email or details.';
    } else if ((!toUserID || toUserID <= 0) && !isModifyRequest) {
      const conflictUser = toSearchResults.find(
        (user) =>
          user.Email.toLowerCase() === toInput.trim().toLowerCase() &&
          user.UserID > 0 &&
          ccUsers.some((cc) => Number(cc.UserID) === Number(user.UserID))
      );
      newErrors.to = conflictUser
        ? 'User already added to Info cannot be selected as Primary Approver.'
        : 'Select a valid recipient from the To search results.';
    } else if (
      !isModifyRequest &&
      toUserID > 0 &&
      ccUsers.some((cc) => Number(cc.UserID) > 0 && Number(cc.UserID) === Number(toUserID))
    ) {
      newErrors.to = 'Primary Approver cannot be the same user as an Info (CC) recipient.';
    }
    const pendingCcInput = customCcInput.trim();
    if (pendingCcInput) {
      const pendingParts = pendingCcInput.split(/[,\s]+/).map((p) => p.trim()).filter(Boolean);
      for (const part of pendingParts) {
        const validation = validateAllowedEmail(part, ALLOWED_EMAIL_DOMAINS);
        if (!validation.isValid) {
          newErrors.cc = validation.error || ALLOWED_EMAIL_DOMAIN_ERROR;
          break;
        }
        const pendingUser =
          usersCCList.find((user) => user.Email.toLowerCase() === validation.normalizedEmail) ??
          toSearchResults.find((user) => user.Email.toLowerCase() === validation.normalizedEmail);
        const pendingUserId = Number(pendingUser?.UserID || 0);
        if (toUserID > 0 && pendingUserId > 0 && pendingUserId === Number(toUserID)) {
          newErrors.cc = 'Primary Approver cannot be added to Info.';
          break;
        }
        const isDuplicatePending =
          pendingUserId > 0
            ? ccUsers.some((user) => Number(user.UserID) === pendingUserId)
            : ccEmails.some((e) => e.toLowerCase() === validation.normalizedEmail);
        if (isDuplicatePending) {
          newErrors.cc = 'This user has already been added to Info.';
          break;
        }
      }
    }
    if (!newErrors.cc && ccEmails.length > 0) {
      for (const emailItem of ccEmails) {
        const validation = validateAllowedEmail(emailItem, ALLOWED_EMAIL_DOMAINS);
        if (!validation.isValid) {
          newErrors.cc = validation.error || ALLOWED_EMAIL_DOMAIN_ERROR;
          break;
        }
      }
    }
    // if (!secondaryInput.trim()) {
    //   newErrors.secondary = 'Enter a secondary approver email or details.';
    // } else if ((!secondaryUserID || secondaryUserID <= 0) && !isModifyRequest) {
    //   newErrors.secondary = 'Select a valid secondary approver from the search results.';
    // }
    if (!title.trim()) newErrors.title = 'Enter a request title.';
    if (!details.trim()) newErrors.details = 'Provide details of request.';
    if (!promisedDeliverable.trim()) newErrors.promisedDeliverable = 'Promised / Expected Deliverable is required.';
    if (!reason.trim()) newErrors.reason = 'Explain the reason for requirement.';
    // Ensure category and budget selections are synchronized if either name or ID was set
    let currentCategory = approvalType;
    let currentCategoryID = categoryID;
    if ((!currentCategory || !currentCategoryID) && categoryOptions.length > 0) {
      const matched = categoryOptions.find(
        (opt) =>
          (currentCategoryID > 0 && opt.ID === currentCategoryID) ||
          (currentCategory && opt.Name.toLowerCase() === currentCategory.toLowerCase())
      );
      if (matched) {
        currentCategory = matched.Name;
        currentCategoryID = matched.ID;
        setApprovalType(currentCategory);
        setCategoryID(currentCategoryID);
      }
    }
    if (!currentCategory) newErrors.approvalType = 'Select a request category.';
    if (!currentCategoryID) newErrors.approvalType = 'Select a valid request category.';

    if (!amount || isNaN(Number(amount)) || Number(amount) <= 0) {
      newErrors.amount = 'Enter a valid expected amount in INR.';
    }

    let currentBudgeted = budgeted;
    let currentBudgetedID = budgetedID;
    if ((!currentBudgeted || !currentBudgetedID) && budgetOptions.length > 0) {
      const matched = budgetOptions.find(
        (opt) =>
          (currentBudgetedID > 0 && opt.ID === currentBudgetedID) ||
          (currentBudgeted && opt.Name.toLowerCase() === currentBudgeted.toLowerCase())
      );
      if (matched) {
        currentBudgeted = matched.Name as BudgetOption;
        currentBudgetedID = matched.ID;
        setBudgeted(currentBudgeted);
        setBudgetedID(currentBudgetedID);
      }
    }
    if (!currentBudgeted) newErrors.budgeted = 'Select whether this item is budgeted.';
    if (!currentBudgetedID) newErrors.budgeted = 'Select a valid budget status.';
    if (isBudgetedOption) {
      if (!amountBudgeted || isNaN(Number(amountBudgeted)) || Number(amountBudgeted) < 0) {
        newErrors.amountBudgeted = 'Enter the amount budgeted in INR.';
      }
      if (
        amount &&
        !isNaN(Number(amount)) &&
        amountBudgeted &&
        !isNaN(Number(amountBudgeted)) &&
        Number(amountBudgeted) < Number(amount)
      ) {
        if (!extraReason.trim()) {
          newErrors.extraReason = 'Reason for Extra Expense is required when Expected Amount exceeds the Budgeted Amount.';
        }
      }
    }
    if (!deadline) {
      newErrors.deadline = 'Select a deadline date.';
    } else {
      const selected = parseDate(deadline);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      if (!selected) {
        newErrors.deadline = 'Select a valid deadline date.';
      } else if (selected < today) {
        newErrors.deadline = 'Deadline cannot be in the past.';
      }
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      toast.error('Please fix the highlighted validation errors.');
      return;
    }

    setIsSubmitting(true);

    const storeEmail = useAuthStore.getState().userEmail;
    const storeRole = useAuthStore.getState().userRole;
    const storeName = useAuthStore.getState().userName;

    const currentUserEmail = (
      storeEmail || (editReq?.requesterEmail) || 'user@srmtech.com'
    ).trim();
    const storedRole = (storeRole || 'user').toLowerCase();
    let currentUserName = storeName || '';
    if (!currentUserName) {
      if (currentUserEmail.toLowerCase().includes('admin') || storedRole === 'admin') {
        currentUserName = 'Demo Admin';
      } else if (currentUserEmail.toLowerCase().includes('user') || storedRole === 'user') {
        currentUserName = 'Demo User';
      } else {
        currentUserName = currentUserEmail.split('@')[0].replace(/\./g, ' ');
      }
    }

    const trimmedTo = toInput.trim();
    let finalApproverEmail = trimmedTo;
    let finalApproverName = trimmedTo;

    // Check if input has an email format
    const emailMatch = trimmedTo.match(/<([^>]+)>/) || trimmedTo.match(/([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/);
    if (emailMatch) {
      finalApproverEmail = emailMatch[1];
      const namePart = trimmedTo.split('<')[0].trim();
      if (namePart && namePart !== finalApproverEmail) {
        finalApproverName = namePart;
      } else {
        const matched = usersCCList.find((m) => m.Email.toLowerCase() === finalApproverEmail.toLowerCase());
        finalApproverName = matched ? matched.UserName : finalApproverEmail.split('@')[0].replace(/[._]/g, ' ');
      }
    } else {
      const matched = usersCCList.find((m) => m.UserName.toLowerCase() === trimmedTo.toLowerCase());
      if (matched) {
        finalApproverEmail = matched.Email;
        finalApproverName = matched.UserName;
      }
    }

    const effectiveDeadline = deadline || (isEditMode && editReq?.deadline) || getMinDeadlineDate(2);
    const parsedAllocatedBudget = budgeted === 'No' ? 0 : (Number(amountBudgeted) || 0);
    const finalBudgetSegment = isYesBudgeted ? budgetSegment.trim() : '';
    const finalExtraReason =
      isBudgetedOption && parsedAllocatedBudget < (Number(amount) || 0)
        ? extraReason.trim()
        : '';
    const effectiveGroupName = groupName || groupsList.find(
      (tenant) => String(tenant.TenantID) === group
    )?.TenantName || '';

    try {
      const storedUserID = Number(
        useAuthStore.getState().userId || 0
      );
      if (!Number.isInteger(storedUserID) || storedUserID <= 0) {
        throw new Error('Missing or invalid logged-in user ID.');
      }

      const apiRequestID = isModifyRequest
        ? Number(id)
        : undefined;
      if (isModifyRequest && (!Number.isInteger(apiRequestID) || (apiRequestID as number) <= 0)) {
        throw new Error('Invalid request ID for update.');
      }

      const apiAttachments = files.map((file) => ({
        OriginalAttachmentName: file.name,
        AttachmentFileType: (file.name.split('.').pop() || file.type || 'file').toUpperCase(),
        AttachmentSize: `${Math.max(1, Math.round(file.size / 1024))}KB`,
        AttachmentNameGUID: file.fileNameGUID || (/^\d+$/.test(file.id || '')
          ? file.url?.split('/').pop()?.split('.')[0] || file.id
          : (file.id || `${crypto.randomUUID ? crypto.randomUUID() : Date.now()}`)),
        AttachmentPath: file.url || `/Uploads/${apiRequestID || 'NewRequest'}/${encodeURIComponent(
          file.name
        ).replace(/%20/g, '_')}`,
        CreatedBy: storedUserID,
        ...(apiRequestID
          ? {
            AttachmentID: /^\d+$/.test(file.id || '') ? Number(file.id) : 0,
            RequestID: apiRequestID,
            UpdatedBy: storedUserID,
          }
          : {}),
      }));

      const apiPayload: SaveRequestModel = {
        Request: {
          ...(apiRequestID ? { RequestID: apiRequestID } : {}),
          ...(apiRequestID
            ? { VersionNo: editReq?.versionNo }
            : {}),
          RequestedBy: storedUserID,
          AssignedTo: toUserID,
          PrimaryApproverID: toUserID || null,
          SecondaryApproverID: secondaryUserID || null,
          Group: effectiveGroupName,
          Status: statusID || 1,
          StatusID: statusID || 1,
          RequestCategoryID: categoryID,
          Title: title.trim(),
          RequestDetails: details.trim(),
          Description: promisedDeliverable.trim(),
          RequestReason: reason.trim(),
          ExpectedAmount: Number(amount),
          BudgetedID: budgetedID,
          AllocatedAmount: parsedAllocatedBudget,
          budgetSegment: finalBudgetSegment,
          ExtraExpenseReason: finalExtraReason,
          DeadlineDate: effectiveDeadline,
          CreatedBy: storedUserID,
          UpdatedBy: storedUserID,
        },
        RequestCC: (() => {
          const seenUserIds = new Set<number>();
          const seenEmails = new Set<string>();
          const candidateEmails = isModifyRequest
            ? [
                ...ccUsers.filter((user) => user.isExisting).map((user) => user.Email),
                ...ccEmails,
              ]
            : ccEmails;

          return candidateEmails.reduce<SaveRequestModel['RequestCC']>((acc, email) => {
            const normalizedEmail = email.trim().toLowerCase();
            if (!normalizedEmail) return acc;

            const ccUser = ccUsers.find(
              (user) => user.Email.trim().toLowerCase() === normalizedEmail
            );
            const ccUserId = Number(ccUser?.UserID ?? 0);

            if (ccUserId > 0) {
              if (seenUserIds.has(ccUserId)) return acc;
              seenUserIds.add(ccUserId);
            } else {
              if (seenEmails.has(normalizedEmail)) return acc;
              seenEmails.add(normalizedEmail);
            }

            acc.push({
              ...(apiRequestID ? { RequestID: apiRequestID } : {}),
              ...(ccUser?.RequestCCID
                ? { RequestCCID: ccUser.RequestCCID }
                : {}),
              CCUserID: ccUser?.UserID ?? null,
              Email: email,
              CreatedBy: storedUserID,
              UpdatedBy: storedUserID,
            });
            return acc;
          }, []);
        })(),
        // RequestCC: ccEmails
        //   .map((email) => {
        //     const ccUser =
        //       ccUsers.find((user) => user.Email.toLowerCase() === email.toLowerCase()) ||
        //       usersCCList.find((user) => user.Email.toLowerCase() === email.toLowerCase());
        //     return ccUser ? ccUser.UserID : 0;
        //   })
        //   .filter((ccUserID) => ccUserID > 0)
        //   .map((ccUserID) => ({
        //     ...(apiRequestID ? { RequestID: apiRequestID } : {}),
        //     CCUserID: ccUserID,
        //     CreatedBy: storedUserID,
        //     UpdatedBy: storedUserID,
        //   })),
        Attachments: apiAttachments,
      };

      console.log('Save Request API Payload:', apiPayload);

      const apiResult = isModifyRequest
        ? await updateRequest(apiRequestID as number, apiPayload)
        : await saveRequest(apiPayload);
      console.log('Save Request API Response:', apiResult);

      if (isApiMutationFailure(apiResult)) {
        throw new Error('The server could not save the request.');
      }

      if (isEditMode && editReq) {
        setIsSubmitting(false);
        toast.success(`Request ${editReq.number || editReq.id} updated successfully.`);
        navigate(`/my-request/${apiRequestID}`);
      } else {
        // Create Mode: Connect to existing nominationService
        nominationService.createNomination({
          title: title.trim(),
          nominee: currentUserName,
          nomineeEmail: currentUserEmail,
          department: effectiveGroupName,
          entity: effectiveGroupName,
          category: approvalType,
          nominationType: (approvalType.includes('Travel') ? 'Travel Expenses' : 'Project') as NominationType,
          type: approvalType,
          amount: Number(amount) || 0,
          deadline: effectiveDeadline,
          budgetAllocated: parsedAllocatedBudget,
          amountBudgeted: parsedAllocatedBudget,
          budgeted: budgeted,
          isBudgeted: budgeted,
          extraReason: finalExtraReason,
          reasonForExtraExpense: finalExtraReason,
          approverName: finalApproverName,
          approverEmail: finalApproverEmail,
          requesterName: currentUserName,
          requesterEmail: currentUserEmail,
          createdAt: new Date().toISOString().split('T')[0],
          assignedEmployee: finalApproverName,
          managerEmail: finalApproverEmail,
          referrals: ccEmails,
          ccEmail: ccEmails.join(', '),
          details: details.trim(),
          promisedDeliverable: promisedDeliverable.trim(),
          expectedDeliverable: promisedDeliverable.trim(),
          reason: reason.trim(),
          description: `${details.trim()}\n\nJustification: ${reason.trim()}`,
          supportingDocuments: files,
          attachments: files.map((f) => ({
            id: f.id,
            fileNameGUID: f.fileNameGUID,
            name: f.name,
            size: f.size,
            type: f.type,
            url: f.url,
            uploadedAt: f.uploadedAt,
          })),
          travelDetails: approvalType.includes('Travel')
            ? {
              purpose: title,
              destination: effectiveGroupName,
              departureDate: effectiveDeadline,
              returnDate: effectiveDeadline,
              travelMode: 'Official Flight / Transport',
              estimatedCost: amount,
              justification: reason,
            }
            : undefined,
          projectDetails: !approvalType.includes('Travel')
            ? {
              projectName: title,
              domain: effectiveGroupName,
              projectRole: 'Lead Proposer',
              duration: 'Project Lifecycle',
              impact: reason,
              keyDeliverables: details,
            }
            : undefined,
        });

        setIsSubmitting(false);
        toast.success('Approval request submitted successfully!');
        navigate('/my-request');
      }
    } catch (err: unknown) {
      setIsSubmitting(false);
      console.error('Failed to submit approval request:', err);
      toast.error(err instanceof Error ? err.message : 'Failed to submit approval request.');
    }
  };

  return (
    <div className="p-3.5 sm:p-6 space-y-6">
      {/* Back button for Modify Approval Request Screen */}
      {(isModifyMode || isEditMode) && (
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <button
            type="button"
            onClick={handleBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition shadow-xs cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 text-slate-600" />
            <span>Back</span>
          </button>
          {editReq && (
            <>
              <span className="text-slate-300">/</span>
              <span className="font-mono font-semibold text-slate-600">
                {editReq.number || editReq.id}
              </span>
              <span className="text-slate-300">/</span>
              <span className="font-medium text-slate-800">Modify</span>
            </>
          )}
        </div>
      )}



      <form onSubmit={handleSubmit} className="space-y-6" noValidate>
        {/* Single Card Layout with the 11 fields in exact order */}
        <section className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-6  space-y-5">

          {/* Title & Description */}
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div>
                <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
                  {isEditMode ? 'Modify Approval Request' : 'Create Approval Request'}
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                  {isEditMode ? (
                    <>
                      {/* Editing proposal{' '}
                      <span className="font-mono font-bold text-slate-800">
                        {editReq?.number || editReq?.id}
                      </span>{' '}
                      (Revision v{editReq?.version || 1}). Resubmission will increment revision state and notify stakeholders. */}
                    </>
                  ) : (
                    'Submit a formal expenditure, travel, or process approval request into the multi-stage corporate governance chain.'
                  )}
                </p>
              </div>
            </div>
            {/* {statusOptions.length > 0 && (
              <div className="flex items-center gap-2">
                <label htmlFor="f-status" className="text-xs font-semibold text-slate-600">
                  Status
                </label>
                <select
                  id="f-status"
                  value={statusID}
                  onChange={(e) => setStatusID(Number(e.target.value))}
                  className="text-xs py-1.5 px-3 rounded-lg border border-slate-300 bg-white font-medium text-slate-800 focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20 transition"
                >
                  <option value={0}>Select Status</option>
                  {statusOptions.map((s) => (
                    <option key={s.ID} value={s.ID}>
                      {s.Name}
                    </option>
                  ))}
                </select>
              </div>
            )} */}
            {isEditMode && editReq && statusOptions.length === 0 && (
              <StatusBadge status={editReq.status} className="font-bold text-xs py-1 px-3" />
            )}
          </div>
          {/* 1. Group & To */}
          <div className="grid gap-4 sm:grid-cols-2">
            {/* 1. Group */}
            <div>
              <label htmlFor="f-group" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Sector <span className="text-rose-500">*</span>
              </label>
              <select
                id="f-group"
                value={group}
                onChange={(e) => handleGroupChange(e.target.value)}
                disabled={isGroupsLoading || isModifyMode}
                className={`w-full text-xs py-2.5 px-3 rounded-lg border bg-white focus:outline-none focus:ring-2 transition ${errors.group || groupsError
                  ? 'border-rose-400 focus:ring-rose-200'
                  : 'border-slate-300 focus:border-emerald-600 focus:ring-emerald-500/20'
                  }`}
              >
                <option value="">
                  {isGroupsLoading
                    ? 'Loading groups...'
                    : groupsList.length === 0
                      ? 'No groups available'
                      : 'Select Sector'}
                </option>
                {groupsList.map((g) => (
                  <option key={g.TenantID} value={String(g.TenantID)}>
                    {g.TenantName}
                  </option>
                ))}
              </select>
              {errors.group && <p className="text-[11px] text-rose-600 mt-1">{errors.group}</p>}
              {!errors.group && groupsError && (
                <p className="text-[11px] text-rose-600 mt-1">{groupsError}</p>
              )}
            </div>

            {/* 2. To */}
            <div className="relative">
              <label htmlFor="f-to" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Primary Approver <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  id="f-to"
                  type="text"
                  autoComplete="off"
                  list="to-suggestions"
                  value={toInput}
                  onChange={handleToInputChange}
                  disabled={!group || isModifyMode}
                  placeholder="Search recipient by name or email (e.g. Karthik)..."
                  className={`w-full text-xs py-2.5 px-3 pr-8 rounded-lg border bg-white focus:outline-none focus:ring-2 transition ${errors.to
                    ? 'border-rose-400 focus:ring-rose-200'
                    : isToValid
                      ? 'border-emerald-500 focus:border-emerald-600 focus:ring-emerald-500/20'
                      : 'border-slate-300 focus:border-emerald-600 focus:ring-emerald-500/20'
                    }`}
                />
                {isSearchingTo && (
                  <div className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400">
                    <span className="inline-block w-3.5 h-3.5 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin"></span>
                  </div>
                )}
                {isToValid && !isSearchingTo && (
                  <div className="absolute right-2.5 top-1/2 -translate-y-1/2 text-emerald-600">
                    <Check className="w-4 h-4 text-emerald-600" />
                  </div>
                )}
              </div>
              <datalist id="to-suggestions">
                {toSearchResults.map((user) => (
                  <option key={`to-${user.UserID}-${user.Email}`} value={user.Email}>
                    {user.UserName} ({user.TenantName})
                  </option>
                ))}
              </datalist>

              {errors.to && <p className="text-[11px] text-rose-600 mt-1">{errors.to}</p>}
            </div>

            {/* <div className="relative">
              <label htmlFor="f-secondary" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Secondary Approver <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  id="f-secondary"
                  type="text"
                  autoComplete="off"
                  list="secondary-suggestions"
                  value={secondaryInput}
                  onChange={(e) => {
                    const value = e.target.value;
                    setSecondaryInput(value);
                    setSecondarySearchText(value);
                    const selectedUser = secondarySearchResults.find(
                      (user) => user.Email.toLowerCase() === value.trim().toLowerCase()
                    );
                    setSecondaryUserID(selectedUser?.UserID || 0);
                    setIsSecondaryValid(Boolean(selectedUser));
                    if (errors.secondary) setErrors((prev) => ({ ...prev, secondary: '' }));
                  }}
                  disabled={!group || isModifyMode}
                  placeholder="Search recipient by name or email (e.g. Karthik)..."
                  className={`w-full text-xs py-2.5 px-3 pr-8 rounded-lg border bg-white focus:outline-none focus:ring-2 transition ${errors.secondary
                    ? 'border-rose-400 focus:ring-rose-200'
                    : isSecondaryValid
                      ? 'border-emerald-500 focus:border-emerald-600 focus:ring-emerald-500/20'
                      : 'border-slate-300 focus:border-emerald-600 focus:ring-emerald-500/20'
                    }`}
                />
                {isSearchingSecondary && (
                  <div className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400">
                    <span className="inline-block w-3.5 h-3.5 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin"></span>
                  </div>
                )}
                {isSecondaryValid && !isSearchingSecondary && (
                  <div className="absolute right-2.5 top-1/2 -translate-y-1/2 text-emerald-600">
                    <Check className="w-4 h-4 text-emerald-600" />
                  </div>
                )}
              </div>
              <datalist id="secondary-suggestions">
                {secondarySearchResults.map((user) => (
                  <option key={`secondary-${user.UserID}-${user.Email}`} value={user.Email}>
                    {user.UserName} ({user.TenantName})
                  </option>
                ))}
              </datalist>

              {errors.secondary && <p className="text-[11px] text-rose-600 mt-1">{errors.secondary}</p>}
            </div> */}
          </div>

          {/* Row 2: 3. Cc */}
          <div>
            <label htmlFor="f-cc-input" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Info<span className="text-slate-400 font-normal text-xs ml-1">Optional</span>
            </label>
            <div
              className={`p-2 rounded-lg border bg-white min-h-[42px] flex flex-wrap items-center gap-1.5 transition focus-within:ring-2 ${errors.cc
                ? 'border-rose-400 focus-within:ring-rose-200'
                : 'border-slate-300 focus-within:border-emerald-600 focus-within:ring-emerald-500/20'
                }`}
            >
              {ccEmails.map((eml) => {
                const isLockedExistingCc = isExistingCcUser(eml);
                return (
                  <span
                    key={eml}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium border ${
                      isLockedExistingCc
                        ? 'bg-slate-100 text-slate-700 border-slate-300'
                        : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    }`}
                    title={isLockedExistingCc ? 'Existing Info (CC) user cannot be removed' : undefined}
                  >
                    <span>{eml}</span>
                    {!isLockedExistingCc && (
                      <button
                        type="button"
                        onClick={() => removeCcEmail(eml)}
                        className="text-emerald-600 hover:text-emerald-900 cursor-pointer ml-0.5"
                        title="Remove email"
                      >
                        <X size={12} />
                      </button>
                    )}
                  </span>
                );
              })}
              <input
                id="f-cc-input"
                type="email"
                list="cc-suggestions"
                value={customCcInput}
                onChange={(e) => {
                  const value = e.target.value;
                  setCustomCcInput(value);
                  setCcSearchText(value);
                  setToSearchText('');
                  if (errors.cc) {
                    setErrors((prev) => ({ ...prev, cc: '' }));
                  }
                  const exactUser = usersCCList.find(
                    (user) => user.Email.toLowerCase() === value.trim().toLowerCase()
                  );
                  if (exactUser) {
                    void addCustomCc(value);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ',') {
                    e.preventDefault();
                    void addCustomCc();
                  }
                }}
                onBlur={() => {
                  if (customCcInput.trim()) void addCustomCc();
                }}
                placeholder={ccEmails.length === 0 ? 'Type email and press Enter...' : 'Add more...'}
                disabled={!group}
                className="flex-1 min-w-[200px] text-xs outline-none bg-transparent py-1 px-1 text-slate-800 placeholder:text-slate-400"
              />
              <datalist id="cc-suggestions">
                {filteredUsers.map((m) => (
                  <option key={`cc-${m.UserID}-${m.Email}`} value={m.Email}>
                    {m.UserName} ({m.TenantName})
                  </option>
                ))}
              </datalist>
            </div>
            {errors.cc && <p className="text-[11px] text-rose-600 mt-1">{errors.cc}</p>}
          </div>

          {/* 3. Request Title & Request Category */}
          <div className="grid gap-4 sm:grid-cols-3">
            {/* Request Title */}
            <div>
              <label htmlFor="f-title" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Request Title <span className="text-rose-500">*</span>
              </label>
              <input
                id="f-title"
                type="text"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (errors.title) setErrors((prev) => ({ ...prev, title: '' }));
                }}
                placeholder="Enter a Title"
                className={`w-full text-xs py-2.5 px-3 rounded-lg border bg-white focus:outline-none focus:ring-2 transition ${errors.title
                  ? 'border-rose-400 focus:ring-rose-200'
                  : 'border-slate-300 focus:border-emerald-600 focus:ring-emerald-500/20'
                  }`}
              />
              {errors.title && <p className="text-[11px] text-rose-600 mt-1">{errors.title}</p>}
            </div>

            {/* Request Category */}
            <div>
              <label htmlFor="f-type" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Request Category <span className="text-rose-500">*</span>
              </label>
              <select
                id="f-type"
                value={categoryID}
                onChange={(e) => {
                  const selectedId = Number(e.target.value);
                  setCategoryID(selectedId);
                  const selectedOption = categoryOptions.find((option) => option.ID === selectedId);
                  setApprovalType(selectedOption?.Name ?? '');
                  if (errors.approvalType) setErrors((prev) => ({ ...prev, approvalType: '' }));
                }}
                className={`w-full text-xs py-2.5 px-3 rounded-lg border bg-white focus:outline-none focus:ring-2 transition ${errors.approvalType
                  ? 'border-rose-400 focus:ring-rose-200'
                  : 'border-slate-300 focus:border-emerald-600 focus:ring-emerald-500/20'
                  }`}
              >
                <option value={0}>Select Request Category</option>
                {categoryOptions.map((t) => (
                  <option key={t.ID} value={t.ID}>
                    {t.Name}
                  </option>
                ))}
              </select>
              {errors.approvalType && <p className="text-[11px] text-rose-600 mt-1">{errors.approvalType}</p>}
            </div>

            <div>
              {/* Is This Budgeted in FY Allocation? */}
              <div>
                <label htmlFor="f-budgeted" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Is This Budgeted in FY Allocation? <span className="text-rose-500">*</span>
                </label>
                <select
                  id="f-budgeted"
                  value={budgetedID}
                  onChange={(e) => {
                    const selectedId = Number(e.target.value);
                    setBudgetedID(selectedId);
                    const selectedOption = budgetOptions.find((opt) => opt.ID === selectedId);
                    if (selectedOption) {
                      handleBudgetedChange(selectedOption.Name as BudgetOption);
                    } else {
                      setBudgeted('');
                      setBudgetSegment('');
                    }
                    if (errors.budgeted) setErrors((prev) => ({ ...prev, budgeted: '' }));
                  }}
                  className={`w-full text-xs py-2.5 px-3 rounded-lg border bg-white focus:outline-none focus:ring-2 transition ${errors.budgeted
                    ? 'border-rose-400 focus:ring-rose-200'
                    : 'border-slate-300 focus:border-emerald-600 focus:ring-emerald-500/20'
                    }`}
                >
                  <option value={0}>Select Budget Status</option>
                  {budgetOptions.map((opt) => (
                    <option key={opt.ID} value={opt.ID}>
                      {opt.Name}
                    </option>
                  ))}
                </select>
                {errors.budgeted && <p className="text-[11px] text-rose-600 mt-1">{errors.budgeted}</p>}
              </div>

            </div>
          </div>

          {/* 4. Budget & Due Date */}
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="f-deadline" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Due Date <span className="text-rose-500">*</span>
              </label>
              <DatePicker
                id="f-deadline"
                value={deadline}
                minDate={deadlineCalendarBounds.minDate}
                captionLayout="dropdown"
                startMonth={deadlineCalendarBounds.startMonth}
                endMonth={deadlineCalendarBounds.endMonth}
                onChange={(val) => {
                  if (val) {
                    const selected = parseDate(val);
                    const today = new Date();
                    today.setHours(0, 0, 0, 0);
                    if (!selected || selected < today) {
                      setErrors((prev) => ({
                        ...prev,
                        deadline: 'Deadline cannot be in the past.',
                      }));
                      return;
                    }
                  }
                  setDeadline(val);
                  if (errors.deadline) setErrors((prev) => ({ ...prev, deadline: '' }));
                }}
                placeholder="DD-MM-YYYY"
                className={errors.deadline ? 'border-rose-400 focus:ring-rose-200' : ''}
              />
              {errors.deadline && <p className="text-[11px] text-rose-600 mt-1">{errors.deadline}</p>}
            </div>

            <div>
              <label htmlFor="f-amount" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Requested Approval Amount <span className="text-rose-500">*</span> (Inclusive of Taxes)
              </label>
              <input
                id="f-amount"
                type="number"
                min="0"
                step="any"
                inputMode="decimal"
                value={amount}
                onChange={(e) => {
                  setAmount(e.target.value);
                  if (errors.amount) setErrors((prev) => ({ ...prev, amount: '' }));
                }}
                placeholder="0.00"
                className={`w-full text-xs py-2.5 px-3 rounded-lg border bg-white focus:outline-none focus:ring-2 transition font-mono ${errors.amount
                  ? 'border-rose-400 focus:ring-rose-200'
                  : 'border-slate-300 focus:border-emerald-600 focus:ring-emerald-500/20'
                  }`}
              />
              {amount && !isNaN(Number(amount)) && (
                <p className="font-mono text-xs font-bold text-emerald-700 mt-1">{formatINR(amount)}</p>
              )}
              {errors.amount && <p className="text-[11px] text-rose-600 mt-1">{errors.amount}</p>}
            </div>
            {isBudgetedOption && (
              <div>
                <label htmlFor="f-amountBudgeted" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Amount Budgeted (INR) <span className="text-rose-500">*</span>
                </label>
                <input
                  id="f-amountBudgeted"
                  type="number"
                  min="0"
                  step="any"
                  value={amountBudgeted}
                  onChange={(e) => {
                    setAmountBudgeted(e.target.value);
                    if (errors.amountBudgeted) setErrors((prev) => ({ ...prev, amountBudgeted: '' }));
                    if (errors.extraReason) setErrors((prev) => ({ ...prev, extraReason: '' }));
                  }}
                  placeholder="0.00"
                  className={`w-full text-xs py-2.5 px-3 rounded-lg border bg-white focus:outline-none focus:ring-2 transition font-mono ${errors.amountBudgeted
                    ? 'border-rose-400 focus:ring-rose-200'
                    : 'border-slate-300 focus:border-emerald-600 focus:ring-emerald-500/20'
                    }`}
                />
                {amountBudgeted && !isNaN(Number(amountBudgeted)) && (
                  <p className="font-mono text-xs font-bold text-emerald-700 mt-1">{formatINR(amountBudgeted)}</p>
                )}
                {errors.amountBudgeted && <p className="text-[11px] text-rose-600 mt-1">{errors.amountBudgeted}</p>}
              </div>
            )}
          </div>

          {/* Conditional Fields: Budget Segment (when Yes) & Reason for Extra Expense */}
          {(isYesBudgeted || isExtraExpenseRequired) && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
              {isYesBudgeted && (
                <div className="md:col-span-6">
                  <label htmlFor="f-budgetSegment" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Budget Segment
                  </label>
                  <input
                    id="f-budgetSegment"
                    type="text"
                    maxLength={20}
                    value={budgetSegment}
                    onChange={(e) => setBudgetSegment(e.target.value.slice(0, 20))}
                    placeholder="Enter budget segment"
                    className="w-full text-xs py-2.5 px-3 rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:border-emerald-600 focus:ring-emerald-500/20 transition"
                  />
                </div>
              )}

              {isExtraExpenseRequired && (
                <div className={isYesBudgeted ? 'md:col-span-6' : 'md:col-span-12'}>
                  <label htmlFor="f-extraReason" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Reason for Extra Expense <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    id="f-extraReason"
                    rows={3}
                    value={extraReason}
                    onChange={(e) => {
                      setExtraReason(e.target.value);
                      if (errors.extraReason) setErrors((prev) => ({ ...prev, extraReason: '' }));
                    }}
                    placeholder="Explain the justification for exceeding the allocated budget amount..."
                    className={`w-full text-xs py-2.5 px-3 rounded-lg border bg-white focus:outline-none focus:ring-2 transition resize-y ${errors.extraReason
                      ? 'border-rose-400 focus:ring-rose-200'
                      : 'border-slate-300 focus:border-emerald-600 focus:ring-emerald-500/20'
                      }`}
                  />
                  <div className="flex items-center justify-between mt-1">
                    <p className="text-[11px] text-amber-600 font-medium">
                      Expected amount ({formatINR(amount)}) exceeds the budgeted amount ({formatINR(amountBudgeted)}). Justification is mandatory.
                    </p>
                  </div>
                  {errors.extraReason && <p className="text-[11px] text-rose-600 mt-1">{errors.extraReason}</p>}
                </div>
              )}
            </div>
          )}

          {/* 6. Details of Request & Promised / Expected Deliverable */}
          <div className="grid gap-4 sm:grid-cols-2">
            {/* Details of Request */}
            <div>
              <label htmlFor="f-details" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Details of Request <span className="text-rose-500">*</span>
              </label>
              <textarea
                id="f-details"
                rows={3}
                value={details}
                onChange={(e) => {
                  setDetails(e.target.value);
                  if (errors.details) setErrors((prev) => ({ ...prev, details: '' }));
                }}
                placeholder="Enter Details of Request"
                className={`w-full text-xs p-3 rounded-lg border bg-white focus:outline-none focus:ring-2 transition ${errors.details
                  ? 'border-rose-400 focus:ring-rose-200'
                  : 'border-slate-300 focus:border-emerald-600 focus:ring-emerald-500/20'
                  }`}
              />
              {errors.details && <p className="text-[11px] text-rose-600 mt-1">{errors.details}</p>}
            </div>

            {/* Promised / Expected Deliverable */}
            <div>
              <label htmlFor="f-deliverable" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Promised / Expected Deliverable <span className="text-rose-500">*</span>
              </label>
              <textarea
                id="f-deliverable"
                rows={3}
                value={promisedDeliverable}
                onChange={(e) => {
                  setPromisedDeliverable(e.target.value);
                  if (errors.promisedDeliverable) setErrors((prev) => ({ ...prev, promisedDeliverable: '' }));
                }}
                placeholder="Enter a clear description of the promised / expected deliverable"
                className={`w-full text-xs p-3 rounded-lg border bg-white focus:outline-none focus:ring-2 transition ${errors.promisedDeliverable
                  ? 'border-rose-400 focus:ring-rose-200'
                  : 'border-slate-300 focus:border-emerald-600 focus:ring-emerald-500/20'
                  }`}
              />
              {errors.promisedDeliverable && (
                <p className="text-[11px] text-rose-600 mt-1">{errors.promisedDeliverable}</p>
              )}
            </div>
          </div>

          {/* 7. Request Reason & Supporting Files */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="f-reason" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Request Reason <span className="text-rose-500">*</span>
              </label>
              <textarea
                id="f-reason"
                rows={3}
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  if (errors.reason) setErrors((prev) => ({ ...prev, reason: '' }));
                }}
                placeholder="Enter a Request Reason"
                className={`w-full text-xs p-3 rounded-lg border bg-white focus:outline-none focus:ring-2 transition ${errors.reason
                  ? 'border-rose-400 focus:ring-rose-200'
                  : 'border-slate-300 focus:border-emerald-600 focus:ring-emerald-500/20'
                  }`}
              />
              {errors.reason && <p className="text-[11px] text-rose-600 mt-1">{errors.reason}</p>}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Supporting Files <span className="text-slate-400 font-normal text-xs ml-1">Optional, up to 4 files</span>
              </label>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  if (e.dataTransfer.files) handleProcessFiles(e.dataTransfer.files);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`p-6 border-2 border-dashed rounded-xl flex flex-col items-center justify-center text-center cursor-pointer transition ${isDragging ? 'border-emerald-500 bg-emerald-50/40' : 'border-slate-200 hover:border-slate-300 bg-slate-50/50'
                  }`}
              >
                <UploadCloud size={32} className="text-slate-400 mb-2" />
                <p className="text-xs font-medium text-slate-700">
                  Click to browse or drag and drop supporting documentation
                </p>
                <p className="text-[11px] text-slate-400 mt-1">
                  Accepts PDF, Excel, Word, CSV, and image files. {MAX_SUPPORTING_FILE_SIZE_HELPER}
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  className="hidden"
                  disabled={isUploadingFiles}
                  onChange={(e) => {
                    if (e.target.files) handleProcessFiles(e.target.files);
                    e.target.value = '';
                  }}
                />
              </div>
              {errors.files && <p className="text-[11px] text-rose-600 mt-1.5">{errors.files}</p>}

              {/* Uploaded File List */}
              {files.length > 0 && (
                <div className="mt-3 grid gap-2">
                  {files.map((file) => (
                    <div
                      key={file.id}
                      className="p-2.5 rounded-lg border border-slate-200 bg-white flex items-center justify-between text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Paperclip size={14} className="text-emerald-700 shrink-0" />
                        <span className="font-medium text-slate-800 truncate">{file.name}</span>
                        <span className="text-slate-400 text-[10px]">
                          ({Math.round(file.size / 1024)} KB)
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0 ml-2">
                        <button
                          type="button"
                          onClick={() => setPreviewDoc(file)}
                          className="px-2 py-1 rounded-md text-emerald-700 hover:text-emerald-800 hover:bg-emerald-50 flex items-center gap-1 font-medium transition cursor-pointer"
                          title={`Preview ${file.name}`}
                        >
                          <Eye size={13} />
                          <span>Preview</span>
                        </button>
                        {canDownloadAttachment(file) && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await downloadAttachmentDocument(file);
                              } catch (error) {
                                toast.error(
                                  error instanceof Error
                                    ? error.message
                                    : `Unable to download ${file.name}.`
                                );
                              }
                            }}
                            className="p-1 rounded text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition cursor-pointer"
                            title={`Download ${file.name}`}
                            aria-label={`Download ${file.name}`}
                          >
                            <Download size={14} />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => removeFile(file.id)}
                          className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                          title="Remove file"
                        >
                          <X size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap justify-end items-center gap-3">
            <div className="flex flex-col items-end gap-1">
              <button
                type="submit"
                disabled={
                  isSubmitting ||
                  isUploadingFiles ||
                  (isModifyMode && (!editReq || editReq.modificationCount === undefined || editReq.modificationCount >= 4))
                }
                className="px-6 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold text-xs shadow-md shadow-emerald-700/20 transition cursor-pointer flex items-center gap-2 disabled:opacity-50"
              >
                {isSubmitting ? (
                  <i className="fa-solid fa-circle-notch fa-spin"></i>
                ) : isModifyMode ? (
                  <i className="fa-solid fa-arrow-up-from-bracket"></i>
                ) : (
                  <i className="fa-solid fa-paper-plane"></i>
                )}
                <span>
                  {isModifyMode
                    ? `Resubmit Request (v${(editReq?.version || 1) + 1})`
                    : 'Submit For Approval'}
                </span>
              </button>
              {isEditMode && editReq?.modificationCount === 3 && (
                <p className="text-[11px] text-amber-700">
                  This is your 4th and final modification attempt.
                </p>
              )}
              {isEditMode && (editReq?.modificationCount ?? 0) >= 4 && (
                <p className="text-[11px] text-rose-600">
                  The 4 modification attempts have been used. Further modifications are disabled.
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                if (isEditMode && editReq) {
                  const targetId = editReq.RequestID || id || editReq.id;
                  navigate(`/my-request/${targetId}`);
                } else {
                  navigate('/my-request');
                }
              }}
              className="px-5 py-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs transition cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </section>

        {/* Supporting Document Preview Modal */}
        <AttachmentPreviewModal
          file={previewDoc}
          onClose={() => setPreviewDoc(null)}
        />

      </form>
    </div>
  );
}
