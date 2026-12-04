"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Plus, Users, ArrowRight, Sparkles, Layers } from "lucide-react";
import { SpaceSummary } from "@mosaic/contracts";
import { api } from "../../lib/api";
import { useAuth } from "../../context/AuthContext";
import { Header } from "../../components/Header";
import { Button } from "../../components/Button";
import { CreateSpaceModal } from "../../components/CreateSpaceModal";
import {
  getSpaceCoverGradient,
  getSpaceTemplateLabel,
  getSpaceTemplateSubtitle,
} from "../../lib/spaceCover";

export default function SpacesIndexPage() {
  const { user } = useAuth();
  const [spaces, setSpaces] = useState<SpaceSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  useEffect(() => {
    let isMounted = true;
    async function loadSpaces() {
      try {
        const list = await api.getMySpaces();
        if (isMounted) setSpaces(list);
      } catch (err) {
        console.error("Failed to load spaces:", err);
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    loadSpaces();
    return () => {
      isMounted = false;
    };
  }, [user]);

  return (
    <div className="mosaic-shell" style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <Header onOpenCreateSpace={() => setIsCreateOpen(true)} />

      <main className="container" style={{ flex: 1, paddingTop: "32px", paddingBottom: "48px", maxWidth: "1140px" }}>
        <div className="spaces-index-header">
          <div>
            <div className="home-hub-eyebrow" style={{ marginBottom: "8px" }}>
              <Layers size={14} aria-hidden="true" />
              <span>Private Hubs</span>
            </div>
            <h1 className="spaces-index-title">My Spaces</h1>
            <p className="spaces-index-subtitle">
              Private collaborative environments for trips, events, hackathons,
              and gatherings.
            </p>
          </div>
          <Button variant="primary" onClick={() => setIsCreateOpen(true)}>
            <Plus size={18} aria-hidden="true" />
            <span>Create Space</span>
          </Button>
        </div>

        {loading ? (
          <div className="home-spaces-loading" role="status">
            Loading your Spaces…
          </div>
        ) : spaces.length === 0 ? (
          <div className="home-empty-spaces-card">
            <div className="home-empty-spaces-icon">
              <Sparkles size={26} aria-hidden="true" />
            </div>
            <h3>No Spaces yet</h3>
            <p>
              Create a Space for an upcoming roadtrip, hackathon team, or casual
              hangout with friends.
            </p>
            <div className="home-empty-spaces-actions">
              <Button variant="primary" onClick={() => setIsCreateOpen(true)}>
                <Plus size={16} aria-hidden="true" />
                <span>Start Your First Space</span>
              </Button>
            </div>
          </div>
        ) : (
          <div className="home-spaces-grid">
            {spaces.map((sp) => (
              <Link
                key={sp.id}
                href={`/spaces/${sp.id}`}
                className="mosaic-space-card"
              >
                <div
                  className="space-card-cover"
                  style={{ background: getSpaceCoverGradient(sp.cover_color) }}
                >
                  <div className="space-card-cover-pattern" />
                  <div className="space-card-cover-overlay" />
                  <div className="space-card-cover-top">
                    <span className="space-card-category">
                      {getSpaceTemplateLabel(sp.template)}
                    </span>
                    <span className="space-card-status-pill" style={{ textTransform: "capitalize" }}>
                      {sp.status}
                    </span>
                  </div>
                  <div className="space-card-cover-bottom">
                    <h3 className="space-card-title">{sp.title}</h3>
                  </div>
                </div>
                <div className="space-card-body">
                  <p className="space-card-desc">
                    {getSpaceTemplateSubtitle(sp.template)}
                  </p>
                  <div className="space-card-footer">
                    <div className="space-card-meta">
                      <span className="space-card-members">
                        <Users size={14} aria-hidden="true" />
                        <span>
                          {sp.member_count}{" "}
                          {sp.member_count === 1 ? "member" : "members"}
                        </span>
                      </span>
                      {sp.current_role && (
                        <span className="space-card-role-badge">
                          {sp.current_role}
                        </span>
                      )}
                    </div>
                    <span className="space-card-open-btn">
                      <span>Open</span>
                      <ArrowRight size={14} aria-hidden="true" />
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </main>

      <CreateSpaceModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
      />
    </div>
  );
}
