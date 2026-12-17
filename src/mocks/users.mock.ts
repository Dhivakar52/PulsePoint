export type UserStatus = "Active" | "Inactive";

export interface UserRecord {
  userId: number;
  userName: string;
  firstName: string;
  lastName: string;
  email: string;
  department: string;
  designation: string;
  phoneNo: string;
  whatsappNo?: string;
  role: string;
  roleId?: number;
  tenantId?: number;
  ticketCategoryIds?: string[];
  ticketCategoryNames?: string[];
  status: UserStatus;
}

export interface UserFilterValues {
  firstName: string;
  lastName: string;
  email: string;
  role: string;
}

export const EMPTY_USER_FILTERS: UserFilterValues = {
  firstName: "",
  lastName: "",
  email: "",
  role: "",
};
