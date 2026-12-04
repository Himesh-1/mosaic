import React, { useId } from "react";

interface MosaicLogoProps {
  size?: number;
  className?: string;
}

/**
 * Geometric Mosaic brand mark: four interlocking bento tiles with crisp 2px grout
 * representing people, moments, and devices forming one shared Space.
 */
export const MosaicLogo: React.FC<MosaicLogoProps> = ({
  size = 32,
  className,
}) => {
  const gradId = useId();

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="36" height="36" rx="10" fill={`url(#${gradId})`} />
      {/* Top-left tall primary tile */}
      <rect x="6" y="6" width="12" height="13" rx="3.5" fill="#FFFFFF" />
      {/* Top-right warm amber tile */}
      <rect x="20" y="6" width="10" height="9" rx="3" fill="#FBBF24" />
      {/* Bottom-left mint/emerald tile */}
      <rect x="6" y="21" width="12" height="9" rx="3" fill="#34D399" />
      {/* Bottom-right tall soft-white tile */}
      <rect
        x="20"
        y="17"
        width="10"
        height="13"
        rx="3.5"
        fill="rgba(255, 255, 255, 0.9)"
      />
      <defs>
        <linearGradient
          id={gradId}
          x1="0"
          y1="0"
          x2="36"
          y2="36"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#4F46E5" />
          <stop offset="1" stopColor="#7C3AED" />
        </linearGradient>
      </defs>
    </svg>
  );
};
