import React from "react";
import type { Nomination } from "@/dataTypes/nomination";
import { Badge } from "@/components/ui/badge";
import {
  getStatusConfig,
  getStatusDisplayLabel,
} from "@/config/status.config";

export interface StatusBadgeProps {
  status?: string | null;
  nomination?: Nomination | null;
  displayLabel?: string;
  className?: string;
  showIcon?: boolean;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  status,
  nomination,
  displayLabel,
  className,
  showIcon = true,
}) => {
  const input = nomination || status;
  const config = getStatusConfig(input);
  const text = displayLabel || getStatusDisplayLabel(input);

  return (
    <Badge
      variant={config.badgeVariant}
      data-status={config.key}
      data-color={config.colorName}
      icon={
        showIcon ? (
          <i className={`${config.iconClass} text-[10px] shrink-0`} />
        ) : undefined
      }
      className={className}
    >
      <span>{text}</span>
    </Badge>
  );
};

export default StatusBadge;
