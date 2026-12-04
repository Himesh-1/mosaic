"use client";

import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Receipt,
  Plus,
  Trash2,
  CheckCircle2,
  Circle,
  ArrowRight,
  ExternalLink,
} from "lucide-react";
import {
  ArtifactResponse,
  BillSplitContent,
  BillSplitItem,
  CreateBillSplitRequest,
} from "@mosaic/contracts";
import { api } from "../../../../../lib/api";
import { Button } from "../../../../../components/Button";
import { triggerConfetti } from "../../../../../components/ConfettiCanvas";
import { useToast } from "../../../../../context/ToastContext";

interface BillSplitTabProps {
  spaceId: string;
  currentUserId?: string;
  isHost: boolean;
  isCompleted: boolean;
}

export function BillSplitTab({
  spaceId,
  currentUserId,
  isHost,
  isCompleted,
}: BillSplitTabProps) {
  const queryClient = useQueryClient();
  const { toast, confirm } = useToast();
  const [isCreating, setIsCreating] = useState(false);

  // New Bill Form State
  const [title, setTitle] = useState("");
  const [validationMessage, setValidationMessage] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [taxAmount, setTaxAmount] = useState<string>("0");
  const [tipAmount, setTipAmount] = useState<string>("0");
  const [upiId, setUpiId] = useState("");
  const [venmoHandle, setVenmoHandle] = useState("");
  const [cashappHandle, setCashappHandle] = useState("");
  const [paypalHandle, setPaypalHandle] = useState("");

  const [items, setItems] = useState<
    Array<{ id: string; name: string; price: string }>
  >([
    { id: "item-1", name: "Main Dishes", price: "" },
    { id: "item-2", name: "Drinks / Cocktails", price: "" },
  ]);

  // Query Bills
  const { data, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ["space-artifacts", spaceId, "bill_split"],
    queryFn: () => api.listArtifacts(spaceId, "bill_split", 50),
    refetchInterval: 4000,
  });

  const bills: ArtifactResponse[] = data?.artifacts || [];

  // Mutations
  const createBillMutation = useMutation({
    mutationFn: (payload: CreateBillSplitRequest) =>
      api.createBillSplit(spaceId, payload),
    onSuccess: () => {
      setIsCreating(false);
      setTitle("");
      setValidationMessage("");
      setTaxAmount("0");
      setTipAmount("0");
      setItems([
        { id: "item-1", name: "Main Dishes", price: "" },
        { id: "item-2", name: "Drinks / Cocktails", price: "" },
      ]);
      queryClient.invalidateQueries({ queryKey: ["space-artifacts", spaceId] });
      triggerConfetti(60);
    },
    onError: (err: any) => {
      console.error("Failed to create bill tab:", err);
      toast.error(
        err?.message || "Failed to create bill tab. Please verify all inputs.",
      );
    },
  });

  const claimMutation = useMutation({
    mutationFn: ({ billId, itemId }: { billId: string; itemId: string }) =>
      api.updateBillItemClaim(spaceId, billId, { item_id: itemId }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["space-artifacts", spaceId] });
    },
  });

  const settleMutation = useMutation({
    mutationFn: ({
      billId,
      fromUserId,
      toUserId,
      isSettled,
    }: {
      billId: string;
      fromUserId: string;
      toUserId: string;
      isSettled: boolean;
    }) =>
      api.settleBillPayment(spaceId, billId, {
        from_user_id: fromUserId,
        to_user_id: toUserId,
        is_settled: isSettled,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["space-artifacts", spaceId] });
      triggerConfetti(40);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (billId: string) => api.deleteBillSplit(spaceId, billId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["space-artifacts", spaceId] });
    },
  });

  const handleAddItemRow = (
    presetName: string = "",
    presetPrice: string = "",
  ) => {
    setItems((prev) => [
      ...prev,
      {
        id: `item-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        name: presetName,
        price: presetPrice,
      },
    ]);
  };

  const handleRemoveItemRow = (id: string) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((it) => it.id !== id));
  };

  const handleItemChange = (
    id: string,
    field: "name" | "price",
    value: string,
  ) => {
    setValidationMessage("");
    setItems((prev) =>
      prev.map((it) => (it.id === id ? { ...it, [field]: value } : it)),
    );
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || createBillMutation.isPending) return;

    const validItems: BillSplitItem[] = items
      .filter((it) => it.name.trim() && parseFloat(it.price) > 0)
      .map((it) => ({
        id: it.id,
        name: it.name.trim(),
        price: Math.max(0, parseFloat(it.price) || 0),
        assigned_user_ids: [],
      }));

    if (validItems.length === 0) {
      setValidationMessage(
        "Add at least one item with a name and a price greater than zero.",
      );
      return;
    }
    setValidationMessage("");

    const paymentMethods: Record<string, string> = {};
    if (upiId.trim()) paymentMethods.upi_id = upiId.trim();
    if (venmoHandle.trim())
      paymentMethods.venmo = venmoHandle.trim().replace(/^@/, "");
    if (cashappHandle.trim())
      paymentMethods.cashapp = cashappHandle.trim().replace(/^\$/, "");
    if (paypalHandle.trim())
      paymentMethods.paypal = paypalHandle.trim().replace(/^@/, "");

    createBillMutation.mutate({
      title: title.trim(),
      currency,
      tax_amount: Math.max(0, parseFloat(taxAmount) || 0),
      tip_amount: Math.max(0, parseFloat(tipAmount) || 0),
      payer_id: currentUserId,
      items: validItems,
      payment_methods:
        Object.keys(paymentMethods).length > 0 ? paymentMethods : undefined,
    });
  };

  const formatCurrency = (amt: number, curr: string = "USD") => {
    const symbolMap: Record<string, string> = {
      USD: "$",
      EUR: "€",
      GBP: "£",
      INR: "₹",
      CAD: "CA$",
      AUD: "AU$",
      JPY: "¥",
    };
    const sym = symbolMap[curr.toUpperCase()] || `${curr} `;
    return `${sym}${amt.toFixed(2)}`;
  };
  const formatBillDate = (value: string) =>
    new Intl.DateTimeFormat([], {
      month: "short",
      day: "numeric",
      year: "numeric",
    }).format(new Date(value));

  return (
    <div
      className="bill-split-tab-container"
      style={{ maxWidth: "880px", margin: "0 auto", padding: "8px 0 40px" }}
    >
      {/* Header Banner */}
      <div
        className="bill-split-header"
        style={{
          background: "var(--mosaic-color-surface-base, #ffffff)",
          border: "1px solid var(--mosaic-color-border-card, #e2e8f0)",
          borderRadius: "var(--mosaic-radius-xl, 16px)",
          padding: "18px 20px",
          marginBottom: "18px",
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "16px",
        }}
      >
        <div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              marginBottom: "4px",
            }}
          >
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "4px",
                background: "var(--mosaic-color-surface-subtle, #f8fafc)",
                color: "var(--mosaic-color-text-secondary)",
                padding: "2px 8px",
                borderRadius: "999px",
                fontSize: "0.6875rem",
                fontWeight: 700,
                border: "1px solid var(--mosaic-color-border-card, #e2e8f0)",
              }}
            >
              Logistics & money
            </span>
            <span
              style={{
                fontSize: "0.8125rem",
                color: "var(--mosaic-color-text-muted)",
              }}
            >
              {isLoading
                ? "Loading shared bills…"
                : isError
                  ? "Availability unknown"
                  : `${bills.length} shared ${bills.length === 1 ? "bill" : "bills"}`}
            </span>
          </div>
          <h2 style={{ margin: 0, fontSize: "1.25rem", fontWeight: 750 }}>
            Shared bills
          </h2>
          <p
            style={{
              margin: "4px 0 0",
              fontSize: "0.875rem",
              color: "var(--mosaic-color-text-secondary)",
            }}
          >
            Record a group purchase, see item shares, and review suggested
            settlements.
          </p>
        </div>

        {!isCompleted && !isCreating && (
          <Button
            variant="primary"
            size="sm"
            onClick={() => setIsCreating(true)}
            style={{
              background: "var(--mosaic-color-brand-primary)",
              borderColor: "var(--mosaic-color-brand-primary)",
            }}
          >
            <Plus size={16} />
            <span>New Bill or Tab</span>
          </Button>
        )}
      </div>

      {/* Bill Creator Composer Modal / Card */}
      {isCreating && (
        <form
          className="bill-split-form"
          onSubmit={handleCreateSubmit}
          style={{
            background: "var(--mosaic-color-surface-card)",
            border: "1px solid var(--mosaic-color-status-success)",
            borderRadius: "var(--mosaic-radius-xl, 16px)",
            padding: "24px",
            marginBottom: "28px",
            boxShadow: "var(--mosaic-shadow-md)",
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: "16px",
            }}
          >
            <h3
              style={{
                margin: 0,
                fontSize: "1.125rem",
                fontWeight: 700,
                color: "var(--mosaic-color-text-primary)",
                display: "flex",
                alignItems: "center",
                gap: "8px",
              }}
            >
              <Receipt size={18} color="var(--mosaic-color-status-success)" />
              Itemize New Bill or Tab
            </h3>
            <button
              type="button"
              onClick={() => setIsCreating(false)}
              style={{
                background: "transparent",
                border: "none",
                color: "var(--mosaic-color-text-muted)",
                cursor: "pointer",
                fontSize: "0.875rem",
              }}
            >
              Cancel
            </button>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr auto",
              gap: "12px",
              marginBottom: "16px",
            }}
          >
            <div>
              <label
                htmlFor="bill-split-title"
                style={{
                  display: "block",
                  fontSize: "0.75rem",
                  fontWeight: 600,
                  color: "var(--mosaic-color-text-secondary)",
                  marginBottom: "4px",
                }}
              >
                Bill or tab title{" "}
                <span className="bill-split-field-note">Required</span>
              </label>
              <input
                id="bill-split-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Dinner at Mario's Trattoria, Weekend Gas, Airbnb"
                required
                aria-required="true"
                data-autofocus
                autoFocus
                style={{
                  width: "100%",
                  background: "var(--mosaic-color-surface-base)",
                  border: "1px solid var(--mosaic-color-border-strong)",
                  borderRadius: "8px",
                  padding: "10px 14px",
                  color: "var(--mosaic-color-text-primary)",
                  fontSize: "0.9375rem",
                  outline: "none",
                }}
              />
            </div>

            <div>
              <label
                htmlFor="bill-split-currency"
                style={{
                  display: "block",
                  fontSize: "0.75rem",
                  fontWeight: 600,
                  color: "var(--mosaic-color-text-secondary)",
                  marginBottom: "4px",
                }}
              >
                Currency
              </label>
              <select
                id="bill-split-currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                style={{
                  background: "var(--mosaic-color-surface-base)",
                  border: "1px solid var(--mosaic-color-border-strong)",
                  borderRadius: "8px",
                  padding: "10px 14px",
                  color: "var(--mosaic-color-text-primary)",
                  fontSize: "0.9375rem",
                  outline: "none",
                  cursor: "pointer",
                }}
              >
                <option value="USD">USD ($)</option>
                <option value="INR">INR (₹)</option>
                <option value="EUR">EUR (€)</option>
                <option value="GBP">GBP (£)</option>
                <option value="CAD">CAD ($)</option>
                <option value="AUD">AUD ($)</option>
              </select>
            </div>
          </div>

          {/* Receipt Items */}
          <div style={{ marginBottom: "20px" }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "8px",
              }}
            >
              <label style={{ fontSize: "0.8125rem", fontWeight: 700 }}>
                Receipt items & prices{" "}
                <span className="bill-split-field-note">
                  At least one is required
                </span>
              </label>
              <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                <button
                  type="button"
                  onClick={() => handleAddItemRow("Appetizers", "14.00")}
                  style={{
                    background: "var(--mosaic-color-surface-subtle)",
                    border: "1px solid var(--mosaic-color-border-card)",
                    borderRadius: "6px",
                    padding: "3px 8px",
                    fontSize: "0.6875rem",
                    cursor: "pointer",
                    color: "var(--mosaic-color-text-secondary)",
                  }}
                >
                  + Appetizer
                </button>
                <button
                  type="button"
                  onClick={() => handleAddItemRow("Cocktails", "16.00")}
                  style={{
                    background: "var(--mosaic-color-surface-subtle)",
                    border: "1px solid var(--mosaic-color-border-card)",
                    borderRadius: "6px",
                    padding: "3px 8px",
                    fontSize: "0.6875rem",
                    cursor: "pointer",
                    color: "var(--mosaic-color-text-secondary)",
                  }}
                >
                  + Drink
                </button>
                <button
                  type="button"
                  onClick={() => handleAddItemRow("Dessert", "9.00")}
                  style={{
                    background: "var(--mosaic-color-surface-subtle)",
                    border: "1px solid var(--mosaic-color-border-card)",
                    borderRadius: "6px",
                    padding: "3px 8px",
                    fontSize: "0.6875rem",
                    cursor: "pointer",
                    color: "var(--mosaic-color-text-secondary)",
                  }}
                >
                  + Dessert
                </button>
              </div>
            </div>

            <div
              style={{ display: "flex", flexDirection: "column", gap: "8px" }}
            >
              {items.map((it, idx) => (
                <div
                  key={it.id}
                  className="bill-split-item-form-row"
                  style={{ display: "flex", gap: "8px", alignItems: "center" }}
                >
                  <span
                    className="bill-split-item-number"
                    style={{
                      fontSize: "0.75rem",
                      color: "var(--mosaic-color-text-muted)",
                      width: "20px",
                    }}
                  >
                    #{idx + 1}
                  </span>
                  <input
                    className="bill-split-item-name"
                    type="text"
                    value={it.name}
                    onChange={(e) =>
                      handleItemChange(it.id, "name", e.target.value)
                    }
                    placeholder="Item description (e.g. Truffle Pasta)"
                    aria-label={`Item ${idx + 1} description`}
                    style={{
                      flex: 1,
                      background: "var(--mosaic-color-surface-base)",
                      border: "1px solid var(--mosaic-color-border-strong)",
                      borderRadius: "6px",
                      padding: "8px 12px",
                      color: "var(--mosaic-color-text-primary)",
                      fontSize: "0.875rem",
                      outline: "none",
                    }}
                  />
                  <div
                    className="bill-split-item-price"
                    style={{
                      display: "flex",
                      alignItems: "center",
                      width: "110px",
                      position: "relative",
                    }}
                  >
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={it.price}
                      onChange={(e) =>
                        handleItemChange(it.id, "price", e.target.value)
                      }
                      placeholder="0.00"
                      aria-label={`Item ${idx + 1} price in ${currency}`}
                      style={{
                        width: "100%",
                        background: "var(--mosaic-color-surface-base)",
                        border: "1px solid var(--mosaic-color-border-strong)",
                        borderRadius: "6px",
                        padding: "8px 12px",
                        color: "var(--mosaic-color-text-primary)",
                        fontSize: "0.875rem",
                        textAlign: "right",
                        outline: "none",
                      }}
                    />
                  </div>
                  {items.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveItemRow(it.id)}
                      aria-label={`Remove item ${idx + 1}`}
                      style={{
                        background: "transparent",
                        border: "none",
                        color: "var(--mosaic-color-status-danger)",
                        cursor: "pointer",
                        padding: "6px",
                      }}
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => handleAddItemRow()}
              style={{
                marginTop: "10px",
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                background: "var(--mosaic-color-surface-subtle)",
                border: "1px dashed var(--mosaic-color-border-strong)",
                borderRadius: "6px",
                padding: "8px 14px",
                color: "var(--mosaic-color-text-secondary)",
                fontSize: "0.8125rem",
                cursor: "pointer",
              }}
            >
              <Plus size={14} />
              Add Another Line Item
            </button>
            <p className="bill-split-form-hint">
              Tax, tip, and payment handles are optional.
            </p>
            {validationMessage && (
              <p className="bill-split-form-error" role="alert">
                {validationMessage}
              </p>
            )}
          </div>

          {/* Tax and Tip */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "16px",
              marginBottom: "20px",
            }}
          >
            <div>
              <label
                style={{
                  display: "block",
                  fontSize: "0.75rem",
                  fontWeight: 600,
                  color: "var(--mosaic-color-text-secondary)",
                  marginBottom: "4px",
                }}
              >
                Total Tax Amount ({currency})
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={taxAmount}
                onChange={(e) => setTaxAmount(e.target.value)}
                placeholder="0.00"
                style={{
                  width: "100%",
                  background: "var(--mosaic-color-surface-base)",
                  border: "1px solid var(--mosaic-color-border-strong)",
                  borderRadius: "8px",
                  padding: "8px 12px",
                  color: "var(--mosaic-color-text-primary)",
                  fontSize: "0.875rem",
                  outline: "none",
                }}
              />
            </div>
            <div>
              <label
                style={{
                  display: "block",
                  fontSize: "0.75rem",
                  fontWeight: 600,
                  color: "var(--mosaic-color-text-secondary)",
                  marginBottom: "4px",
                }}
              >
                Total Tip Amount ({currency})
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={tipAmount}
                onChange={(e) => setTipAmount(e.target.value)}
                placeholder="0.00"
                style={{
                  width: "100%",
                  background: "var(--mosaic-color-surface-base)",
                  border: "1px solid var(--mosaic-color-border-strong)",
                  borderRadius: "8px",
                  padding: "8px 12px",
                  color: "var(--mosaic-color-text-primary)",
                  fontSize: "0.875rem",
                  outline: "none",
                }}
              />
            </div>
          </div>

          {/* Payment Methods */}
          <div style={{ marginBottom: "24px" }}>
            <label
              style={{
                display: "block",
                fontSize: "0.8125rem",
                fontWeight: 700,
                marginBottom: "8px",
              }}
            >
              Settlement Payment Handles (Optional for 1-Tap Pay)
            </label>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
                gap: "10px",
              }}
            >
              <input
                type="text"
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                placeholder="UPI ID (e.g. name@okhdfc)"
                style={{
                  background: "var(--mosaic-color-surface-base)",
                  border: "1px solid var(--mosaic-color-border-strong)",
                  borderRadius: "6px",
                  padding: "8px 12px",
                  color: "var(--mosaic-color-text-primary)",
                  fontSize: "0.8125rem",
                  outline: "none",
                }}
              />
              <input
                type="text"
                value={venmoHandle}
                onChange={(e) => setVenmoHandle(e.target.value)}
                placeholder="Venmo @username"
                style={{
                  background: "var(--mosaic-color-surface-base)",
                  border: "1px solid var(--mosaic-color-border-strong)",
                  borderRadius: "6px",
                  padding: "8px 12px",
                  color: "var(--mosaic-color-text-primary)",
                  fontSize: "0.8125rem",
                  outline: "none",
                }}
              />
              <input
                type="text"
                value={cashappHandle}
                onChange={(e) => setCashappHandle(e.target.value)}
                placeholder="Cash App $cashtag"
                style={{
                  background: "var(--mosaic-color-surface-base)",
                  border: "1px solid var(--mosaic-color-border-strong)",
                  borderRadius: "6px",
                  padding: "8px 12px",
                  color: "var(--mosaic-color-text-primary)",
                  fontSize: "0.8125rem",
                  outline: "none",
                }}
              />
              <input
                type="text"
                value={paypalHandle}
                onChange={(e) => setPaypalHandle(e.target.value)}
                placeholder="PayPal @username"
                style={{
                  background: "var(--mosaic-color-surface-base)",
                  border: "1px solid var(--mosaic-color-border-strong)",
                  borderRadius: "6px",
                  padding: "8px 12px",
                  color: "var(--mosaic-color-text-primary)",
                  fontSize: "0.8125rem",
                  outline: "none",
                }}
              />
            </div>
          </div>

          <div
            style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}
          >
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setIsCreating(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              onClick={handleCreateSubmit}
              disabled={createBillMutation.isPending}
              style={{
                background: "linear-gradient(135deg, #10b981 0%, #059669 100%)",
                borderColor: "#10b981",
              }}
            >
              <Receipt size={15} />
              <span>
                {createBillMutation.isPending
                  ? "Calculating & Splitting..."
                  : "Create & Split Tab"}
              </span>
            </Button>
          </div>
        </form>
      )}

      {/* Bill List */}
      {isLoading ? (
        <div
          role="status"
          aria-live="polite"
          style={{
            textAlign: "center",
            padding: "40px",
            color: "var(--mosaic-color-text-muted)",
          }}
        >
          Loading shared bills and tabs...
        </div>
      ) : isError ? (
        <div className="bill-split-load-state" role="alert">
          <div>
            <h3>Shared bills are unavailable</h3>
            <p>
              We couldn’t load this Space’s bills. Your shared records are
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
      ) : bills.length === 0 ? (
        <div
          style={{
            textAlign: "center",
            padding: "60px 24px",
            background: "var(--mosaic-color-surface-subtle)",
            border: "1px dashed var(--mosaic-color-border-strong)",
            borderRadius: "var(--mosaic-radius-xl, 16px)",
          }}
        >
          <div
            style={{
              width: "56px",
              height: "56px",
              borderRadius: "50%",
              background: "var(--mosaic-color-status-success-subtle)",
              color: "var(--mosaic-color-status-success)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              margin: "0 auto 16px",
            }}
          >
            <Receipt size={28} />
          </div>
          <h3
            style={{ margin: "0 0 6px", fontSize: "1.125rem", fontWeight: 700 }}
          >
            No shared bills yet
          </h3>
          <p
            style={{
              margin: "0 0 20px",
              fontSize: "0.875rem",
              color: "var(--mosaic-color-text-muted)",
              maxWidth: "460px",
              marginLeft: "auto",
              marginRight: "auto",
            }}
          >
            Add a shared bill to list items, review each member’s share, and see
            suggested transfers.
          </p>
          {!isCompleted && !isCreating && (
            <Button
              variant="primary"
              size="sm"
              onClick={() => setIsCreating(true)}
              style={{
                background: "linear-gradient(135deg, #10b981 0%, #059669 100%)",
                borderColor: "#10b981",
              }}
            >
              <Plus size={16} />
              <span>Create First Tab</span>
            </Button>
          )}
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
          {bills.map((bill) => {
            const content = bill.content as BillSplitContent;
            const itemsList = content.items || [];
            const settlements = content.settlements || [];
            const userBreakdowns = content.user_breakdowns || [];
            const payerName = content.payer_name || "Payer";
            const payerId = content.payer_id;
            const currency = content.currency || "USD";
            const paymentMethods = content.payment_methods || {};

            return (
              <div
                className="bill-split-record-card"
                key={bill.id}
                style={{
                  background: "var(--mosaic-color-surface-base, #ffffff)",
                  border: "1px solid var(--mosaic-color-border-card, #e2e8f0)",
                  borderRadius: "var(--mosaic-radius-xl, 16px)",
                  padding: "24px",
                  boxShadow: "var(--mosaic-shadow-sm)",
                }}
              >
                {/* Bill Header */}
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    flexWrap: "wrap",
                    gap: "12px",
                    borderBottom:
                      "1px solid var(--mosaic-color-border-card, #e2e8f0)",
                    paddingBottom: "16px",
                    marginBottom: "18px",
                  }}
                >
                  <div>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                        marginBottom: "4px",
                      }}
                    >
                      <span
                        style={{
                          background:
                            "var(--mosaic-color-surface-subtle, #f8fafc)",
                          color: "var(--mosaic-color-text-secondary)",
                          border:
                            "1px solid var(--mosaic-color-border-card, #e2e8f0)",
                          padding: "2px 8px",
                          borderRadius: "6px",
                          fontSize: "0.6875rem",
                          fontWeight: 700,
                        }}
                      >
                        {currency} TAB
                      </span>
                      <span
                        style={{
                          fontSize: "0.75rem",
                          color: "var(--mosaic-color-text-muted)",
                        }}
                      >
                        Paid upfront by{" "}
                        <strong style={{ color: "var(--mosaic-color-text)" }}>
                          {payerName}
                        </strong>
                      </span>
                    </div>
                    <h3
                      style={{
                        margin: 0,
                        fontSize: "1.25rem",
                        fontWeight: 750,
                      }}
                    >
                      {content.title}
                    </h3>
                    <p className="bill-split-recorded-date">
                      Recorded {formatBillDate(bill.created_at)}
                    </p>
                  </div>

                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "12px",
                    }}
                  >
                    <div style={{ textAlign: "right" }}>
                      <div
                        style={{
                          fontSize: "0.75rem",
                          color: "var(--mosaic-color-text-muted)",
                        }}
                      >
                        Grand Total
                      </div>
                      <div
                        style={{
                          fontSize: "1.375rem",
                          fontWeight: 750,
                          color: "var(--mosaic-color-text-primary)",
                        }}
                      >
                        {formatCurrency(content.total_amount || 0, currency)}
                      </div>
                    </div>

                    {(isHost || bill.created_by === currentUserId) &&
                      !isCompleted && (
                        <button
                          type="button"
                          aria-label="Delete bill tab"
                          onClick={async () => {
                            const ok = await confirm({
                              title: "Delete Bill Tab",
                              message: "Delete this bill tab and its split ledger?",
                              confirmLabel: "Delete",
                              danger: true,
                            });
                            if (ok) {
                              deleteMutation.mutate(bill.id);
                            }
                          }}
                          style={{
                            background: "transparent",
                            border: "none",
                            color: "var(--mosaic-color-text-muted)",
                            cursor: "pointer",
                            padding: "8px",
                          }}
                          title="Delete Tab"
                        >
                          <Trash2 size={16} />
                        </button>
                      )}
                  </div>
                </div>

                {/* Receipt Line Items (Tap-to-Claim) */}
                <div style={{ marginBottom: "20px" }}>
                  <div
                    style={{
                      fontSize: "0.8125rem",
                      fontWeight: 700,
                      color: "var(--mosaic-color-text-secondary)",
                      marginBottom: "10px",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                    }}
                  >
                    <span>Receipt Items (Tap to Claim Your Share)</span>
                    <span
                      style={{
                        fontSize: "0.75rem",
                        color: "var(--mosaic-color-text-muted)",
                      }}
                    >
                      Unclaimed items are split evenly
                    </span>
                  </div>

                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "8px",
                    }}
                  >
                    {itemsList.map((item) => {
                      const assigned = item.assigned_user_ids || [];
                      const assignedNames = assigned
                        .map(
                          (userId) =>
                            userBreakdowns.find(
                              (member) => member.user_id === userId,
                            )?.display_name,
                        )
                        .filter((name): name is string => Boolean(name));
                      const isClaimedByMe = currentUserId
                        ? assigned.includes(currentUserId)
                        : false;
                      const splitCount =
                        assigned.length > 0
                          ? assigned.length
                          : userBreakdowns.length || 1;
                      const costPerPerson = item.price / splitCount;

                      return (
                        <div
                          className="bill-split-line-item"
                          key={item.id}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            padding: "10px 14px",
                            borderRadius: "10px",
                            background: isClaimedByMe
                              ? "var(--mosaic-color-surface-subtle, #f8fafc)"
                              : "var(--mosaic-color-surface-base, #ffffff)",
                            border:
                              "1px solid var(--mosaic-color-border-card, #e2e8f0)",
                            transition: "all 0.15s ease",
                          }}
                        >
                          <div
                            className="bill-split-line-item-details"
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: "10px",
                              minWidth: 0,
                            }}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                !isCompleted &&
                                claimMutation.mutate({
                                  billId: bill.id,
                                  itemId: item.id,
                                })
                              }
                              disabled={isCompleted || claimMutation.isPending}
                              aria-label={
                                isClaimedByMe
                                  ? `Remove my claim for ${item.name}`
                                  : `Claim ${item.name}`
                              }
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: "6px",
                                background: isClaimedByMe
                                  ? "var(--mosaic-color-surface-subtle, #f8fafc)"
                                  : "var(--mosaic-color-surface-base, #ffffff)",
                                color: "var(--mosaic-color-text-secondary)",
                                border:
                                  "1px solid var(--mosaic-color-border-card, #e2e8f0)",
                                borderRadius: "6px",
                                padding: "6px 9px",
                                minHeight: "36px",
                                fontSize: "0.75rem",
                                fontWeight: 600,
                                cursor: isCompleted ? "default" : "pointer",
                              }}
                            >
                              {isClaimedByMe ? (
                                <CheckCircle2 size={13} />
                              ) : (
                                <Circle size={13} />
                              )}
                              <span>
                                {isClaimedByMe ? "Mine ✓" : "+ Claim"}
                              </span>
                            </button>

                            <div>
                              <div
                                style={{
                                  fontSize: "0.875rem",
                                  fontWeight: 600,
                                }}
                              >
                                {item.name}
                              </div>
                              <div
                                style={{
                                  fontSize: "0.6875rem",
                                  color: "var(--mosaic-color-text-muted)",
                                }}
                              >
                                {assigned.length > 0
                                  ? `${assignedNames.length > 0 ? assignedNames.join(", ") : `${assigned.length} member${assigned.length === 1 ? "" : "s"} claimed`} · ${formatCurrency(costPerPerson, currency)} each`
                                  : "Split evenly across all members"}
                              </div>
                            </div>
                          </div>

                          <div
                            className="bill-split-line-item-amount"
                            style={{ textAlign: "right" }}
                          >
                            <div
                              style={{ fontSize: "0.9375rem", fontWeight: 700 }}
                            >
                              {formatCurrency(item.price, currency)}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Tax, Tip & Subtotal Pill Bar */}
                <div
                  className="bill-split-cost-breakdown"
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    gap: "12px",
                    background: "var(--mosaic-color-surface-subtle, #f8fafc)",
                    border:
                      "1px solid var(--mosaic-color-border-card, #e2e8f0)",
                    borderRadius: "10px",
                    padding: "10px 16px",
                    marginBottom: "20px",
                    fontSize: "0.8125rem",
                    justifyContent: "space-between",
                  }}
                >
                  <div style={{ color: "var(--mosaic-color-text-muted)" }}>
                    Subtotal:{" "}
                    <strong style={{ color: "var(--mosaic-color-text)" }}>
                      {formatCurrency(content.subtotal || 0, currency)}
                    </strong>
                  </div>
                  <div style={{ color: "var(--mosaic-color-text-muted)" }}>
                    Tax:{" "}
                    <strong style={{ color: "var(--mosaic-color-text)" }}>
                      {formatCurrency(content.tax_amount || 0, currency)}
                    </strong>
                  </div>
                  <div style={{ color: "var(--mosaic-color-text-muted)" }}>
                    Tip:{" "}
                    <strong style={{ color: "var(--mosaic-color-text)" }}>
                      {formatCurrency(content.tip_amount || 0, currency)}
                    </strong>
                  </div>
                </div>

                {userBreakdowns.length > 0 && (
                  <section
                    className="bill-split-member-shares"
                    aria-label="Member shares"
                  >
                    <div className="bill-split-section-heading">
                      <h4>Member shares</h4>
                      <span>Paid · share</span>
                    </div>
                    <ul>
                      {userBreakdowns.map((member) => (
                        <li key={member.user_id}>
                          <span>{member.display_name}</span>
                          <span>
                            <span>Paid</span>{" "}
                            {formatCurrency(member.paid, currency)}
                          </span>
                          <span>
                            <span>Share</span>{" "}
                            {formatCurrency(member.total_owed, currency)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}

                {/* Smart Debt Minimization Settlement Matrix */}
                <div
                  className="bill-split-settlements"
                  style={{
                    background: "var(--mosaic-color-surface-base, #ffffff)",
                    border:
                      "1px solid var(--mosaic-color-border-card, #e2e8f0)",
                    borderRadius: "12px",
                    padding: "16px",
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
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "6px",
                      }}
                    >
                      <span
                        style={{
                          fontSize: "0.875rem",
                          fontWeight: 700,
                          color: "var(--mosaic-color-text-primary)",
                        }}
                      >
                        Suggested settlements
                      </span>
                    </div>
                    <span
                      style={{
                        fontSize: "0.6875rem",
                        color: "var(--mosaic-color-text-muted)",
                      }}
                    >
                      Mark a transfer settled once it has happened.
                    </span>
                  </div>

                  {settlements.length === 0 ? (
                    <div
                      style={{
                        fontSize: "0.8125rem",
                        color: "var(--mosaic-color-text-muted)",
                        textAlign: "center",
                        padding: "12px",
                      }}
                    >
                      All settled up! No outstanding balances.
                    </div>
                  ) : (
                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        gap: "10px",
                      }}
                    >
                      {settlements.map((s, sIdx) => {
                        const isMeDebtor = currentUserId === s.from_user_id;
                        const isMeCreditor = currentUserId === s.to_user_id;
                        const canToggleSettle =
                          isMeDebtor || isMeCreditor || isHost;

                        // Deep links
                        const upiLink = paymentMethods.upi_id
                          ? `upi://pay?pa=${encodeURIComponent(paymentMethods.upi_id)}&pn=${encodeURIComponent(s.to_user_name)}&am=${s.amount}&cu=${currency}&tn=${encodeURIComponent(`Mosaic: ${content.title}`)}`
                          : null;
                        const venmoLink = paymentMethods.venmo
                          ? `https://venmo.com/?txn=pay&recipients=${encodeURIComponent(paymentMethods.venmo)}&amount=${s.amount}&note=${encodeURIComponent(`Mosaic: ${content.title}`)}`
                          : null;
                        const cashappLink = paymentMethods.cashapp
                          ? `https://cash.app/$${encodeURIComponent(paymentMethods.cashapp)}/${s.amount}`
                          : null;
                        const paypalLink = paymentMethods.paypal
                          ? `https://paypal.me/${encodeURIComponent(paymentMethods.paypal)}/${s.amount}`
                          : null;

                        return (
                          <div
                            key={`settle-${sIdx}`}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              flexWrap: "wrap",
                              gap: "10px",
                              padding: "10px 14px",
                              borderRadius: "8px",
                              background: s.is_settled
                                ? "var(--mosaic-color-surface-subtle, #f8fafc)"
                                : "var(--mosaic-color-surface-base, #ffffff)",
                              border:
                                "1px solid var(--mosaic-color-border-card, #e2e8f0)",
                            }}
                          >
                            <div
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: "8px",
                                flexWrap: "wrap",
                              }}
                            >
                              <span
                                style={{
                                  fontWeight: 600,
                                  fontSize: "0.875rem",
                                }}
                              >
                                {s.from_user_name}
                              </span>
                              <ArrowRight
                                size={14}
                                color="var(--mosaic-color-text-muted)"
                              />
                              <span
                                style={{
                                  fontWeight: 600,
                                  fontSize: "0.875rem",
                                }}
                              >
                                {s.to_user_name}
                              </span>
                              <span
                                style={{
                                  background: "var(--mosaic-color-surface-subtle)",
                                  border: "1px solid var(--mosaic-color-border-subtle)",
                                  padding: "2px 8px",
                                  borderRadius: "6px",
                                  fontSize: "0.8125rem",
                                  fontWeight: 700,
                                  color: "var(--mosaic-color-text-primary)",
                                }}
                              >
                                {formatCurrency(s.amount, currency)}
                              </span>
                            </div>

                            <div
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: "8px",
                                flexWrap: "wrap",
                              }}
                            >
                              {/* 1-Tap Deep Link Buttons */}
                              {!s.is_settled && (
                                <div style={{ display: "flex", gap: "4px" }}>
                                  {upiLink && (
                                    <a
                                      href={upiLink}
                                      style={{
                                        display: "inline-flex",
                                        alignItems: "center",
                                        gap: "4px",
                                        background:
                                          "linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)",
                                        color: "#ffffff",
                                        padding: "4px 8px",
                                        borderRadius: "6px",
                                        fontSize: "0.6875rem",
                                        fontWeight: 600,
                                        textDecoration: "none",
                                      }}
                                    >
                                      UPI / GPay
                                    </a>
                                  )}
                                  {venmoLink && (
                                    <a
                                      href={venmoLink}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      style={{
                                        display: "inline-flex",
                                        alignItems: "center",
                                        gap: "4px",
                                        background: "#008cff",
                                        color: "#ffffff",
                                        padding: "4px 8px",
                                        borderRadius: "6px",
                                        fontSize: "0.6875rem",
                                        fontWeight: 600,
                                        textDecoration: "none",
                                      }}
                                    >
                                      Venmo
                                    </a>
                                  )}
                                  {cashappLink && (
                                    <a
                                      href={cashappLink}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      style={{
                                        display: "inline-flex",
                                        alignItems: "center",
                                        gap: "4px",
                                        background: "#00d632",
                                        color: "#ffffff",
                                        padding: "4px 8px",
                                        borderRadius: "6px",
                                        fontSize: "0.6875rem",
                                        fontWeight: 600,
                                        textDecoration: "none",
                                      }}
                                    >
                                      Cash App
                                    </a>
                                  )}
                                  {paypalLink && (
                                    <a
                                      href={paypalLink}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      style={{
                                        display: "inline-flex",
                                        alignItems: "center",
                                        gap: "4px",
                                        background: "#003087",
                                        color: "#ffffff",
                                        padding: "4px 8px",
                                        borderRadius: "6px",
                                        fontSize: "0.6875rem",
                                        fontWeight: 600,
                                        textDecoration: "none",
                                      }}
                                    >
                                      PayPal
                                    </a>
                                  )}
                                </div>
                              )}

                              {/* Settle Status Toggle */}
                              {canToggleSettle ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    settleMutation.mutate({
                                      billId: bill.id,
                                      fromUserId: s.from_user_id,
                                      toUserId: s.to_user_id,
                                      isSettled: !s.is_settled,
                                    })
                                  }
                                  disabled={settleMutation.isPending}
                                  aria-label={`${s.is_settled ? "Mark transfer as pending" : "Mark transfer as settled"}: ${s.from_user_name} to ${s.to_user_name}`}
                                  style={{
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: "4px",
                                    background:
                                      "var(--mosaic-color-surface-subtle, #f8fafc)",
                                    border:
                                      "1px solid var(--mosaic-color-border-card, #e2e8f0)",
                                    color: "var(--mosaic-color-text-secondary)",
                                    borderRadius: "6px",
                                    padding: "6px 10px",
                                    minHeight: "36px",
                                    fontSize: "0.75rem",
                                    fontWeight: 600,
                                    cursor: "pointer",
                                  }}
                                >
                                  {s.is_settled ? (
                                    <>
                                      <CheckCircle2 size={13} />
                                      Settled ✓
                                    </>
                                  ) : (
                                    "Mark as settled"
                                  )}
                                </button>
                              ) : (
                                <span
                                  style={{
                                    fontSize: "0.75rem",
                                    color: "var(--mosaic-color-text-secondary)",
                                  }}
                                >
                                  {s.is_settled ? "Settled ✓" : "Pending"}
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
