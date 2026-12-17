
import { isCancel } from 'axios';
import { useAuthStore } from '@/store/useAuthStore';
import axiosInstance from './axiosService';
import type Nomination from '@/dataTypes/nomination';
import type {
    SurveyResponseRecord,
    SurveyResponseWorkflowStatus,
} from '@/mocks/surveyResponse.mock';
import type { SurveyConfigurationRecord } from '@/mocks/surveyConfiguration.mock';
import {
    REQUEST_PARTICIPANT_ROLE_IDS,
    type RequestActionOtpType,
} from '@/constants/requestActionConstants';

export interface ApiResponse<T = unknown> {
    success?: boolean;
    message?: string;
    result?: T;
    Result?: string;
    data?: T;
    [key: string]: unknown;
}

export const isApiMutationFailure = (response: unknown): boolean => {
    let value = response;
    for (let depth = 0; depth < 5; depth += 1) {
        if (typeof value === 'number') return value === 0 || value === -1;
        if (typeof value === 'string') {
            const trimmed = value.trim();
            if (/^-?\d+$/.test(trimmed)) {
                const code = Number(trimmed);
                return code === 0 || code === -1;
            }
            if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
                try {
                    value = JSON.parse(trimmed) as unknown;
                    continue;
                } catch {
                    return false;
                }
            }
            return false;
        }
        if (Array.isArray(value)) {
            value = value[0];
            continue;
        }
        if (typeof value !== 'object' || value === null) return false;

        const record = value as Record<string, unknown>;
        const resultKey = Object.keys(record).find((key) =>
            ['result', 'data'].includes(key.toLowerCase())
        );
        if (!resultKey) return false;
        value = record[resultKey];
    }
    return false;
};

export interface UploadedFile {
    originalFileName: string;
    fileNameGUID: string;
    fileType: string;
    fileSize: number;
    fileUrl?: string;
}

const getUploadedFileRecords = (data: unknown): Record<string, unknown>[] => {
    if (Array.isArray(data)) {
        return data.filter(
            (item): item is Record<string, unknown> =>
                typeof item === 'object' && item !== null && !Array.isArray(item)
        );
    }

    if (typeof data !== 'object' || data === null) return [];
    const record = data as Record<string, unknown>;
    const wrapped = record.data ?? record.Data ?? record.result ?? record.Result ?? record.items ?? record.Items;
    if (wrapped !== undefined) return getUploadedFileRecords(wrapped);
    return [record];
};

export const uploadFiles = async (files: File[]): Promise<UploadedFile[]> => {
    if (files.length === 0) return [];

    const formData = new FormData();
    files.forEach((file) => formData.append('files', file, file.name));

    try {
        const response = await axiosInstance.post<unknown>('/api/upload', formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
        });
        const uploadedRecords = getUploadedFileRecords(response.data);
        const uploadedFiles = uploadedRecords.map((record) => ({
            originalFileName: String(record.originalFileName ?? record.OriginalFileName ?? ''),
            fileNameGUID: String(record.fileNameGUID ?? record.FileNameGUID ?? ''),
            fileType: String(record.fileType ?? record.FileType ?? ''),
            fileSize: Number(record.fileSize ?? record.FileSize ?? 0),
            fileUrl: String(record.fileUrl ?? record.FileUrl ?? ''),
        }));

        if (
            uploadedFiles.length !== files.length ||
            uploadedFiles.some((file) => !file.fileNameGUID)
        ) {
            throw new Error('The upload API returned incomplete file information.');
        }

        return uploadedFiles;
    } catch (error) {
        console.error('Upload Files Error:', error);
        throw error;
    }
};

export const fetchUploadedFile = async (
    fileNameGUID: string,
    fallbackIdentifiers: string[] = []
): Promise<Blob> => {
    const rawCandidates = [fileNameGUID, ...fallbackIdentifiers]
        .map((c) => c?.trim())
        .filter((c): c is string => Boolean(c));

    if (rawCandidates.length === 0) {
        throw new Error('A file GUID or identifier is required to download the attachment.');
    }

    // Build unique candidate list including basenames if paths were provided
    const candidates: string[] = [];
    for (const item of rawCandidates) {
        if (!candidates.includes(item)) {
            candidates.push(item);
        }
        const basename = item.split(/[/\\]/).pop();
        if (basename && !candidates.includes(basename)) {
            candidates.push(basename);
        }
    }

    let lastError: unknown;

    for (const candidate of candidates) {
        try {
            const response = await axiosInstance.get<Blob>('/api/download', {
                params: { fileName: candidate },
                responseType: 'blob',
            });

            // If the server returned an error JSON wrapped in a blob, inspect and throw
            if (response.data instanceof Blob && response.data.type?.includes('application/json')) {
                try {
                    const text = await response.data.text();
                    const parsed = JSON.parse(text);
                    const errorMessage = parsed.message || parsed.Message || parsed.error || parsed.Error;
                    if (errorMessage) {
                        throw new Error(errorMessage);
                    }
                } catch (parseErr) {
                    if (parseErr instanceof Error && parseErr.message && !parseErr.message.includes('Unexpected')) {
                        throw parseErr;
                    }
                }
            }

            return response.data;
        } catch (error) {
            lastError = error;
            console.warn(`Download attempt failed for "${candidate}":`, error);
        }
    }

    console.error('Download File Error after trying all candidates:', lastError);
    throw lastError || new Error('Failed to download file from server.');
};

export const downloadUploadedFile = async (
    fileNameGUID: string,
    originalFileName: string,
    fallbackIdentifiers: string[] = []
): Promise<void> => {
    let downloadName = originalFileName?.trim() || fileNameGUID?.trim() || 'attachment';

    // If downloadName doesn't have an extension, try to preserve extension from candidates
    if (!downloadName.includes('.')) {
        for (const candidate of [fileNameGUID, ...fallbackIdentifiers]) {
            if (candidate && candidate.includes('.')) {
                const ext = candidate.split('.').pop()?.trim();
                if (ext && ext.length > 0 && ext.length <= 5) {
                    downloadName = `${downloadName}.${ext}`;
                    break;
                }
            }
        }
    }

    const blob = await fetchUploadedFile(fileNameGUID, fallbackIdentifiers);

    // If still no extension and blob has a recognized MIME type, append standard extension
    if (!downloadName.includes('.') && blob.type) {
        const mimeMap: Record<string, string> = {
            'application/pdf': 'pdf',
            'image/jpeg': 'jpg',
            'image/png': 'png',
            'image/gif': 'gif',
            'image/webp': 'webp',
            'application/msword': 'doc',
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
            'application/vnd.ms-excel': 'xls',
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
            'text/plain': 'txt',
            'text/csv': 'csv',
        };
        const ext = mimeMap[blob.type.toLowerCase()];
        if (ext) {
            downloadName = `${downloadName}.${ext}`;
        }
    }

    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = downloadName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
};

export interface PaginationParams {
    pageNo?: number;
    recordCount?: number;
    searchText?: string;
}

export interface CommonIdParams {
    id?: number;
    userID?: number;
    tenantID?: number;
}

export interface GenerateOtpResponse {
    ReferenceID?: number;
    referenceID?: number;
    result?: string;
    Result?: string;
    ResultMsg?: string;
    resultMsg?: string;
    message?: string;
    Message?: string;
    success?: boolean;
    Success?: boolean;
    [key: string]: unknown;
}

export interface AuthUser {
    userId?: string | number;
    UserID?: string | number;
    userName?: string;
    UserName?: string;
    fullName?: string;
    FullName?: string;
    email?: string;
    Email?: string;
    roleId?: number | string;
    RoleID?: number | string;
    roleName?: string;
    RoleName?: string;
    tenantId?: number | string;
    TenantID?: number | string;
    tenanId?: number | string;
    tenantName?: string;
    TenantName?: string;
    [key: string]: unknown;
}

export interface ValidateUserRequest {
    Email: string;
    Password: string;
}

export interface LoginRequest {
    email: string;
    password: string;
}

export interface LoginResponse {
    message?: string;
    Message?: string;
    token?: string;
    Token?: string;
    accessToken?: string;
    refreshtoken?: string;
    refreshToken?: string;
    RefreshToken?: string;
    otpRequired?: boolean;
    email?: string;
    user?: AuthUser;
    User?: AuthUser;
    [key: string]: unknown;
}

export interface ValidateOtpRequest {
    type: RequestActionOtpType;
    email: string;
    otp: string;
}

export interface ValidateOtpResponse extends LoginResponse {
    UserID?: number;
    userID?: number;
    UserName?: string;
    Email?: string;
    PhoneNo?: string;
    RoleID?: number;
    RoleName?: string;
    Result?: string;
    result?: string;
    ResultMsg?: string;
    success?: boolean;
    Success?: boolean;
}

export type OtpLoginResponse = ValidateOtpResponse;

export interface PulsePointTokenRequest {
    username: string;
    password: string;
    isEncrypted?: boolean;
}

export interface PulsePointTokenResponse {
    access_token?: string;
    token_type?: string;
    expires_in?: number;
    refresh_token?: string;
    ExpiredDateTime?: string;
    error?: string;
    error_description?: string;
    [key: string]: unknown;
}

export interface PulsePointScreenDto {
    ScreenID?: number;
    ScreenName?: string;
    ScreenPath?: string;
    ScreenShortName?: string;
    ScreenIcon?: string;
}

export interface PulsePointModuleDto {
    ModuleID?: number;
    ModuleName?: string;
    ModuleLogo?: string;
    Screens?: PulsePointScreenDto[];
}

export interface PulsePointLoginDto {
    FirstName?: string | null;
    LastName?: string | null;
    UserID?: number | null;
    RoleID?: number | null;
    IsValid?: number | null;
    Email?: string | null;
    RecordType?: number;
    TenantID?: number | null;
    TenantPath?: string | null;
    TenantName?: string | null;
    RoleName?: string | null;
    Module?: PulsePointModuleDto[] | null;
    [key: string]: unknown;
}

export interface PulsePointLoginResult {
    tokenResponse: PulsePointTokenResponse;
    user: PulsePointLoginDto;
}

export const fetchPulsePointToken = async (
    email: string,
    password: string
): Promise<PulsePointTokenResponse> => {
    const payload: PulsePointTokenRequest = {
        username: email.trim(),
        password,
        isEncrypted: false,
    };

    const response = await axiosInstance.post<PulsePointTokenResponse>(
        '/Token',
        payload
    );

    return response.data;
};

export const fetchPulsePointRoleInfo = async (
    email: string,
    password: string,
    accessToken?: string
): Promise<PulsePointLoginDto[]> => {
    const response = await axiosInstance.get<PulsePointLoginDto[] | string>(
        '/User/FetchRoleInfo',
        {
            params: {
                email: email.trim(),
                password,
            },
            headers: accessToken
                ? { Authorization: `Bearer ${accessToken.trim()}` }
                : undefined,
        }
    );

    return parseApiResponse<PulsePointLoginDto>(response.data);
};

export const checkTokenValidity = async (): Promise<boolean> => {
    const response = await axiosInstance.get<string>('/IsValidToken');
    return String(response.data ?? '').trim().toLowerCase() === 'valid token';
};

export interface PulsePointDropDownDto {
    Id: string;
    Value: string;
}

export interface DashboardCardDto {
    Status: string;
    NoOfTickets: string;
}

export interface DashboardCategoryWiseTicketDto {
    TicketCategoryID?: string | null;
    LookupValue?: string | null;
    ActionCreated?: string | null;
    ActionClosed?: string | null;
    ActionInProgress?: string | null;
    ActionCompleted?: string | null;
    ActionReAssigned?: string | null;
    ActionReOpened?: string | null;
    ActionDelayed?: string | null;
}

export interface DashboardNpsHistoryDto {
    SurveySparrowID?: string | null;
    SurveyName?: string | null;
    TimePeriod?: string | null;
    NPS?: number | null;
}

export interface DashboardSurveyWiseTicketDto {
    SurveyName?: string | null;
    SurveyShortName?: string | null;
    ActionGenerated?: string | null;
    ActionClosed?: string | null;
}

export interface DashboardTimeFrameDto {
    TimePeriod?: string | null;
    TotalInvoice?: string | null;
    SurveyCompleted?: string | null;
    SurveyPartial?: string | null;
    TotalSurveys?: string | null;
    TotalSurveysWithoutStarted?: string | null;
    ActionCreated?: string | null;
    ActionClosed?: string | null;
    ActionInProgress?: string | null;
    ActionDelayed?: string | null;
    NPS_Score?: string | null;
}

export interface DashboardSurveyWiseNpsRatingDto {
    SurveySparrowID?: string | null;
    SurveyName?: string | null;
    NPS_Score?: string | null;
    SurveyShortName?: string | null;
}

export interface DashboardMonthWiseResponseDto {
    MonthYear?: string | null;
    NoOfResponse?: string | null;
    SurveyName?: string | null;
    SurveySparrowID?: string | null;
}

export interface DashboardNpsRatingDto {
    Promoters?: string | null;
    Detractors?: string | null;
    Passives?: string | null;
    PromotersPercentage?: string | null;
    DetractorsPercentage?: string | null;
    PassivesPercentage?: string | null;
}

export interface PulsePointDashboardDto extends DashboardNpsRatingDto {
    ActionGenerated?: string | null;
    ActionClosed?: string | null;
    ActionInProgress?: string | null;
    ActionCompleted?: string | null;
    ActionReAssigned?: string | null;
    ActionReOpened?: string | null;
    ActionDelayed?: string | null;
    Cards?: DashboardCardDto[] | null;
    SurveyCompleted?: string | null;
    SurveyPartial?: string | null;
    SurveyStarted?: string | null;
    SurveyCompletionRate?: string | null;
    SurveyWiseTicket?: DashboardSurveyWiseTicketDto[] | null;
    TimeFrames?: DashboardTimeFrameDto[] | null;
    MonthWiseResponse?: DashboardMonthWiseResponseDto[] | null;
    NPSHistoryScore?: DashboardNpsHistoryDto[] | null;
    NSPRating?: DashboardNpsRatingDto[] | null;
    SurveyID?: string | null;
    TenantID?: number;
    PatientDepartment?: PulsePointDropDownDto[] | null;
    LoadTenant?: PulsePointDropDownDto[] | null;
    SurveyWiseNPSRating?: DashboardSurveyWiseNpsRatingDto[] | null;
    CategoryWiseTicket?: DashboardCategoryWiseTicketDto[] | null;
}

export interface FetchPulsePointDashboardParams {
    tenantId: number;
    startDate: string;
    endDate: string;
    surveyId?: string;
}

export interface SurveyResponseApiRecord {
    TotalRowCount?: number;
    PatientInviteID?: number | null;
    SurveyResponseDataID?: number | null;
    SurveySparrowID?: number | null;
    SurveyName?: string | null;
    PatientSurveyID?: number | null;
    NSPRating?: string | number | null;
    CompletedTime?: string | null;
    State?: string | null;
    StateID?: number | null;
    StartTime?: string | null;
    SubmittedTime?: string | null;
    SurveyStartedTime?: string | null;
    BillNo?: string | number | null;
    PatientName?: string | null;
    UHID?: string | number | null;
    Email?: string | null;
    PhoneNumber?: string | null;
    GlobalUHID?: string | number | null;
    IPNo?: string | number | null;
    PatientTicketID?: number | null;
    StatusID?: number | null;
    DepartmentName?: string | null;
    AgeGender?: string | null;
    InvoiceDate?: string | null;
    DoctorName?: string | null;
    InvoiceType?: string | null;
    VisitType?: string | null;
    TicketStatus?: string | null;
    Active?: boolean;
    Status?: string | null;
    IsReviewed?: boolean;
    Reviewed?: string | null;
    LocID?: string | null;
    QRLocation?: string | null;
    Caution?: string | null;
    SurveyShortName?: string | null;
    IsIgnoreTicket?: boolean;
    IgnoreTicket?: string | null;
    IsTicketCreation?: boolean;
    TicketCreation?: string | null;
    TenantID?: number | null;
    CSATAverage?: string | number | null;
    L1Reason?: string | null;
    L2Reason?: string | null;
    Verbatim?: string | null;
    [key: string]: unknown;
}

export interface FetchSurveyResponseListParams {
    tenantId: number;
    searchText?: string;
    surveyResponseID?: number;
    patientInviteID?: number;
    patientTicketID?: number;
    patientName?: string;
    uhid?: number;
    billNo?: string;
    surveyId?: string;
    startDate?: string;
    endDate?: string;
    statusId?: string;
    surveyStatus?: string;
    reviewStatus?: boolean;
    locId?: string;
    pageNo?: number;
    recordCount?: number;
}

export interface SurveyQuestionAnswerDto {
    question?: string | null;
    answer?: unknown;
    question_id?: string | null;
    skipped?: string | boolean | null;
    step?: string | null;
    detailed_answer?: unknown;
    rating_scale?: string | null;
    yes?: string | null;
    no?: string | null;
    [key: string]: unknown;
}

export interface FetchSurveyResponseDataResponse {
    data?: {
        state?: string | null;
        answers?: SurveyQuestionAnswerDto[] | null;
    } | null;
}

export interface PatientStatusMasterDto {
    PatientStatus?: PulsePointDropDownDto[] | null;
    Users?: PulsePointDropDownDto[] | null;
    PatientPriority?: PulsePointDropDownDto[] | null;
    PatientDepartment?: PulsePointDropDownDto[] | null;
    TicketCategory?: PulsePointDropDownDto[] | null;
    QRLocation?: PulsePointDropDownDto[] | null;
    LoadTenants?: PulsePointDropDownDto[] | null;
    [key: string]: unknown;
}

export interface SavePatientTicketPayload {
    PatientTicketID?: number;
    PatientInviteID?: number;
    SurveyResponseID?: number;
    PatientSurveyID?: number;
    SurveyID?: number;
    UHID?: number | null;
    BillNo?: string | null;
    TenantID?: number;
    TicketCategoryID: number;
    AssignedTo: number;
    EmailID?: string;
    PriorityID: number;
    DeadlineDate: string;
    TicketDesc: string;
    Comments?: string;
    StatusID?: number;
    RecordType: number;
    CreatedBy?: number;
    AssignedBy?: number;
    UpdatedBy?: number;
}

export interface TicketApiRecord {
    TotalRowCount?: number;
    PatientTicketID?: number | null;
    PatientInviteID?: number | null;
    PatientSurveyID?: number | null;
    BillNo?: string | null;
    UHID?: number | string | null;
    GlobalUHID?: number | string | null;
    PatientName?: string | null;
    Email?: string | null;
    EmailID?: string | null;
    PhoneNumber?: string | null;
    PhoneNo?: string | null;
    VisitNo?: number | string | null;
    TicketCreatedAt?: string | null;
    RaisedOn?: string | null;
    Deadline?: string | null;
    AssignedDeadline?: string | null;
    MaxDeadline?: string | null;
    AssignedTo?: number | null;
    AssignedName?: string | null;
    StatusID?: number | null;
    TicketStatus?: string | null;
    PriorityID?: number | null;
    Priority?: string | null;
    TicketCategoryID?: number | null;
    TicketCategory?: string | null;
    SurveySparrowID?: number | null;
    SurveyName?: string | null;
    TicketDesc?: string | null;
    Comments?: string | null;
    Active?: boolean;
    Status?: string | null;
    NPSRating?: string | number | null;
    IsDelayed?: number | boolean | null;
    IsIgnoreTicket?: boolean;
    IgnoreTicket?: string | null;
    TenantID?: number | null;
    IsAdminUser?: number | null;
    [key: string]: unknown;
}

export interface FetchTicketListParams {
    tenantId: number;
    searchText?: string;
    patientTicketID?: number;
    patientName?: string;
    uhid?: number;
    billNo?: string;
    surveyId?: number;
    assignedTo?: number;
    startDate?: string;
    endDate?: string;
    statusId?: string;
    pageNo?: number;
    recordCount?: number;
}

export interface FetchOthersTicketsParams {
    userId: number;
    searchText?: string;
    patientTicketID?: number;
    patientName?: string;
    uhid?: number;
    billNo?: string;
    surveyId?: number;
    assignedTo?: string;
    startDate?: string;
    endDate?: string;
    statusId?: string;
    pageNo?: number;
    recordCount?: number;
}

export interface TicketStatusHistoryApiRecord {
    TotalRowCount?: number;
    PatientTicketID?: number | null;
    PatientInviteID?: number | null;
    StatusUpdatedAt?: string | null;
    TicketCreatedAt?: string | null;
    UpdatedAt?: string | null;
    Deadline?: string | null;
    AssignedTo?: number | null;
    AssignedName?: string | null;
    UpdatedByID?: number | null;
    UpdatedBy?: string | null;
    StatusID?: number | null;
    PatientStatus?: string | null;
    Comments?: string | null;
    Active?: boolean;
    [key: string]: unknown;
}

export interface SurveyConfigApiRecord {
    TotalRowCount?: number;
    SurveyID?: number | null;
    SurveySparrowID?: number | string | null;
    TenantID?: number | null;
    TenantName?: string | null;
    SurveyName?: string | null;
    SurveyShortName?: string | null;
    SurveyURL?: string | null;
    IsResponse?: boolean | null;
    IsResponses?: string | null;
    IsTicketCreation?: boolean | null;
    IsCreateTicket?: string | null;
    Active?: boolean | null;
    NPSIndex?: number | null;
    Status?: string | null;
    [key: string]: unknown;
}

export interface FetchSurveyConfigListParams {
    tenantId: number;
    searchText?: string;
    surveyID?: number;
    sparrowID?: number;
    statusId?: boolean;
    pageNo?: number;
    recordCount?: number;
}

export interface UpdateSurveyConfigPayload {
    SurveyID?: number;
    SurveySparrowID: string;
    SurveyName: string;
    SurveyShortName: string;
    TenantID: number;
    SurveyURL: string;
    Active: boolean;
    IsResponse: boolean;
    IsTicketCreation: boolean;
    UpdatedBy?: number;
}

export interface PulsePointUserTicketCatDto {
    TicketCatID: number;
    TicketCat?: string;
    ActionType?: number;
    UserID?: number;
}

export interface PulsePointUserApiRecord {
    TotalRowCount?: number;
    UserID?: number;
    FIrstName?: string | null;
    FirstName?: string | null;
    LastName?: string | null;
    RoleID?: number | null;
    RoleName?: string | null;
    UserTicketCat?: PulsePointUserTicketCatDto[] | null;
    Email?: string | null;
    PhoneNo?: string | null;
    WhatsappNo?: string | null;
    Active?: boolean | null;
    TenantID?: number | null;
    TenantName?: string | null;
    Status?: string | null;
    [key: string]: unknown;
}

export interface FetchPulsePointUsersParams {
    searchText?: string;
    tenantId?: number;
    userID?: number;
    firstName?: string;
    lastName?: string;
    email?: string;
    roleId?: number;
    pageNo?: number;
    recordCount?: number;
}

export interface PulsePointRoleMasterDto {
    Roles?: PulsePointDropDownDto[] | null;
    TicketCategory?: PulsePointDropDownDto[] | null;
    UserTenant?: PulsePointDropDownDto[] | null;
    [key: string]: unknown;
}

export interface SavePulsePointUserPayload {
    UserID?: number;
    FIrstName?: string;
    LastName?: string;
    Password?: string;
    HashedPassword?: string;
    Email?: string;
    PhoneNo?: string;
    WhatsappNo?: string;
    RecordType: 1 | 2 | 3;
    RoleID?: number;
    TenantID?: number;
    Active?: boolean;
    CreatedBy?: number;
    UpdatedBy?: number;
    UserTicketCat?: PulsePointUserTicketCatDto[];
}

export interface SearchPatientMasterDto {
    Patientsearch?: PulsePointDropDownDto[] | null;
    SearchValue?: string | null;
    RecordType?: number;
}

export interface SearchPatientApiRecord {
    UHID_No?: number | string | null;
    PATIENT_NAME?: string | null;
    FH_Name?: string | null;
    CONTACT_NO?: string | null;
    CONTACT_NO2?: string | null;
    EMAIL_ID?: string | null;
    AGE?: string | number | null;
    LATEST_REGISTRATION?: string | null;
    BILL_NO?: string | null;
    BILL_DATE?: string | null;
}

export interface FetchSearchPatientParams {
    recordType: number;
    searchValue: string;
}

export interface InviteMasterDto {
    PatientDepartment?: PulsePointDropDownDto[] | null;
}

export interface AdminInviteApiRecord {
    TotalRowCount?: number | null;
    PatientInviteID?: number | null;
    PatientVisitID?: number | null;
    PatientName?: string | null;
    BillNo?: string | null;
    UHID?: number | string | null;
    RemainderSentAt?: string | null;
    InviteTypeID?: number | null;
    DepartmentID?: number | null;
    DepartmentName?: string | null;
    SurveyID?: number | null;
    SurveyName?: string | null;
    SurveySparrowID?: number | null;
    InviteCreatedAt?: string | null;
    InviteSentAt?: string | null;
    IsResponsed?: boolean | null;
    Active?: boolean | null;
    Status?: string | null;
}

export interface FetchInviteListParams {
    tenantId: number;
    searchText?: string;
    patientInviteID?: number;
    patientName?: string;
    uhid?: number;
    billNo?: string;
    surveyId?: number;
    startDate?: string;
    endDate?: string;
    pageNo?: number;
    recordCount?: number;
}

export interface PulsePointNotificationApiRecord {
    TotalRowCount?: number | null;
    NotificationID?: number | null;
    FromUserID?: number | null;
    ToUserID?: number | null;
    Title?: string | null;
    NotificationContent?: string | null;
    IsRead?: boolean | null;
    ReadAt?: string | null;
    NotificationAt?: string | null;
    PatientTicketID?: number | null;
    PatientSurveyID?: number | null;
}

export interface FetchPulsePointNotificationsParams {
    userId: number;
    searchText?: string;
    isRead?: boolean;
    pageNo?: number;
    recordCount?: number;
}

export interface UpdateNotificationReadParams {
    channelId?: number;
    referenceLogId: number;
    updatedBy: number;
}

export interface RedemptionMasterDto {
    PatientDepartment?: PulsePointDropDownDto[] | null;
}

export interface CanteenApiRecord {
    TotalRowCount?: number | null;
    PatientRedemptionID?: number | null;
    PatientQRcodeID?: number | null;
    UHID?: number | string | null;
    BillNo?: string | null;
    PatientName?: string | null;
    SurveyID?: number | null;
    SurveyName?: string | null;
    Redemption?: string | null;
    RedemptionStatus?: string | null;
    ReedemedAt?: string | null;
    RedeemedAt?: string | null;
    RedemptionBy?: string | null;
    CouponCode?: string | null;
    AmountRedeemed?: number | null;
    RedeemAmount?: number | null;
}

export interface FetchCanteenListParams {
    tenantId: number;
    searchText?: string;
    patientRedemptionID?: number;
    uhid?: number;
    surveyId?: number;
    patientName?: string;
    billNo?: string;
    startDate?: string;
    endDate?: string;
    pageNo?: number;
    recordCount?: number;
}

export interface SaveCanteenPayload {
    CouponCode: string;
    RedeemedBy: number;
    RecordType?: number;
    PatientQRcodeID?: number;
    PatientRedemptionID?: number;
    TenantID?: number;
}

export const fetchDashboardMaster = async (
    tenantId: number,
    signal?: AbortSignal
): Promise<PulsePointDashboardDto> => {
    const response = await axiosInstance.get<PulsePointDashboardDto>(
        '/Survey/DashboardMaster',
        {
            params: { tenantId },
            signal,
        }
    );

    return response.data;
};

export const fetchSurveyNames = async (
    tenantId: number,
    signal?: AbortSignal
): Promise<PulsePointDropDownDto[]> => {
    const response = await axiosInstance.get<
        PulsePointDropDownDto[] | { value?: PulsePointDropDownDto[] }
    >('/Survey/FetchSurveyNames', {
        params: { tenantId },
        signal,
    });

    const data = response.data;
    if (Array.isArray(data)) return data;
    if (data && Array.isArray(data.value)) return data.value;
    return [];
};

export const fetchPulsePointDashboard = async (
    params: FetchPulsePointDashboardParams,
    signal?: AbortSignal
): Promise<PulsePointDashboardDto> => {
    const response = await axiosInstance.get<PulsePointDashboardDto>(
        '/Survey/Dashboard',
        {
            params: {
                tenantId: params.tenantId,
                startDate: params.startDate,
                endDate: params.endDate,
                surveyId: params.surveyId ?? '',
            },
            signal,
        }
    );

    return response.data;
};

export const fetchSurveyResponseList = async (
    params: FetchSurveyResponseListParams,
    signal?: AbortSignal
): Promise<SurveyResponseApiRecord[]> => {
    const queryParams: Record<string, string | number | boolean> = {
        tenantId: params.tenantId,
    };

    if (params.searchText?.trim()) queryParams.searchText = params.searchText.trim();
    if (params.surveyResponseID !== undefined) queryParams.surveyResponseID = params.surveyResponseID;
    if (params.patientInviteID !== undefined) queryParams.patientInviteID = params.patientInviteID;
    if (params.patientTicketID !== undefined) queryParams.patientTicketID = params.patientTicketID;
    if (params.patientName?.trim()) queryParams.patientName = params.patientName.trim();
    if (params.uhid !== undefined && Number.isFinite(params.uhid)) queryParams.uhid = params.uhid;
    if (params.billNo?.trim()) queryParams.billNo = params.billNo.trim();
    if (params.surveyId?.trim()) queryParams.surveyId = params.surveyId.trim();
    if (params.startDate?.trim()) queryParams.startDate = params.startDate.trim();
    if (params.endDate?.trim()) queryParams.endDate = params.endDate.trim();
    if (params.statusId?.trim()) queryParams.statusId = params.statusId.trim();
    if (params.surveyStatus?.trim()) queryParams.surveyStatus = params.surveyStatus.trim();
    if (typeof params.reviewStatus === 'boolean') queryParams.reviewStatus = params.reviewStatus;
    if (params.locId?.trim()) queryParams.locId = params.locId.trim();
    if (params.pageNo !== undefined) queryParams.pageNo = params.pageNo;
    if (params.recordCount !== undefined) queryParams.recordCount = params.recordCount;

    const response = await axiosInstance.get<SurveyResponseApiRecord[] | string | null>(
        '/Survey/SurveyResponseList',
        {
            params: queryParams,
            signal,
        }
    );

    return parseApiResponse<SurveyResponseApiRecord>(response.data);
};

export const exportSurveyResponse = async (
    params: {
        surveyId: number;
        startDate: string;
        endDate: string;
    },
    signal?: AbortSignal
): Promise<Record<string, unknown>[]> => {
    const response = await axiosInstance.get<Record<string, unknown>[] | string | null>(
        '/Survey/ExportSurveyResponse',
        {
            params: {
                surveyId: params.surveyId,
                startDate: params.startDate,
                endDate: params.endDate,
            },
            signal,
        }
    );

    return parseApiResponse<Record<string, unknown>>(response.data);
};

export const fetchSurveyResponseData = async (
    patientSurveyId: number,
    signal?: AbortSignal
): Promise<SurveyQuestionAnswerDto[]> => {
    const response = await axiosInstance.get<FetchSurveyResponseDataResponse>(
        '/Survey/FetchSurveyResponseData',
        {
            params: { pInviteId: patientSurveyId },
            signal,
        }
    );

    const answers = response.data?.data?.answers;
    return Array.isArray(answers) ? answers : [];
};

export const updateSurveyResponseView = async (
    patientSurveyID: number,
    recordType: 1 | 2 | 3,
    updatedBy?: number | null
): Promise<number> => {
    const response = await axiosInstance.get<number | string>(
        '/Survey/UpdateSurveyResponeView',
        {
            params: {
                patientSurveyID,
                recordType,
                ...(updatedBy != null ? { updatedBy } : {}),
            },
        }
    );

    const parsed = Number(response.data);
    return Number.isFinite(parsed) ? parsed : 0;
};

export const fetchPatientStatusMaster = async (
    params: {
        tenantId: number;
        userflag?: number;
        ticketCatId?: number;
        recordType?: number;
        referenceId?: number;
    },
    signal?: AbortSignal
): Promise<PatientStatusMasterDto> => {
    const response = await axiosInstance.get<PatientStatusMasterDto>(
        '/Survey/PatientStatus',
        {
            params: {
                tenantId: params.tenantId,
                userflag: params.userflag ?? 1,
                ticketCatId: params.ticketCatId ?? 0,
                recordType: params.recordType ?? 1,
                referenceId: params.referenceId ?? 0,
            },
            signal,
        }
    );

    return response.data;
};

export const fetchUsersByTicketCategory = async (
    params: {
        tenantId: number;
        userflag?: number;
        ticketCatId?: number;
    },
    signal?: AbortSignal
): Promise<PulsePointDropDownDto[]> => {
    const response = await axiosInstance.get<PulsePointDropDownDto[]>(
        '/Survey/FetchUsers',
        {
            params: {
                userflag: params.userflag ?? 1,
                tenantId: params.tenantId,
                ticketCatId: params.ticketCatId ?? 0,
            },
            signal,
        }
    );

    return Array.isArray(response.data) ? response.data : [];
};

export const fetchUserEmailById = async (
    userId: number,
    signal?: AbortSignal
): Promise<string> => {
    const response = await axiosInstance.get<string>(
        '/Survey/LoadUserEmail',
        {
            params: { userId },
            signal,
        }
    );

    return String(response.data ?? '').trim();
};

export const savePatientTicket = async (
    payload: SavePatientTicketPayload
): Promise<number> => {
    const response = await axiosInstance.post<number | string>(
        '/Survey/SaveTicket',
        payload
    );

    const parsed = Number(response.data);
    return Number.isFinite(parsed) ? parsed : 0;
};

export const fetchTicketsList = async (
    params: FetchTicketListParams,
    signal?: AbortSignal
): Promise<TicketApiRecord[]> => {
    const queryParams: Record<string, string | number> = {
        tenantId: params.tenantId,
    };

    if (params.searchText?.trim()) queryParams.searchText = params.searchText.trim();
    if (params.patientTicketID !== undefined) queryParams.patientTicketID = params.patientTicketID;
    if (params.patientName?.trim()) queryParams.patientName = params.patientName.trim();
    if (params.uhid !== undefined && Number.isFinite(params.uhid)) queryParams.uhid = params.uhid;
    if (params.billNo?.trim()) queryParams.billNo = params.billNo.trim();
    if (params.surveyId !== undefined && Number.isFinite(params.surveyId)) queryParams.surveyId = params.surveyId;
    if (params.assignedTo !== undefined && Number.isFinite(params.assignedTo)) queryParams.assignedTo = params.assignedTo;
    if (params.startDate?.trim()) queryParams.startDate = params.startDate.trim();
    if (params.endDate?.trim()) queryParams.endDate = params.endDate.trim();
    if (params.statusId?.trim()) queryParams.statusId = params.statusId.trim();
    if (params.pageNo !== undefined) queryParams.pageNo = params.pageNo;
    if (params.recordCount !== undefined) queryParams.recordCount = params.recordCount;

    const response = await axiosInstance.get<TicketApiRecord[] | string | null>(
        '/Survey/Ticket',
        {
            params: queryParams,
            signal,
        }
    );

    return parseApiResponse<TicketApiRecord>(response.data);
};

export const fetchOthersTickets = async (
    params: FetchOthersTicketsParams,
    signal?: AbortSignal
): Promise<TicketApiRecord[]> => {
    const queryParams: Record<string, string | number> = {
        userId: params.userId,
    };

    if (params.searchText?.trim()) queryParams.searchText = params.searchText.trim();
    if (params.patientTicketID !== undefined) queryParams.patientTicketID = params.patientTicketID;
    if (params.patientName?.trim()) queryParams.patientName = params.patientName.trim();
    if (params.uhid !== undefined && Number.isFinite(params.uhid)) queryParams.uhid = params.uhid;
    if (params.billNo?.trim()) queryParams.billNo = params.billNo.trim();
    if (params.surveyId !== undefined && Number.isFinite(params.surveyId)) queryParams.surveyId = params.surveyId;
    if (params.assignedTo?.trim()) queryParams.assignedTo = params.assignedTo.trim();
    if (params.startDate?.trim()) queryParams.startDate = params.startDate.trim();
    if (params.endDate?.trim()) queryParams.endDate = params.endDate.trim();
    if (params.statusId?.trim()) queryParams.statusId = params.statusId.trim();
    if (params.pageNo !== undefined) queryParams.pageNo = params.pageNo;
    if (params.recordCount !== undefined) queryParams.recordCount = params.recordCount;

    const response = await axiosInstance.get<TicketApiRecord[] | string | null>(
        '/Survey/OthersTickets',
        {
            params: queryParams,
            signal,
        }
    );

    return parseApiResponse<TicketApiRecord>(response.data);
};

export const fetchEditTicket = async (
    params: {
        patientTicketID: number;
        userId: number;
        updatedBy: number;
        ticketType: 1 | 2;
    },
    signal?: AbortSignal
): Promise<TicketApiRecord | null> => {
    const response = await axiosInstance.get<TicketApiRecord | TicketApiRecord[] | string | null>(
        '/Survey/EditTicket',
        {
            params,
            signal,
        }
    );

    const data = response.data;
    if (!data) return null;
    if (Array.isArray(data)) return data[0] ?? null;
    if (typeof data === 'object') return data;
    const parsed = parseApiResponse<TicketApiRecord>(data);
    return parsed[0] ?? null;
};

export const fetchTicketStatusHistory = async (
    params: {
        patientTicketID: number;
        pageNo?: number;
        recordCount?: number;
    },
    signal?: AbortSignal
): Promise<TicketStatusHistoryApiRecord[]> => {
    const response = await axiosInstance.get<TicketStatusHistoryApiRecord[] | string | null>(
        '/Survey/StatusHistory',
        {
            params: {
                patientTicketID: params.patientTicketID,
                pageNo: params.pageNo ?? 1,
                recordCount: params.recordCount ?? 50,
            },
            signal,
        }
    );

    return parseApiResponse<TicketStatusHistoryApiRecord>(response.data);
};

export const fetchSurveyConfigList = async (
    params: FetchSurveyConfigListParams,
    signal?: AbortSignal
): Promise<SurveyConfigApiRecord[]> => {
    const queryParams: Record<string, string | number | boolean> = {
        tenantId: params.tenantId,
    };

    if (params.searchText?.trim()) queryParams.searchText = params.searchText.trim();
    if (params.surveyID !== undefined) queryParams.surveyID = params.surveyID;
    if (params.sparrowID !== undefined) queryParams.sparrowID = params.sparrowID;
    if (typeof params.statusId === 'boolean') queryParams.statusId = params.statusId;
    if (params.pageNo !== undefined) queryParams.pageNo = params.pageNo;
    if (params.recordCount !== undefined) queryParams.recordCount = params.recordCount;

    const response = await axiosInstance.get<SurveyConfigApiRecord[] | string | null>(
        '/Survey/Survey',
        {
            params: queryParams,
            signal,
        }
    );

    return parseApiResponse<SurveyConfigApiRecord>(response.data);
};

export const updateSurveyConfig = async (
    items: UpdateSurveyConfigPayload[]
): Promise<number> => {
    const response = await axiosInstance.post<number | string>(
        '/Survey/UpdateSurvey',
        items
    );

    const parsed = Number(response.data);
    return Number.isFinite(parsed) ? parsed : 0;
};

export const encryptPulsePointPassword = async (
    password: string
): Promise<string> => {
    if (!password) return '';
    if (typeof window === 'undefined' || !window.crypto?.subtle) {
        return password;
    }

    const encoder = new TextEncoder();
    const key = await window.crypto.subtle.importKey(
        'raw',
        encoder.encode('Survey'),
        { name: 'HMAC', hash: 'SHA-512' },
        false,
        ['sign']
    );
    const signature = await window.crypto.subtle.sign(
        'HMAC',
        key,
        encoder.encode(password)
    );
    return Array.from(new Uint8Array(signature))
        .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
        .join('');
};

export const fetchPulsePointUsers = async (
    params?: FetchPulsePointUsersParams,
    signal?: AbortSignal
): Promise<PulsePointUserApiRecord[]> => {
    const queryParams: Record<string, string | number> = {};

    if (params?.searchText?.trim()) queryParams.searchText = params.searchText.trim();
    if (params?.tenantId !== undefined) queryParams.tenantId = params.tenantId;
    if (params?.userID !== undefined) queryParams.userID = params.userID;
    if (params?.firstName?.trim()) queryParams.firstName = params.firstName.trim();
    if (params?.lastName?.trim()) queryParams.lastName = params.lastName.trim();
    if (params?.email?.trim()) queryParams.email = params.email.trim();
    if (params?.roleId !== undefined && params.roleId > 0) queryParams.roleId = params.roleId;
    if (params?.pageNo !== undefined) queryParams.pageNo = params.pageNo;
    if (params?.recordCount !== undefined) queryParams.recordCount = params.recordCount;

    const response = await axiosInstance.get<PulsePointUserApiRecord[] | string | null>(
        '/User/FetchUser',
        {
            params: queryParams,
            signal,
        }
    );

    return parseApiResponse<PulsePointUserApiRecord>(response.data);
};

export const fetchUserRoleMaster = async (
    params: {
        tenantId: number;
        recordType?: number;
        referenceId?: number;
    },
    signal?: AbortSignal
): Promise<PulsePointRoleMasterDto> => {
    const response = await axiosInstance.get<PulsePointRoleMasterDto>(
        '/User/FetchRole',
        {
            params: {
                tenantId: params.tenantId,
                recordType: params.recordType ?? 1,
                referenceId: params.referenceId ?? 0,
            },
            signal,
        }
    );

    return response.data;
};

export const savePulsePointUser = async (
    payload: SavePulsePointUserPayload
): Promise<number> => {
    const response = await axiosInstance.post<number | string>(
        '/User/SaveUser',
        payload
    );

    const parsed = Number(response.data);
    return Number.isFinite(parsed) ? parsed : 0;
};

export const fetchSearchPatientMaster = async (
    signal?: AbortSignal
): Promise<SearchPatientMasterDto> => {
    const response = await axiosInstance.get<SearchPatientMasterDto>(
        '/Survey/PatientSearch',
        { signal }
    );
    return response.data ?? {};
};

export const fetchSearchPatient = async (
    params: FetchSearchPatientParams,
    signal?: AbortSignal
): Promise<SearchPatientApiRecord[]> => {
    const response = await axiosInstance.get<SearchPatientApiRecord[] | string | null>(
        '/Survey/SearchPatient',
        {
            params: {
                recordType: params.recordType,
                searchValue: params.searchValue.trim(),
            },
            signal,
        }
    );

    return parseApiResponse<SearchPatientApiRecord>(response.data);
};

export const fetchInviteMaster = async (
    tenantId: number,
    signal?: AbortSignal
): Promise<InviteMasterDto> => {
    const response = await axiosInstance.get<InviteMasterDto>(
        '/Survey/InviteMaster',
        {
            params: { tenantId },
            signal,
        }
    );
    return response.data ?? {};
};

export const fetchInviteList = async (
    params: FetchInviteListParams,
    signal?: AbortSignal
): Promise<AdminInviteApiRecord[]> => {
    const queryParams: Record<string, string | number> = {
        tenantId: params.tenantId,
    };

    if (params.searchText?.trim()) queryParams.searchText = params.searchText.trim();
    if (params.patientInviteID !== undefined && params.patientInviteID > 0) {
        queryParams.patientInviteID = params.patientInviteID;
    }
    if (params.patientName?.trim()) queryParams.patientName = params.patientName.trim();
    if (params.uhid !== undefined && params.uhid > 0) queryParams.uhid = params.uhid;
    if (params.billNo?.trim()) queryParams.billNo = params.billNo.trim();
    if (params.surveyId !== undefined && params.surveyId > 0) queryParams.surveyId = params.surveyId;
    if (params.startDate?.trim()) queryParams.startDate = params.startDate.trim();
    if (params.endDate?.trim()) queryParams.endDate = params.endDate.trim();
    if (params.pageNo !== undefined) queryParams.pageNo = params.pageNo;
    if (params.recordCount !== undefined) queryParams.recordCount = params.recordCount;

    const response = await axiosInstance.get<AdminInviteApiRecord[] | string | null>(
        '/Survey/AdminInvite',
        {
            params: queryParams,
            signal,
        }
    );

    return parseApiResponse<AdminInviteApiRecord>(response.data);
};

export const fetchPulsePointNotifications = async (
    params: FetchPulsePointNotificationsParams,
    signal?: AbortSignal
): Promise<PulsePointNotificationApiRecord[]> => {
    const queryParams: Record<string, string | number | boolean> = {
        userId: params.userId,
    };

    if (params.searchText?.trim()) queryParams.searchText = params.searchText.trim();
    if (typeof params.isRead === 'boolean') queryParams.isRead = params.isRead;
    if (params.pageNo !== undefined) queryParams.pageNo = params.pageNo;
    if (params.recordCount !== undefined) queryParams.recordCount = params.recordCount;

    const response = await axiosInstance.get<PulsePointNotificationApiRecord[] | string | null>(
        '/Survey/FetchNotification',
        {
            params: queryParams,
            signal,
        }
    );

    return parseApiResponse<PulsePointNotificationApiRecord>(response.data);
};

export const updatePulsePointNotificationRead = async (
    params: UpdateNotificationReadParams
): Promise<number> => {
    const response = await axiosInstance.get<number | string>(
        '/Survey/UpdateNotificationRead',
        {
            params: {
                channelId: params.channelId ?? 2,
                referenceLogId: params.referenceLogId,
                updatedBy: params.updatedBy,
            },
        }
    );

    const parsed = Number(response.data);
    return Number.isFinite(parsed) ? parsed : 0;
};

export const fetchRedemptionMaster = async (
    tenantId: number,
    signal?: AbortSignal
): Promise<RedemptionMasterDto> => {
    const response = await axiosInstance.get<RedemptionMasterDto>(
        '/Survey/RedemptionMaster',
        {
            params: { tenantId },
            signal,
        }
    );
    return response.data ?? {};
};

export const fetchCanteenList = async (
    params: FetchCanteenListParams,
    signal?: AbortSignal
): Promise<CanteenApiRecord[]> => {
    const queryParams: Record<string, string | number> = {
        tenantId: params.tenantId,
    };

    if (params.searchText?.trim()) queryParams.searchText = params.searchText.trim();
    if (params.patientRedemptionID !== undefined && params.patientRedemptionID > 0) {
        queryParams.patientRedemptionID = params.patientRedemptionID;
    }
    if (params.uhid !== undefined && params.uhid > 0) queryParams.uhid = params.uhid;
    if (params.surveyId !== undefined && params.surveyId > 0) queryParams.surveyId = params.surveyId;
    if (params.patientName?.trim()) queryParams.patientName = params.patientName.trim();
    if (params.billNo?.trim()) queryParams.billNo = params.billNo.trim();
    if (params.startDate?.trim()) queryParams.startDate = params.startDate.trim();
    if (params.endDate?.trim()) queryParams.endDate = params.endDate.trim();
    if (params.pageNo !== undefined) queryParams.pageNo = params.pageNo;
    if (params.recordCount !== undefined) queryParams.recordCount = params.recordCount;

    const response = await axiosInstance.get<CanteenApiRecord[] | string | null>(
        '/Survey/Canteen',
        {
            params: queryParams,
            signal,
        }
    );

    return parseApiResponse<CanteenApiRecord>(response.data);
};

export const savePatientCanteen = async (
    payload: SaveCanteenPayload
): Promise<string> => {
    const response = await axiosInstance.post<string>(
        '/Survey/SaveCanteen',
        payload
    );

    const raw = typeof response.data === 'string' ? response.data.trim() : String(response.data ?? '').trim();
    if (raw.startsWith('"') && raw.endsWith('"')) {
        return raw.slice(1, -1).trim();
    }
    return raw;
};

export const loginPulsePoint = async (
    email: string,
    password: string
): Promise<PulsePointLoginResult> => {
    const tokenResponse = await fetchPulsePointToken(email, password);
    const accessToken =
        typeof tokenResponse?.access_token === 'string'
            ? tokenResponse.access_token.trim()
            : '';

    if (!accessToken) {
        const message =
            typeof tokenResponse?.error_description === 'string' &&
            tokenResponse.error_description.trim()
                ? tokenResponse.error_description.trim()
                : 'Invalid email or password.';
        throw new Error(message);
    }

    const roleRecords = await fetchPulsePointRoleInfo(
        email,
        password,
        accessToken
    );
    const user = roleRecords[0];

    if (
        !user ||
        user.UserID == null ||
        user.RoleID == null ||
        user.IsValid === 0
    ) {
        throw new Error('Unable to retrieve valid user role information.');
    }

    return {
        tokenResponse,
        user,
    };
};

export const login = async (
    email: string,
    password: string
): Promise<LoginResponse> => {
    const response = await axiosInstance.post<LoginResponse>(
        '/api/login',
        {
            email: email.trim(),
            password,
        }
    );

    return response.data;
};

export const loginUser = async (
    data: LoginRequest
): Promise<LoginResponse> => login(data.email, data.password);

export function validateOtp(
    type: RequestActionOtpType,
    email: string,
    otp: string
): Promise<ValidateOtpResponse>;
export function validateOtp(
    data: ValidateOtpRequest
): Promise<ValidateOtpResponse>;
export async function validateOtp(
    typeOrData: RequestActionOtpType | ValidateOtpRequest,
    emailArg?: string,
    otpArg?: string
): Promise<ValidateOtpResponse> {
    const type =
        typeof typeOrData === 'object' ? typeOrData.type : typeOrData;
    const email = (
        typeof typeOrData === 'object' ? typeOrData.email : (emailArg ?? '')
    ).trim();
    const otp = (
        typeof typeOrData === 'object' ? typeOrData.otp : (otpArg ?? '')
    ).trim();

    const response = await axiosInstance.post<ValidateOtpResponse>(
        '/api/validateotp',
        null,
        {
            params: {
                type,
                email,
                otp,
            },
        }
    );

    return response.data;
}

export const generateOtp = async (
    email: string
): Promise<GenerateOtpResponse> => {
    const response = await axiosInstance.post<GenerateOtpResponse>(
        '/api/generateotp',
        null,
        {
            params: {
                email: email.trim(),
            },
        }
    );

    return response.data;
};

export interface UpdateUserPasswordRequest {
    userEmail: string;
    password: string;
}

export type UpdateUserPasswordResponse =
    | number
    | boolean
    | string
    | ApiResponse<unknown>;

export function updateUserPassword(
    email: string,
    pwdHash: string
): Promise<UpdateUserPasswordResponse>;
export function updateUserPassword(
    data: UpdateUserPasswordRequest
): Promise<UpdateUserPasswordResponse>;
export async function updateUserPassword(
    emailOrData: string | UpdateUserPasswordRequest,
    pwdHashArg?: string
): Promise<UpdateUserPasswordResponse> {
    const userEmail = (
        typeof emailOrData === 'string' ? emailOrData : emailOrData.userEmail
    ).trim();
    const pwdHash =
        typeof emailOrData === 'string'
            ? (pwdHashArg ?? '')
            : emailOrData.password;

    // EasyApproveAPI AuthController.UpdateUserPassword encrypts PwdHash server-side via Utility.EncryptPassword.
    const response = await axiosInstance.put<UpdateUserPasswordResponse>(
        '/api/updateuserpassword',
        null,
        {
            params: {
                UserEmail: userEmail,
                PwdHash: pwdHash,
            },
        }
    );

    return response.data;
}

export interface RoleParams extends PaginationParams {
    roleID?: number;
    RoleID?: number;
}

export interface RoleRequest {
    roleID?: number;
    roleName?: string;
    description?: string;
    isActive?: boolean;
    createdBy?: number;
    updatedBy?: number;
    [key: string]: unknown;
}

export const fetchRoles = async (
    params?: RoleParams
) => {
    try {
        const response = await axiosInstance.get(
            '/api/roles',
            { params }
        );

        return response.data;
    } catch (error) {
        console.error('Fetch Roles Error:', error);
        throw error;
    }
};

export const saveRole = async (
    data: RoleRequest
) => {
    try {
        const response = await axiosInstance.post(
            '/api/role',
            data
        );

        return response.data;
    } catch (error) {
        console.error('Save Role Error:', error);
        throw error;
    }
};

export const updateRole = async (
    id: number,
    data: RoleRequest
) => {
    try {
        const response = await axiosInstance.put(
            `/api/role/${id}`,
            data
        );

        return response.data;
    } catch (error) {
        console.error('Update Role Error:', error);
        throw error;
    }
};

export const deleteRole = async (
    id: number
) => {
    try {
        const response = await axiosInstance.delete(
            `/api/role/${id}`
        );

        return response.data;
    } catch (error) {
        console.error('Delete Role Error:', error);
        throw error;
    }
};

export interface ApiUser {
    TotalCount?: number;
    UserID: number;
    UserName: string;
    FirstName?: string | null;
    LastName?: string | null;
    Email: string;
    Designation?: string | null;
    TenantName?: string | null;
    PhoneNo?: string | null;
    EmployeeCode?: string | null;
    RoleID?: number;
    RoleName?: string;
    IsUserActive?: string | boolean | number;
    [key: string]: unknown;
}

export interface UserParams extends PaginationParams {
    userID?: number;
    UserID?: number;
    roleID?: number;
    RoleID?: number;
    userActive?: boolean | null | string;
    isUserActive?: boolean | null | string;
    tenantID?: number;
    TenantID?: number;
    searchText?: string;
    pageNo?: number;
    recordCount?: number;
    email?: string;
}

export interface SaveUserModel {
    userID?: number;
    tenantID: number;
    firstName: string;
    lastName: string;
    phoneNo: string;
    alternativePhoneNo?: string;
    email: string;
    alternativeEmail?: string;
    pwdHash: string;
    designation: string;
    isUserActive: boolean;
    roleID: number;
    createdBy: number;
    updatedBy: number;
}

export type SaveUserResponse =
    | number
    | boolean
    | string
    | ApiResponse<unknown>;

export interface UserRequest {
    userID?: number;
    tenantID?: number;
    firstName?: string;
    lastName?: string;
    email?: string;
    phoneNo?: string;
    password?: string;
    roleID?: number;
    department?: string;
    isUserActive?: boolean;
    createdBy?: number;
    updatedBy?: number;
    [key: string]: unknown;
}

export const fetchUsers = async (
    params?: UserParams
) => {
    try {
        const queryParams: Record<string, unknown> = {};

        if (params) {
            if (params.userID !== undefined && params.userID !== null) queryParams.userID = params.userID;
            if (params.roleID !== undefined && params.roleID !== null) queryParams.roleID = params.roleID;
            if (params.userActive !== undefined) queryParams.userActive = params.userActive;
            else if (params.isUserActive !== undefined) queryParams.userActive = params.isUserActive;
            if (params.tenantID !== undefined && params.tenantID !== null) queryParams.tenantID = params.tenantID;
            if (params.searchText && params.searchText.trim() !== '') queryParams.searchText = params.searchText.trim();
            if (params.pageNo !== undefined && params.pageNo !== null) queryParams.pageNo = params.pageNo;
            if (params.recordCount !== undefined && params.recordCount !== null) queryParams.recordCount = params.recordCount;
        }

        const response = await axiosInstance.get(
            '/api/users',
            { params: queryParams }
        );

        return response.data;
    } catch (error) {
        console.error('Fetch Users Error:', error);
        throw error;
    }
};

export const fetchUsersCC = async (
    params?: PaginationParams & {
        userID?: number;
        userName?: string;
        tenantID?: number;
        email?: string;
    }
) => {
    try {
        const response = await axiosInstance.get(
            '/api/users/cc',
            { params }
        );

        return response.data;
    } catch (error) {
        console.error('Fetch Users CC Error:', error);
        throw error;
    }
};

export const saveUser = async (
    data: SaveUserModel | UserRequest
): Promise<SaveUserResponse> => {
    // EasyApproveAPI UserController.SaveUser encrypts model.PwdHash server-side via Utility.EncryptPassword.
    const response = await axiosInstance.post<SaveUserResponse>(
        '/api/saveusers',
        data
    );

    return response.data;
};

export const updateUser = async (
    userid: number,
    data: SaveUserModel | UserRequest
) => {
    try {
        const response = await axiosInstance.put(
            `/api/updateusers/${userid}`,
            data
        );

        return response.data;
    } catch (error) {
        console.error('Update User Error:', error);
        throw error;
    }
};

export const saveUsers = saveUser;
export const updateUsers = updateUser;

export const deleteUser = async (
    id: number
) => {
    try {
        const response = await axiosInstance.delete(
            `/api/users/${id}`
        );

        return response.data;
    } catch (error) {
        console.error('Delete User Error:', error);
        throw error;
    }
};

export interface UserAuthorizationParams extends PaginationParams {
    userID?: number;
}

export const fetchUserAuthorization = async (
    params?: UserAuthorizationParams
) => {
    try {
        const response = await axiosInstance.get(
            '/api/userauthorization',
            { params }
        );

        return response.data;
    } catch (error) {
        console.error('Fetch User Authorization Error:', error);
        throw error;
    }
};

export const fetchUserAuthorizationById = async (
    userID: number
) => {
    try {
        const response = await axiosInstance.get(
            `/api/userauthorization/${userID}`
        );

        return response.data;
    } catch (error) {
        console.error(
            'Fetch User Authorization By ID Error:',
            error
        );
        throw error;
    }
};

export interface DropdownItem {
    ID: number;
    Name: string;
    [key: string]: unknown;
}

export function parseApiResponse<T = unknown>(data: unknown): T[] {
    if (!data) return [];
    if (typeof data === 'string') {
        const trimmed = data.trim();
        if (trimmed === '' || trimmed === '-1' || trimmed === 'null') return [];
        try {
            const parsed = JSON.parse(trimmed);
            return parseApiResponse<T>(parsed);
        } catch {
            return [];
        }
    }
    if (Array.isArray(data)) return data as T[];
    if (typeof data === 'object' && data !== null) {
        const obj = data as Record<string, unknown>;
        if (Array.isArray(obj.data)) return obj.data as T[];
        if (Array.isArray(obj.result)) return obj.result as T[];
        if (Array.isArray(obj.Result)) return obj.Result as T[];
        if (Array.isArray(obj.items)) return obj.items as T[];
        if (
            'UserID' in obj ||
            'userID' in obj ||
            'TenantID' in obj ||
            'tenantID' in obj ||
            'RoleID' in obj ||
            'roleID' in obj ||
            'ID' in obj ||
            'id' in obj
        ) {
            return [obj as T];
        }
    }
    return [];
}

export interface RequestListItem {
    TotalCount?: number;
    RequestID?: number | string;
    RequestNo?: string | null;
    VersionNo?: string | number | null;
    RequestParticipantRoleID?: number | string | null;
    RequestParticipantRole?: string | null;
    Title?: string;
    RequestCategoryID?: number;
    RequestCategory?: string;
    Requester?: string;
    RequesterName?: string;
    RequesterEmail?: string;
    RequesterOrg?: string;
    Department?: string;
    RequestStatus?: string;
    StatusID?: number;
    SubmissionDate?: string;
    DeadlineDate?: string;
    DeadlineStatus?: string | null;
    ExpectedAmount?: number | string | null;
    AllocatedAmount?: number | string | null;
    AssignedTo?: string;
    AssignedToEmail?: string;
    PrimaryApproverName?: string;
    SecondaryApproverName?: string;
    PrimaryApproverID?: number;
    SecondaryApproverID?: number;
}

export const extractApiTotalCount = (
    records: unknown[],
    fallbackCount?: number
): number => {
    if (!Array.isArray(records) || records.length === 0) {
        return typeof fallbackCount === 'number' && Number.isFinite(fallbackCount) && fallbackCount >= 0
            ? fallbackCount
            : 0;
    }

    for (const record of records) {
        if (!record || typeof record !== 'object') continue;
        const item = record as Record<string, unknown>;
        const rawTotal =
            item.TotalCount ??
            item.TotalRowCount ??
            item.totalCount ??
            item.totalRowCount;
        if (rawTotal !== undefined && rawTotal !== null && String(rawTotal).trim() !== '') {
            const parsed = Number(rawTotal);
            if (Number.isFinite(parsed) && parsed >= 0) {
                return Math.floor(parsed);
            }
        }
    }

    return typeof fallbackCount === 'number' && Number.isFinite(fallbackCount) && fallbackCount >= 0
        ? fallbackCount
        : records.length;
};

/**
 * Returns server-paginated rows directly when the backend honors recordCount,
 * and falls back to client slicing only if an endpoint returns more rows than pageSize.
 */
export const normalizeServerPageRows = <T,>(
    rows: T[],
    currentPage: number,
    pageSize: number
): T[] => {
    if (!Array.isArray(rows) || rows.length === 0) return [];
    const safePageSize = Number.isFinite(pageSize) && pageSize > 0 ? pageSize : rows.length;
    if (rows.length <= safePageSize) return rows;

    const safePage = Number.isFinite(currentPage) && currentPage >= 1 ? Math.floor(currentPage) : 1;
    const start = (safePage - 1) * safePageSize;
    return rows.slice(start, start + safePageSize);
};

export const parseParticipantRoleId = (value: unknown): number | undefined => {
    if (value === undefined || value === null || String(value).trim() === '') {
        return undefined;
    }
    const parsed = Number(value);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
};

export const getModificationCountFromVersionNo = (
    versionNo: string | number | null | undefined
): number | undefined => {
    const match = String(versionNo ?? '').trim().match(/^(?:version[\s-]*)?(\d+)$/i);
    if (!match) return undefined;

    const version = Number(match[1]);
    return Number.isSafeInteger(version) && version > 0 ? version - 1 : undefined;
};

export function mapRequestListItem(item: RequestListItem): Nomination {
    const requestId = item.RequestID === undefined ? '' : String(item.RequestID);
    const requesterName = item.Requester || item.RequesterName || '';
    const requesterOrg = item.RequesterOrg || item.Department || '';
    const participantRoleId = parseParticipantRoleId(item.RequestParticipantRoleID);
    const participantRole =
        typeof item.RequestParticipantRole === 'string' && item.RequestParticipantRole.trim() !== ''
            ? item.RequestParticipantRole.trim()
            : undefined;
    const rawTotalCount = Number(item.TotalCount);
    const modificationCount = getModificationCountFromVersionNo(item.VersionNo);
    const totalCount =
        Number.isFinite(rawTotalCount) && rawTotalCount >= 0
            ? Math.floor(rawTotalCount)
            : undefined;

    return {
        id: requestId,
        RequestID: typeof item.RequestID === 'number' ? item.RequestID : Number(requestId) || undefined,
        number: item.RequestNo?.trim() || '',
        RequestParticipantRoleID: participantRoleId,
        RequestParticipantRole: participantRole,
        versionNo: item.VersionNo ? String(item.VersionNo) : undefined,
        version: modificationCount === undefined ? undefined : modificationCount + 1,
        modificationCount,
        TotalCount: totalCount,
        title: item.Title || '',
        type: item.RequestCategory || '',
        category: item.RequestCategory || '',
        status: (item.RequestStatus || '') as Nomination['status'],
        StatusID: item.StatusID,
        RequestCategoryID: item.RequestCategoryID,
        createdAt: item.SubmissionDate || '',
        submittedDate: item.SubmissionDate || '',
        deadline: item.DeadlineDate || '',
        DeadlineStatus: item.DeadlineStatus || '',
        expectedAmount: item.ExpectedAmount ?? '',
        allocatedAmount: item.AllocatedAmount ?? '',
        approverName: item.AssignedTo || '',
        primaryApproverName: item.PrimaryApproverName || '',
        secondaryApproverName: item.SecondaryApproverName || '',
        assignedEmployee: item.AssignedTo || '',
        approverEmail: item.AssignedToEmail || '',
        managerEmail: item.AssignedToEmail || '',
        requesterName,
        requesterEmail: item.RequesterEmail || '',
        nominee: requesterName,
        department: requesterOrg,
        entity: requesterOrg,
    };
}

export interface DropdownParams {
    dropDownID?: number;
    DropDownID?: number;
    dropdownID?: number;
}

export const fetchDropdown = async (
    dropdownID: number | DropdownParams
) => {
    try {
        const id =
            typeof dropdownID === 'number'
                ? dropdownID
                : (dropdownID?.dropdownID ?? dropdownID?.dropDownID ?? dropdownID?.DropDownID);

        const response = await axiosInstance.get(
            `/api/dropdown/${id}`
        );

        return response.data;
    } catch (error) {
        console.error('Fetch Dropdown Error:', error);
        throw error;
    }
};

interface UserRequestListEndpointOptions {
    endpointPrefix: string;
    errorLabel: string;
}

const fetchUserRequestListEndpoint = async <TParams extends RequestFilterParams>(
    { endpointPrefix, errorLabel }: UserRequestListEndpointOptions,
    userIDOrParams?: number | TParams,
    optionalParams?: TParams,
    signal?: AbortSignal
) => {
    try {
        let userID: number | undefined;
        let params: TParams | undefined;

        if (typeof userIDOrParams === 'number') {
            userID = userIDOrParams;
            params = optionalParams;
        } else if (userIDOrParams && typeof userIDOrParams === 'object') {
            params = userIDOrParams;
            userID = params.userID !== undefined ? Number(params.userID) : undefined;
        } else {
            params = optionalParams;
        }

        if (userID === undefined) {
            const storeUserID = useAuthStore.getState().userId;
            userID = storeUserID !== null && storeUserID !== undefined ? Number(storeUserID) : undefined;
        }

        if (!userID || !Number.isInteger(Number(userID)) || Number(userID) <= 0) {
            throw new Error(`Valid UserID is required to call ${endpointPrefix}/{userID}.`);
        }

        const restParams = { ...params };
        delete restParams.userID;
        const queryParams = {
            ...restParams,
            ...(restParams.categoryID !== undefined && restParams.catID === undefined
                ? { catID: restParams.categoryID }
                : {}),
        };

        const response = await axiosInstance.get(
            `${endpointPrefix}/${userID}`,
            { params: queryParams, signal }
        );

        return response.data;
    } catch (error) {
        if (isCancel(error)) {
            throw error;
        }
        console.error(`${errorLabel}:`, error);
        throw error;
    }
};

export interface ApprovalUsersParams extends PaginationParams {
    userID?: number;
    tenantID?: number;
    requestID?: number;
    statusID?: number;
    catID?: number;
    categoryID?: number;
    fromDate?: string;
    toDate?: string;
    searchText?: string;
}

export const fetchApprovalUsers = async (
    userIDOrParams?: number | ApprovalUsersParams,
    optionalParams?: ApprovalUsersParams,
    signal?: AbortSignal
) =>
    fetchUserRequestListEndpoint(
        {
            endpointPrefix: '/api/approvalusers',
            errorLabel: 'Fetch Approval Users Error',
        },
        userIDOrParams,
        optionalParams,
        signal
    );

export interface RequestFilterParams extends PaginationParams {
    userID?: number;
    requestID?: number;
    statusID?: number;
    catID?: number;
    categoryID?: number;
    fromDate?: string;
    toDate?: string;
    searchText?: string;
}

export type InfoUsersParams = RequestFilterParams;

export const fetchInfoUsers = async (
    userIDOrParams?: number | InfoUsersParams,
    optionalParams?: InfoUsersParams,
    signal?: AbortSignal
) =>
    fetchUserRequestListEndpoint(
        {
            endpointPrefix: '/api/infousers',
            errorLabel: 'Fetch Info Users Error',
        },
        userIDOrParams,
        optionalParams,
        signal
    );

export const fetchMyRequests = async (
    userIDOrParams?: number | RequestFilterParams,
    optionalParams?: RequestFilterParams,
    signal?: AbortSignal
) =>
    fetchUserRequestListEndpoint(
        {
            endpointPrefix: '/api/myrequests',
            errorLabel: 'Fetch My Requests Error',
        },
        userIDOrParams,
        optionalParams,
        signal
    );

export interface RequestModel {
    RequestID?: number;
    RequestedBy: number;
    AssignedTo: number;
    PrimaryApproverID?: number | null;
    SecondaryApproverID?: number | null;
    RequestCategoryID: number;
    Group?: string;
    Status?: number;
    StatusID?: number;
    Title?: string;
    RequestDetails?: string;
    Description?: string;
    RequestReason?: string;
    ExpectedAmount?: number;
    BudgetedID?: number;
    AllocatedAmount?: number;
    budgetSegment?: string;
    ExtraExpenseReason?: string;
    DeadlineDate?: string;
    CreatedBy?: number;
    UpdatedBy?: number;
    [key: string]: unknown;
}

export interface RequestCCModel {
    RequestCCID?: number;
    RequestID?: number;
    CCUserID?: number | null;
    Email: string;
    CreatedBy?: number;
    UpdatedBy?: number;
    [key: string]: unknown;
}

export interface AttachmentModel {
    AttachmentID?: number;
    RequestID?: number;
    AttachmentTypeID?: number;
    UploadTypeID?: number;
    OriginalAttachmentName?: string;
    AttachmentFileType?: string;
    AttachmentSize?: string;
    AttachmentNameGUID?: string;
    AttachmentPath?: string;
    CreatedBy?: number;
    UpdatedBy?: number;
    [key: string]: unknown;
}

export interface SaveRequestModel {
    Request: RequestModel;
    RequestCC: RequestCCModel[];
    Attachments: AttachmentModel[];
    RecordType?: number;
    [key: string]: unknown;
}


export const fetchRequests = async (
    userIDOrParams?: number | (RequestFilterParams & { requestID?: number }),
    requestIDOrParams?: number | RequestFilterParams,
    optionalParams?: RequestFilterParams
) => {
    try {
        let userID: number | undefined;
        let requestID: number | undefined;
        let params: RequestFilterParams | undefined;

        if (typeof userIDOrParams === 'number' && typeof requestIDOrParams === 'number') {
            userID = userIDOrParams;
            requestID = requestIDOrParams;
            params = optionalParams;
        } else if (typeof userIDOrParams === 'number') {
            userID = userIDOrParams;
            if (typeof requestIDOrParams === 'object') {
                params = requestIDOrParams;
                requestID = params?.requestID !== undefined ? Number(params.requestID) : undefined;
            }
        } else if (userIDOrParams && typeof userIDOrParams === 'object') {
            params = userIDOrParams;
            userID = params.userID !== undefined ? Number(params.userID) : undefined;
            requestID = params.requestID !== undefined ? Number(params.requestID) : undefined;
        }

        if (userID === undefined) {
            const storeUserID = useAuthStore.getState().userId;
            userID = storeUserID !== null && storeUserID !== undefined ? Number(storeUserID) : undefined;
        }

        if (!userID || !Number.isInteger(Number(userID)) || Number(userID) <= 0) {
            throw new Error('Valid UserID is required to call /api/requests/{userID}/{requestID}.');
        }

        if (!requestID || !Number.isInteger(Number(requestID)) || Number(requestID) <= 0) {
            throw new Error('Valid RequestID is required to call /api/requests/{userID}/{requestID}.');
        }

        const restParams = {
            ...((params || {}) as RequestFilterParams & { requestID?: number }),
        };
        delete restParams.userID;
        delete restParams.requestID;

        const response = await axiosInstance.get(
            `/api/requests/${userID}/${requestID}`,
            { params: Object.keys(restParams).length > 0 ? restParams : undefined }
        );

        return response.data;
    } catch (error) {
        console.error('Fetch Requests Error:', error);
        throw error;
    }
};

export const saveRequest = async (
    data: SaveRequestModel
) => {
    try {
        const payload: SaveRequestModel = {
            ...data,
            Request: data.Request,
            RequestCC: data.RequestCC || [],
            Attachments: data.Attachments || [],
        };

        console.log('Save Request Payload:', payload);

        const response = await axiosInstance.post(
            '/api/saverequests',
            payload
        );

        console.log('Save Request Response:', response.data);

        return response.data;
    } catch (error) {
        console.error('Save Request Error:', error);
        throw error;
    }
};

export const updateRequest = async (
    requestId: number,
    data: SaveRequestModel
) => {
    try {
        const response = await axiosInstance.put(
            `/api/updaterequests/${requestId}`,
            data
        );

        return response.data;
    } catch (error) {
        console.error('Update Request Error:', error);
        throw error;
    }
};

export interface RequestCommentsParams {
    requestID: number;
}

export const fetchRequestLog = async (
    userID: number,
    requestID: number,
    versionNo?: string
) => {
    try {
        if (!Number.isInteger(userID) || userID <= 0) {
            throw new Error('Valid UserID is required to fetch request logs.');
        }
        if (!Number.isInteger(requestID) || requestID <= 0) {
            throw new Error('Valid RequestID is required to fetch request logs.');
        }

        const response = await axiosInstance.get(
            `/api/requestlog/${userID}/${requestID}`,
            { params: versionNo ? { versionNo } : undefined }
        );

        return response.data;
    } catch (error) {
        console.error('Fetch Request Log Error:', error);
        throw error;
    }
};

export interface RequestVersionItem {
    TotalCount?: number;
    RequestID?: number;
    VersionNo: string;
    RequestJSON: Record<string, unknown> | string;
    [key: string]: unknown;
}

export const fetchRequestVersions = async (
    userID: number,
    requestID: number,
    versionNo?: string
): Promise<RequestVersionItem[]> => {
    try {
        if (!Number.isInteger(userID) || userID <= 0) {
            throw new Error('Valid UserID is required to fetch request versions.');
        }
        if (!Number.isInteger(requestID) || requestID <= 0) {
            throw new Error('Valid RequestID is required to fetch request versions.');
        }

        const response = await axiosInstance.get(
            `/api/requestversion/${userID}/${requestID}`,
            { params: versionNo ? { versionno: versionNo } : undefined }
        );

        return response.data;
    } catch (error) {
        console.error('Fetch Request Versions Error:', error);
        throw error;
    }
};

export interface SaveRequestCommentsPayload {
    RequestCommentID: number;
    RequestID: number;
    ParentCommentID: number | null;
    CommentedBy: number;
    CommentsText: string;
    CreatedBy?: number;
    UpdatedBy?: number;
}

export const fetchRequestComments = async (
    params: RequestCommentsParams
) => {
    try {
        const response = await axiosInstance.get(
            '/api/requestcomments',
            { params }
        );

        return response.data;
    } catch (error) {
        console.error('Fetch Request Comments Error:', error);
        throw error;
    }
};

export const saveRequestComment = async (
    payload: SaveRequestCommentsPayload
): Promise<unknown> => {
    try {
        const response = await axiosInstance.post(
            '/api/saverequestscomments',
            payload
        );
        return response.data;
    } catch (error) {
        console.error('Save Request Comment Error:', error);
        throw error;
    }
};

export const updateRequestComment = async (
    requestId: number,
    payload: SaveRequestCommentsPayload
): Promise<unknown> => {
    try {
        const response = await axiosInstance.put(
            `/api/updaterequestcomments/${requestId}`,
            payload
        );
        return response.data;
    } catch (error) {
        console.error('Update Request Comment Error:', error);
        throw error;
    }
};

export interface RequestActionModel {
    requestID: number;
    actionTypeID: number;
    userID?: number;
    comments?: string;
    createdBy?: number;
    updatedBy?: number;
    [key: string]: unknown;
}

export interface RequestActionAttachmentPayload {
    requestID: number;
    attachmentTypeID: number;
    originalAttachmentName: string;
    attachmentFileType: string;
    attachmentSize: string;
    attachmentNameGUID: string;
    attachmentPath: string;
    createdBy: number;
    updatedBy: number;
    [key: string]: unknown;
}

export interface RequestActionDetailPayload {
    requestID: number;
    statusBy: number;
    statusReason: string;
    updatedBy: number;
    assignedTo?: number;
    assignedBy?: number;
    assignedAt?: string;
    createdBy?: number;
    [key: string]: unknown;
}

export interface SaveRequestActionsPayload {
    requestAction: RequestActionDetailPayload;
    attachments: RequestActionAttachmentPayload[];
    [key: string]: unknown;
}

export const saveRequestActions = async (
    actionTypeID: number,
    data: SaveRequestActionsPayload
) => {
    try {
        const response = await axiosInstance.post(
            '/api/saverequestactions',
            data,
            {
                params: {
                    ActionTypeID: actionTypeID,
                },
            }
        );

        if (response.status < 200 || response.status >= 300) {
            throw new Error(`Request action failed with status ${response.status}.`);
        }

        return response.data;
    } catch (error) {
        console.error('Save Request Actions Error:', error);
        throw error;
    }
};

export const saveRequestAction = async (
    data: RequestActionModel
) => {
    try {
        const response = await axiosInstance.post(
            '/api/requestactions',
            data
        );

        return response.data;
    } catch (error) {
        console.error('Save Request Action Error:', error);
        throw error;
    }
};

export const updateRequestAction = async (
    requestId: number,
    data: RequestActionModel
) => {
    try {
        const response = await axiosInstance.put(
            `/api/requestactions/${requestId}`,
            data
        );

        return response.data;
    } catch (error) {
        console.error('Update Request Action Error:', error);
        throw error;
    }
};

export interface ApiTenant {
    TenantID: number;
    TenantName: string;
    TenantAddress?: string;
    TenantEmail?: string;
    LogoPath?: string;
    [key: string]: unknown;
}

export interface GroupsParams extends PaginationParams {
    tenantID?: number;
}

export const fetchGroups = async (
    params?: GroupsParams
) => {
    try {
        const response = await axiosInstance.get(
            '/api/tenant',
            { params }
        );

        return response.data;
    } catch (error) {
        console.error('Fetch Groups Error:', error);
        throw error;
    }
};

export const fetchTenants = fetchGroups;

export interface ApiRequesterDashboardCount {
    TotalRequests?: number | null;
    UnderModification?: number | null;
    Pending?: number | null;
    Delegated?: number | null;
    Approved?: number | null;
    Rejected?: number | null;
    Clarification?: number | null;
    Withdrawn?: number | null;
}

export interface ApiApproverDashboardCount {
    ApproverTotalRequests?: number | null;
    ApproverUnderModification?: number | null;
    ApproverPending?: number | null;
    ApproverDelegated?: number | null;
    ApproverApproved?: number | null;
    ApproverRejected?: number | null;
    ApproverClarification?: number | null;
    ApproverWithdrawn?: number | null;
}

export interface ApiDashboardSummary {
    RequesterCount?: ApiRequesterDashboardCount[];
    ApproverCount?: ApiApproverDashboardCount[];
    TotalRequests?: number;
    Pending?: number;
    Approved?: number;
    Rejected?: number;
    Clarification?: number;
    Withdrawn?: number;
}

export const fetchDashboard = async (
    userID?: string | number
): Promise<ApiDashboardSummary[]> => {
    let id: number | undefined;

    if (userID !== undefined && userID !== null) {
        const parsed = Number(userID);
        if (Number.isInteger(parsed) && parsed > 0) {
            id = parsed;
        }
    }

    if (id === undefined) {
        const storeUserID = useAuthStore.getState().userId;
        if (storeUserID !== null && storeUserID !== undefined) {
            const parsed = Number(storeUserID);
            if (Number.isInteger(parsed) && parsed > 0) {
                id = parsed;
            }
        }
    }

    if (id === undefined) {
        throw new Error('Valid UserID is required to call /api/dashboard/{userID}.');
    }

    try {
        const response = await axiosInstance.get<ApiDashboardSummary[]>(
            `/api/dashboard/${id}`
        );

        return response.data;
    } catch (error) {
        console.error('Fetch Dashboard Error:', error);
        throw error;
    }
};

export interface NotificationLogItem {
    TotalRowCount?: number;
    NotificationID: number;
    RequestID?: number;
    StatusID?: number | null;
    Status?: string | null;
    Title: string;
    NotificationContent: string;
    IsRead: string | boolean;
    ReadAt?: string;
    TimeAgo?: string;
    CreatedAt?: string;
    RequestParticipantRoleID?: number | null;
    RequestParticipantRole?: string | null;
    [key: string]: unknown;
}

/**
 * Resolves the target route (/my-request/:id or /approvals/:id) strictly from RequestID and RequestParticipantRoleID.
 */
export const getNotificationTargetPath = (
    requestId: unknown,
    participantRoleId: unknown
): string | null => {
    const parsedId = Number(requestId);
    if (!Number.isInteger(parsedId) || parsedId <= 0) {
        return null;
    }

    const parsedRoleId = parseParticipantRoleId(participantRoleId);
    if (parsedRoleId === REQUEST_PARTICIPANT_ROLE_IDS.REQUESTER) {
        return `/my-request/${parsedId}`;
    }
    if (
        parsedRoleId === REQUEST_PARTICIPANT_ROLE_IDS.APPROVER ||
        parsedRoleId === REQUEST_PARTICIPANT_ROLE_IDS.CC_USER
    ) {
        return `/approvals/${parsedId}`;
    }

    return null;
};

export interface NotificationLogParams extends PaginationParams {
    notificationID?: number;
    NotificationID?: number;
    isUnRead?: boolean;
    IsUnRead?: boolean;
    isUnread?: boolean;
    IsUnread?: boolean;
    pageNo?: number;
    recordCount?: number;
    searchText?: string;
}

const resolveNotificationUserID = (userID?: string | number): number => {
    const candidate = userID ?? useAuthStore.getState().userId;
    const parsed = Number(candidate);
    if (!Number.isInteger(parsed) || parsed <= 0) {
        throw new Error('Valid UserID is required to call /api/notificationlog/{userid}.');
    }
    return parsed;
};

export const fetchNotificationLog = async (
    userID?: string | number,
    params?: NotificationLogParams,
    signal?: AbortSignal
) => {
    const id = resolveNotificationUserID(userID);
    const queryParams: Record<string, string | number | boolean> = {};
    const isUnRead =
        params?.IsUnRead ??
        params?.IsUnread ??
        params?.isUnRead ??
        params?.isUnread;
    if (typeof isUnRead === 'boolean') {
        queryParams.IsUnRead = isUnRead;
    }
    const notifID = params?.NotificationID ?? params?.notificationID;
    if (notifID !== undefined) {
        queryParams.NotificationID = notifID;
    }
    if (params?.pageNo !== undefined) {
        queryParams.pageNo = params.pageNo;
    }
    if (params?.recordCount !== undefined) {
        queryParams.recordCount = params.recordCount;
    }
    if (params?.searchText !== undefined && params.searchText.trim() !== '') {
        queryParams.searchText = params.searchText.trim();
    }

    try {
        const response = await axiosInstance.get(`/api/notificationlog/${id}`, {
            params: queryParams,
            signal,
        });
        return response.data;
    } catch (error) {
        if (isCancel(error)) {
            throw error;
        }
        console.error('Fetch Notification Log Error:', error);
        throw error;
    }
};

export const saveNotificationRead = async (
    userID: string | number | undefined,
    notificationIDs: number[]
) => {
    const id = resolveNotificationUserID(userID);
    try {
        const response = await axiosInstance.post(
            `/api/notification/${id}`,
            notificationIDs.map((notificationID) => ({ NotificationID: notificationID }))
        );
        return response.data;
    } catch (error) {
        console.error('Save Notification Read Error:', error);
        throw error;
    }
};

export interface AuditLogParams extends PaginationParams {
    auditLogID?: number;
}

export const fetchAuditLog = async (
    params?: AuditLogParams
) => {
    try {
        const response = await axiosInstance.get(
            '/api/logs/auditlog',
            { params }
        );

        return response.data;
    } catch (error) {
        console.error('Fetch Audit Log Error:', error);
        throw error;
    }
};

export interface SaveAuditLogModel {
    auditLogID?: number;
    userID?: number;
    action?: string;
    createdBy?: number;
    createdAt?: string;
    [key: string]: unknown;
}

export const saveAuditLog = async (
    data: SaveAuditLogModel
) => {
    try {
        const response = await axiosInstance.post(
            '/api/logs/auditlog',
            data
        );

        return response.data;
    } catch (error) {
        console.error('Save Audit Log Error:', error);
        throw error;
    }
};

export const SURVEY_RESPONSE_STATUS_STORAGE_KEY =
    'pulsepoint_survey_response_statuses_v1';

export interface UpdateSurveyResponseStatusParams {
    sNo: number;
    inviteId?: string;
    status: SurveyResponseWorkflowStatus;
}

export interface UpdateSurveyResponseStatusResult {
    success: boolean;
    sNo: number;
    inviteId?: string;
    status: SurveyResponseWorkflowStatus;
    message: string;
}

const isValidSurveyResponseWorkflowStatus = (
    value: unknown
): value is SurveyResponseWorkflowStatus => value === 'New' || value === 'Opened';

export const getPersistedSurveyResponseStatuses = (): Record<
    number,
    SurveyResponseWorkflowStatus
> => {
    if (typeof window === 'undefined' || !window.localStorage) {
        return {};
    }

    try {
        const raw = window.localStorage.getItem(
            SURVEY_RESPONSE_STATUS_STORAGE_KEY
        );
        if (!raw) return {};

        const parsed: unknown = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
            return {};
        }

        const result: Record<number, SurveyResponseWorkflowStatus> = {};
        for (const [key, value] of Object.entries(
            parsed as Record<string, unknown>
        )) {
            const numericKey = Number(key);
            if (
                Number.isInteger(numericKey) &&
                numericKey > 0 &&
                isValidSurveyResponseWorkflowStatus(value)
            ) {
                result[numericKey] = value;
            }
        }
        return result;
    } catch {
        return {};
    }
};

export const persistSurveyResponseStatus = (
    sNo: number,
    status: SurveyResponseWorkflowStatus
): void => {
    if (!Number.isInteger(sNo) || sNo <= 0) {
        throw new Error('Invalid survey response identifier.');
    }
    if (!isValidSurveyResponseWorkflowStatus(status)) {
        throw new Error(`Unsupported survey response status: ${String(status)}`);
    }
    if (typeof window === 'undefined' || !window.localStorage) {
        return;
    }

    try {
        const current = getPersistedSurveyResponseStatuses();
        const next: Record<number, SurveyResponseWorkflowStatus> = {
            ...current,
            [sNo]: status,
        };
        window.localStorage.setItem(
            SURVEY_RESPONSE_STATUS_STORAGE_KEY,
            JSON.stringify(next)
        );
    } catch (error) {
        console.error('Persist Survey Response Status Error:', error);
        throw new Error('Unable to save survey response status changes.');
    }
};

export const applyPersistedSurveyResponseStatuses = (
    records: readonly SurveyResponseRecord[]
): SurveyResponseRecord[] => {
    const persisted = getPersistedSurveyResponseStatuses();
    if (Object.keys(persisted).length === 0) {
        return [...records];
    }

    return records.map((record) => {
        const persistedStatus = persisted[record.sNo];
        if (!persistedStatus || persistedStatus === record.status) {
            return record;
        }
        return {
            ...record,
            status: persistedStatus,
        };
    });
};

/**
 * Simulates an async backend status update and persists the change in browser
 * storage until a dedicated Survey Response API endpoint is available.
 */
export const updateSurveyResponseStatus = async ({
    sNo,
    inviteId,
    status,
}: UpdateSurveyResponseStatusParams): Promise<UpdateSurveyResponseStatusResult> => {
    if (!Number.isInteger(sNo) || sNo <= 0) {
        throw new Error('A valid survey response record is required.');
    }
    if (!isValidSurveyResponseWorkflowStatus(status)) {
        throw new Error(`Unsupported survey response status: ${String(status)}`);
    }

    await new Promise<void>((resolve) => {
        setTimeout(resolve, 250);
    });

    persistSurveyResponseStatus(sNo, status);

    return {
        success: true,
        sNo,
        inviteId,
        status,
        message: `Survey response marked as ${status}.`,
    };
};

export const SURVEY_CONFIGURATION_STATUS_STORAGE_KEY =
    'pulsepoint_survey_configuration_statuses_v1';

export interface SurveyConfigurationStatusState {
    activeStatus: boolean;
    isResponse: boolean;
    isTicket: boolean;
}

export interface UpdateSurveyConfigurationStatusParams
    extends SurveyConfigurationStatusState {
    id: string;
}

export interface UpdateSurveyConfigurationStatusResult
    extends SurveyConfigurationStatusState {
    success: boolean;
    id: string;
    message: string;
}

const isValidSurveyConfigurationStatusState = (
    value: unknown
): value is SurveyConfigurationStatusState =>
    Boolean(value) &&
    typeof value === 'object' &&
    typeof (value as SurveyConfigurationStatusState).activeStatus === 'boolean' &&
    typeof (value as SurveyConfigurationStatusState).isResponse === 'boolean' &&
    typeof (value as SurveyConfigurationStatusState).isTicket === 'boolean';

export const getPersistedSurveyConfigurationStatuses = (): Record<
    string,
    SurveyConfigurationStatusState
> => {
    if (typeof window === 'undefined' || !window.localStorage) {
        return {};
    }

    try {
        const raw = window.localStorage.getItem(
            SURVEY_CONFIGURATION_STATUS_STORAGE_KEY
        );
        if (!raw) return {};

        const parsed = JSON.parse(raw) as unknown;
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
            return {};
        }

        const result: Record<string, SurveyConfigurationStatusState> = {};
        for (const [key, value] of Object.entries(
            parsed as Record<string, unknown>
        )) {
            if (key.trim() && isValidSurveyConfigurationStatusState(value)) {
                result[key] = value;
            }
        }
        return result;
    } catch {
        return {};
    }
};

export const persistSurveyConfigurationStatus = (
    id: string,
    state: SurveyConfigurationStatusState
): void => {
    if (!id || !id.trim()) {
        throw new Error('Invalid survey configuration identifier.');
    }
    if (!isValidSurveyConfigurationStatusState(state)) {
        throw new Error('Invalid survey configuration status values.');
    }
    if (typeof window === 'undefined' || !window.localStorage) {
        return;
    }

    try {
        const current = getPersistedSurveyConfigurationStatuses();
        const next: Record<string, SurveyConfigurationStatusState> = {
            ...current,
            [id]: state,
        };
        window.localStorage.setItem(
            SURVEY_CONFIGURATION_STATUS_STORAGE_KEY,
            JSON.stringify(next)
        );
    } catch (error) {
        console.error('Persist Survey Configuration Status Error:', error);
        throw new Error('Unable to save survey configuration status changes.');
    }
};

export const applyPersistedSurveyConfigurationStatuses = (
    records: readonly SurveyConfigurationRecord[]
): SurveyConfigurationRecord[] => {
    const persisted = getPersistedSurveyConfigurationStatuses();
    if (Object.keys(persisted).length === 0) {
        return [...records];
    }

    return records.map((record) => {
        const saved = persisted[record.id];
        if (!saved) return record;
        return {
            ...record,
            activeStatus: saved.activeStatus,
            isResponse: saved.isResponse,
            isTicket: saved.isTicket,
        };
    });
};

/**
 * Simulates an async backend configuration update and persists the change in
 * browser storage until a dedicated Survey Configuration API endpoint exists.
 */
export const updateSurveyConfigurationStatus = async ({
    id,
    activeStatus,
    isResponse,
    isTicket,
}: UpdateSurveyConfigurationStatusParams): Promise<UpdateSurveyConfigurationStatusResult> => {
    if (!id || !id.trim()) {
        throw new Error('A valid survey configuration record is required.');
    }

    const nextState: SurveyConfigurationStatusState = {
        activeStatus,
        isResponse,
        isTicket,
    };

    if (!isValidSurveyConfigurationStatusState(nextState)) {
        throw new Error('Invalid survey configuration status values.');
    }

    await new Promise<void>((resolve) => {
        setTimeout(resolve, 200);
    });

    persistSurveyConfigurationStatus(id, nextState);

    return {
        success: true,
        id,
        ...nextState,
        message: 'Survey configuration updated successfully.',
    };
};

export const logout = (): void => {
    useAuthStore.getState().logout();

    if (typeof window !== 'undefined') {
        window.location.href = '/';
    }
};

const servicesApi = {
    login,
    loginUser,
    fetchPulsePointToken,
    fetchPulsePointRoleInfo,
    checkTokenValidity,
    loginPulsePoint,
    generateOtp,
    validateOtp,
    logout,

    updateUserPassword,

    fetchRoles,
    saveRole,
    updateRole,
    deleteRole,

    fetchUsers,
    fetchUsersCC,
    saveUser,
    updateUser,
    saveUsers,
    updateUsers,
    deleteUser,

    fetchUserAuthorization,
    fetchUserAuthorizationById,

    fetchDropdown,
    fetchApprovalUsers,
    fetchInfoUsers,
    fetchGroups,
    fetchTenants,

    fetchMyRequests,
    fetchRequests,
    saveRequest,
    updateRequest,
    fetchRequestLog,
    fetchRequestVersions,
    fetchRequestComments,

    saveRequestActions,
    saveRequestAction,
    updateRequestAction,

    fetchDashboard,
    fetchDashboardMaster,
    fetchSurveyNames,
    fetchPulsePointDashboard,
    fetchSurveyResponseList,
    exportSurveyResponse,
    fetchSurveyResponseData,
    updateSurveyResponseView,
    fetchPatientStatusMaster,
    fetchUsersByTicketCategory,
    fetchUserEmailById,
    savePatientTicket,
    fetchTicketsList,
    fetchOthersTickets,
    fetchEditTicket,
    fetchTicketStatusHistory,
    fetchSurveyConfigList,
    updateSurveyConfig,
    encryptPulsePointPassword,
    fetchPulsePointUsers,
    fetchUserRoleMaster,
    savePulsePointUser,
    fetchSearchPatientMaster,
    fetchSearchPatient,
    fetchInviteMaster,
    fetchInviteList,
    fetchPulsePointNotifications,
    updatePulsePointNotificationRead,
    fetchRedemptionMaster,
    fetchCanteenList,
    savePatientCanteen,

    fetchNotificationLog,
    saveNotificationRead,

    fetchAuditLog,
    saveAuditLog,

    updateSurveyResponseStatus,
    updateSurveyConfigurationStatus,
};

export default servicesApi;
