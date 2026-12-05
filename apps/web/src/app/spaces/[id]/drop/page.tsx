"use client";

import React, { Suspense, useEffect, useState, useRef } from "react";
import { useParams, useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  Camera,
  UploadCloud,
  Check,
  Sparkles,
  Heart,
  ArrowRight,
  X,
  Tv,
  Image as ImageIcon,
  PartyPopper,
  AlertCircle,
} from "lucide-react";
import { api, WeddingFunction } from "../../../../lib/api";
import { Button } from "../../../../components/Button";
import { ConfettiCanvas, triggerConfetti } from "../../../../components/ConfettiCanvas";
import { useToast } from "../../../../context/ToastContext";
import { useAuth } from "../../../../context/AuthContext";

interface UploadItem {
  file: File;
  previewUrl: string;
  status: "pending" | "uploading" | "done" | "error";
  progress: number;
  caption: string;
  assetId?: string;
}

function WeddingGuestDropPageContent() {
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();
  const spaceId = params?.id as string;
  const tokenParam = searchParams.get("token");
  const functionParam = searchParams.get("f"); // slug or id

  const { user, refresh, guestLogin } = useAuth();
  const { showToast } = useToast();

  const [space, setSpace] = useState<any>(null);
  const [functions, setFunctions] = useState<WeddingFunction[]>([]);
  const [selectedFunctionId, setSelectedFunctionId] = useState<string>("");
  const [guestName, setGuestName] = useState<string>("");
  const [hasEnteredName, setHasEnteredName] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [showConfetti, setShowConfetti] = useState<boolean>(false);
  const [uploads, setUploads] = useState<UploadItem[]>([]);
  const [completedUploads, setCompletedUploads] = useState<Array<{ id: string; url: string; name: string }>>([]);
  const [globalWish, setGlobalWish] = useState<string>("");
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // 1. Initial Load: Fetch Space info & Wedding Functions
  useEffect(() => {
    let isMounted = true;
    async function loadData() {
      setIsLoading(true);
      setError(null);
      try {
        // If token provided and user not logged in, join first
        if (tokenParam && !user) {
          try {
            await api.joinSpace(tokenParam, {
              display_name: guestName.trim() || "Wedding Guest",
              role_tag: "Guest",
            });
            await refresh();
          } catch (joinErr: any) {
            console.warn("Auto-join failed:", joinErr);
          }
        }

        // Fetch space metadata
        const spaceData = await api.getSpace(spaceId);
        if (!isMounted) return;
        setSpace(spaceData);

        // Fetch wedding functions
        try {
          const funcsRes = await api.getWeddingFunctions(spaceId);
          if (isMounted) {
            setFunctions(funcsRes.functions || []);
            // Check if URL specifies a function slug or id
            if (functionParam && funcsRes.functions) {
              const matched = funcsRes.functions.find(
                (f) => f.slug.toLowerCase() === functionParam.toLowerCase() || f.id === functionParam
              );
              if (matched) setSelectedFunctionId(matched.id);
            }
          }
        } catch {
          // If no functions created yet, that's okay
        }

        // Populate guest name if logged in
        if (user?.display_name && !user.is_guest) {
          setGuestName(user.display_name);
          setHasEnteredName(true);
        }
      } catch (err: any) {
        if (isMounted) {
          setError(err.message || "Failed to load wedding details. Please check your link or QR code.");
        }
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }

    if (spaceId) {
      loadData();
    }
    return () => {
      isMounted = false;
    };
  }, [spaceId, tokenParam]);

  // Handle file selection
  const handleFilesSelected = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const newItems: UploadItem[] = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (!file.type.startsWith("image/") && !file.type.startsWith("video/")) {
        showToast("Only photo and video files are supported.", "error");
        continue;
      }
      if (file.size > 52428800) {
        showToast(`"${file.name}" exceeds the 50MB limit.`, "error");
        continue;
      }

      newItems.push({
        file,
        previewUrl: URL.createObjectURL(file),
        status: "pending",
        progress: 0,
        caption: "",
      });
    }

    setUploads((prev) => [...prev, ...newItems]);
  };

  const removeUploadItem = (index: number) => {
    setUploads((prev) => {
      const copy = [...prev];
      URL.revokeObjectURL(copy[index].previewUrl);
      copy.splice(index, 1);
      return copy;
    });
  };

  // Upload execution
  const handleUploadAll = async () => {
    if (uploads.length === 0) return;
    setIsUploading(true);
    setError(null);

    const displayName = guestName.trim() || user?.display_name || "Wedding Guest";

    try {
      // 1. If not logged in, create a frictionless guest session
      if (!user) {
        try {
          if (tokenParam) {
            await api.joinSpace(tokenParam, { display_name: displayName, role_tag: "Guest" });
          } else {
            await guestLogin({ display_name: displayName });
          }
          await refresh();
        } catch (authErr: any) {
          console.warn("Guest auth warning:", authErr);
        }
      }

      // 2. Upload each file to S3 via presigned PUT
      const completed: Array<{ id: string; url: string; name: string }> = [];

      for (let i = 0; i < uploads.length; i++) {
        const item = uploads[i];
        if (item.status === "done") continue;

        try {
          // Update status
          setUploads((prev) => {
            const copy = [...prev];
            copy[i].status = "uploading";
            copy[i].progress = 20;
            return copy;
          });

          // Request signed URL
          const signRes = await api.signUpload(spaceId, {
            original_name: item.file.name,
            mime_type: item.file.type || "application/octet-stream",
            size_bytes: item.file.size,
            client_mutation_id: `drop-${Date.now()}-${i}`,
          });

          // Perform PUT
          setUploads((prev) => {
            const copy = [...prev];
            copy[i].progress = 50;
            return copy;
          });

          const putRes = await fetch(signRes.upload_url, {
            method: signRes.method || "PUT",
            headers: {
              ...(signRes.headers || {}),
              "Content-Type": item.file.type,
            },
            body: item.file,
          });

          if (!putRes.ok) {
            throw new Error(`Failed to upload ${item.file.name}`);
          }

          // Complete upload with wedding metadata
          const completeRes = await api.completeUpload(spaceId, signRes.asset_id, {
            client_mutation_id: `drop-complete-${Date.now()}-${i}`,
          });

          setUploads((prev) => {
            const copy = [...prev];
            copy[i].status = "done";
            copy[i].progress = 100;
            copy[i].assetId = signRes.asset_id;
            return copy;
          });

          completed.push({
            id: signRes.asset_id,
            url: completeRes.download_url || completeRes.thumbnail_url || item.previewUrl,
            name: item.file.name,
          });
        } catch (itemErr: any) {
          setUploads((prev) => {
            const copy = [...prev];
            copy[i].status = "error";
            return copy;
          });
          console.error("Item upload failed:", itemErr);
        }
      }

      // 3. If a wish/blessing was written, submit it to the guestbook!
      if (globalWish.trim()) {
        try {
          await api.createWeddingWish(spaceId, {
            author_name: displayName,
            message: globalWish.trim(),
            function_id: selectedFunctionId || undefined,
          });
        } catch (wishErr) {
          console.warn("Guestbook wish submission failed:", wishErr);
        }
      }

      setCompletedUploads((prev) => [...completed, ...prev]);
      triggerConfetti(100);
      showToast(`🎉 Beautiful! Successfully shared ${completed.length} memories!`, "success");

      // Clear pending queue
      setUploads([]);
      setGlobalWish("");
    } catch (err: any) {
      setError(err.message || "Something went wrong while sharing memories. Please try again.");
    } finally {
      setIsUploading(false);
    }
  };

  const selectedFunctionObj = functions.find((f) => f.id === selectedFunctionId);

  return (
    <div
      style={{
        minHeight: "100vh",
        backgroundColor: "#161313",
        color: "#FDFBF7",
        fontFamily: "var(--mosaic-font-sans, system-ui, sans-serif)",
        paddingBottom: "80px",
      }}
    >
      <ConfettiCanvas />

      {/* Celebratory Festive Banner */}
      <div
        style={{
          background: "linear-gradient(135deg, #7A1C20 0%, #B83A4B 50%, #D49E3D 100%)",
          padding: "28px 20px 24px",
          textAlign: "center",
          borderBottom: "1px solid rgba(212, 158, 61, 0.3)",
          boxShadow: "0 4px 20px rgba(0,0,0,0.5)",
        }}
      >
        <div style={{ display: "inline-flex", alignItems: "center", gap: "8px", marginBottom: "6px" }}>
          <Sparkles size={20} color="#FFD700" />
          <span
            style={{
              fontSize: "0.8125rem",
              fontWeight: 700,
              textTransform: "uppercase",
              letterSpacing: "0.1em",
              color: "#FFE8A3",
            }}
          >
            Wedding Memories Drop
          </span>
          <Sparkles size={20} color="#FFD700" />
        </div>

        <h1
          style={{
            fontSize: "1.75rem",
            fontWeight: 800,
            margin: "4px 0",
            letterSpacing: "-0.02em",
            color: "#FFFFFF",
            textShadow: "0 2px 8px rgba(0,0,0,0.4)",
          }}
        >
          {space?.title || "Wedding Celebration"}
        </h1>

        <p style={{ fontSize: "0.875rem", color: "rgba(255,255,255,0.9)", margin: "4px 0 0" }}>
          Capture and drop your candid photos &amp; videos directly into the couple&apos;s shared album
        </p>
      </div>

      <div style={{ maxWidth: "600px", margin: "0 auto", padding: "20px 16px" }}>
        {error && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "10px",
              padding: "12px 16px",
              backgroundColor: "rgba(220, 38, 38, 0.15)",
              border: "1px solid rgba(220, 38, 38, 0.4)",
              borderRadius: "10px",
              marginBottom: "20px",
              color: "#FCA5A5",
              fontSize: "0.875rem",
            }}
          >
            <AlertCircle size={20} />
            <span>{error}</span>
          </div>
        )}

        {/* 1. Guest Identification Card */}
        <div
          style={{
            backgroundColor: "#201B1C",
            borderRadius: "14px",
            border: "1px solid rgba(255, 255, 255, 0.08)",
            padding: "18px 20px",
            marginBottom: "16px",
          }}
        >
          <label
            style={{
              display: "block",
              fontSize: "0.8125rem",
              fontWeight: 600,
              color: "#FFE8A3",
              textTransform: "uppercase",
              letterSpacing: "0.05em",
              marginBottom: "8px",
            }}
          >
            Who is sharing these moments?
          </label>
          <div style={{ display: "flex", gap: "10px" }}>
            <input
              type="text"
              placeholder="e.g. Pooja from Bride's side, Rohan &amp; Family"
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              style={{
                flex: 1,
                padding: "12px 14px",
                borderRadius: "10px",
                backgroundColor: "#2B2425",
                border: "1px solid rgba(212, 158, 61, 0.4)",
                color: "#FFFFFF",
                fontSize: "0.9375rem",
                outline: "none",
              }}
            />
          </div>
          <p style={{ fontSize: "0.75rem", color: "rgba(255, 255, 255, 0.5)", margin: "6px 0 0" }}>
            Your name will be lovingly attributed beside the photos you share.
          </p>
        </div>

        {/* 2. Choose Wedding Function */}
        {functions.length > 0 && (
          <div
            style={{
              backgroundColor: "#201B1C",
              borderRadius: "14px",
              border: "1px solid rgba(255, 255, 255, 0.08)",
              padding: "18px 20px",
              marginBottom: "16px",
            }}
          >
            <label
              style={{
                display: "block",
                fontSize: "0.8125rem",
                fontWeight: 600,
                color: "#FFE8A3",
                textTransform: "uppercase",
                letterSpacing: "0.05em",
                marginBottom: "10px",
              }}
            >
              Which Ceremony or Function?
            </label>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
              <button
                type="button"
                onClick={() => setSelectedFunctionId("")}
                style={{
                  padding: "8px 14px",
                  borderRadius: "20px",
                  border: selectedFunctionId === "" ? "2px solid #D49E3D" : "1px solid rgba(255,255,255,0.15)",
                  backgroundColor: selectedFunctionId === "" ? "rgba(212, 158, 61, 0.25)" : "#2B2425",
                  color: selectedFunctionId === "" ? "#FFD700" : "#E2E8F0",
                  fontSize: "0.8125rem",
                  fontWeight: selectedFunctionId === "" ? 700 : 500,
                  cursor: "pointer",
                  transition: "all 0.15s ease",
                }}
              >
                ✨ All Functions / General
              </button>

              {functions.map((f) => {
                const isSelected = selectedFunctionId === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setSelectedFunctionId(f.id)}
                    style={{
                      padding: "8px 14px",
                      borderRadius: "20px",
                      border: isSelected ? "2px solid #D49E3D" : "1px solid rgba(255,255,255,0.15)",
                      backgroundColor: isSelected ? "rgba(212, 158, 61, 0.25)" : "#2B2425",
                      color: isSelected ? "#FFD700" : "#E2E8F0",
                      fontSize: "0.8125rem",
                      fontWeight: isSelected ? 700 : 500,
                      cursor: "pointer",
                      transition: "all 0.15s ease",
                    }}
                  >
                    {f.name}
                  </button>
                );
              })}
            </div>
            {selectedFunctionObj?.dress_code && (
              <p style={{ fontSize: "0.75rem", color: "#FFE8A3", margin: "8px 0 0" }}>
                Dress code: {selectedFunctionObj.dress_code}
              </p>
            )}
          </div>
        )}

        {/* 3. Dropzone & File Selector */}
        <div
          onClick={() => fileInputRef.current?.click()}
          style={{
            backgroundColor: "#201B1C",
            borderRadius: "16px",
            border: "2px dashed rgba(212, 158, 61, 0.5)",
            padding: "36px 20px",
            textAlign: "center",
            cursor: "pointer",
            marginBottom: "16px",
            transition: "all 0.2s ease",
          }}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,video/*"
            multiple
            capture="environment"
            style={{ display: "none" }}
            onChange={(e) => handleFilesSelected(e.target.files)}
          />

          <div
            style={{
              width: "64px",
              height: "64px",
              borderRadius: "50%",
              backgroundColor: "rgba(212, 158, 61, 0.2)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              margin: "0 auto 14px",
              color: "#FFD700",
            }}
          >
            <Camera size={32} />
          </div>

          <h3 style={{ fontSize: "1.125rem", fontWeight: 700, margin: "0 0 6px", color: "#FFFFFF" }}>
            Tap to Take or Pick Photos &amp; Videos
          </h3>
          <p style={{ fontSize: "0.8125rem", color: "rgba(255,255,255,0.6)", margin: 0 }}>
            Select multiple shots from your camera roll or capture in realtime
          </p>
        </div>

        {/* 4. Pending Uploads Preview Grid */}
        {uploads.length > 0 && (
          <div
            style={{
              backgroundColor: "#201B1C",
              borderRadius: "14px",
              border: "1px solid rgba(255, 255, 255, 0.08)",
              padding: "16px",
              marginBottom: "16px",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: "12px",
              }}
            >
              <span style={{ fontSize: "0.875rem", fontWeight: 700, color: "#FFE8A3" }}>
                Selected Memories ({uploads.length})
              </span>
              <button
                type="button"
                onClick={() => setUploads([])}
                style={{
                  background: "none",
                  border: "none",
                  color: "rgba(255,255,255,0.5)",
                  fontSize: "0.75rem",
                  cursor: "pointer",
                }}
              >
                Clear all
              </button>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(80px, 1fr))",
                gap: "10px",
                marginBottom: "16px",
              }}
            >
              {uploads.map((item, idx) => (
                <div
                  key={idx}
                  style={{
                    position: "relative",
                    aspectRatio: "1/1",
                    borderRadius: "8px",
                    overflow: "hidden",
                    backgroundColor: "#110E0E",
                  }}
                >
                  {item.file.type.startsWith("video/") ? (
                    <video
                      src={item.previewUrl}
                      style={{ width: "100%", height: "100%", objectFit: "cover" }}
                    />
                  ) : (
                    <img
                      src={item.previewUrl}
                      alt="preview"
                      style={{ width: "100%", height: "100%", objectFit: "cover" }}
                    />
                  )}

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      removeUploadItem(idx);
                    }}
                    style={{
                      position: "absolute",
                      top: "4px",
                      right: "4px",
                      width: "22px",
                      height: "22px",
                      borderRadius: "50%",
                      backgroundColor: "rgba(0,0,0,0.7)",
                      color: "#FFFFFF",
                      border: "none",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      cursor: "pointer",
                    }}
                    aria-label="Remove"
                  >
                    <X size={12} />
                  </button>

                  {item.status === "uploading" && (
                    <div
                      style={{
                        position: "absolute",
                        inset: 0,
                        backgroundColor: "rgba(0,0,0,0.6)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: "0.75rem",
                        color: "#FFD700",
                        fontWeight: 700,
                      }}
                    >
                      {item.progress}%
                    </div>
                  )}

                  {item.status === "done" && (
                    <div
                      style={{
                        position: "absolute",
                        inset: 0,
                        backgroundColor: "rgba(34, 197, 94, 0.4)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        color: "#FFFFFF",
                      }}
                    >
                      <Check size={20} />
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Optional Blessing / Wish Note */}
            <div style={{ marginBottom: "16px" }}>
              <input
                type="text"
                placeholder="Leave a sweet blessing or message for the couple..."
                value={globalWish}
                onChange={(e) => setGlobalWish(e.target.value)}
                style={{
                  width: "100%",
                  boxSizing: "border-box",
                  padding: "10px 14px",
                  borderRadius: "8px",
                  backgroundColor: "#2B2425",
                  border: "1px solid rgba(255,255,255,0.1)",
                  color: "#FFFFFF",
                  fontSize: "0.875rem",
                  outline: "none",
                }}
              />
            </div>

            {/* Submit Button */}
            <button
              type="button"
              disabled={isUploading}
              onClick={handleUploadAll}
              style={{
                width: "100%",
                padding: "14px",
                borderRadius: "12px",
                background: "linear-gradient(135deg, #B83A4B 0%, #D49E3D 100%)",
                border: "none",
                color: "#FFFFFF",
                fontSize: "1rem",
                fontWeight: 700,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "8px",
                cursor: isUploading ? "not-allowed" : "pointer",
                boxShadow: "0 4px 15px rgba(184, 58, 75, 0.4)",
                opacity: isUploading ? 0.7 : 1,
              }}
            >
              {isUploading ? (
                <span>Uploading Memories...</span>
              ) : (
                <>
                  <UploadCloud size={20} />
                  <span>Share {uploads.length} Moments to Wedding Album</span>
                </>
              )}
            </button>
          </div>
        )}

        {/* 5. Recently Contributed Confirmation */}
        {completedUploads.length > 0 && (
          <div
            style={{
              backgroundColor: "#201B1C",
              borderRadius: "14px",
              border: "1px solid rgba(34, 197, 94, 0.3)",
              padding: "18px 20px",
              marginBottom: "16px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "12px" }}>
              <PartyPopper size={20} color="#22C55E" />
              <h3 style={{ fontSize: "1rem", fontWeight: 700, color: "#22C55E", margin: 0 }}>
                Uploaded Moments! ({completedUploads.length})
              </h3>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(70px, 1fr))",
                gap: "8px",
                marginBottom: "14px",
              }}
            >
              {completedUploads.map((item) => (
                <div
                  key={item.id}
                  style={{
                    aspectRatio: "1/1",
                    borderRadius: "6px",
                    overflow: "hidden",
                    backgroundColor: "#110E0E",
                  }}
                >
                  <img
                    src={item.url}
                    alt={item.name}
                    style={{ width: "100%", height: "100%", objectFit: "cover" }}
                  />
                </div>
              ))}
            </div>

            <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
              <Link
                href={`/spaces/${spaceId}`}
                style={{
                  flex: 1,
                  textAlign: "center",
                  padding: "10px",
                  borderRadius: "8px",
                  backgroundColor: "rgba(255,255,255,0.08)",
                  color: "#FFFFFF",
                  fontSize: "0.875rem",
                  fontWeight: 600,
                  textDecoration: "none",
                }}
              >
                View Shared Album
              </Link>

              <Link
                href={`/spaces/${spaceId}/wall`}
                target="_blank"
                style={{
                  flex: 1,
                  textAlign: "center",
                  padding: "10px",
                  borderRadius: "8px",
                  backgroundColor: "rgba(212, 158, 61, 0.2)",
                  color: "#FFD700",
                  fontSize: "0.875rem",
                  fontWeight: 600,
                  textDecoration: "none",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "6px",
                }}
              >
                <Tv size={16} />
                <span>Live Photo Wall</span>
              </Link>
            </div>
          </div>
        )}

        {/* Quick Navigation Footer */}
        <div style={{ textAlign: "center", marginTop: "24px" }}>
          <Link
            href={`/spaces/${spaceId}`}
            style={{
              color: "rgba(255,255,255,0.5)",
              fontSize: "0.8125rem",
              textDecoration: "none",
              display: "inline-flex",
              alignItems: "center",
              gap: "4px",
            }}
          >
            <span>Enter Main Wedding Space</span>
            <ArrowRight size={14} />
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function WeddingGuestDropPage() {
  return (
    <Suspense
      fallback={
        <div style={{ minHeight: "100vh", display: "grid", placeItems: "center" }}>
          Loading Drop…
        </div>
      }
    >
      <WeddingGuestDropPageContent />
    </Suspense>
  );
}
