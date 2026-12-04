"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "../../context/AuthContext";
import { Header } from "../../components/Header";
import { Button } from "../../components/Button";
import { ClaimUsernameModal } from "../../components/ClaimUsernameModal";
import { EditProfileModal } from "../../components/EditProfileModal";
import { Sparkles, LogIn, User, Edit3 } from "lucide-react";
import { Avatar } from "../../components/Avatar";

export default function CurrentUserProfilePage() {
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const [isClaimModalOpen, setIsClaimModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);

  useEffect(() => {
    if (!isLoading && user?.username) {
      router.replace(`/${user.username}`);
    }
  }, [user, isLoading, router]);

  if (isLoading) {
    return (
      <div className="mosaic-shell" style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
        <Header />
        <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", color: "var(--mosaic-color-text-muted)" }}>
          Loading profile...
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mosaic-shell" style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
        <Header />
        <main className="mosaic-page-main mosaic-page-main--narrow" style={{ textAlign: "center", paddingTop: "64px" }}>
          <div className="mosaic-empty-state">
            <div className="mosaic-empty-state-icon">
              <User size={28} aria-hidden="true" />
            </div>
            <h1 style={{ fontSize: "1.5rem", fontWeight: 700, marginBottom: "8px", color: "var(--mosaic-color-text-primary)" }}>Sign in to view your profile</h1>
            <p style={{ color: "var(--mosaic-color-text-secondary)", marginBottom: "24px", fontSize: "0.9375rem" }}>
              Access your spaces, manage your @handle, and share your profile with friends.
            </p>
            <Button variant="primary" onClick={() => router.push("/create?auth=1")}>
              <LogIn size={16} aria-hidden="true" /> Sign in
            </Button>
          </div>
        </main>
      </div>
    );
  }

  // User logged in without username yet
  return (
    <div className="mosaic-shell" style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <Header />
      <main className="mosaic-page-main mosaic-page-main--narrow">
        <div
          style={{
            background: "linear-gradient(135deg, var(--mosaic-color-brand-subtle), var(--mosaic-color-brand-lavender-subtle))",
            border: "1px solid var(--mosaic-color-border-strong)",
            borderRadius: "var(--mosaic-radius-card)",
            padding: "24px",
            textAlign: "center",
            marginBottom: "24px",
          }}
        >
          <div
            style={{
              width: "48px",
              height: "48px",
              borderRadius: "50%",
              background: "var(--mosaic-color-brand-primary)",
              color: "#ffffff",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              marginBottom: "12px",
            }}
          >
            <Sparkles size={24} aria-hidden="true" />
          </div>
          <h2 style={{ fontSize: "1.25rem", fontWeight: 800, margin: "0 0 6px", color: "var(--mosaic-color-text-primary)" }}>
            Claim your unique @username
          </h2>
          <p style={{ color: "var(--mosaic-color-text-secondary)", fontSize: "0.875rem", maxWidth: "420px", margin: "0 auto 16px" }}>
            Get your public handle so teammates, event organizers, and friends can easily discover and follow you.
          </p>
          <Button variant="primary" onClick={() => setIsClaimModalOpen(true)}>
            Claim Your Handle Now
          </Button>
        </div>

        <div className="mosaic-panel" style={{ padding: "24px" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "20px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
              <Avatar name={user.display_name} size="lg" />
              <div>
                <h2 style={{ fontSize: "1.25rem", fontWeight: 700, margin: 0 }}>{user.display_name}</h2>
                <div style={{ color: "var(--mosaic-color-text-muted)", fontSize: "0.875rem" }}>
                  {user.email || "Guest Account"}
                </div>
              </div>
            </div>
            <Button variant="secondary" size="sm" onClick={() => setIsEditModalOpen(true)}>
              <Edit3 size={15} /> Edit Profile
            </Button>
          </div>

          {user.bio ? (
            <p style={{ color: "var(--mosaic-color-text-primary)", fontSize: "0.9375rem", lineHeight: 1.6 }}>
              {user.bio}
            </p>
          ) : (
            <p style={{ color: "var(--mosaic-color-text-muted)", fontSize: "0.875rem", fontStyle: "italic" }}>
              No bio added yet. Click &quot;Edit Profile&quot; to add a bio, skills, and links.
            </p>
          )}
        </div>
      </main>

      <ClaimUsernameModal
        isOpen={isClaimModalOpen}
        onClose={() => setIsClaimModalOpen(false)}
        onClaimed={(username) => router.push(`/${username}`)}
      />

      <EditProfileModal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
      />
    </div>
  );
}
