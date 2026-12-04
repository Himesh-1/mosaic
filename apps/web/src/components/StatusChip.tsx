"use client";

import React from "react";
import { CheckCircle2, RefreshCw, AlertCircle, WifiOff } from "lucide-react";

export type ConnectionStatus =
  | "connected"
  | "reconnecting"
  | "offline"
  | "queued"
  | "error"
  | "online"
  | "pending"
  | "success"
  | "warning";

interface StatusChipProps {
  status: ConnectionStatus;
  label?: string;
}

export const StatusChip: React.FC<StatusChipProps> = ({ status, label }) => {
  const getStatusConfig = () => {
    switch (status) {
      case "connected":
      case "online":
      case "success":
        return {
          icon: (
            <CheckCircle2
              size={14}
              color="var(--mosaic-color-status-success)"
              aria-hidden="true"
            />
          ),
          defaultLabel:
            status === "success"
              ? "Complete"
              : status === "online"
                ? "Online"
                : "Connected",
        };
      case "reconnecting":
      case "pending":
      case "warning":
        return {
          icon: (
            <RefreshCw
              size={14}
              color="var(--mosaic-color-status-warning)"
              aria-hidden="true"
              style={{ animation: "spin 1.5s linear infinite" }}
            />
          ),
          defaultLabel:
            status === "pending"
              ? "Pending"
              : status === "warning"
                ? "Attention"
                : "Reconnecting",
        };
      case "offline":
        return {
          icon: (
            <WifiOff
              size={14}
              color="var(--mosaic-color-text-secondary)"
              aria-hidden="true"
            />
          ),
          defaultLabel: "Offline",
        };
      case "queued":
        return {
          icon: (
            <AlertCircle
              size={14}
              color="var(--mosaic-color-status-warning)"
              aria-hidden="true"
            />
          ),
          defaultLabel: "Queued",
        };
      case "error":
        return {
          icon: (
            <AlertCircle
              size={14}
              color="var(--mosaic-color-status-danger)"
              aria-hidden="true"
            />
          ),
          defaultLabel: "Error",
        };
    }
  };

  const config = getStatusConfig();

  return (
    <div
      role="status"
      className={`mosaic-status-chip mosaic-status-chip--${status}`}
      aria-label={label || config.defaultLabel}
    >
      {config.icon}
      <span>{label || config.defaultLabel}</span>
    </div>
  );
};
