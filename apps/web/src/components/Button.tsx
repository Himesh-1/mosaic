"use client";

import React from "react";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "ghost" | "subtle" | "danger" | "success";
  size?: "sm" | "md" | "lg";
  isLoading?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  children,
  variant = "primary",
  size = "md",
  isLoading = false,
  disabled,
  className,
  style,
  ...props
}) => {
  const buttonClassName = [
    "mosaic-button",
    `mosaic-button--${variant}`,
    `mosaic-button--${size}`,
    isLoading ? "is-loading" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button
      disabled={disabled || isLoading}
      className={buttonClassName}
      aria-busy={isLoading || undefined}
      style={style}
      {...props}
    >
      {isLoading && (
        <span className="mosaic-button__spinner" aria-hidden="true" />
      )}
      {children}
    </button>
  );
};
