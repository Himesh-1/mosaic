"use client";

import React from "react";
import { Sparkles, ArrowRight } from "lucide-react";
import { Button } from "./Button";

interface DemoBannerProps {
  onExit: () => void;
}

export function DemoBanner({ onExit }: DemoBannerProps) {
  return (
    <div
      className="space-demo-banner"
      role="region"
      aria-label="Interactive Demo Space Notice"
    >
      <div className="space-demo-banner-info">
        <span className="space-demo-banner-badge">
          <Sparkles size={12} aria-hidden="true" />
          <span>Demo</span>
        </span>
        <span className="space-demo-banner-text">
          Sample Space — explore, post, and vote freely.
        </span>
      </div>

      <div className="space-demo-banner-action">
        <Button variant="secondary" size="sm" onClick={onExit}>
          <span>Exit Demo</span>
          <ArrowRight size={14} aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}
