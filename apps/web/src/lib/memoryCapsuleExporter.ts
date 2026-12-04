/**
 * Mosaic Self-Contained HTML Memory Capsule Exporter
 * Generates an offline-viewable, standalone single-file HTML document
 * containing the complete archival record of a Space:
 * - Event header, metadata, attendee roster
 * - Group chat stream with authors & timestamps
 * - Official decisions & poll outcomes
 * - Hackathon demo day project expo entries & scores
 * - Pub trivia tournament questions & leaderboard podium
 * - Itemized bill split summaries & settlements
 * - Media vault asset catalog
 * - Built-in responsive dark/light mode and print-to-PDF styles
 */

import { SpaceExportResponse } from "@mosaic/contracts";
import { api } from "./api";

function escapeHtml(str: string | null | undefined): string {
  if (!str) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function formatDate(isoStr?: string | null): string {
  if (!isoStr) return "";
  try {
    const d = new Date(isoStr);
    return d.toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return isoStr;
  }
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

export function generateMemoryCapsuleHtml(data: SpaceExportResponse): string {
  const space = data.space || ({} as any);
  const members = data.members || [];
  const artifacts = data.artifacts || [];
  const assets = data.assets || [];

  const messages = artifacts.filter((a) => a.type === "message");
  const polls = artifacts.filter((a) => a.type === "poll");
  const decisions = artifacts.filter((a) => a.type === "decision");
  const checklists = artifacts.filter((a) => a.type === "checklist");
  const questions = artifacts.filter((a) => a.type === "question");
  const projects = artifacts.filter((a) => a.type === "project_submission");
  const trivia = artifacts.filter((a) => a.type === "trivia_quiz");
  const bills = artifacts.filter((a) => a.type === "bill_split");
  const foodruns = artifacts.filter((a) => a.type === "food_run");

  const memberNameMap: Record<string, string> = {};
  members.forEach((m) => {
    memberNameMap[m.user_id] = m.display_name || "Participant";
  });

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(space.title || "Mosaic Space")} — Memory Capsule</title>
  <style>
    :root {
      --bg: #090d16;
      --card-bg: #111827;
      --border: rgba(255, 255, 255, 0.1);
      --text-main: #f8fafc;
      --text-muted: #94a3b8;
      --brand: #a855f7;
      --brand-gradient: linear-gradient(135deg, #a855f7 0%, #6366f1 100%);
      --amber: #f59e0b;
      --emerald: #10b981;
      --rose: #f43f5e;
      --radius: 14px;
    }

    @media (prefers-color-scheme: light) {
      :root {
        --bg: #f8fafc;
        --card-bg: #ffffff;
        --border: #e2e8f0;
        --text-main: #0f172a;
        --text-muted: #64748b;
      }
    }

    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background-color: var(--bg);
      color: var(--text-main);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      line-height: 1.6;
      padding: 32px 16px;
    }

    .container {
      max-width: 900px;
      margin: 0 auto;
    }

    /* HEADER BANNER */
    .hero-banner {
      background: var(--brand-gradient);
      color: #ffffff;
      padding: 36px 32px;
      border-radius: 20px;
      margin-bottom: 24px;
      box-shadow: 0 10px 30px rgba(168, 85, 247, 0.25);
    }
    .badge {
      display: inline-block;
      background: rgba(255, 255, 255, 0.2);
      backdrop-filter: blur(8px);
      padding: 4px 12px;
      border-radius: 999px;
      font-size: 0.75rem;
      font-weight: 700;
      letter-spacing: 0.05em;
      text-transform: uppercase;
      margin-bottom: 12px;
    }
    .hero-title {
      font-size: 2rem;
      font-weight: 900;
      letter-spacing: -0.02em;
      margin-bottom: 8px;
    }
    .hero-desc {
      font-size: 1rem;
      opacity: 0.9;
      max-width: 600px;
      margin-bottom: 20px;
    }
    .hero-meta {
      display: flex;
      flex-wrap: wrap;
      gap: 16px;
      font-size: 0.8125rem;
      opacity: 0.85;
    }

    /* STATS ROW */
    .stats-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
      gap: 12px;
      margin-bottom: 28px;
    }
    .stat-card {
      background-color: var(--card-bg);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 16px;
      text-align: center;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.04);
    }
    .stat-val {
      font-size: 1.5rem;
      font-weight: 800;
      color: var(--brand);
    }
    .stat-lbl {
      font-size: 0.75rem;
      color: var(--text-muted);
      text-transform: uppercase;
      font-weight: 600;
      margin-top: 2px;
    }

    /* NAV FILTER TABS */
    .filter-tabs {
      display: flex;
      gap: 8px;
      overflow-x: auto;
      padding-bottom: 8px;
      margin-bottom: 24px;
      border-bottom: 1px solid var(--border);
    }
    .tab-btn {
      padding: 8px 16px;
      border-radius: 999px;
      border: 1px solid var(--border);
      background: var(--card-bg);
      color: var(--text-muted);
      font-size: 0.875rem;
      font-weight: 600;
      cursor: pointer;
      white-space: nowrap;
      transition: all 0.15s ease;
    }
    .tab-btn.active {
      background: var(--brand);
      color: #ffffff;
      border-color: var(--brand);
    }

    /* SECTION STYLES */
    .capsule-section {
      display: none;
    }
    .capsule-section.active {
      display: block;
    }
    .section-title {
      font-size: 1.25rem;
      font-weight: 800;
      margin-bottom: 16px;
      display: flex;
      align-items: center;
      gap: 8px;
    }

    /* CHAT STREAM */
    .chat-stream {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .chat-bubble {
      background-color: var(--card-bg);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 14px 18px;
      box-shadow: 0 1px 4px rgba(0, 0, 0, 0.03);
    }
    .chat-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 6px;
      font-size: 0.8125rem;
    }
    .chat-author {
      font-weight: 700;
      color: var(--brand);
    }
    .chat-time {
      color: var(--text-muted);
      font-size: 0.75rem;
    }
    .chat-body {
      font-size: 0.9375rem;
      white-space: pre-wrap;
      word-break: break-word;
    }

    /* DECISIONS & POLLS */
    .decision-card {
      background-color: var(--card-bg);
      border: 1px solid rgba(16, 185, 129, 0.35);
      border-left: 4px solid var(--emerald);
      border-radius: 12px;
      padding: 16px 20px;
      margin-bottom: 12px;
    }
    .decision-title {
      font-weight: 800;
      font-size: 1rem;
      color: var(--emerald);
      margin-bottom: 4px;
    }
    .poll-card {
      background-color: var(--card-bg);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 16px 20px;
      margin-bottom: 12px;
    }
    .poll-option-row {
      margin: 8px 0;
    }
    .poll-bar {
      height: 8px;
      background: rgba(168, 85, 247, 0.2);
      border-radius: 4px;
      overflow: hidden;
      margin-top: 4px;
    }
    .poll-fill {
      height: 100%;
      background: var(--brand);
      border-radius: 4px;
    }

    /* PROJECT EXPO */
    .project-card {
      background-color: var(--card-bg);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 20px;
      margin-bottom: 14px;
    }
    .project-track {
      font-size: 0.6875rem;
      font-weight: 700;
      text-transform: uppercase;
      padding: 2px 8px;
      border-radius: 999px;
      background: rgba(168, 85, 247, 0.15);
      color: var(--brand);
    }

    /* ROSTER */
    .roster-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
      gap: 10px;
    }
    .member-item {
      background: var(--card-bg);
      border: 1px solid var(--border);
      padding: 10px 14px;
      border-radius: 10px;
      font-size: 0.875rem;
      display: flex;
      align-items: center;
      gap: 8px;
    }

    /* FOOTER */
    .capsule-footer {
      text-align: center;
      color: var(--text-muted);
      font-size: 0.8125rem;
      margin-top: 48px;
      padding-top: 24px;
      border-top: 1px solid var(--border);
    }

    @media print {
      body { background: #ffffff; color: #000000; padding: 0; }
      .filter-tabs, .print-btn { display: none !important; }
      .capsule-section { display: block !important; margin-bottom: 32px; }
      .hero-banner { box-shadow: none; border: 1px solid #ccc; color: #000; background: #eee; }
    }
  </style>
</head>
<body>
  <div class="container">
    <!-- HERO HEADER -->
    <div class="hero-banner">
      <span class="badge">Mosaic Offline Memory Capsule</span>
      <h1 class="hero-title">${escapeHtml(space.title || "Mosaic Space")}</h1>
      ${space.description ? `<p class="hero-desc">${escapeHtml(space.description)}</p>` : ""}
      <div class="hero-meta">
        <span>📅 Created: ${formatDate(space.created_at)}</span>
        ${space.completed_at ? `<span>🔒 Completed: ${formatDate(space.completed_at)}</span>` : ""}
        <span>👥 ${members.length} Squad Members</span>
        <span>🏷️ Template: ${escapeHtml(space.template || "gathering")}</span>
      </div>
    </div>

    <!-- SUMMARY METRICS -->
    <div class="stats-grid">
      <div class="stat-card">
        <div class="stat-val">${messages.length}</div>
        <div class="stat-lbl">Messages</div>
      </div>
      <div class="stat-card">
        <div class="stat-val">${assets.length}</div>
        <div class="stat-lbl">Media Vault</div>
      </div>
      <div class="stat-card">
        <div class="stat-val">${decisions.length}</div>
        <div class="stat-lbl">Decisions</div>
      </div>
      <div class="stat-card">
        <div class="stat-val">${polls.length}</div>
        <div class="stat-lbl">Polls</div>
      </div>
      <div class="stat-card">
        <div class="stat-val">${projects.length}</div>
        <div class="stat-lbl">Demos</div>
      </div>
      <div class="stat-card">
        <div class="stat-val">${bills.length}</div>
        <div class="stat-lbl">Bills Split</div>
      </div>
    </div>

    <!-- FILTER TABS -->
    <div class="filter-tabs">
      <button class="tab-btn active" onclick="switchTab('chat')">💬 Messages (${messages.length})</button>
      <button class="tab-btn" onclick="switchTab('decisions')">⚡ Decisions &amp; Polls (${decisions.length + polls.length})</button>
      <button class="tab-btn" onclick="switchTab('projects')">🏆 Expo &amp; Trivia (${projects.length + trivia.length})</button>
      <button class="tab-btn" onclick="switchTab('bills')">💳 Bills &amp; Food Runs (${bills.length + foodruns.length})</button>
      <button class="tab-btn" onclick="switchTab('roster')">👥 Attendee Roster (${members.length})</button>
      <button class="tab-btn" onclick="switchTab('assets')">📁 Media Files (${assets.length})</button>
      <button class="tab-btn print-btn" onclick="window.print()" style="margin-left: auto; background: rgba(255,255,255,0.08);">🖨️ Print / Save PDF</button>
    </div>

    <!-- SECTION: CHAT -->
    <div id="sec-chat" class="capsule-section active">
      <h2 class="section-title">💬 Group Chat Transcript</h2>
      ${
        messages.length === 0
          ? `<p style="color: var(--text-muted);">No messages were sent in this Space.</p>`
          : `<div class="chat-stream">
              ${messages
                .map((m) => {
                  const author = memberNameMap[m.created_by] || "Member";
                  const text = (m.content as any)?.text || "";
                  return `
                  <div class="chat-bubble">
                    <div class="chat-header">
                      <span class="chat-author">${escapeHtml(author)}</span>
                      <span class="chat-time">${formatDate(m.created_at)}</span>
                    </div>
                    <div class="chat-body">${escapeHtml(text)}</div>
                  </div>`;
                })
                .join("")}
            </div>`
      }
    </div>

    <!-- SECTION: DECISIONS & POLLS -->
    <div id="sec-decisions" class="capsule-section">
      <h2 class="section-title">⚡ Official Decisions &amp; Agreements</h2>
      ${
        decisions.length === 0
          ? `<p style="color: var(--text-muted); margin-bottom: 24px;">No official decisions were recorded.</p>`
          : decisions
              .map((d) => {
                const title = (d.content as any)?.title || "Untitled Decision";
                const outcome = (d.content as any)?.outcome || "";
                return `
                <div class="decision-card">
                  <div class="decision-title">✓ ${escapeHtml(title)}</div>
                  ${outcome ? `<p style="font-size: 0.875rem;">${escapeHtml(outcome)}</p>` : ""}
                  <div style="font-size: 0.75rem; color: var(--text-muted); margin-top: 6px;">Recorded on ${formatDate(d.created_at)}</div>
                </div>`;
              })
              .join("")
      }

      <h2 class="section-title" style="margin-top: 32px;">📊 Poll Outcomes</h2>
      ${
        polls.length === 0
          ? `<p style="color: var(--text-muted);">No polls were held.</p>`
          : polls
              .map((p) => {
                const question = (p.content as any)?.question || "Poll";
                const options = (p.content as any)?.options || [];
                const votes = (p.content as any)?.votes || {};
                const totalVotes = Object.values(votes).reduce((sum: number, count: any) => sum + Number(count || 0), 0);
                return `
                <div class="poll-card">
                  <div style="font-weight: 700; margin-bottom: 10px;">${escapeHtml(question)}</div>
                  ${options
                    .map((opt: any) => {
                      const count = votes[opt.id] || 0;
                      const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
                      return `
                      <div class="poll-option-row">
                        <div style="display: flex; justify-content: space-between; font-size: 0.8125rem;">
                          <span>${escapeHtml(opt.text)}</span>
                          <span style="font-family: monospace;">${count} votes (${pct}%)</span>
                        </div>
                        <div class="poll-bar"><div class="poll-fill" style="width: ${pct}%;"></div></div>
                      </div>`;
                    })
                    .join("")}
                </div>`;
              })
              .join("")
      }
    </div>

    <!-- SECTION: PROJECTS & TRIVIA -->
    <div id="sec-projects" class="capsule-section">
      <h2 class="section-title">🏆 Hackathon Demo Day Submissions</h2>
      ${
        projects.length === 0
          ? `<p style="color: var(--text-muted); margin-bottom: 24px;">No project demos submitted.</p>`
          : projects
              .map((p) => {
                const c = (p.content as any) || {};
                return `
                <div class="project-card">
                  <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                    <span class="project-track">${escapeHtml(c.track || "Open Track")}</span>
                    ${c.overall_score ? `<span style="font-weight: 800; color: var(--amber); font-family: monospace;">★ ${Number(c.overall_score).toFixed(1)} / 5.0</span>` : ""}
                  </div>
                  <h3 style="font-size: 1.125rem; font-weight: 800; margin-bottom: 4px;">${escapeHtml(c.title)}</h3>
                  <p style="font-size: 0.875rem; color: var(--text-muted);">${escapeHtml(c.tagline)}</p>
                  ${c.team_members?.length ? `<div style="font-size: 0.75rem; color: var(--text-muted); margin-top: 8px;">Team: ${escapeHtml(c.team_members.join(", "))}</div>` : ""}
                </div>`;
              })
              .join("")
      }

      <h2 class="section-title" style="margin-top: 32px;">🎮 Pub Trivia Leaderboard</h2>
      ${
        trivia.length === 0
          ? `<p style="color: var(--text-muted);">No trivia rounds held.</p>`
          : trivia
              .map((t) => {
                const c = (t.content as any) || {};
                const leaderboard = c.leaderboard || [];
                return `
                <div class="project-card">
                  <h3 style="font-size: 1rem; font-weight: 800; margin-bottom: 12px;">${escapeHtml(c.title || "Pub Trivia")}</h3>
                  ${
                    leaderboard.length === 0
                      ? `<p style="font-size: 0.8125rem; color: var(--text-muted);">No scores recorded.</p>`
                      : leaderboard
                          .map(
                            (entry: any, i: number) => `
                        <div style="display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px solid var(--border); font-size: 0.875rem;">
                          <span>#${i + 1} ${escapeHtml(entry.user_name || "Contender")}</span>
                          <span style="font-weight: 800; font-family: monospace; color: var(--amber);">${entry.score || 0} pts</span>
                        </div>`
                          )
                          .join("")
                  }
                </div>`;
              })
              .join("")
      }
    </div>

    <!-- SECTION: BILLS & EXPENSES -->
    <div id="sec-bills" class="capsule-section">
      <h2 class="section-title">💳 Bill Splits &amp; Group Tabs</h2>
      ${
        bills.length === 0
          ? `<p style="color: var(--text-muted); margin-bottom: 24px;">No bill splits recorded.</p>`
          : bills
              .map((b) => {
                const c = (b.content as any) || {};
                const items = c.items || [];
                const settlements = c.settlements || [];
                return `
                <div class="project-card">
                  <div style="display: flex; justify-content: space-between; margin-bottom: 8px;">
                    <h3 style="font-size: 1rem; font-weight: 800;">${escapeHtml(c.title || "Bill Split")}</h3>
                    <span style="font-weight: 800; font-family: monospace; color: var(--emerald);">${escapeHtml(c.currency || "$")} ${(c.total_amount || 0).toFixed(2)}</span>
                  </div>
                  <div style="font-size: 0.8125rem; color: var(--text-muted); margin-bottom: 8px;">${items.length} line items</div>
                  ${settlements.length > 0 ? `
                    <div style="margin-top: 10px; padding-top: 8px; border-top: 1px dashed var(--border);">
                      <div style="font-size: 0.75rem; font-weight: 700; text-transform: uppercase; color: var(--text-muted); margin-bottom: 4px;">Settlements:</div>
                      ${settlements.map((s: any) => `
                        <div style="font-size: 0.8125rem; display: flex; justify-content: space-between; padding: 2px 0;">
                          <span>${escapeHtml(s.from_name)} owes ${escapeHtml(s.to_name)}</span>
                          <span style="font-weight: 700; font-family: monospace;">${escapeHtml(c.currency || "$")} ${s.amount.toFixed(2)} ${s.is_settled ? "✓ Settled" : ""}</span>
                        </div>
                      `).join("")}
                    </div>` : ""}
                </div>`;
              })
              .join("")
      }
    </div>

    <!-- SECTION: ROSTER -->
    <div id="sec-roster" class="capsule-section">
      <h2 class="section-title">👥 Attendee &amp; Squad Roster</h2>
      <div class="roster-grid">
        ${members
          .map(
            (m) => `
          <div class="member-item">
            <span style="width: 24px; height: 24px; border-radius: 6px; background: rgba(168, 85, 247, 0.2); color: var(--brand); display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 0.75rem;">${escapeHtml(
              (m.display_name || "P").charAt(0).toUpperCase()
            )}</span>
            <div style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
              <div style="font-weight: 700;">${escapeHtml(m.display_name || "Anonymous Member")}</div>
              <div style="font-size: 0.6875rem; color: var(--text-muted); text-transform: capitalize;">${escapeHtml(m.role || "member")}</div>
            </div>
          </div>`
          )
          .join("")}
      </div>
    </div>

    <!-- SECTION: ASSETS -->
    <div id="sec-assets" class="capsule-section">
      <h2 class="section-title">📁 Media Vault Catalog</h2>
      ${
        assets.length === 0
          ? `<p style="color: var(--text-muted);">No media files uploaded to this Space.</p>`
          : `<div style="display: flex; flex-direction: column; gap: 8px;">
              ${assets
                .map(
                  (a) => `
                <div style="display: flex; justify-content: space-between; align-items: center; background: var(--card-bg); border: 1px solid var(--border); padding: 12px 16px; border-radius: 10px; font-size: 0.8125rem;">
                  <span style="font-weight: 600;">${escapeHtml(a.original_name)}</span>
                  <span style="color: var(--text-muted); font-family: monospace;">${formatBytes(a.size_bytes)}</span>
                </div>`
                )
                .join("")}
            </div>`
      }
    </div>

    <!-- FOOTER -->
    <div class="capsule-footer">
      <p>Exported from <strong>Mosaic</strong> • Ephemeral Collaborative Event Space</p>
      <p style="margin-top: 4px; font-size: 0.75rem;">Self-contained memory capsule generated on ${new Date().toLocaleString()}</p>
    </div>
  </div>

  <script>
    function switchTab(tabId) {
      document.querySelectorAll('.capsule-section').forEach(function(sec) {
        sec.classList.remove('active');
      });
      document.querySelectorAll('.tab-btn').forEach(function(btn) {
        btn.classList.remove('active');
      });
      var target = document.getElementById('sec-' + tabId);
      if (target) target.classList.add('active');
      if (event && event.target && event.target.classList.contains('tab-btn')) {
        event.target.classList.add('active');
      }
    }
  </script>
</body>
</html>`;
}

/**
 * Triggers a browser download of the standalone HTML memory capsule.
 */
export async function downloadMemoryCapsuleHtml(spaceId: string): Promise<void> {
  const exportData = await api.exportSpace(spaceId);
  const htmlContent = generateMemoryCapsuleHtml(exportData);
  const blob = new Blob([htmlContent], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  const safeTitle = (exportData.space?.title || "space")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "-");

  anchor.href = url;
  anchor.download = `mosaic-${safeTitle}-memory-capsule.html`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
