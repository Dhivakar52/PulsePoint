export const REQUEST_ACTION_TYPES = {
  APPROVE: 1,
  REJECT: 2,
  WITHDRAW: 3,
  CLARIFICATION: 4,
  UNDER_MODIFICATION: 5,
  DELEGATED: 6,
  REMAINDER_INT: 7,
} as const;

export type RequestActionType =
  (typeof REQUEST_ACTION_TYPES)[keyof typeof REQUEST_ACTION_TYPES];

export { REQUEST_FIELD_IDS, type RequestFieldId } from './requestFieldConstants';

