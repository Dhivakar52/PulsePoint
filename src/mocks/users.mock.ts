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
  role: string;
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

export const USER_DEPARTMENT_OPTIONS: readonly string[] = [
  "SRM Global Hospital",
  "SRM President Office",
  "SRM Tech",
  "SRM Medical College & Research Centre",
  "SRM Holdings",
  "Patient Experience & Quality Assurance",
] as const;

export const USER_ROLE_OPTIONS: readonly string[] = [
  "Admin",
  "Approver",
  "User",
  "Coordinator",
] as const;

export const INITIAL_USER_RECORDS: UserRecord[] = [
  {
    userId: 1001,
    userName: "Aravind Krishnan",
    firstName: "Aravind",
    lastName: "Krishnan",
    email: "aravind.krishnan@srmtech.com",
    department: "SRM Global Hospital",
    designation: "Operations Manager",
    phoneNo: "9840112201",
    role: "Admin",
    status: "Active",
  },
  {
    userId: 1002,
    userName: "Priya Narayanan",
    firstName: "Priya",
    lastName: "Narayanan",
    email: "priya.narayanan@srmpresidentoffice.in",
    department: "SRM President Office",
    designation: "Quality Lead",
    phoneNo: "9840112202",
    role: "Approver",
    status: "Active",
  },
  {
    userId: 1003,
    userName: "Karthikeyan Subramanian",
    firstName: "Karthikeyan",
    lastName: "Subramanian",
    email: "karthikeyan.subramanian@srmtech.com",
    department: "SRM Tech",
    designation: "Senior Engineer",
    phoneNo: "9840112203",
    role: "User",
    status: "Active",
  },
  {
    userId: 1004,
    userName: "Divya Bharathi",
    firstName: "Divya",
    lastName: "Bharathi",
    email: "divya.bharathi@srmist.edu.in",
    department: "Patient Experience & Quality Assurance",
    designation: "Patient Relations Officer",
    phoneNo: "9840112204",
    role: "Coordinator",
    status: "Active",
  },
  {
    userId: 1005,
    userName: "Senthil Murugan",
    firstName: "Senthil",
    lastName: "Murugan",
    email: "senthil.murugan@srmholdings.in",
    department: "SRM Holdings",
    designation: "Finance Controller",
    phoneNo: "9840112205",
    role: "Approver",
    status: "Inactive",
  },
  {
    userId: 1006,
    userName: "Meenakshi Sundaram",
    firstName: "Meenakshi",
    lastName: "Sundaram",
    email: "meenakshi.sundaram@srmist.edu.in",
    department: "SRM Medical College & Research Centre",
    designation: "Department Coordinator",
    phoneNo: "9840112206",
    role: "User",
    status: "Active",
  },
  {
    userId: 1007,
    userName: "Vigneshwaran Rajendran",
    firstName: "Vigneshwaran",
    lastName: "Rajendran",
    email: "vigneshwaran.rajendran@srmtech.com",
    department: "SRM Tech",
    designation: "System Administrator",
    phoneNo: "9840112207",
    role: "Admin",
    status: "Active",
  },
  {
    userId: 1008,
    userName: "Anitha Kumari",
    firstName: "Anitha",
    lastName: "Kumari",
    email: "anitha.kumari@srmglobalhospital.in",
    department: "SRM Global Hospital",
    designation: "Front Desk Supervisor",
    phoneNo: "9840112208",
    role: "Coordinator",
    status: "Inactive",
  },
  {
    userId: 1009,
    userName: "Prakash Venkataraman",
    firstName: "Prakash",
    lastName: "Venkataraman",
    email: "prakash.venkataraman@srmpresidentoffice.in",
    department: "SRM President Office",
    designation: "Executive Reviewer",
    phoneNo: "9840112209",
    role: "Approver",
    status: "Active",
  },
  {
    userId: 1010,
    userName: "Lakshmi Narasimhan",
    firstName: "Lakshmi",
    lastName: "Narasimhan",
    email: "lakshmi.narasimhan@srmholdings.in",
    department: "SRM Holdings",
    designation: "Compliance Analyst",
    phoneNo: "9840112210",
    role: "User",
    status: "Active",
  },
  {
    userId: 1011,
    userName: "Ramesh Balasubramanian",
    firstName: "Ramesh",
    lastName: "Balasubramanian",
    email: "ramesh.balasubramanian@srmist.edu.in",
    department: "SRM Medical College & Research Centre",
    designation: "Hospital Liaison",
    phoneNo: "9840112211",
    role: "User",
    status: "Inactive",
  },
  {
    userId: 1012,
    userName: "Nandhini Parthasarathy",
    firstName: "Nandhini",
    lastName: "Parthasarathy",
    email: "nandhini.parthasarathy@srmglobalhospital.in",
    department: "Patient Experience & Quality Assurance",
    designation: "Service Quality Executive",
    phoneNo: "9840112212",
    role: "Admin",
    status: "Active",
  },
];

export const filterUserRecords = (
  records: readonly UserRecord[],
  searchQuery: string,
  filters: UserFilterValues
): UserRecord[] => {
  const query = searchQuery.trim().toLowerCase();
  const firstNameQuery = filters.firstName.trim().toLowerCase();
  const lastNameQuery = filters.lastName.trim().toLowerCase();
  const emailQuery = filters.email.trim().toLowerCase();
  const roleQuery = filters.role.trim().toLowerCase();

  return records.filter((record) => {
    if (
      firstNameQuery &&
      !record.firstName.toLowerCase().includes(firstNameQuery)
    ) {
      return false;
    }
    if (
      lastNameQuery &&
      !record.lastName.toLowerCase().includes(lastNameQuery)
    ) {
      return false;
    }
    if (emailQuery && !record.email.toLowerCase().includes(emailQuery)) {
      return false;
    }
    if (roleQuery && record.role.toLowerCase() !== roleQuery) {
      return false;
    }

    if (!query) return true;

    return (
      String(record.userId).toLowerCase().includes(query) ||
      record.userName.toLowerCase().includes(query) ||
      record.firstName.toLowerCase().includes(query) ||
      record.lastName.toLowerCase().includes(query) ||
      record.email.toLowerCase().includes(query) ||
      record.department.toLowerCase().includes(query) ||
      record.role.toLowerCase().includes(query) ||
      record.status.toLowerCase().includes(query)
    );
  });
};
