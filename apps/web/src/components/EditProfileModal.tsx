"use client";

import React, { useState, useEffect } from "react";
import { X, Plus, Trash2, Shield, Globe, Lock, Loader2 } from "lucide-react";
import { UserProfile, UpdateProfileRequest } from "@mosaic/contracts";
import { api } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { Button } from "./Button";

interface EditProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUpdated?: (updated: UserProfile) => void;
}

export const EditProfileModal: React.FC<EditProfileModalProps> = ({
  isOpen,
  onClose,
  onUpdated,
}) => {
  const { user, updateProfile } = useAuth();
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [bio, setBio] = useState("");
  const [skillInput, setSkillInput] = useState("");
  const [skills, setSkills] = useState<string[]>([]);
  const [interestInput, setInterestInput] = useState("");
  const [interests, setInterests] = useState<string[]>([]);
  const [linkInput, setLinkInput] = useState("");
  const [links, setLinks] = useState<string[]>([]);
  const [isPrivate, setIsPrivate] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      setDisplayName(user.display_name || "");
      setUsername(user.username || "");
      setBio(user.bio || "");
      setSkills(user.skills || []);
      setInterests(user.interests || []);
      setLinks(user.links || []);
      setIsPrivate(user.is_private || false);
    }
  }, [user, isOpen]);

  if (!isOpen) return null;

  const handleAddSkill = () => {
    const val = skillInput.trim();
    if (val && !skills.includes(val)) {
      setSkills([...skills, val]);
      setSkillInput("");
    }
  };

  const handleRemoveSkill = (skill: string) => {
    setSkills(skills.filter((s) => s !== skill));
  };

  const handleAddInterest = () => {
    const val = interestInput.trim();
    if (val && !interests.includes(val)) {
      setInterests([...interests, val]);
      setInterestInput("");
    }
  };

  const handleRemoveInterest = (interest: string) => {
    setInterests(interests.filter((i) => i !== interest));
  };

  const handleAddLink = () => {
    const val = linkInput.trim();
    if (val && !links.includes(val)) {
      setLinks([...links, val]);
      setLinkInput("");
    }
  };

  const handleRemoveLink = (link: string) => {
    setLinks(links.filter((l) => l !== link));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) {
      setError("Display name is required.");
      return;
    }

    setIsSubmitting(true);
    setError(null);

    const payload: UpdateProfileRequest = {
      display_name: displayName.trim(),
      bio: bio.trim(),
      skills,
      interests,
      links,
      is_private: isPrivate,
    };

    if (username.trim()) {
      payload.username = username.trim().toLowerCase().replace(/^@/, "");
    }

    try {
      const updated = await updateProfile(payload);
      onUpdated?.(updated);
      onClose();
    } catch (err: any) {
      setError(err.message || "Failed to update profile.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: "var(--mosaic-z-modal, 1000)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "rgba(0, 0, 0, 0.65)",
        backdropFilter: "blur(6px)",
        padding: "16px",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: "540px",
          maxHeight: "90vh",
          overflowY: "auto",
          background: "var(--mosaic-color-surface)",
          borderRadius: "var(--mosaic-radius-lg)",
          boxShadow: "var(--mosaic-shadow-xl)",
          border: "1px solid var(--mosaic-color-border-subtle)",
          padding: "24px",
          position: "relative",
        }}
      >
        <button
          onClick={onClose}
          aria-label="Close modal"
          style={{
            position: "absolute",
            top: "16px",
            right: "16px",
            background: "transparent",
            border: "none",
            color: "var(--mosaic-color-text-secondary)",
            cursor: "pointer",
            padding: "4px",
          }}
        >
          <X size={20} />
        </button>

        <h2 style={{ fontSize: "1.25rem", fontWeight: 700, margin: "0 0 16px" }}>
          Edit Profile
        </h2>

        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <div>
            <label style={{ display: "block", fontSize: "0.8125rem", fontWeight: 600, marginBottom: "6px" }}>
              Display Name
            </label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              required
              style={{
                width: "100%",
                padding: "8px 12px",
                borderRadius: "var(--mosaic-radius-md)",
                border: "1px solid var(--mosaic-color-border-subtle)",
                background: "var(--mosaic-color-surface-sunken)",
                color: "var(--mosaic-color-text-primary)",
                fontSize: "0.9375rem",
              }}
            />
          </div>

          <div>
            <label style={{ display: "block", fontSize: "0.8125rem", fontWeight: 600, marginBottom: "6px" }}>
              Username Handle (@)
            </label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))}
              placeholder="username"
              maxLength={30}
              style={{
                width: "100%",
                padding: "8px 12px",
                borderRadius: "var(--mosaic-radius-md)",
                border: "1px solid var(--mosaic-color-border-subtle)",
                background: "var(--mosaic-color-surface-sunken)",
                color: "var(--mosaic-color-text-primary)",
                fontSize: "0.9375rem",
              }}
            />
          </div>

          <div>
            <label style={{ display: "block", fontSize: "0.8125rem", fontWeight: 600, marginBottom: "6px" }}>
              Bio
            </label>
            <textarea
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Share what you build, love doing, or are exploring..."
              rows={3}
              style={{
                width: "100%",
                padding: "8px 12px",
                borderRadius: "var(--mosaic-radius-md)",
                border: "1px solid var(--mosaic-color-border-subtle)",
                background: "var(--mosaic-color-surface-sunken)",
                color: "var(--mosaic-color-text-primary)",
                fontSize: "0.9375rem",
                resize: "vertical",
              }}
            />
          </div>

          {/* Skills */}
          <div>
            <label style={{ display: "block", fontSize: "0.8125rem", fontWeight: 600, marginBottom: "6px" }}>
              Skills & Tech Stack
            </label>
            <div style={{ display: "flex", gap: "8px", marginBottom: "8px" }}>
              <input
                type="text"
                value={skillInput}
                onChange={(e) => setSkillInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddSkill();
                  }
                }}
                placeholder="e.g. React, Python, UI/UX"
                style={{
                  flex: 1,
                  padding: "8px 12px",
                  borderRadius: "var(--mosaic-radius-md)",
                  border: "1px solid var(--mosaic-color-border-subtle)",
                  background: "var(--mosaic-color-surface-sunken)",
                  color: "var(--mosaic-color-text-primary)",
                  fontSize: "0.875rem",
                }}
              />
              <Button variant="secondary" size="sm" type="button" onClick={handleAddSkill}>
                <Plus size={16} /> Add
              </Button>
            </div>
            {skills.length > 0 && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                {skills.map((s) => (
                  <span
                    key={s}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "4px",
                      background: "var(--mosaic-color-brand-subtle)",
                      color: "var(--mosaic-color-brand-primary)",
                      padding: "4px 8px",
                      borderRadius: "999px",
                      fontSize: "0.8125rem",
                      fontWeight: 600,
                    }}
                  >
                    {s}
                    <button
                      type="button"
                      onClick={() => handleRemoveSkill(s)}
                      style={{ background: "none", border: "none", cursor: "pointer", padding: 0, color: "inherit" }}
                    >
                      <X size={12} />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Links */}
          <div>
            <label style={{ display: "block", fontSize: "0.8125rem", fontWeight: 600, marginBottom: "6px" }}>
              Links & Socials
            </label>
            <div style={{ display: "flex", gap: "8px", marginBottom: "8px" }}>
              <input
                type="text"
                value={linkInput}
                onChange={(e) => setLinkInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddLink();
                  }
                }}
                placeholder="https://github.com/yourname"
                style={{
                  flex: 1,
                  padding: "8px 12px",
                  borderRadius: "var(--mosaic-radius-md)",
                  border: "1px solid var(--mosaic-color-border-subtle)",
                  background: "var(--mosaic-color-surface-sunken)",
                  color: "var(--mosaic-color-text-primary)",
                  fontSize: "0.875rem",
                }}
              />
              <Button variant="secondary" size="sm" type="button" onClick={handleAddLink}>
                <Plus size={16} /> Add
              </Button>
            </div>
            {links.length > 0 && (
              <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                {links.map((link) => (
                  <div
                    key={link}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      padding: "4px 8px",
                      borderRadius: "var(--mosaic-radius-sm)",
                      background: "var(--mosaic-color-surface-sunken)",
                      fontSize: "0.8125rem",
                    }}
                  >
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {link}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveLink(link)}
                      style={{ background: "none", border: "none", cursor: "pointer", color: "var(--mosaic-color-text-muted)" }}
                    >
                      <X size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Privacy Toggle */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "12px",
              borderRadius: "var(--mosaic-radius-md)",
              background: "var(--mosaic-color-surface-sunken)",
              marginTop: "4px",
            }}
          >
            <div>
              <div style={{ fontWeight: 600, fontSize: "0.875rem", display: "flex", alignItems: "center", gap: "6px" }}>
                {isPrivate ? <Lock size={15} /> : <Globe size={15} />}
                {isPrivate ? "Private Account" : "Public Account"}
              </div>
              <p style={{ margin: "2px 0 0", fontSize: "0.75rem", color: "var(--mosaic-color-text-secondary)" }}>
                {isPrivate
                  ? "Follow requests require your manual approval."
                  : "Anyone can follow and view your attended public spaces."}
              </p>
            </div>
            <input
              type="checkbox"
              checked={isPrivate}
              onChange={(e) => setIsPrivate(e.target.checked)}
              style={{ width: "18px", height: "18px", cursor: "pointer" }}
            />
          </div>

          {error && (
            <div
              style={{
                padding: "10px",
                borderRadius: "var(--mosaic-radius-sm)",
                background: "rgba(239, 68, 68, 0.1)",
                color: "var(--mosaic-color-status-error)",
                fontSize: "0.8125rem",
              }}
            >
              {error}
            </div>
          )}

          <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "12px" }}>
            <Button variant="ghost" type="button" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" isLoading={isSubmitting}>
              Save Profile
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
