"use client";

import React, { useState, useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Coffee,
  Clock,
  Plus,
  CheckCircle2,
  Circle,
  Receipt,
  User,
  ShoppingBag,
  Trash2,
} from "lucide-react";
import {
  ArtifactResponse,
  FoodRunContent,
  StartFoodRunRequest,
  SubmitFoodOrderItemRequest,
} from "@mosaic/contracts";
import { api } from "../../../../../lib/api";
import { Button } from "../../../../../components/Button";
import { triggerConfetti } from "../../../../../components/ConfettiCanvas";
import { useToast } from "../../../../../context/ToastContext";

const QUICK_PRESETS = [
  { name: "Iced Oat Latte", price: 5.5 },
  { name: "Cappuccino", price: 4.75 },
  { name: "Cold Brew", price: 4.5 },
  { name: "Matcha Latte", price: 5.75 },
  { name: "Butter Croissant", price: 4.0 },
  { name: "Everything Bagel", price: 3.5 },
];

interface FoodRunTabProps {
  spaceId: string;
  currentUserId?: string;
  isHost: boolean;
  isCompleted: boolean;
  onSwitchToBills?: () => void;
}

export function FoodRunTab({
  spaceId,
  currentUserId,
  isHost,
  isCompleted,
  onSwitchToBills,
}: FoodRunTabProps) {
  const queryClient = useQueryClient();
  const { toast, confirm } = useToast();
  const [isStarting, setIsStarting] = useState(false);
  const [isOrdering, setIsOrdering] = useState(false);

  useEffect(() => {
    if (!isStarting && !isOrdering) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsStarting(false);
        setIsOrdering(false);
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isStarting, isOrdering]);

  // New Food Run Form State
  const [destination, setDestination] = useState("");
  const [windowMinutes, setWindowMinutes] = useState(15);
  const [runNotes, setRunNotes] = useState("");

  // Order Item Form State
  const [itemName, setItemName] = useState("");
  const [customizations, setCustomizations] = useState("");
  const [estimatedPrice, setEstimatedPrice] = useState("5.00");

  // Countdown timer state
  const [timeLeftSeconds, setTimeLeftSeconds] = useState<number>(0);

  // Query Food Runs
  const { data, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ["space-artifacts", spaceId, "food_run"],
    queryFn: () => api.listArtifacts(spaceId, "food_run", 10),
    refetchInterval: 3000,
  });

  const foodRuns: ArtifactResponse[] = data?.artifacts || [];
  const activeRun = foodRuns[0];
  const content = (activeRun?.content as FoodRunContent) || null;
  const expiresAt = content?.expires_at;

  // Countdown timer effect
  useEffect(() => {
    if (!expiresAt) return;

    const targetTime = new Date(expiresAt).getTime();
    const updateCountdown = () => {
      const remaining = Math.max(
        0,
        Math.floor((targetTime - Date.now()) / 1000),
      );
      setTimeLeftSeconds(remaining);
    };

    updateCountdown();
    const interval = setInterval(updateCountdown, 1000);
    return () => clearInterval(interval);
  }, [expiresAt]);

  // Mutations
  const startRunMutation = useMutation({
    mutationFn: (payload: StartFoodRunRequest) =>
      api.startFoodRun(spaceId, payload),
    onSuccess: () => {
      setIsStarting(false);
      setDestination("");
      setRunNotes("");
      queryClient.invalidateQueries({ queryKey: ["space-artifacts", spaceId] });
      triggerConfetti(40);
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to start food run.");
    },
  });

  const orderItemMutation = useMutation({
    mutationFn: (payload: SubmitFoodOrderItemRequest) =>
      api.submitFoodOrderItem(spaceId, activeRun.id, payload),
    onSuccess: () => {
      setIsOrdering(false);
      setItemName("");
      setCustomizations("");
      queryClient.invalidateQueries({ queryKey: ["space-artifacts", spaceId] });
      triggerConfetti(30);
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to submit food order.");
    },
  });

  const togglePurchasedMutation = useMutation({
    mutationFn: ({
      itemId,
      isPurchased,
    }: {
      itemId: string;
      isPurchased: boolean;
    }) =>
      api.toggleFoodItemPurchased(spaceId, activeRun.id, itemId, isPurchased),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["space-artifacts", spaceId] });
    },
  });

  const deleteRunMutation = useMutation({
    mutationFn: () => api.deleteFoodRun(spaceId, activeRun.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["space-artifacts", spaceId] });
    },
  });

  // Convert to Bill Splitter
  const convertToBillSplitMutation = useMutation({
    mutationFn: async () => {
      if (!content || !content.items.length) return null;
      return api.createBillSplit(spaceId, {
        title: `${content.destination} Order Run`,
        currency: "USD",
        payer_id: currentUserId,
        tax_amount: 0,
        tip_amount: 0,
        items: content.items.map((it) => ({
          id: it.id,
          name: `${it.item_name} (${it.user_name})`,
          price: it.estimated_price,
          assigned_user_ids: [it.user_id],
        })),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["space-artifacts", spaceId] });
      triggerConfetti(60);
      if (onSwitchToBills) {
        onSwitchToBills();
      } else {
        toast.success(
          "Exported to Bill Splitter! Open the Bill Splitter tab to settle up.",
        );
      }
    },
  });

  const handleStartSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!destination.trim()) return;

    startRunMutation.mutate({
      destination: destination.trim(),
      window_minutes: windowMinutes,
      notes: runNotes.trim() || undefined,
    });
  };

  const handleOrderSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemName.trim()) return;

    orderItemMutation.mutate({
      item_name: itemName.trim(),
      customizations: customizations.trim() || undefined,
      estimated_price: parseFloat(estimatedPrice) || 0,
    });
  };

  const handlePickPreset = (preset: { name: string; price: number }) => {
    setItemName(preset.name);
    setEstimatedPrice(preset.price.toFixed(2));
  };

  // EMPTY STATE: NO ACTIVE RUN
  if (isLoading) {
    return (
      <div className="food-run-state" role="status" aria-live="polite">
        <span className="food-run-state-title">Loading food runs…</span>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="food-run-state food-run-state-error" role="alert">
        <div>
          <h2 className="food-run-state-title">Food runs are unavailable</h2>
          <p>
            We couldn’t load this Space’s food runs. Your shared list is
            unchanged.
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => void refetch()}
          disabled={isFetching}
        >
          {isFetching ? "Retrying…" : "Retry"}
        </Button>
      </div>
    );
  }

  if (!activeRun || !content) {
    return (
      <div
        style={{ maxWidth: "860px", margin: "0 auto", padding: "8px 0 40px" }}
      >
        <div
          className="food-run-empty-state"
          style={{
            background: "var(--mosaic-color-surface-base, #ffffff)",
            border: "1px solid var(--mosaic-color-border-card, #e2e8f0)",
            borderRadius: "var(--mosaic-radius-xl, 16px)",
            padding: "24px",
          }}
        >
          <div
            style={{
              width: "60px",
              height: "60px",
              borderRadius: "16px",
              background: "var(--mosaic-color-surface-subtle, #f8fafc)",
              border: "1px solid var(--mosaic-color-border-card, #e2e8f0)",
              color: "var(--mosaic-color-brand-primary)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              margin: "0 auto 16px",
            }}
          >
            <Coffee size={32} />
          </div>
          <h2
            style={{
              fontSize: "1.375rem",
              fontWeight: 750,
              color: "var(--mosaic-color-text-primary, #0f172a)",
              marginBottom: "8px",
              letterSpacing: "-0.02em",
            }}
          >
            No active food run
          </h2>
          <p
            style={{
              color: "var(--mosaic-color-text-secondary, #475569)",
              maxWidth: "520px",
              margin: "0 auto 24px",
              fontSize: "0.9375rem",
              lineHeight: 1.6,
            }}
          >
            Start a shared pickup list so everyone can add an order,
            customizations, and an estimated cost.
          </p>

          <Button
            variant="primary"
            size="md"
            onClick={() => setIsStarting(true)}
            style={{
              background: "var(--mosaic-color-brand-primary)",
              borderColor: "var(--mosaic-color-brand-primary)",
              fontWeight: 700,
            }}
          >
            <Plus size={16} style={{ marginRight: "6px" }} /> Start a food run
          </Button>
        </div>

        {/* START MODAL */}
        {isStarting && (
          <div
            className="mosaic-modal-backdrop"
            onClick={(e) => {
              if (e.target === e.currentTarget) setIsStarting(false);
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="food-run-start-title"
              tabIndex={-1}
              className="mosaic-modal-panel food-run-dialog-panel"
              style={{
                maxWidth: "460px",
                padding: "28px",
              }}
            >
              <h3
                id="food-run-start-title"
                style={{
                  fontSize: "1.25rem",
                  fontWeight: 800,
                  color: "var(--mosaic-color-text-primary, #0f172a)",
                  marginBottom: "4px",
                }}
              >
                Start a Food Run
              </h3>
              <p
                style={{
                  fontSize: "0.8125rem",
                  color: "var(--mosaic-color-text-muted, #64748b)",
                  marginBottom: "20px",
                }}
              >
                Open a timed order window so the room can add their drinks and
                snacks.
              </p>

              <form
                onSubmit={handleStartSubmit}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "16px",
                }}
              >
                <div>
                  <label
                    htmlFor="food-run-destination"
                    style={{
                      display: "block",
                      fontSize: "0.75rem",
                      fontWeight: 700,
                      color: "var(--mosaic-color-text-secondary, #475569)",
                      marginBottom: "6px",
                    }}
                  >
                    Destination / Cafe Name *
                  </label>
                  <input
                    id="food-run-destination"
                    type="text"
                    required
                    data-autofocus
                    placeholder="e.g. Starbucks Reserve, Blue Tokai, Joe's Diner"
                    value={destination}
                    onChange={(e) => setDestination(e.target.value)}
                    style={{
                      width: "100%",
                      padding: "10px 14px",
                      backgroundColor:
                        "var(--mosaic-color-surface-subtle, #f8fafc)",
                      border:
                        "1px solid var(--mosaic-color-border-card, #cbd5e1)",
                      borderRadius: "10px",
                      color: "var(--mosaic-color-text-primary, #0f172a)",
                      fontSize: "0.875rem",
                    }}
                  />
                </div>

                <div>
                  <label
                    style={{
                      display: "block",
                      fontSize: "0.75rem",
                      fontWeight: 700,
                      color: "var(--mosaic-color-text-secondary, #475569)",
                      marginBottom: "6px",
                    }}
                  >
                    Order Window (Minutes)
                  </label>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "1fr 1fr 1fr",
                      gap: "8px",
                    }}
                  >
                    {[10, 15, 30].map((mins) => (
                      <button
                        key={mins}
                        type="button"
                        aria-pressed={windowMinutes === mins}
                        onClick={() => setWindowMinutes(mins)}
                        style={{
                          padding: "10px",
                          borderRadius: "10px",
                          fontSize: "0.8125rem",
                          fontWeight: 700,
                          cursor: "pointer",
                          border:
                            windowMinutes === mins
                              ? "1px solid var(--mosaic-color-status-warning)"
                              : "1px solid var(--mosaic-color-border-card, #e2e8f0)",
                          backgroundColor:
                            windowMinutes === mins
                              ? "var(--mosaic-color-status-warning-subtle)"
                              : "var(--mosaic-color-surface-subtle, #f8fafc)",
                          color:
                            windowMinutes === mins
                              ? "var(--mosaic-color-status-warning)"
                              : "var(--mosaic-color-text-secondary, #475569)",
                        }}
                      >
                        {mins} Mins
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="food-run-notes"
                    style={{
                      display: "block",
                      fontSize: "0.75rem",
                      fontWeight: 700,
                      color: "var(--mosaic-color-text-secondary, #475569)",
                      marginBottom: "6px",
                    }}
                  >
                    Notes for the Group (Optional)
                  </label>
                  <input
                    id="food-run-notes"
                    type="text"
                    placeholder="e.g. Grabbing iced drinks and pastries before meeting"
                    value={runNotes}
                    onChange={(e) => setRunNotes(e.target.value)}
                    style={{
                      width: "100%",
                      padding: "10px 14px",
                      backgroundColor:
                        "var(--mosaic-color-surface-subtle, #f8fafc)",
                      border:
                        "1px solid var(--mosaic-color-border-card, #e2e8f0)",
                      borderRadius: "10px",
                      color: "var(--mosaic-color-text-primary, #0f172a)",
                      fontSize: "0.875rem",
                    }}
                  />
                </div>

                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "flex-end",
                    gap: "12px",
                    marginTop: "12px",
                  }}
                >
                  <Button
                    variant="secondary"
                    onClick={() => setIsStarting(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    variant="primary"
                    type="submit"
                    disabled={startRunMutation.isPending}
                    style={{
                      background: "var(--mosaic-color-brand-primary)",
                      borderColor: "var(--mosaic-color-brand-primary)",
                      fontWeight: 700,
                    }}
                  >
                    {startRunMutation.isPending
                      ? "Opening Window..."
                      : "Open Order Window"}
                  </Button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ACTIVE FOOD RUN VIEW
  const minutesLeft = Math.floor(timeLeftSeconds / 60);
  const secondsLeft = timeLeftSeconds % 60;
  const isExpired = timeLeftSeconds <= 0;

  return (
    <div style={{ maxWidth: "860px", margin: "0 auto", padding: "8px 0 40px" }}>
      {/* ACTIVE RUN HERO BANNER */}
      <div
        style={{
          background: "var(--mosaic-color-surface-base, #ffffff)",
          border: "1px solid var(--mosaic-color-border-card, #e2e8f0)",
          borderRadius: "var(--mosaic-radius-xl, 16px)",
          padding: "20px 24px",
          boxShadow: "var(--mosaic-shadow-sm)",
          marginBottom: "20px",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "16px",
          }}
        >
          <div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                marginBottom: "6px",
              }}
            >
              <span
                style={{
                  width: "8px",
                  height: "8px",
                  borderRadius: "50%",
                  backgroundColor: "var(--mosaic-color-brand-primary)",
                }}
              />
              <span
                style={{
                  fontSize: "0.75rem",
                  textTransform: "uppercase",
                  letterSpacing: "0.04em",
                  color: "var(--mosaic-color-text-secondary)",
                  fontWeight: 700,
                }}
              >
                Food run active
              </span>
            </div>
            <h2
              style={{
                fontSize: "1.375rem",
                fontWeight: 750,
                color: "var(--mosaic-color-text-primary, #0f172a)",
                display: "flex",
                alignItems: "center",
                gap: "10px",
                margin: "0 0 4px 0",
              }}
            >
              <Coffee size={22} color="var(--mosaic-color-brand-primary)" />
              {content.destination}
            </h2>
            {content.notes && (
              <p
                style={{
                  fontSize: "0.8125rem",
                  color: "var(--mosaic-color-text-secondary, #475569)",
                  margin: 0,
                  fontStyle: "italic",
                }}
              >
                &ldquo;{content.notes}&rdquo;
              </p>
            )}
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            {/* Countdown Badge */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "6px",
                padding: "6px 14px",
                borderRadius: "999px",
                fontFamily: "monospace",
                fontSize: "0.875rem",
                fontWeight: 800,
                border: "1px solid var(--mosaic-color-border-card, #e2e8f0)",
                backgroundColor: "var(--mosaic-color-surface-subtle, #f8fafc)",
                color: "var(--mosaic-color-text-secondary)",
              }}
            >
              <Clock size={16} />
              <span>
                {isExpired
                  ? "Window Closed"
                  : `${minutesLeft}:${secondsLeft < 10 ? "0" : ""}${secondsLeft} left`}
              </span>
            </div>

            {(isHost || activeRun.created_by === currentUserId) && (
              <button
                type="button"
                aria-label="End and dismiss food run"
                onClick={async () => {
                  const ok = await confirm({
                    title: "Dismiss Food Run",
                    message: "End and dismiss this food run?",
                    confirmLabel: "Dismiss",
                    danger: true,
                  });
                  if (ok) {
                    deleteRunMutation.mutate();
                  }
                }}
                style={{
                  color: "var(--mosaic-color-text-muted)",
                  background: "transparent",
                  border: "none",
                  padding: "6px",
                  cursor: "pointer",
                  display: "flex",
                }}
                title="Dismiss Run"
              >
                <Trash2 size={16} />
              </button>
            )}
          </div>
        </div>

        {/* Action Buttons Row */}
        <div
          style={{
            marginTop: "20px",
            paddingTop: "16px",
            borderTop: "1px solid var(--mosaic-color-border-card, #e2e8f0)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: "12px",
          }}
        >
          <Button
            variant="primary"
            disabled={isExpired}
            onClick={() => setIsOrdering(true)}
            style={{
              background: "var(--mosaic-color-brand-primary)",
              borderColor: "var(--mosaic-color-brand-primary)",
              fontWeight: 700,
            }}
          >
            <Plus size={16} style={{ marginRight: "6px" }} /> Add My Order
          </Button>

          {content.items.length > 0 && (
            <Button
              variant="secondary"
              disabled={convertToBillSplitMutation.isPending}
              onClick={() => convertToBillSplitMutation.mutate()}
              style={{
                borderColor: "var(--mosaic-color-border-card, #e2e8f0)",
                color: "var(--mosaic-color-text-secondary)",
                fontSize: "0.8125rem",
                fontWeight: 700,
              }}
            >
              <Receipt
                size={14}
                style={{
                  marginRight: "6px",
                  color: "var(--mosaic-color-brand-primary)",
                }}
              />
              Export to Bill Splitter
            </Button>
          )}
        </div>
      </div>

      {/* ITEM ORDER MODAL */}
      {isOrdering && (
        <div
          className="mosaic-modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsOrdering(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="food-run-order-title"
            tabIndex={-1}
            className="mosaic-modal-panel food-run-dialog-panel"
            style={{
              maxWidth: "460px",
              padding: "28px",
            }}
          >
            <h3
              id="food-run-order-title"
              style={{
                fontSize: "1.25rem",
                fontWeight: 800,
                color: "var(--mosaic-color-text-primary, #0f172a)",
                marginBottom: "4px",
              }}
            >
              Add to Order
            </h3>
            <p
              style={{
                fontSize: "0.8125rem",
                color: "var(--mosaic-color-text-muted, #64748b)",
                marginBottom: "16px",
              }}
            >
              Select a quick preset or type your custom drink/snack.
            </p>

            {/* Presets */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: "8px",
                marginBottom: "16px",
              }}
            >
              {QUICK_PRESETS.map((p) => (
                <button
                  key={p.name}
                  type="button"
                  onClick={() => handlePickPreset(p)}
                  style={{
                    padding: "10px 12px",
                    borderRadius: "10px",
                    backgroundColor:
                      "var(--mosaic-color-surface-subtle, #f8fafc)",
                    border:
                      "1px solid var(--mosaic-color-border-card, #e2e8f0)",
                    textAlign: "left",
                    cursor: "pointer",
                    transition: "all 0.15s ease",
                  }}
                >
                  <div
                    style={{
                      fontWeight: 700,
                      color: "var(--mosaic-color-text-primary, #0f172a)",
                      fontSize: "0.8125rem",
                    }}
                  >
                    {p.name}
                  </div>
                  <div
                    style={{
                      color: "var(--mosaic-color-status-warning)",
                      fontFamily: "monospace",
                      fontSize: "0.75rem",
                      marginTop: "2px",
                    }}
                  >
                    ${p.price.toFixed(2)}
                  </div>
                </button>
              ))}
            </div>

            <form
              onSubmit={handleOrderSubmit}
              style={{ display: "flex", flexDirection: "column", gap: "14px" }}
            >
              <div>
                <label
                  htmlFor="food-run-item-name"
                  style={{
                    display: "block",
                    fontSize: "0.75rem",
                    fontWeight: 700,
                    color: "var(--mosaic-color-text-secondary, #475569)",
                    marginBottom: "6px",
                  }}
                >
                  Item Name *
                </label>
                <input
                  id="food-run-item-name"
                  type="text"
                  required
                  data-autofocus
                  placeholder="e.g. Iced Vanilla Latte"
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "10px 14px",
                    backgroundColor:
                      "var(--mosaic-color-surface-subtle, #f8fafc)",
                    border:
                      "1px solid var(--mosaic-color-border-card, #cbd5e1)",
                    borderRadius: "10px",
                    color: "var(--mosaic-color-text-primary, #0f172a)",
                    fontSize: "0.875rem",
                  }}
                />
              </div>

              <div>
                <label
                  htmlFor="food-run-item-customizations"
                  style={{
                    display: "block",
                    fontSize: "0.75rem",
                    fontWeight: 700,
                    color: "var(--mosaic-color-text-secondary, #475569)",
                    marginBottom: "6px",
                  }}
                >
                  Custom Instructions / Modifiers
                </label>
                <input
                  id="food-run-item-customizations"
                  type="text"
                  placeholder="e.g. Oat milk, 1 pump vanilla, less ice"
                  value={customizations}
                  onChange={(e) => setCustomizations(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "10px 14px",
                    backgroundColor:
                      "var(--mosaic-color-surface-subtle, #f8fafc)",
                    border:
                      "1px solid var(--mosaic-color-border-card, #e2e8f0)",
                    borderRadius: "10px",
                    color: "var(--mosaic-color-text-primary, #0f172a)",
                    fontSize: "0.875rem",
                  }}
                />
              </div>

              <div>
                <label
                  htmlFor="food-run-item-price"
                  style={{
                    display: "block",
                    fontSize: "0.75rem",
                    fontWeight: 700,
                    color: "var(--mosaic-color-text-secondary, #475569)",
                    marginBottom: "6px",
                  }}
                >
                  Estimated Price ($)
                </label>
                <input
                  id="food-run-item-price"
                  type="number"
                  step="0.25"
                  min="0"
                  value={estimatedPrice}
                  onChange={(e) => setEstimatedPrice(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "10px 14px",
                    backgroundColor:
                      "var(--mosaic-color-surface-subtle, #f8fafc)",
                    border:
                      "1px solid var(--mosaic-color-border-card, #e2e8f0)",
                    borderRadius: "10px",
                    color: "var(--mosaic-color-text-primary, #0f172a)",
                    fontSize: "0.875rem",
                    fontFamily: "monospace",
                  }}
                />
              </div>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "flex-end",
                  gap: "12px",
                  marginTop: "8px",
                }}
              >
                <Button
                  variant="secondary"
                  onClick={() => setIsOrdering(false)}
                >
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  type="submit"
                  disabled={orderItemMutation.isPending}
                  style={{
                    background: "var(--mosaic-color-brand-primary)",
                    borderColor: "var(--mosaic-color-brand-primary)",
                    fontWeight: 700,
                  }}
                >
                  {orderItemMutation.isPending
                    ? "Adding..."
                    : "Add to Checklist"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* BARISTA CHECKLIST */}
      <div
        className="food-run-checklist-card"
        style={{
          backgroundColor: "var(--mosaic-color-surface-base, #ffffff)",
          border: "1px solid var(--mosaic-color-border-card, #e2e8f0)",
          borderRadius: "var(--mosaic-radius-xl, 16px)",
          padding: "20px 24px",
          boxShadow: "0 2px 12px rgba(0, 0, 0, 0.04)",
        }}
      >
        <div
          className="food-run-checklist-header"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: "16px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <ShoppingBag size={18} color="var(--mosaic-color-status-warning)" />
            <h3
              style={{
                fontWeight: 800,
                color: "var(--mosaic-color-text-primary, #0f172a)",
                fontSize: "1rem",
                margin: 0,
              }}
            >
              Barista Checklist
            </h3>
            <span
              style={{
                fontSize: "0.75rem",
                backgroundColor: "var(--mosaic-color-surface-subtle, #f8fafc)",
                color: "var(--mosaic-color-text-secondary, #475569)",
                border: "1px solid var(--mosaic-color-border-card, #e2e8f0)",
                padding: "2px 8px",
                borderRadius: "999px",
                fontFamily: "monospace",
              }}
            >
              {content.items.length} Items
            </span>
          </div>

          <div
            className="food-run-estimated-total"
            style={{ textAlign: "right" }}
          >
            <span
              style={{
                fontSize: "0.75rem",
                color: "var(--mosaic-color-text-muted, #64748b)",
              }}
            >
              Total Estimated:
            </span>
            <span
              style={{
                fontFamily: "monospace",
                fontWeight: 800,
                color: "var(--mosaic-color-status-warning)",
                marginLeft: "6px",
                fontSize: "0.9375rem",
              }}
            >
              ${content.total_estimated_cost.toFixed(2)}
            </span>
          </div>
        </div>

        {content.items.length === 0 ? (
          <div
            style={{
              textAlign: "center",
              padding: "32px 16px",
              color: "var(--mosaic-color-text-muted, #64748b)",
              border: "1px dashed var(--mosaic-color-border-card, #cbd5e1)",
              borderRadius: "12px",
            }}
          >
            <Coffee size={28} style={{ margin: "0 auto 8px", opacity: 0.6 }} />
            <p style={{ fontSize: "0.8125rem", margin: 0 }}>
              No orders placed yet. Tap &ldquo;Add My Order&rdquo; to begin!
            </p>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            {content.items.map((item) => {
              const isPurchased = item.is_purchased;
              return (
                <div
                  key={item.id}
                  className="food-run-checklist-item"
                  role="checkbox"
                  aria-checked={isPurchased}
                  aria-label={`${item.item_name}, ${isPurchased ? "purchased" : "not purchased"}`}
                  tabIndex={0}
                  onClick={() =>
                    togglePurchasedMutation.mutate({
                      itemId: item.id,
                      isPurchased: !isPurchased,
                    })
                  }
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      togglePurchasedMutation.mutate({
                        itemId: item.id,
                        isPurchased: !isPurchased,
                      });
                    }
                  }}
                  style={{
                    padding: "12px 16px",
                    borderRadius: "12px",
                    border: isPurchased
                      ? "1px solid var(--mosaic-color-border-subtle)"
                      : "1px solid var(--mosaic-color-border-card)",
                    backgroundColor: isPurchased
                      ? "var(--mosaic-color-surface-subtle, #f8fafc)"
                      : "var(--mosaic-color-surface-base, #ffffff)",
                    opacity: isPurchased ? 0.6 : 1,
                    textDecoration: isPurchased ? "line-through" : "none",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "12px",
                    cursor: "pointer",
                    transition: "all 0.15s ease",
                    boxShadow: isPurchased
                      ? "none"
                      : "0 1px 4px rgba(0, 0, 0, 0.03)",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "12px",
                    }}
                  >
                    <span
                      aria-hidden="true"
                      style={{
                        color: isPurchased ? "var(--mosaic-color-status-success)" : "var(--mosaic-color-text-muted)",
                        cursor: "pointer",
                        display: "flex",
                      }}
                    >
                      {isPurchased ? (
                        <CheckCircle2 size={18} />
                      ) : (
                        <Circle size={18} />
                      )}
                    </span>
                    <div>
                      <div
                        style={{
                          fontWeight: 700,
                          color: "var(--mosaic-color-text-primary, #0f172a)",
                          fontSize: "0.875rem",
                        }}
                      >
                        {item.item_name}
                      </div>
                      {item.customizations && (
                        <div
                          style={{
                            fontSize: "0.75rem",
                            color: "var(--mosaic-color-status-warning)",
                            fontFamily: "monospace",
                            marginTop: "2px",
                          }}
                        >
                          {item.customizations}
                        </div>
                      )}
                      <div
                        style={{
                          fontSize: "0.6875rem",
                          color: "var(--mosaic-color-text-muted, #64748b)",
                          marginTop: "2px",
                          display: "flex",
                          alignItems: "center",
                          gap: "4px",
                        }}
                      >
                        <User size={10} />
                        <span>{item.user_name}</span>
                      </div>
                    </div>
                  </div>

                  <span
                    style={{
                      fontFamily: "monospace",
                      fontSize: "0.8125rem",
                      fontWeight: 700,
                      color: "var(--mosaic-color-text-primary)",
                    }}
                  >
                    ${item.estimated_price.toFixed(2)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
