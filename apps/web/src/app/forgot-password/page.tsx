"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Mail, ArrowLeft, CheckCircle2 } from "lucide-react";
import { api } from "../../lib/api";
import { Button } from "../../components/Button";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;

    setError(null);
    setIsLoading(true);

    try {
      await api.requestPasswordReset({ email });
      setIsSubmitted(true);
    } catch (err: any) {
      setError(err.message || "Failed to send password reset request.");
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

        {isSubmitted ? (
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
              Check your inbox
            </h1>
            <p
              style={{
                fontSize: "0.875rem",
                color: "var(--mosaic-color-text-secondary)",
                lineHeight: 1.5,
                marginBottom: "var(--mosaic-space-6)",
              }}
            >
              If an account exists for <strong>{email}</strong>, you will receive password reset instructions.
            </p>
            <Link href="/login">
              <Button variant="primary" size="md" style={{ width: "100%" }}>
                Return to Login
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
                Reset password
              </h1>
              <p
                style={{
                  fontSize: "0.875rem",
                  color: "var(--mosaic-color-text-secondary)",
                  lineHeight: 1.5,
                }}
              >
                Enter your email address and we will send you a link to reset your password.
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
              <div style={{ marginBottom: "var(--mosaic-space-5)" }}>
                <label
                  htmlFor="email"
                  style={{
                    display: "block",
                    fontSize: "0.875rem",
                    fontWeight: 600,
                    marginBottom: "6px",
                    color: "var(--mosaic-color-text-secondary)",
                  }}
                >
                  Email address
                </label>
                <div style={{ position: "relative" }}>
                  <input
                    id="email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    style={{
                      width: "100%",
                      padding: "10px 12px 10px 38px",
                      borderRadius: "var(--mosaic-radius-md)",
                      border: "1px solid var(--mosaic-color-border-default)",
                      backgroundColor: "var(--mosaic-color-surface-base)",
                      fontSize: "0.9375rem",
                    }}
                  />
                  <Mail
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
                Send reset link
              </Button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
