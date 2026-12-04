"use client";

import React, { useState, useEffect } from "react";
import {
  Package,
  Plus,
  CheckCircle2,
  Users,
  AlertCircle,
  X,
  Trash2,
  Sparkles,
  ShoppingBag,
  Flame,
  Utensils,
  Tent,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { Avatar } from "../Avatar";

export interface GearClaimant {
  userId: string;
  userName: string;
  quantity: number;
}

export interface GearItem {
  id: string;
  title: string;
  category: "food" | "gear" | "supplies" | "entertainment";
  targetQuantity: number;
  claims: GearClaimant[];
  notes?: string;
}

const DEFAULT_PRESETS: GearItem[] = [
  {
    id: "gear-1",
    title: "Bag of Ice & Cooler",
    category: "food",
    targetQuantity: 2,
    claims: [],
    notes: "For drinks and perishable snacks",
  },
  {
    id: "gear-2",
    title: "Grill Charcoal & Starter",
    category: "supplies",
    targetQuantity: 1,
    claims: [],
    notes: "15 lb bag",
  },
  {
    id: "gear-3",
    title: "Portable Bluetooth Speaker",
    category: "entertainment",
    targetQuantity: 1,
    claims: [],
    notes: "Charged for music",
  },
  {
    id: "gear-4",
    title: "Folding Camp Chairs",
    category: "gear",
    targetQuantity: 4,
    claims: [],
    notes: "For campfire seating",
  },
];

interface GearTrackerProps {
  spaceId: string;
  isHost?: boolean;
}

export function GearTracker({ spaceId, isHost = false }: GearTrackerProps) {
  const { user } = useAuth();
  const { toast, confirm } = useToast();
  const storageKey = `mosaic_gear_tracker_${spaceId}`;

  const [items, setItems] = useState<GearItem[]>(() => {
    if (typeof window !== "undefined") {
      try {
        const stored = localStorage.getItem(storageKey);
        if (stored) return JSON.parse(stored);
      } catch {}
    }
    return DEFAULT_PRESETS;
  });

  const [filter, setFilter] = useState<"all" | "needed" | "claimed">("all");
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newCategory, setNewCategory] = useState<GearItem["category"]>("supplies");
  const [newQuantity, setNewQuantity] = useState(1);
  const [newNotes, setNewNotes] = useState("");

  // Persist items
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(items));
    } catch {}
  }, [items, storageKey]);

  const currentUserId = user?.id || "guest-user";
  const currentUserName = user?.display_name || "You";

  const handleClaim = (itemId: string, qty: number = 1) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== itemId) return item;

        const totalClaimed = item.claims.reduce((sum, c) => sum + c.quantity, 0);
        const remaining = Math.max(0, item.targetQuantity - totalClaimed);
        const claimQty = Math.min(qty, remaining);

        if (claimQty <= 0) return item;

        const existingClaimIndex = item.claims.findIndex((c) => c.userId === currentUserId);
        let updatedClaims = [...item.claims];

        if (existingClaimIndex >= 0) {
          updatedClaims[existingClaimIndex] = {
            ...updatedClaims[existingClaimIndex],
            quantity: updatedClaims[existingClaimIndex].quantity + claimQty,
          };
        } else {
          updatedClaims.push({
            userId: currentUserId,
            userName: currentUserName,
            quantity: claimQty,
          });
        }

        toast.success(`You claimed ${item.title}!`);
        return { ...item, claims: updatedClaims };
      })
    );
  };

  const handleUnclaim = (itemId: string) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== itemId) return item;
        const updatedClaims = item.claims.filter((c) => c.userId !== currentUserId);
        toast.info(`Unclaimed ${item.title}.`);
        return { ...item, claims: updatedClaims };
      })
    );
  };

  const handleDeleteItem = async (itemId: string, title: string) => {
    const ok = await confirm({
      title: "Remove Item",
      message: `Are you sure you want to remove "${title}" from the gear list?`,
      confirmLabel: "Remove",
      danger: true,
    });
    if (ok) {
      setItems((prev) => prev.filter((i) => i.id !== itemId));
      toast.success(`Removed "${title}".`);
    }
  };

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;

    const newItem: GearItem = {
      id: `gear-${Date.now()}`,
      title: newTitle.trim(),
      category: newCategory,
      targetQuantity: Number(newQuantity) || 1,
      claims: [],
      notes: newNotes.trim() || undefined,
    };

    setItems((prev) => [newItem, ...prev]);
    setNewTitle("");
    setNewNotes("");
    setNewQuantity(1);
    setIsAddModalOpen(false);
    toast.success(`Added "${newItem.title}" to the gear list!`);
  };

  const filteredItems = items.filter((item) => {
    const totalClaimed = item.claims.reduce((sum, c) => sum + c.quantity, 0);
    const isFullyClaimed = totalClaimed >= item.targetQuantity;
    if (filter === "needed") return !isFullyClaimed;
    if (filter === "claimed") return isFullyClaimed;
    return true;
  });

  const getCategoryIcon = (cat: GearItem["category"]) => {
    switch (cat) {
      case "food":
        return <Utensils size={14} style={{ color: "var(--mosaic-color-status-warning)" }} aria-hidden="true" />;
      case "gear":
        return <Tent size={14} style={{ color: "var(--mosaic-color-status-success)" }} aria-hidden="true" />;
      case "entertainment":
        return <Flame size={14} style={{ color: "var(--mosaic-color-accent-coral)" }} aria-hidden="true" />;
      default:
        return <Package size={14} style={{ color: "var(--mosaic-color-brand-primary)" }} aria-hidden="true" />;
    }
  };

  return (
    <div
      className="mosaic-card"
      style={{
        padding: "16px",
      }}
    >
      {/* Header & Action */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: "14px",
          flexWrap: "wrap",
          gap: "8px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <div
            style={{
              padding: "6px",
              borderRadius: "8px",
              backgroundColor: "var(--mosaic-color-status-warning-subtle)",
              color: "var(--mosaic-color-status-warning)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <ShoppingBag size={18} aria-hidden="true" />
          </div>
          <div>
            <h3
              style={{
                margin: 0,
                fontSize: "1rem",
                fontWeight: 700,
                color: "var(--mosaic-color-text-primary)",
              }}
            >
              Who&apos;s Bringing What?
            </h3>
            <span
              style={{
                fontSize: "0.75rem",
                color: "var(--mosaic-color-text-secondary)",
              }}
            >
              Coordinate supplies, potlucks &amp; gear without duplicates
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIsAddModalOpen(true)}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "6px",
            padding: "6px 12px",
            borderRadius: "8px",
            backgroundColor: "var(--mosaic-color-brand-primary)",
            color: "#ffffff",
            fontSize: "0.8125rem",
            fontWeight: 600,
            border: "none",
            cursor: "pointer",
          }}
        >
          <Plus size={14} aria-hidden="true" />
          <span>Add Item</span>
        </button>
      </div>

      {/* Filter Tabs */}
      <div style={{ display: "flex", gap: "6px", marginBottom: "12px", flexWrap: "wrap" }}>
        {(["all", "needed", "claimed"] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setFilter(tab)}
            className={`mosaic-pill ${filter === tab ? "is-active" : ""}`}
            style={{ padding: "4px 10px", fontSize: "0.75rem" }}
          >
            {tab === "all" ? "All Items" : tab === "needed" ? "Still Needed" : "Fully Claimed"}
          </button>
        ))}
      </div>

      {/* Item List */}
      <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
        {filteredItems.length === 0 ? (
          <div
            style={{
              textAlign: "center",
              padding: "24px",
              color: "var(--mosaic-color-text-muted)",
              fontSize: "0.875rem",
            }}
          >
            No items in this filter. Tap &quot;Add Item&quot; to request gear!
          </div>
        ) : (
          filteredItems.map((item) => {
            const totalClaimed = item.claims.reduce((sum, c) => sum + c.quantity, 0);
            const isFull = totalClaimed >= item.targetQuantity;
            const userClaim = item.claims.find((c) => c.userId === currentUserId);

            return (
              <div
                key={item.id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "10px 14px",
                  borderRadius: "10px",
                  backgroundColor: isFull
                    ? "var(--mosaic-color-surface-subtle)"
                    : "var(--mosaic-color-surface-base)",
                  border: "1px solid var(--mosaic-color-border-subtle)",
                  gap: "12px",
                }}
              >
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "2px", flexWrap: "wrap" }}>
                    {getCategoryIcon(item.category)}
                    <span
                      style={{
                        fontWeight: 700,
                        fontSize: "0.875rem",
                        color: isFull
                          ? "var(--mosaic-color-text-muted)"
                          : "var(--mosaic-color-text-primary)",
                        textDecoration: isFull ? "line-through" : "none",
                      }}
                    >
                      {item.title}
                    </span>
                    <span
                      style={{
                        fontSize: "0.6875rem",
                        padding: "2px 6px",
                        borderRadius: "4px",
                        backgroundColor: isFull
                          ? "var(--mosaic-color-status-success-subtle)"
                          : "var(--mosaic-color-status-warning-subtle)",
                        color: isFull ? "var(--mosaic-color-status-success)" : "var(--mosaic-color-status-warning)",
                        fontWeight: 700,
                      }}
                    >
                      {totalClaimed} / {item.targetQuantity} claimed
                    </span>
                  </div>

                  {item.notes && (
                    <div style={{ fontSize: "0.75rem", color: "var(--mosaic-color-text-muted)", marginBottom: "4px" }}>
                      {item.notes}
                    </div>
                  )}

                  {/* Claimants Badges */}
                  {item.claims.length > 0 && (
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "4px", marginTop: "4px" }}>
                      {item.claims.map((claim) => (
                        <span
                          key={claim.userId}
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "4px",
                            padding: "2px 6px",
                            borderRadius: "12px",
                            backgroundColor: "var(--mosaic-color-surface-container)",
                            fontSize: "0.6875rem",
                            fontWeight: 600,
                            color: "var(--mosaic-color-text-primary)",
                          }}
                        >
                          <Avatar name={claim.userName} size="sm" />
                          <span>
                            {claim.userName} ({claim.quantity})
                          </span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Claim / Unclaim Action Buttons */}
                <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                  {userClaim ? (
                    <button
                      type="button"
                      onClick={() => handleUnclaim(item.id)}
                      style={{
                        padding: "5px 10px",
                        borderRadius: "6px",
                        backgroundColor: "var(--mosaic-color-status-danger-subtle)",
                        color: "var(--mosaic-color-status-danger)",
                        border: "1px solid var(--mosaic-color-status-danger)",
                        fontSize: "0.75rem",
                        fontWeight: 600,
                        cursor: "pointer",
                      }}
                    >
                      Unclaim
                    </button>
                  ) : !isFull ? (
                    <button
                      type="button"
                      onClick={() => handleClaim(item.id, 1)}
                      style={{
                        padding: "5px 10px",
                        borderRadius: "6px",
                        backgroundColor: "var(--mosaic-color-brand-primary)",
                        color: "#ffffff",
                        border: "none",
                        fontSize: "0.75rem",
                        fontWeight: 600,
                        cursor: "pointer",
                      }}
                    >
                      I&apos;ll Bring This
                    </button>
                  ) : (
                    <span
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "4px",
                        color: "var(--mosaic-color-status-success)",
                        fontSize: "0.75rem",
                        fontWeight: 600,
                      }}
                    >
                      <CheckCircle2 size={14} aria-hidden="true" />
                      <span>Ready</span>
                    </span>
                  )}

                  {isHost && (
                    <button
                      type="button"
                      onClick={() => handleDeleteItem(item.id, item.title)}
                      aria-label={`Delete ${item.title}`}
                      className="mosaic-clear-icon-btn"
                    >
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Add Item Modal */}
      {isAddModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="gear-add-item-title"
          className="mosaic-modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsAddModalOpen(false);
          }}
        >
          <div
            className="mosaic-modal-panel"
            style={{
              maxWidth: "420px",
              padding: "20px",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" }}>
              <h3 id="gear-add-item-title" style={{ margin: 0, fontSize: "1rem", fontWeight: 700, color: "var(--mosaic-color-text-primary)" }}>Request an Item to Bring</h3>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setIsAddModalOpen(false)}
                className="mosaic-clear-icon-btn"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleAddItem} style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              <div>
                <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 600, marginBottom: "4px" }}>
                  Item Name
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Paper Plates, Folding Table, Watermelon"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "8px 10px",
                    borderRadius: "8px",
                    border: "1px solid var(--mosaic-color-border-subtle)",
                    backgroundColor: "var(--mosaic-color-surface-subtle)",
                    color: "var(--mosaic-color-text-primary)",
                    fontSize: "0.875rem",
                  }}
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                <div>
                  <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 600, marginBottom: "4px" }}>
                    Category
                  </label>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value as any)}
                    style={{
                      width: "100%",
                      padding: "8px 10px",
                      borderRadius: "8px",
                      border: "1px solid var(--mosaic-color-border-subtle)",
                      backgroundColor: "var(--mosaic-color-surface-subtle)",
                      color: "var(--mosaic-color-text-primary)",
                      fontSize: "0.8125rem",
                    }}
                  >
                    <option value="food">Food &amp; Drinks</option>
                    <option value="gear">Equipment &amp; Gear</option>
                    <option value="supplies">Paper &amp; Supplies</option>
                    <option value="entertainment">Fun &amp; Games</option>
                  </select>
                </div>
                <div>
                  <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 600, marginBottom: "4px" }}>
                    Needed Quantity
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={newQuantity}
                    onChange={(e) => setNewQuantity(Math.max(1, parseInt(e.target.value) || 1))}
                    style={{
                      width: "100%",
                      padding: "8px 10px",
                      borderRadius: "8px",
                      border: "1px solid var(--mosaic-color-border-subtle)",
                      backgroundColor: "var(--mosaic-color-surface-subtle)",
                      color: "var(--mosaic-color-text-primary)",
                      fontSize: "0.8125rem",
                    }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 600, marginBottom: "4px" }}>
                  Notes / Specs (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Vegan friendly, 50 pack, waterproof"
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "8px 10px",
                    borderRadius: "8px",
                    border: "1px solid var(--mosaic-color-border-subtle)",
                    backgroundColor: "var(--mosaic-color-surface-subtle)",
                    color: "var(--mosaic-color-text-primary)",
                    fontSize: "0.8125rem",
                  }}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "8px" }}>
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  style={{
                    padding: "8px 14px",
                    borderRadius: "8px",
                    border: "1px solid var(--mosaic-color-border-subtle)",
                    background: "transparent",
                    color: "var(--mosaic-color-text-secondary)",
                    fontSize: "0.8125rem",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  style={{
                    padding: "8px 16px",
                    borderRadius: "8px",
                    backgroundColor: "var(--mosaic-color-brand-primary, #4f46e5)",
                    color: "#ffffff",
                    border: "none",
                    fontSize: "0.8125rem",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  Add to List
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
