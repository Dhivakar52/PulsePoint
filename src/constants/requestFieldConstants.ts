export const REQUEST_FIELD_IDS = {
  STATUS: 1,
  REQUEST_CATEGORY: 2,
  BUDGETED_STATUS: 3,
} as const;

export type RequestFieldId =
  (typeof REQUEST_FIELD_IDS)[keyof typeof REQUEST_FIELD_IDS];
