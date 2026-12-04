"use client";

import React from "react";

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  padding?: "sm" | "md" | "lg" | "none";
}

export const Card: React.FC<CardProps> = ({
  children,
  padding = "md",
  className,
  style,
  ...props
}) => {
  const cardClassName = [
    "mosaic-card",
    `mosaic-card--padding-${padding}`,
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={cardClassName} style={style} {...props}>
      {children}
    </div>
  );
};
