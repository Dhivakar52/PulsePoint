
import axiosInstance from './axiosService';

export interface ApiResponse<T = unknown> {
    success?: boolean;
    message?: string;
    result?: T;
    Result?: string;
    data?: T;
    [key: string]: unknown;
}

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
    [key: string]: unknown;
}

export interface ValidateOtpResponse {
    token?: string;
    Token?: string;
    accessToken?: string;
    refreshToken?: string;
    UserID?: number;
    userID?: number;
    UserName?: string;
    Email?: string;
    PhoneNo?: string;
    RoleID?: number;
    RoleName?: string;
    Result?: string;
    result?: string;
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
  otpRequired?: boolean;
  email?: string;
}

export interface ValidateOtpRequest {
  email: string;
  otp: string;
}

export interface OtpLoginResponse {
  message?: string;
  token?: string;
  refreshtoken?: string;
  user?: {
    userId: string;
    userName: string;
    fullName: string;
    email: string;
    roleId: number;
    roleName: string;
  };
}
// Step 1: Validate credentials and generate OTP
export const loginUser = async (
  data: LoginRequest
): Promise<LoginResponse> => {
  const response = await axiosInstance.post(
    "/api/login",
    data
  );

  return response.data;
};

// Step 2: Validate OTP and receive JWT
export const validateOtp = async (
  data: ValidateOtpRequest
): Promise<OtpLoginResponse> => {
  const response = await axiosInstance.post(
    "/api/validateotp",
    data
  );

  return response.data;
};

export const generateOtp = async (
    email: string
): Promise<GenerateOtpResponse> => {
    try {
        const response = await axiosInstance.post(
            '/api/generateotp',
            null,
            {
                params: {
                    Email: email,
                },
            }
        );

        console.log('Generate OTP Response:', response.data);

        return response.data;
    } catch (error) {
        console.error('Generate OTP Error:', error);
        throw error;
    }
};

export interface UpdateUserPasswordRequest {
    userEmail?: string;
    UserEmail?: string;
    password?: string;
    Password?: string;
    pwdHash?: string;
    PwdHash?: string;
}

export const updateUserPassword = async (
    data: UpdateUserPasswordRequest
) => {
    try {
        const response = await axiosInstance.post(
            '/api/updateuserpassword',
            data
        );

        return response.data;
    } catch (error) {
        console.error('Update User Password Error:', error);
        throw error;
    }
};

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

export interface UserParams extends PaginationParams {
    userID?: number;
    UserID?: number;
    roleID?: number;
    RoleID?: number;
    isUserActive?: boolean;
    tenantID?: number;
    email?: string;
}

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
        const response = await axiosInstance.get(
            '/api/users',
            { params }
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
    data: UserRequest
) => {
    try {
        const response = await axiosInstance.post(
            '/api/users',
            data
        );

        return response.data;
    } catch (error) {
        console.error('Save User Error:', error);
        throw error;
    }
};

export const updateUser = async (
    id: number,
    data: UserRequest
) => {
    try {
        const response = await axiosInstance.put(
            `/api/users/${id}`,
            data
        );

        return response.data;
    } catch (error) {
        console.error('Update User Error:', error);
        throw error;
    }
};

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

export function parseApiResponse<T = any>(data: unknown): T[] {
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
    }
    return [];
}

export interface DropdownParams {
    dropDownID?: number;
    DropDownID?: number;
    dropdownID?: number;
}

export const fetchDropdown = async (
    params?: DropdownParams
) => {
    try {
        const id = params?.dropdownID ?? params?.dropDownID ?? params?.DropDownID;
        const response = await axiosInstance.get(
            '/api/dropdown',
            {
                params: id !== undefined ? { dropdownID: id } : undefined,
            }
        );

        return response.data;
    } catch (error) {
        console.error('Fetch Dropdown Error:', error);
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
    params?: ApprovalUsersParams
) => {
    try {
        const queryParams = {
            ...params,
            ...(params?.categoryID !== undefined && params?.catID === undefined
                ? { catID: params.categoryID }
                : {}),
        };
        const response = await axiosInstance.get(
            '/api/approvalusers',
            { params: queryParams }
        );

        return response.data;
    } catch (error) {
        console.error('Fetch Approval Users Error:', error);
        throw error;
    }
};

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

export const fetchMyRequests = async (
    params?: RequestFilterParams
) => {
    try {
        const queryParams = {
            ...params,
            ...(params?.categoryID !== undefined && params?.catID === undefined
                ? { catID: params.categoryID }
                : {}),
        };
        const response = await axiosInstance.get(
            '/api/myrequests',
            { params: queryParams }
        );

        return response.data;
    } catch (error) {
        console.error('Fetch My Requests Error:', error);
        throw error;
    }
};

export interface RequestModel {
    requestID?: number;
    userID?: number;
    categoryID?: number;
    title?: string;
    description?: string;
    amount?: number;
    deadline?: string;
    createdBy?: number;
    updatedBy?: number;
    [key: string]: unknown;
}

export interface RequestCCModel {
    requestCCID?: number;
    requestID?: number;
    userID?: number;
    email?: string;
    [key: string]: unknown;
}

export interface AttachmentModel {
    attachmentID?: number;
    requestID?: number;
    fileName?: string;
    filePath?: string;
    fileType?: string;
    fileSize?: number;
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
    params?: RequestFilterParams
) => {
    try {
        const response = await axiosInstance.get(
            '/api/requests',
            { params }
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
            RecordType: data.RecordType ?? 1,
        };

        console.log('Save Request Payload:', payload);

        const response = await axiosInstance.post(
            '/api/requests',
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
            `/api/requests/${requestId}`,
            {
                ...data,
                RecordType: data.RecordType ?? 2,
            }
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

export interface RequestActionModel {
    requestID: number;
    actionTypeID: number;
    userID?: number;
    comments?: string;
    createdBy?: number;
    updatedBy?: number;
    [key: string]: unknown;
}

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

export interface GroupsParams extends PaginationParams {
    tenantID?: number;
}

export const fetchGroups = async (
    params?: GroupsParams
) => {
    try {
        const response = await axiosInstance.get(
            '/api/groups',
            { params }
        );

        return response.data;
    } catch (error) {
        console.error('Fetch Groups Error:', error);
        throw error;
    }
};

export const fetchDashboard = async (
    userID?: number
) => {
    try {
        const response = await axiosInstance.get(
            '/api/dashboard',
            {
                params: {
                    ...(userID !== undefined && { userID }),
                },
            }
        );

        return response.data;
    } catch (error) {
        console.error('Fetch Dashboard Error:', error);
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

export const logout = (): void => {
    localStorage.removeItem('authToken');
    localStorage.removeItem('accessToken');
    localStorage.removeItem('refreshToken');
    localStorage.removeItem('userID');
    localStorage.removeItem('email');

    if (typeof window !== 'undefined') {
        window.location.href = '/login';
    }
};

const servicesApi = {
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
    deleteUser,

    fetchUserAuthorization,
    fetchUserAuthorizationById,

    fetchDropdown,
    fetchApprovalUsers,
    fetchGroups,

    fetchMyRequests,
    fetchRequests,
    saveRequest,
    updateRequest,
    fetchRequestComments,

    saveRequestAction,
    updateRequestAction,

    fetchDashboard,

    fetchAuditLog,
    saveAuditLog,
};

export default servicesApi;
