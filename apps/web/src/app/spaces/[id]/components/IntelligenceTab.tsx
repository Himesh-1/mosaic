"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Search,
  BookOpen,
  Sparkles,
  Archive,
  Plus,
  Tag,
  CheckCircle2,
  ExternalLink,
  Trash2,
  Edit2,
  Download,
  Copy,
  Check,
  FileText,
  MessageSquare,
  Vote,
  Compass,
  Calendar,
  DollarSign,
  Image as ImageIcon,
  ShieldCheck,
  HelpCircle,
  X,
} from "lucide-react";
import {
  SpaceResponse,
  RecallSearchResponse,
  RecallSourceReference,
  KnowledgeItemResponse,
  CreateKnowledgeItemRequest,
  MemoryCollectionResponse,
  CreateMemoryCollectionRequest,
  MemoryCollectionExportResponse,
  MemoryItemRef,
} from "@mosaic/contracts";
import { api } from "../../../../lib/api";
import { Button } from "../../../../components/Button";
import { useToast } from "../../../../context/ToastContext";

interface IntelligenceTabProps {
  space: SpaceResponse;
  currentUserId?: string;
  isHost: boolean;
  isCompleted: boolean;
  onNavigateTab?: (tab: string) => void;
}

type IntelligenceSubTab = "recall" | "brain" | "memorybox";

export function IntelligenceTab({
  space,
  currentUserId,
  isHost,
  isCompleted,
  onNavigateTab,
}: IntelligenceTabProps) {
  const { toast, confirm } = useToast();
  const [activeSubTab, setActiveSubTab] =
    useState<IntelligenceSubTab>("recall");

  // --- 1. Recall State ---
  const [searchQuery, setSearchQuery] = useState("");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [isSearching, setIsSearching] = useState(false);
  const [searchResult, setSearchResult] = useState<RecallSearchResponse | null>(
    null,
  );
  const [searchError, setSearchError] = useState<string | null>(null);

  // --- 2. Collective Brain State ---
  const [knowledgeItems, setKnowledgeItems] = useState<KnowledgeItemResponse[]>(
    [],
  );
  const [brainCategoryFilter, setBrainCategoryFilter] = useState("all");
  const [isBrainLoading, setIsBrainLoading] = useState(false);
  const [brainError, setBrainError] = useState<string | null>(null);
  const [isItemModalOpen, setIsItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<KnowledgeItemResponse | null>(
    null,
  );
  const [itemTitle, setItemTitle] = useState("");
  const [itemContent, setItemContent] = useState("");
  const [itemCategory, setItemCategory] = useState<any>("note");
  const [itemTags, setItemTags] = useState("");
  const [itemConfirmed, setItemConfirmed] = useState(true);

  // --- 3. MemoryBox State ---
  const [collections, setCollections] = useState<MemoryCollectionResponse[]>(
    [],
  );
  const [isMemoryLoading, setIsMemoryLoading] = useState(false);
  const [memoryError, setMemoryError] = useState<string | null>(null);
  const [isCollectionModalOpen, setIsCollectionModalOpen] = useState(false);
  const [editingCollection, setEditingCollection] =
    useState<MemoryCollectionResponse | null>(null);
  const [collTitle, setCollTitle] = useState("");
  const [collDescription, setCollDescription] = useState("");
  const [collVisibility, setCollVisibility] = useState<"members" | "private">(
    "members",
  );
  const [collItems, setCollItems] = useState<MemoryItemRef[]>([]);
  const [newItemType, setNewItemType] = useState<
    "photo" | "message" | "decision" | "milestone" | "note"
  >("note");
  const [newItemTitle, setNewItemTitle] = useState("");
  const [newItemCaption, setNewItemCaption] = useState("");

  // Export State
  const [exportedData, setExportedData] =
    useState<MemoryCollectionExportResponse | null>(null);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [isCopied, setIsCopied] = useState(false);

  // ----------------------------------------------------
  // Recall Actions
  // ----------------------------------------------------
  const handleRecallSearch = async (
    e?: React.FormEvent,
    overrideQuery?: string,
  ) => {
    if (e) e.preventDefault();
    const q = (
      overrideQuery !== undefined ? overrideQuery : searchQuery
    ).trim();
    if (!q) return;

    setIsSearching(true);
    setSearchError(null);
    try {
      const typeParam = sourceFilter !== "all" ? sourceFilter : undefined;
      const res = await api.recallSearch(space.id, q, undefined, typeParam);
      setSearchResult(res);
    } catch (err: any) {
      setSearchError(err?.message || "Search failed. Please try again.");
    } finally {
      setIsSearching(false);
    }
  };

  // ----------------------------------------------------
  // Brain Actions
  // ----------------------------------------------------
  const loadBrainItems = useCallback(async () => {
    setIsBrainLoading(true);
    setBrainError(null);
    try {
      const cat =
        brainCategoryFilter !== "all" ? brainCategoryFilter : undefined;
      const items = await api.listKnowledgeItems(space.id, cat);
      setKnowledgeItems(items);
    } catch (err: any) {
      setBrainError(err?.message || "Failed to load knowledge items.");
    } finally {
      setIsBrainLoading(false);
    }
  }, [space.id, brainCategoryFilter]);

  useEffect(() => {
    if (activeSubTab === "brain") {
      loadBrainItems();
    }
  }, [activeSubTab, loadBrainItems]);

  const handleOpenItemModal = (item?: KnowledgeItemResponse) => {
    if (item) {
      setEditingItem(item);
      setItemTitle(item.title);
      setItemContent(item.content);
      setItemCategory(item.category);
      setItemTags(item.tags.join(", "));
      setItemConfirmed(item.is_confirmed);
    } else {
      setEditingItem(null);
      setItemTitle("");
      setItemContent("");
      setItemCategory("note");
      setItemTags("");
      setItemConfirmed(true);
    }
    setIsItemModalOpen(true);
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemTitle.trim() || !itemContent.trim()) return;

    const parsedTags = itemTags
      .split(",")
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);

    try {
      if (editingItem) {
        await api.updateKnowledgeItem(space.id, editingItem.id, {
          title: itemTitle.trim(),
          content: itemContent.trim(),
          category: itemCategory,
          tags: parsedTags,
          is_confirmed: itemConfirmed,
        });
      } else {
        await api.createKnowledgeItem(space.id, {
          title: itemTitle.trim(),
          content: itemContent.trim(),
          category: itemCategory,
          tags: parsedTags,
          is_confirmed: itemConfirmed,
        });
      }
      setIsItemModalOpen(false);
      await loadBrainItems();
    } catch (err: any) {
      toast.error(err?.message || "Failed to save knowledge item.");
    }
  };

  const handleDeleteItem = async (itemId: string) => {
    const ok = await confirm({
      title: "Delete Knowledge Item",
      message: "Are you sure you want to delete this knowledge item?",
      confirmLabel: "Delete",
      danger: true,
    });
    if (!ok) return;
    try {
      await api.deleteKnowledgeItem(space.id, itemId);
      await loadBrainItems();
    } catch (err: any) {
      toast.error(err?.message || "Failed to delete item.");
    }
  };

  // ----------------------------------------------------
  // MemoryBox Actions
  // ----------------------------------------------------
  const loadCollections = useCallback(async () => {
    setIsMemoryLoading(true);
    setMemoryError(null);
    try {
      const list = await api.listMemoryCollections(space.id);
      setCollections(list);
    } catch (err: any) {
      setMemoryError(err?.message || "Failed to load collections.");
    } finally {
      setIsMemoryLoading(false);
    }
  }, [space.id]);

  useEffect(() => {
    if (activeSubTab === "memorybox") {
      loadCollections();
    }
  }, [activeSubTab, loadCollections]);

  const handleOpenCollectionModal = (coll?: MemoryCollectionResponse) => {
    if (coll) {
      setEditingCollection(coll);
      setCollTitle(coll.title);
      setCollDescription(coll.description || "");
      setCollVisibility(coll.visibility === "private" ? "private" : "members");
      setCollItems([...coll.items]);
    } else {
      setEditingCollection(null);
      setCollTitle("");
      setCollDescription("");
      setCollVisibility("members");
      setCollItems([]);
    }
    setNewItemTitle("");
    setNewItemCaption("");
    setIsCollectionModalOpen(true);
  };

  const handleAddMemoryItem = () => {
    if (!newItemTitle.trim()) return;
    const item: MemoryItemRef = {
      item_type: newItemType,
      title: newItemTitle.trim(),
      caption: newItemCaption.trim() || undefined,
      timestamp: new Date().toISOString(),
    };
    setCollItems((prev) => [...prev, item]);
    setNewItemTitle("");
    setNewItemCaption("");
  };

  const handleRemoveMemoryItem = (index: number) => {
    setCollItems((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSaveCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!collTitle.trim()) return;

    try {
      if (editingCollection) {
        await api.updateMemoryCollection(space.id, editingCollection.id, {
          title: collTitle.trim(),
          description: collDescription.trim() || null,
          visibility: collVisibility,
          items: collItems,
        });
      } else {
        await api.createMemoryCollection(space.id, {
          title: collTitle.trim(),
          description: collDescription.trim() || null,
          visibility: collVisibility,
          items: collItems,
        });
      }
      setIsCollectionModalOpen(false);
      await loadCollections();
    } catch (err: any) {
      toast.error(err?.message || "Failed to save collection.");
    }
  };

  const handleDeleteCollection = async (collId: string) => {
    const ok = await confirm({
      title: "Remove Memory Collection",
      message: "Are you sure you want to remove this curated memory collection?",
      confirmLabel: "Remove",
      danger: true,
    });
    if (!ok) return;
    try {
      await api.deleteMemoryCollection(space.id, collId);
      await loadCollections();
    } catch (err: any) {
      toast.error(err?.message || "Failed to delete collection.");
    }
  };

  const handleExportCollection = async (collId: string) => {
    try {
      const data = await api.exportMemoryCollection(space.id, collId);
      setExportedData(data);
      setIsExportModalOpen(true);
      setIsCopied(false);
    } catch (err: any) {
      toast.error(err?.message || "Failed to export MemoryBox collection.");
    }
  };

  const handleDownloadExportJson = () => {
    if (!exportedData) return;
    const blob = new Blob([JSON.stringify(exportedData, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `mosaic-memorybox-${space.title.toLowerCase().replace(/\\s+/g, "-")}-${exportedData.title.toLowerCase().replace(/\\s+/g, "-")}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleCopyExportJson = () => {
    if (!exportedData) return;
    navigator.clipboard.writeText(JSON.stringify(exportedData, null, 2));
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2000);
  };

  // Helper for rendering source badge icons
  const getSourceIcon = (type: string) => {
    switch (type) {
      case "message":
        return <MessageSquare size={14} />;
      case "poll":
        return <Vote size={14} />;
      case "decision":
        return <CheckCircle2 size={14} />;
      case "checklist":
        return <FileText size={14} />;
      case "schedule":
        return <Calendar size={14} />;
      case "itinerary":
        return <Compass size={14} />;
      case "expense":
        return <DollarSign size={14} />;
      case "asset":
        return <ImageIcon size={14} />;
      case "knowledge_item":
        return <BookOpen size={14} />;
      default:
        return <FileText size={14} />;
    }
  };

  return (
    <div className="intelligence-tab">
      {/* Sub-navigation */}
      <div className="intelligence-subnav" role="tablist">
        <button
          className={`intelligence-subnav-btn ${activeSubTab === "recall" ? "active" : ""}`}
          onClick={() => setActiveSubTab("recall")}
          role="tab"
          aria-selected={activeSubTab === "recall"}
        >
          <Search size={16} />
          <span>Recall Search</span>
        </button>
        <button
          className={`intelligence-subnav-btn ${activeSubTab === "brain" ? "active" : ""}`}
          onClick={() => setActiveSubTab("brain")}
          role="tab"
          aria-selected={activeSubTab === "brain"}
        >
          <BookOpen size={16} />
          <span>Collective Brain</span>
        </button>
        <button
          className={`intelligence-subnav-btn ${activeSubTab === "memorybox" ? "active" : ""}`}
          onClick={() => setActiveSubTab("memorybox")}
          role="tab"
          aria-selected={activeSubTab === "memorybox"}
        >
          <Sparkles size={16} />
          <span>MemoryBox</span>
        </button>
      </div>

      {/* ========================================================================= */}
      {/* SUBTAB 1: RECALL SEARCH & PROVENANCE                                      */}
      {/* ========================================================================= */}
      {activeSubTab === "recall" && (
        <section className="recall-section">
          <div className="recall-header">
            <h2 className="recall-title">Space Recall</h2>
            <p className="recall-desc">
              Search verified historical records with clear provenance. Answers
              are deterministic, cited from source messages, decisions,
              schedules, and media.
            </p>
          </div>

          {/* Search Box */}
          <form
            className="recall-search-bar"
            onSubmit={(e) => handleRecallSearch(e)}
          >
            <div className="recall-input-wrapper">
              <Search size={18} className="recall-search-icon" />
              <input
                type="text"
                placeholder="Search anything (e.g., 'wifi code', 'dinner plan', 'budget')..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="recall-search-input"
              />
              {searchQuery && (
                <button
                  type="button"
                  className="recall-clear-btn"
                  onClick={() => setSearchQuery("")}
                >
                  <X size={16} />
                </button>
              )}
            </div>
            <Button
              type="submit"
              variant="primary"
              disabled={isSearching || !searchQuery.trim()}
              className="recall-submit-btn"
            >
              {isSearching ? "Searching..." : "Search"}
            </Button>
          </form>

          {/* Filter Chips */}
          <div className="recall-filter-chips">
            {[
              { id: "all", label: "All Records" },
              { id: "message", label: "Messages" },
              { id: "poll", label: "Polls" },
              { id: "decision", label: "Decisions" },
              { id: "checklist", label: "Checklists" },
              { id: "schedule", label: "Schedule" },
              { id: "expense", label: "Expenses" },
              { id: "asset", label: "Media" },
              { id: "knowledge_item", label: "Knowledge" },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                className={`recall-chip ${sourceFilter === f.id ? "active" : ""}`}
                onClick={() => {
                  setSourceFilter(f.id);
                  if (searchQuery.trim()) {
                    handleRecallSearch(undefined, searchQuery);
                  }
                }}
              >
                {f.label}
              </button>
            ))}
          </div>

          {searchError && (
            <div className="intelligence-error-banner">
              <span>{searchError}</span>
            </div>
          )}

          {/* Grounded Summary Card */}
          {searchResult?.grounded_summary && (
            <div className="recall-grounded-card">
              <div className="grounded-card-header">
                <div className="grounded-card-title-group">
                  <ShieldCheck size={18} className="grounded-shield-icon" />
                  <span className="grounded-card-title">Grounded Answer</span>
                </div>
                <span className="grounded-card-badge">Provenance-Backed</span>
              </div>
              <p className="grounded-card-body">
                {searchResult.grounded_summary}
              </p>
              <div className="grounded-card-footer">
                <span>
                  Verified against {searchResult.total_count} space record(s).
                  Derived summaries never alter original evidence.
                </span>
              </div>
            </div>
          )}

          {/* Results List */}
          {searchResult && (
            <div className="recall-results-list">
              <div className="recall-results-header">
                <h3>
                  Results ({searchResult.total_count} match
                  {searchResult.total_count !== 1 ? "es" : ""})
                </h3>
              </div>

              {searchResult.results.length === 0 ? (
                <div className="intelligence-empty-state">
                  <HelpCircle size={32} />
                  <p>
                    No matching records found for &ldquo;{searchResult.query}
                    &rdquo;.
                  </p>
                  <span>
                    Try a broader keyword or inspect other space tabs.
                  </span>
                </div>
              ) : (
                <div className="recall-cards-grid">
                  {searchResult.results.map((res, i) => (
                    <div
                      key={`${res.source_id}-${i}`}
                      className="recall-result-card"
                    >
                      <div className="recall-card-top">
                        <span
                          className={`source-type-pill source-${res.source_type}`}
                        >
                          {getSourceIcon(res.source_type)}
                          <span style={{ textTransform: "capitalize" }}>
                            {res.source_type.replace("_", " ")}
                          </span>
                        </span>
                        <span className="confidence-pill">
                          {Math.round(res.confidence_score * 100)}% match
                        </span>
                      </div>

                      <h4 className="recall-card-title">{res.title}</h4>
                      <p className="recall-card-snippet">
                        &ldquo;{res.snippet}&rdquo;
                      </p>

                      <div className="recall-card-meta">
                        <span>{res.author_name || "Space Member"}</span>
                        <span>•</span>
                        <span>
                          {new Date(res.created_at).toLocaleDateString([], {
                            month: "short",
                            day: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>

                      <div className="recall-card-footer">
                        {onNavigateTab && (
                          <button
                            type="button"
                            className="recall-provenance-link"
                            onClick={() => {
                              const tab =
                                res.source_type === "knowledge_item"
                                  ? "intelligence"
                                  : res.source_type === "asset"
                                    ? "gallery"
                                    : [
                                          "schedule",
                                          "itinerary",
                                          "expense",
                                          "meeting_point",
                                        ].includes(res.source_type)
                                      ? "event"
                                      : [
                                            "poll",
                                            "checklist",
                                            "decision",
                                          ].includes(res.source_type)
                                        ? "organize"
                                        : "home";
                              onNavigateTab(tab);
                            }}
                          >
                            <span>Open Source Record</span>
                            <ExternalLink size={14} />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Suggested Queries When Idle */}
          {!searchResult && (
            <div className="recall-suggestions">
              <h4>Suggested Queries</h4>
              <div className="suggestions-list">
                {[
                  "gate pass code",
                  "wifi credentials",
                  "team schedule",
                  "coffee",
                  "meeting point",
                  "expenses",
                ].map((sq) => (
                  <button
                    key={sq}
                    type="button"
                    className="suggestion-tag"
                    onClick={() => {
                      setSearchQuery(sq);
                      handleRecallSearch(undefined, sq);
                    }}
                  >
                    &ldquo;{sq}&rdquo;
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* ========================================================================= */}
      {/* SUBTAB 2: COLLECTIVE BRAIN (KNOWLEDGE ITEMS)                              */}
      {/* ========================================================================= */}
      {activeSubTab === "brain" && (
        <section className="brain-section">
          <div className="brain-header">
            <div>
              <h2 className="brain-title">Collective Brain</h2>
              <p className="brain-desc">
                Organized shared knowledge for this group: confirmed decisions,
                plans, links, preferences, and reference notes.
              </p>
            </div>
            {!isCompleted && (
              <Button
                variant="primary"
                onClick={() => handleOpenItemModal()}
                className="brain-add-btn"
              >
                <Plus size={16} />
                <span>Add Knowledge Item</span>
              </Button>
            )}
          </div>

          {/* Category Filter Chips */}
          <div className="recall-filter-chips">
            {[
              { id: "all", label: "All Knowledge" },
              { id: "decision", label: "Decisions" },
              { id: "plan", label: "Plans" },
              { id: "note", label: "Notes" },
              { id: "resource", label: "Resources & Links" },
              { id: "important", label: "Important" },
              { id: "lesson", label: "Lessons" },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                className={`recall-chip ${brainCategoryFilter === f.id ? "active" : ""}`}
                onClick={() => setBrainCategoryFilter(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>

          {brainError && (
            <div className="intelligence-error-banner">
              <span>{brainError}</span>
            </div>
          )}

          {isBrainLoading ? (
            <div className="intelligence-loading">
              Loading collective brain...
            </div>
          ) : knowledgeItems.length === 0 ? (
            <div className="intelligence-empty-state">
              <BookOpen size={36} />
              <p>No knowledge items saved in this category yet.</p>
              <span>
                Keep key group agreements, wifi keys, and links organized in one
                place.
              </span>
            </div>
          ) : (
            <div className="brain-cards-grid">
              {knowledgeItems.map((item) => (
                <div key={item.id} className="brain-item-card">
                  <div className="brain-card-header">
                    <span className={`category-pill category-${item.category}`}>
                      {item.category}
                    </span>
                    {item.is_confirmed && (
                      <span className="confirmed-pill">
                        <Check size={12} /> Confirmed
                      </span>
                    )}
                  </div>

                  <h3 className="brain-card-title">{item.title}</h3>
                  <p className="brain-card-content">{item.content}</p>

                  {item.tags && item.tags.length > 0 && (
                    <div className="brain-card-tags">
                      {item.tags.map((t, idx) => (
                        <span key={idx} className="tag-chip">
                          #{t}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="brain-card-footer">
                    <span className="brain-card-date">
                      {new Date(item.created_at).toLocaleDateString([], {
                        month: "short",
                        day: "numeric",
                      })}
                    </span>
                    {!isCompleted && (
                      <div className="brain-card-actions">
                        <button
                          type="button"
                          className="action-icon-btn"
                          title="Edit Item"
                          onClick={() => handleOpenItemModal(item)}
                        >
                          <Edit2 size={14} />
                        </button>
                        <button
                          type="button"
                          className="action-icon-btn danger"
                          title="Delete Item"
                          onClick={() => handleDeleteItem(item.id)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ========================================================================= */}
      {/* SUBTAB 3: MEMORYBOX (CURATED COLLECTIONS)                                  */}
      {/* ========================================================================= */}
      {activeSubTab === "memorybox" && (
        <section className="memorybox-section">
          <div className="memorybox-header">
            <div>
              <h2 className="memorybox-title">MemoryBox</h2>
              <p className="memorybox-desc">
                Curate selected highlights, memories, and moments. Export your
                group&apos;s final story cleanly without saving raw, unneeded
                logs.
              </p>
            </div>
            {!isCompleted && (
              <Button
                variant="primary"
                onClick={() => handleOpenCollectionModal()}
                className="memorybox-add-btn"
              >
                <Plus size={16} />
                <span>New Collection</span>
              </Button>
            )}
          </div>

          {memoryError && (
            <div className="intelligence-error-banner">
              <span>{memoryError}</span>
            </div>
          )}

          {isMemoryLoading ? (
            <div className="intelligence-loading">
              Loading curated memories...
            </div>
          ) : collections.length === 0 ? (
            <div className="intelligence-empty-state">
              <Sparkles size={36} />
              <p>No curated memory collections yet.</p>
              <span>
                Build an album of selected highlights, quotes, and milestone
                moments.
              </span>
            </div>
          ) : (
            <div className="memorybox-cards-grid">
              {collections.map((coll) => (
                <div key={coll.id} className="memorybox-card">
                  <div className="memorybox-card-header">
                    <span className="visibility-pill">
                      {coll.visibility === "private"
                        ? "Private"
                        : "Space Members"}
                    </span>
                    <span className="items-count-badge">
                      {coll.item_count} highlight
                      {coll.item_count !== 1 ? "s" : ""}
                    </span>
                  </div>

                  <h3 className="memorybox-card-title">{coll.title}</h3>
                  {coll.description && (
                    <p className="memorybox-card-desc">{coll.description}</p>
                  )}

                  {coll.items && coll.items.length > 0 && (
                    <div className="memorybox-items-preview">
                      {coll.items.slice(0, 3).map((it, idx) => (
                        <div key={idx} className="preview-item-row">
                          <span className="preview-type-tag">
                            {it.item_type}
                          </span>
                          <span className="preview-title">
                            {it.title || it.caption || "Moment"}
                          </span>
                        </div>
                      ))}
                      {coll.items.length > 3 && (
                        <span className="preview-more-count">
                          +{coll.items.length - 3} more moments
                        </span>
                      )}
                    </div>
                  )}

                  <div className="memorybox-card-footer">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => handleExportCollection(coll.id)}
                      className="export-btn"
                    >
                      <Download size={14} />
                      <span>Export MemoryBox</span>
                    </Button>

                    {!isCompleted && (
                      <div className="memorybox-actions">
                        <button
                          type="button"
                          className="action-icon-btn"
                          title="Edit Collection"
                          onClick={() => handleOpenCollectionModal(coll)}
                        >
                          <Edit2 size={14} />
                        </button>
                        <button
                          type="button"
                          className="action-icon-btn danger"
                          title="Delete Collection"
                          onClick={() => handleDeleteCollection(coll.id)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ========================================================================= */}
      {/* MODAL: ADD / EDIT KNOWLEDGE ITEM                                          */}
      {/* ========================================================================= */}
      {isItemModalOpen && (
        <div className="mosaic-modal-overlay" role="dialog" aria-modal="true">
          <div className="mosaic-modal-card">
            <div className="mosaic-modal-header">
              <h3>
                {editingItem ? "Edit Knowledge Item" : "Add Knowledge Item"}
              </h3>
              <button
                type="button"
                className="mosaic-modal-close"
                onClick={() => setIsItemModalOpen(false)}
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSaveItem} className="mosaic-modal-form">
              <div className="form-group">
                <label>Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g., Basecamp Wifi Password or Dinner Decision"
                  value={itemTitle}
                  onChange={(e) => setItemTitle(e.target.value)}
                />
              </div>

              <div className="form-row">
                <div className="form-group flex-1">
                  <label>Category</label>
                  <select
                    value={itemCategory}
                    onChange={(e) => setItemCategory(e.target.value as any)}
                  >
                    <option value="note">Note</option>
                    <option value="decision">Decision</option>
                    <option value="plan">Plan</option>
                    <option value="resource">Resource / Link</option>
                    <option value="important">Important</option>
                    <option value="lesson">Lesson</option>
                    <option value="preference">Preference</option>
                  </select>
                </div>
                <div className="form-group flex-1">
                  <label>Tags (comma separated)</label>
                  <input
                    type="text"
                    placeholder="wifi, packing, gate"
                    value={itemTags}
                    onChange={(e) => setItemTags(e.target.value)}
                  />
                </div>
              </div>

              <div className="form-group">
                <label>Content *</label>
                <textarea
                  required
                  rows={4}
                  placeholder="Details, link URLs, credentials, or agreed choices..."
                  value={itemContent}
                  onChange={(e) => setItemContent(e.target.value)}
                />
              </div>

              <div className="form-checkbox-row">
                <input
                  type="checkbox"
                  id="itemConfirmedCheck"
                  checked={itemConfirmed}
                  onChange={(e) => setItemConfirmed(e.target.checked)}
                />
                <label htmlFor="itemConfirmedCheck">
                  Confirmed & Agreed by Group
                </label>
              </div>

              <div className="mosaic-modal-actions">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setIsItemModalOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" variant="primary">
                  {editingItem ? "Update Item" : "Save Knowledge"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: CREATE / EDIT MEMORY COLLECTION                                    */}
      {/* ========================================================================= */}
      {isCollectionModalOpen && (
        <div className="mosaic-modal-overlay" role="dialog" aria-modal="true">
          <div className="mosaic-modal-card large">
            <div className="mosaic-modal-header">
              <h3>
                {editingCollection
                  ? "Edit Memory Collection"
                  : "New Memory Collection"}
              </h3>
              <button
                type="button"
                className="mosaic-modal-close"
                onClick={() => setIsCollectionModalOpen(false)}
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSaveCollection} className="mosaic-modal-form">
              <div className="form-group">
                <label>Collection Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g., Summit Day Highlights, Hackathon Demo Moments"
                  value={collTitle}
                  onChange={(e) => setCollTitle(e.target.value)}
                />
              </div>

              <div className="form-row">
                <div className="form-group flex-2">
                  <label>Description</label>
                  <input
                    type="text"
                    placeholder="Brief group memory recap or story context..."
                    value={collDescription}
                    onChange={(e) => setCollDescription(e.target.value)}
                  />
                </div>
                <div className="form-group flex-1">
                  <label>Visibility</label>
                  <select
                    value={collVisibility}
                    onChange={(e) => setCollVisibility(e.target.value as any)}
                  >
                    <option value="members">Space Members</option>
                    <option value="private">Private (Only Me)</option>
                  </select>
                </div>
              </div>

              {/* Memory Items Section */}
              <div className="curation-box">
                <h4>Curated Highlights ({collItems.length})</h4>
                <div className="add-memory-row">
                  <select
                    value={newItemType}
                    onChange={(e) => setNewItemType(e.target.value as any)}
                    className="item-type-select"
                  >
                    <option value="photo">Photo</option>
                    <option value="message">Quote / Message</option>
                    <option value="milestone">Milestone</option>
                    <option value="decision">Decision</option>
                    <option value="note">Note</option>
                  </select>
                  <input
                    type="text"
                    placeholder="Highlight title..."
                    value={newItemTitle}
                    onChange={(e) => setNewItemTitle(e.target.value)}
                    className="item-title-input"
                  />
                  <input
                    type="text"
                    placeholder="Caption (optional)..."
                    value={newItemCaption}
                    onChange={(e) => setNewItemCaption(e.target.value)}
                    className="item-caption-input"
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={handleAddMemoryItem}
                    disabled={!newItemTitle.trim()}
                  >
                    Add Moment
                  </Button>
                </div>

                {collItems.length > 0 && (
                  <div className="curated-items-list">
                    {collItems.map((it, idx) => (
                      <div key={idx} className="curated-item-chip">
                        <span className="chip-type">{it.item_type}</span>
                        <span className="chip-title">{it.title}</span>
                        {it.caption && (
                          <span className="chip-caption">
                            &ldquo;{it.caption}&rdquo;
                          </span>
                        )}
                        <button
                          type="button"
                          className="chip-remove"
                          onClick={() => handleRemoveMemoryItem(idx)}
                        >
                          <X size={12} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="mosaic-modal-actions">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setIsCollectionModalOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" variant="primary">
                  {editingCollection ? "Update Collection" : "Save MemoryBox"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: EXPORT MEMORYBOX VIEWER                                            */}
      {/* ========================================================================= */}
      {isExportModalOpen && exportedData && (
        <div className="mosaic-modal-overlay" role="dialog" aria-modal="true">
          <div className="mosaic-modal-card large">
            <div className="mosaic-modal-header">
              <h3>MemoryBox Export: {exportedData.title}</h3>
              <button
                type="button"
                className="mosaic-modal-close"
                onClick={() => setIsExportModalOpen(false)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="export-viewer-body">
              <div className="export-meta-banner">
                <div>
                  <strong>Space:</strong> {exportedData.space_title} •{" "}
                  <strong>Items:</strong> {exportedData.item_count}
                </div>
                <span>
                  Exported{" "}
                  {new Date(exportedData.exported_at).toLocaleDateString()}
                </span>
              </div>

              <pre className="export-json-code">
                {JSON.stringify(exportedData, null, 2)}
              </pre>
            </div>

            <div className="mosaic-modal-actions">
              <Button
                type="button"
                variant="secondary"
                onClick={handleCopyExportJson}
              >
                {isCopied ? <Check size={16} /> : <Copy size={16} />}
                <span>{isCopied ? "Copied!" : "Copy JSON"}</span>
              </Button>
              <Button
                type="button"
                variant="primary"
                onClick={handleDownloadExportJson}
              >
                <Download size={16} />
                <span>Download File</span>
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
