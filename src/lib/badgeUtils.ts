import type { BadgeVariant } from "@/components/ui/badge";

/**
 * Shared NPS rating -> Badge variant mapper used across Survey Response & Ticket tables.
 */
export const getNpsBadgeVariant = (rating: string | number): BadgeVariant => {
  const numeric = Number(rating);
  if (!Number.isFinite(numeric)) {
    return "warning";
  }
  if (numeric >= 9) {
    return "success";
  }
  if (numeric >= 7) {
    return "warning";
  }
  return "danger";
};

/**
 * Shared email/notification type -> Badge variant mapper.
 */
export const getEmailTypeBadgeVariant = (emailType: string): BadgeVariant => {
  const lower = emailType.toLowerCase();
  if (lower.includes("approved")) return "success";
  if (lower.includes("reject")) return "danger";
  if (lower.includes("clarif")) return "warning";
  if (lower.includes("reassign")) return "purple";
  return "info";
};
