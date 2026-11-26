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

export const REQUEST_PARTICIPANT_ROLE_IDS = {
  REQUESTER: 34,
  APPROVER: 35,
  CC_USER: 36,
} as const;

export type RequestParticipantRoleId =
  (typeof REQUEST_PARTICIPANT_ROLE_IDS)[keyof typeof REQUEST_PARTICIPANT_ROLE_IDS];

export { REQUEST_FIELD_IDS, type RequestFieldId } from './requestFieldConstants';

