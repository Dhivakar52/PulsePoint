import React from "react";
import { Badge, type BadgeVariant } from "@/components/ui/badge";

export interface StatusProps {
  status: string;
  size?: "sm" | "md" | "lg";
  className?: string;
  showLabel?: boolean;
}

const STATUS_VARIANT_CONFIG: Record<
  string,
  { variant: BadgeVariant; label?: string }
> = {
  // Nomination, User & Review Statuses
  pending: { variant: "warning", label: "Pending" },
  approved: { variant: "success", label: "Approved" },
  rejected: { variant: "danger", label: "Rejected" },
  "under review": { variant: "warning", label: "Under Review" },
  winner: { variant: "info", label: "Winner" },
  "runner-up": { variant: "secondary", label: "Runner-up" },
  active: { variant: "success", label: "Active" },
  inactive: { variant: "secondary", label: "Inactive" },
  upcoming: { variant: "info", label: "Upcoming" },
  completed: { variant: "secondary", label: "Completed" },

  // Stage progress
  "stage 1": { variant: "warning", label: "Stage 1" },
  "stage 2": { variant: "warning", label: "Stage 2" },
  "stage 3": { variant: "success", label: "Stage 3" },

  // Notification types
  "referral request": { variant: "info", label: "Referral Request" },
  "new referral request": { variant: "purple", label: "New Referral Request" },
  "nomination approval required": {
    variant: "warning",
    label: "Nomination Approval Required",
  },
  "nomination approved": { variant: "success", label: "Nomination Approved" },
};

export const Status: React.FC<StatusProps> = ({
  status,
  className,
  showLabel = true,
}) => {
  const normalizedKey = (status || "").toLowerCase().trim();
  const config = STATUS_VARIANT_CONFIG[normalizedKey] || {
    variant: "secondary" as BadgeVariant,
    label: status,
  };

  return (
    <Badge variant={config.variant} className={className}>
      {showLabel && (config.label || status)}
    </Badge>
  );
};

export default Status;
