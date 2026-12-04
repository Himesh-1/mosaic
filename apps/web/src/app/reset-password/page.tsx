"use client";

import React, { useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { Lock, ArrowLeft, CheckCircle2 } from "lucide-react";
import { api } from "../../lib/api";
import { Button } from "../../components/Button";

function ResetPasswordContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const token = searchParams?.get("token") || "";

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) {
      setError("Reset token is missing or invalid.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setError(null);
    setIsLoading(true);

    try {
      await api.confirmPasswordReset({ token, new_password: password });
      setIsSuccess(true);
    } catch (err: any) {
      setError(err.message || "Failed to reset password. The link may have expired.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "var(--mosaic-color-surface-subtle)",
        padding: "var(--mosaic-space-4)",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: "420px",
          backgroundColor: "var(--mosaic-color-surface-base)",
          borderRadius: "var(--mosaic-radius-lg)",
          boxShadow: "var(--mosaic-shadow-md)",
          padding: "var(--mosaic-space-8) var(--mosaic-space-6)",
          border: "1px solid var(--mosaic-color-border-subtle)",
        }}
      >
        <Link
          href="/login"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "6px",
            fontSize: "0.875rem",
            color: "var(--mosaic-color-text-secondary)",
            textDecoration: "none",
            marginBottom: "var(--mosaic-space-6)",
          }}
        >
          <ArrowLeft size={16} />
          <span>Back to login</span>
        </Link>

        {isSuccess ? (
          <div style={{ textAlign: "center" }}>
            <CheckCircle2
              size={48}
              color="var(--mosaic-color-status-success)"
              style={{ margin: "0 auto 16px auto" }}
            />
            <h1
              style={{
                fontSize: "1.25rem",
                fontWeight: 700,
                marginBottom: "8px",
              }}
            >
              Password updated!
            </h1>
            <p
              style={{
                fontSize: "0.875rem",
                color: "var(--mosaic-color-text-secondary)",
                lineHeight: 1.5,
                marginBottom: "var(--mosaic-space-6)",
              }}
            >
              Your password has been successfully reset. You can now log in with your new password.
            </p>
            <Link href="/login">
              <Button variant="primary" size="md" style={{ width: "100%" }}>
                Log In
              </Button>
            </Link>
          </div>
        ) : (
          <div>
            <div style={{ marginBottom: "var(--mosaic-space-6)" }}>
              <h1
                style={{
                  fontSize: "1.5rem",
                  fontWeight: 800,
                  marginBottom: "8px",
                  color: "var(--mosaic-color-text-primary)",
                }}
              >
                Set new password
              </h1>
              <p
                style={{
                  fontSize: "0.875rem",
                  color: "var(--mosaic-color-text-secondary)",
                  lineHeight: 1.5,
                }}
              >
                Choose a secure password of at least 8 characters.
              </p>
            </div>

            {error && (
              <div
                role="alert"
                style={{
                  padding: "10px 14px",
                  borderRadius: "var(--mosaic-radius-sm)",
                  backgroundColor: "var(--mosaic-color-status-danger-subtle)",
                  color: "var(--mosaic-color-status-danger)",
                  fontSize: "0.875rem",
                  marginBottom: "var(--mosaic-space-4)",
                }}
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit}>
              <div style={{ marginBottom: "var(--mosaic-space-4)" }}>
                <label
                  htmlFor="password"
                  style={{
                    display: "block",
                    fontSize: "0.875rem",
                    fontWeight: 600,
                    marginBottom: "6px",
                    color: "var(--mosaic-color-text-secondary)",
                  }}
                >
                  New Password
                </label>
                <div style={{ position: "relative" }}>
                  <input
                    id="password"
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    style={{
                      width: "100%",
                      padding: "10px 12px 10px 38px",
                      borderRadius: "var(--mosaic-radius-md)",
                      border: "1px solid var(--mosaic-color-border-default)",
                      backgroundColor: "var(--mosaic-color-surface-base)",
                      fontSize: "0.9375rem",
                    }}
                  />
                  <Lock
                    size={18}
                    color="var(--mosaic-color-text-muted)"
                    style={{
                      position: "absolute",
                      left: "12px",
                      top: "50%",
                      transform: "translateY(-50%)",
                    }}
                  />
                </div>
              </div>

              <div style={{ marginBottom: "var(--mosaic-space-6)" }}>
                <label
                  htmlFor="confirmPassword"
                  style={{
                    display: "block",
                    fontSize: "0.875rem",
                    fontWeight: 600,
                    marginBottom: "6px",
                    color: "var(--mosaic-color-text-secondary)",
                  }}
                >
                  Confirm New Password
                </label>
                <div style={{ position: "relative" }}>
                  <input
                    id="confirmPassword"
                    type="password"
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repeat password"
                    style={{
                      width: "100%",
                      padding: "10px 12px 10px 38px",
                      borderRadius: "var(--mosaic-radius-md)",
                      border: "1px solid var(--mosaic-color-border-default)",
                      backgroundColor: "var(--mosaic-color-surface-base)",
                      fontSize: "0.9375rem",
                    }}
                  />
                  <Lock
                    size={18}
                    color="var(--mosaic-color-text-muted)"
                    style={{
                      position: "absolute",
                      left: "12px",
                      top: "50%",
                      transform: "translateY(-50%)",
                    }}
                  />
                </div>
              </div>

              <Button
                type="submit"
                variant="primary"
                size="lg"
                isLoading={isLoading}
                style={{ width: "100%" }}
              >
                Reset Password
              </Button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div>Loading...</div>}>
      <ResetPasswordContent />
    </Suspense>
  );
}
