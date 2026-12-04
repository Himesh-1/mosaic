"use client";

import React, { useState, useRef, useEffect } from "react";
import {
  X,
  Camera,
  UploadCloud,
  Check,
  AlertCircle,
  Copy,
  Link as LinkIcon,
  Sparkles,
  Users,
  Shield,
  FileCheck,
} from "lucide-react";
import { api, WeddingFunction, PhotographerMemberResponse } from "../../lib/api";
import { useToast } from "../../context/ToastContext";

interface PhotographerWorkspaceModalProps {
  isOpen: boolean;
  onClose: () => void;
  spaceId: string;
  functions: WeddingFunction[];
  onUploadBatchComplete?: () => void;
}

interface BulkUploadItem {
  file: File;
  previewUrl: string;
  status: "queued" | "uploading" | "done" | "error";
  progress: number;
}

export function PhotographerWorkspaceModal({
  isOpen,
  onClose,
  spaceId,
  functions,
  onUploadBatchComplete,
}: PhotographerWorkspaceModalProps) {
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [selectedFunctionId, setSelectedFunctionId] = useState<string>("");
  const [photographerCredit, setPhotographerCredit] = useState<string>("Studio Pro Lens");
  const [commonCaption, setCommonCaption] = useState<string>("");
  const [items, setItems] = useState<BulkUploadItem[]>([]);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [photographerLink, setPhotographerLink] = useState<string>("");
  const [isGeneratingLink, setIsGeneratingLink] = useState<boolean>(false);
  const [photographers, setPhotographers] = useState<PhotographerMemberResponse[]>([]);

  useEffect(() => {
    if (!isOpen || !spaceId) return;

    // Load active photographers
    api.getPhotographers(spaceId)
      .then((res) => setPhotographers(res.photographers || []))
      .catch(() => {});
  }, [isOpen, spaceId]);

  if (!isOpen) return null;

  const handleFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const newItems: BulkUploadItem[] = [];

    for (let i = 0; i < fileList.length; i++) {
      const file = fileList[i];
      if (!file.type.startsWith("image/") && !file.type.startsWith("video/")) continue;
      newItems.push({
        file,
        previewUrl: URL.createObjectURL(file),
        status: "queued",
        progress: 0,
      });
    }

    setItems((prev) => [...prev, ...newItems]);
  };

  const generateInviteLink = async () => {
    setIsGeneratingLink(true);
    try {
      const res = await api.createPhotographerInvite(spaceId);
      const fullUrl = `${window.location.origin}${res.invite_url}`;
      setPhotographerLink(fullUrl);
      await navigator.clipboard.writeText(fullUrl);
      showToast("Photographer access link copied to clipboard!", "success");
    } catch (err: any) {
      showToast(err.message || "Failed to generate invite link", "error");
    } finally {
      setIsGeneratingLink(false);
    }
  };

  const handleStartBulkUpload = async () => {
    if (items.length === 0 || isProcessing) return;
    setIsProcessing(true);

    const credit = photographerCredit.trim() || "Official Photographer";
    let completedCount = 0;

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (it.status === "done") continue;

      try {
        setItems((prev) => {
          const copy = [...prev];
          copy[i].status = "uploading";
          copy[i].progress = 25;
          return copy;
        });

        // 1. Sign
        const sign = await api.signUpload(spaceId, {
          original_name: it.file.name,
          mime_type: it.file.type || "application/octet-stream",
          size_bytes: it.file.size,
          client_mutation_id: `photo-bulk-${Date.now()}-${i}`,
          function_id: selectedFunctionId || undefined,
          caption: commonCaption.trim() || undefined,
          is_photographer: true,
          author_name: credit,
        });

        setItems((prev) => {
          const copy = [...prev];
          copy[i].progress = 60;
          return copy;
        });

        // 2. PUT
        const res = await fetch(sign.upload_url, {
          method: sign.method || "PUT",
          headers: {
            ...(sign.headers || {}),
            "Content-Type": it.file.type,
          },
          body: it.file,
        });

        if (!res.ok) throw new Error("Upload PUT failed");

        // 3. Complete
        await api.completeUpload(spaceId, sign.asset_id, {
          client_mutation_id: `photo-bulk-comp-${Date.now()}-${i}`,
          function_id: selectedFunctionId || undefined,
          caption: commonCaption.trim() || undefined,
          is_photographer: true,
          author_name: credit,
        });

        setItems((prev) => {
          const copy = [...prev];
          copy[i].status = "done";
          copy[i].progress = 100;
          return copy;
        });
        completedCount++;
      } catch (err) {
        setItems((prev) => {
          const copy = [...prev];
          copy[i].status = "error";
          return copy;
        });
      }
    }

    setIsProcessing(false);
    showToast(`📸 Successfully preserved ${completedCount} photographer shots in high quality!`, "success");
    if (onUploadBatchComplete) onUploadBatchComplete();
  };

  const doneCount = items.filter((it) => it.status === "done").length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="photographer-workspace-title"
      className="mosaic-modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isProcessing) onClose();
      }}
    >
      <div
        className="mosaic-modal-panel"
        style={{
          maxWidth: "680px",
          maxHeight: "92vh",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        {/* Header */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "18px 24px",
            borderBottom: "1px solid var(--mosaic-color-border-subtle)",
            background: "linear-gradient(90deg, var(--mosaic-color-status-warning-subtle) 0%, var(--mosaic-color-surface-base) 100%)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <div
              style={{
                width: "36px",
                height: "36px",
                borderRadius: "8px",
                backgroundColor: "var(--mosaic-color-status-warning-subtle)",
                border: "1px solid var(--mosaic-color-border-strong)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "var(--mosaic-color-status-warning)",
              }}
            >
              <Camera size={20} aria-hidden="true" />
            </div>
            <div>
              <h2 id="photographer-workspace-title" style={{ fontSize: "1.125rem", fontWeight: 700, margin: 0, color: "var(--mosaic-color-text-primary)" }}>
                Photographer Workspace
              </h2>
              <p style={{ fontSize: "0.75rem", color: "var(--mosaic-color-text-secondary)", margin: "2px 0 0" }}>
                High-throughput bulk uploads with original resolution preservation
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isProcessing}
            aria-label="Close photographer workspace"
            className="mosaic-clear-icon-btn"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div style={{ padding: "20px 24px", overflowY: "auto", display: "flex", flexDirection: "column", gap: "18px" }}>
          {/* Quick Photographer Invite Bar */}
          <div
            style={{
              padding: "12px 16px",
              borderRadius: "10px",
              backgroundColor: "var(--mosaic-color-status-warning-subtle)",
              border: "1px solid var(--mosaic-color-border-strong)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: "10px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <Shield size={16} style={{ color: "var(--mosaic-color-status-warning)" }} aria-hidden="true" />
              <span style={{ fontSize: "0.8125rem", color: "var(--mosaic-color-text-primary)", fontWeight: 600 }}>
                Invite additional photographers or second shooters:
              </span>
            </div>

            <button
              type="button"
              onClick={generateInviteLink}
              disabled={isGeneratingLink}
              style={{
                padding: "6px 12px",
                borderRadius: "6px",
                backgroundColor: "var(--mosaic-color-brand-primary)",
                color: "#ffffff",
                fontWeight: 700,
                fontSize: "0.75rem",
                border: "none",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: "6px",
              }}
            >
              <Copy size={13} aria-hidden="true" />
              <span>{isGeneratingLink ? "Copying..." : "Copy Photographer Link"}</span>
            </button>
          </div>

          {/* Batch Meta Configuration */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
              gap: "14px",
            }}
          >
            <div>
              <label style={{ display: "block", fontSize: "0.8125rem", fontWeight: 600, color: "var(--mosaic-color-text-secondary)", marginBottom: "6px" }}>
                Ceremony / Function Assignment
              </label>
              <select
                value={selectedFunctionId}
                onChange={(e) => setSelectedFunctionId(e.target.value)}
                style={{
                  width: "100%",
                  padding: "10px 12px",
                  borderRadius: "8px",
                  backgroundColor: "var(--mosaic-color-surface-subtle)",
                  border: "1px solid var(--mosaic-color-border-subtle)",
                  color: "var(--mosaic-color-text-primary)",
                  fontSize: "0.875rem",
                }}
              >
                <option value="">✨ General / All Ceremonies</option>
                {functions.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label style={{ display: "block", fontSize: "0.8125rem", fontWeight: 600, color: "var(--mosaic-color-text-secondary)", marginBottom: "6px" }}>
                Studio / Photographer Credit
              </label>
              <input
                type="text"
                value={photographerCredit}
                onChange={(e) => setPhotographerCredit(e.target.value)}
                placeholder="e.g. Dream Weddings Photography"
                style={{
                  width: "100%",
                  boxSizing: "border-box",
                  padding: "10px 12px",
                  borderRadius: "8px",
                  backgroundColor: "var(--mosaic-color-surface-subtle)",
                  border: "1px solid var(--mosaic-color-border-subtle)",
                  color: "var(--mosaic-color-text-primary)",
                  fontSize: "0.875rem",
                }}
              />
            </div>
          </div>

          <div>
            <label style={{ display: "block", fontSize: "0.8125rem", fontWeight: 600, color: "var(--mosaic-color-text-secondary)", marginBottom: "6px" }}>
              Batch Caption (Optional)
            </label>
            <input
              type="text"
              value={commonCaption}
              onChange={(e) => setCommonCaption(e.target.value)}
              placeholder="e.g. High-res highlights from the evening reception"
              style={{
                width: "100%",
                boxSizing: "border-box",
                padding: "10px 12px",
                borderRadius: "8px",
                backgroundColor: "var(--mosaic-color-surface-subtle)",
                border: "1px solid var(--mosaic-color-border-subtle)",
                color: "var(--mosaic-color-text-primary)",
                fontSize: "0.875rem",
              }}
            />
          </div>

          {/* Bulk Dropzone */}
          <div
            onClick={() => fileInputRef.current?.click()}
            style={{
              borderRadius: "12px",
              border: "2px dashed var(--mosaic-color-border-strong)",
              backgroundColor: "var(--mosaic-color-surface-subtle)",
              padding: "30px 20px",
              textAlign: "center",
              cursor: isProcessing ? "not-allowed" : "pointer",
              transition: "border-color 0.2s ease",
            }}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/*,video/*"
              style={{ display: "none" }}
              onChange={(e) => handleFiles(e.target.files)}
            />

            <UploadCloud size={36} style={{ color: "var(--mosaic-color-brand-primary)", margin: "0 auto 10px" }} aria-hidden="true" />
            <div style={{ fontWeight: 700, fontSize: "1rem", color: "var(--mosaic-color-text-primary)" }}>
              Drag &amp; Drop or Select High-Res Media
            </div>
            <p style={{ fontSize: "0.75rem", color: "var(--mosaic-color-text-secondary)", margin: "4px 0 0" }}>
              Select 10, 50, or 100+ raw/full-quality images and video clips simultaneously
            </p>
          </div>

          {/* Queue & Progress Grid */}
          {items.length > 0 && (
            <div>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "10px" }}>
                <span style={{ fontSize: "0.875rem", fontWeight: 700, color: "var(--mosaic-color-text-primary)" }}>
                  Queue: {items.length} Files ({doneCount} uploaded)
                </span>
                {!isProcessing && (
                  <button
                    type="button"
                    onClick={() => setItems([])}
                    style={{ background: "none", border: "none", color: "var(--mosaic-color-text-muted)", fontSize: "0.75rem", cursor: "pointer" }}
                  >
                    Clear queue
                  </button>
                )}
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fill, minmax(70px, 1fr))",
                  gap: "8px",
                  maxHeight: "180px",
                  overflowY: "auto",
                  padding: "4px",
                }}
              >
                {items.map((it, idx) => (
                  <div
                    key={idx}
                    style={{
                      position: "relative",
                      aspectRatio: "1/1",
                      borderRadius: "6px",
                      overflow: "hidden",
                      backgroundColor: "var(--mosaic-color-surface-sunken)",
                    }}
                  >
                    <img src={it.previewUrl} alt="thumb" style={{ width: "100%", height: "100%", objectFit: "cover" }} />

                    {it.status === "uploading" && (
                      <div
                        style={{
                          position: "absolute",
                          inset: 0,
                          backgroundColor: "rgba(0,0,0,0.65)",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontSize: "0.75rem",
                          color: "#ffffff",
                          fontWeight: 700,
                        }}
                      >
                        {it.progress}%
                      </div>
                    )}

                    {it.status === "done" && (
                      <div
                        style={{
                          position: "absolute",
                          inset: 0,
                          backgroundColor: "rgba(21, 128, 61, 0.72)",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          color: "#FFFFFF",
                        }}
                      >
                        <Check size={18} />
                      </div>
                    )}

                    {it.status === "error" && (
                      <div
                        style={{
                          position: "absolute",
                          inset: 0,
                          backgroundColor: "rgba(185, 28, 28, 0.75)",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          color: "#FFFFFF",
                        }}
                      >
                        <AlertCircle size={18} />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div
          style={{
            padding: "16px 24px",
            borderTop: "1px solid var(--mosaic-color-border-subtle)",
            display: "flex",
            justifyContent: "flex-end",
            gap: "12px",
            backgroundColor: "var(--mosaic-color-surface-subtle)",
          }}
        >
          <button
            type="button"
            onClick={onClose}
            disabled={isProcessing}
            style={{
              padding: "10px 18px",
              borderRadius: "8px",
              backgroundColor: "var(--mosaic-color-surface-base)",
              border: "1px solid var(--mosaic-color-border-subtle)",
              color: "var(--mosaic-color-text-primary)",
              fontSize: "0.875rem",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={handleStartBulkUpload}
            disabled={items.length === 0 || isProcessing}
            style={{
              padding: "10px 22px",
              borderRadius: "8px",
              background: items.length === 0 || isProcessing ? "var(--mosaic-color-action-disabled)" : "var(--mosaic-gradient-brand)",
              border: "none",
              color: items.length === 0 || isProcessing ? "var(--mosaic-color-action-disabled-text)" : "#FFFFFF",
              fontSize: "0.875rem",
              fontWeight: 700,
              cursor: items.length === 0 || isProcessing ? "not-allowed" : "pointer",
              display: "flex",
              alignItems: "center",
              gap: "8px",
              boxShadow: items.length === 0 || isProcessing ? "none" : "var(--mosaic-shadow-sm)",
            }}
          >
            <Camera size={16} aria-hidden="true" />
            <span>
              {isProcessing
                ? `Preserving (${doneCount}/${items.length})...`
                : `Upload ${items.length} Original-Quality Shots`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
