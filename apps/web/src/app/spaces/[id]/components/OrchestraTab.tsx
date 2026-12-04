"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Radio,
  Sliders,
  Cpu,
  Tv,
  Volume2,
  Vibrate,
  Clock,
  Sparkles,
  Users,
  Trophy,
  Play,
  Pause,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Plus,
  Send,
  Zap,
  Layers,
  Copy,
  Globe,
  Share2,
  Check,
  Eye,
  RefreshCw,
} from "lucide-react";
import {
  SpaceResponse,
  DeviceCapabilityRecord,
  OrchestraSessionResponse,
  GameMeshSessionResponse,
  CreatorTemplateResponse,
  GameDiscoveryItem,
  ValidationResult,
  PublishedGameVersionResponse,
} from "@mosaic/contracts";
import { api } from "../../../../lib/api";
import { Button } from "../../../../components/Button";

interface OrchestraTabProps {
  space: SpaceResponse;
  currentUserId?: string;
  isHost: boolean;
  isCompleted: boolean;
}

export function OrchestraTab({
  space,
  currentUserId,
  isHost,
  isCompleted,
}: OrchestraTabProps) {
  const [activeSubTab, setActiveSubTab] = useState<
    "orchestra" | "gamemesh" | "creator"
  >("orchestra");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // --- Pillar A: Device Orchestra State ---
  const [devices, setDevices] = useState<DeviceCapabilityRecord[]>([]);
  const [orchestraSessions, setOrchestraSessions] = useState<
    OrchestraSessionResponse[]
  >([]);
  const [selectedOrchestraId, setSelectedOrchestraId] = useState<string | null>(
    null,
  );
  const [cueFlashColor, setCueFlashColor] = useState<string | null>(null);

  // --- Pillar B: GameMesh State ---
  const [gameMeshSessions, setGameMeshSessions] = useState<
    GameMeshSessionResponse[]
  >([]);
  const [selectedMeshId, setSelectedMeshId] = useState<string | null>(null);
  const [meshAnswer, setMeshAnswer] = useState("");
  const [selectedTeam, setSelectedTeam] = useState<string>("Red Dragons");

  // --- Pillar C: Creator Platform State ---
  const [templates, setTemplates] = useState<CreatorTemplateResponse[]>([]);
  const [discoverGames, setDiscoverGames] = useState<GameDiscoveryItem[]>([]);
  const [validationResult, setValidationResult] =
    useState<ValidationResult | null>(null);
  const [selectedTemplateType, setSelectedTemplateType] =
    useState<string>("team_competition");
  const [newDraftTitle, setNewDraftTitle] = useState("");
  const [newDraftDesc, setNewDraftDesc] = useState("");

  const showSuccess = (msg: string) => {
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(null), 3500);
  };

  // Load Orchestra Data
  const loadOrchestraData = useCallback(async () => {
    try {
      const [devResp, sessResp] = await Promise.all([
        api.listDeviceCapabilities(space.id),
        api.listOrchestraSessions(space.id),
      ]);
      setDevices(devResp.devices);
      setOrchestraSessions(sessResp);
      if (sessResp.length > 0 && !selectedOrchestraId) {
        setSelectedOrchestraId(sessResp[0].id);
      }
    } catch (err: any) {
      console.error(err);
    }
  }, [space.id, selectedOrchestraId]);

  // 1. Probe & Register Local Browser Capabilities
  const probeAndRegisterCapabilities = useCallback(async () => {
    try {
      const hasVibrate =
        typeof navigator !== "undefined" && "vibrate" in navigator;
      const hasAudio =
        typeof window !== "undefined" &&
        ("AudioContext" in window || "webkitAudioContext" in window);
      const devId = `dev-${currentUserId?.slice(0, 8) || "local"}`;

      await api.registerDeviceCapabilities(space.id, {
        device_id: devId,
        device_label:
          typeof navigator !== "undefined"
            ? navigator.userAgent.slice(0, 30)
            : "Web Browser",
        client_type: "browser",
        capabilities: {
          display: { supported: true, permitted: true, status: "ready" },
          audio: {
            supported: hasAudio,
            permitted: true,
            status: hasAudio ? "ready" : "unavailable",
          },
          vibrate: {
            supported: hasVibrate,
            permitted: hasVibrate,
            status: hasVibrate ? "ready" : "unavailable",
          },
          countdown: { supported: true, permitted: true, status: "ready" },
        },
      });
      showSuccess("Local device capabilities registered in space!");
      loadOrchestraData();
    } catch (err: any) {
      console.error(err);
    }
  }, [space.id, currentUserId, loadOrchestraData]);

  // Load GameMesh Data
  const loadGameMeshData = useCallback(async () => {
    try {
      const meshResp = await api.listGameMeshSessions(space.id);
      setGameMeshSessions(meshResp);
      if (meshResp.length > 0 && !selectedMeshId) {
        setSelectedMeshId(meshResp[0].id);
      }
    } catch (err: any) {
      console.error(err);
    }
  }, [space.id, selectedMeshId]);

  // Load Creator Platform Data
  const loadCreatorData = useCallback(async () => {
    try {
      const [tmplResp, discResp] = await Promise.all([
        api.listCreatorTemplates(),
        api.discoverPublishedGames(),
      ]);
      setTemplates(tmplResp);
      setDiscoverGames(discResp);
    } catch (err: any) {
      console.error(err);
    }
  }, []);

  useEffect(() => {
    if (activeSubTab === "orchestra") {
      loadOrchestraData();
    } else if (activeSubTab === "gamemesh") {
      loadGameMeshData();
    } else if (activeSubTab === "creator") {
      loadCreatorData();
    }
  }, [activeSubTab, loadOrchestraData, loadGameMeshData, loadCreatorData]);

  // Dispatch Action & Execute Local Feedback
  const handleDispatchAction = async (sessId: string, actionIndex: number) => {
    try {
      setLoading(true);
      const updated = await api.dispatchOrchestraAction(
        space.id,
        sessId,
        actionIndex,
      );
      showSuccess("Orchestra action dispatched to devices!");

      // Trigger local cue
      const act = updated.action_plan[actionIndex];
      if (act) {
        if (act.action_type === "visual_cue") {
          setCueFlashColor(act.parameters?.color || "#FFD700");
          setTimeout(
            () => setCueFlashColor(null),
            act.parameters?.duration_ms || 1200,
          );
        }
        if (act.action_type === "vibration" && "vibrate" in navigator) {
          navigator.vibrate([200, 100, 200]);
        }
        // Device Acknowledges Execution
        const devId = `dev-${currentUserId?.slice(0, 8) || "local"}`;
        await api.acknowledgeOrchestraAction(space.id, sessId, act.id, {
          device_id: devId,
          status: "executed",
        });
      }
      loadOrchestraData();
    } catch (err: any) {
      setError(err.message || "Failed to dispatch cue");
    } finally {
      setLoading(false);
    }
  };

  // Create Quick Orchestra Demo Session
  const handleCreateDemoOrchestra = async () => {
    try {
      setLoading(true);
      await api.createOrchestraSession(space.id, {
        title: "Living Room Sync Cue",
        description: "Coordinated screen flash & chime across connected phones",
        action_plan: [
          {
            id: `cue-${Date.now()}-1`,
            action_type: "visual_cue",
            target_type: "all",
            parameters: { color: "#FFB800", duration_ms: 1200 },
            sequence: 1,
            timeout_seconds: 30,
          },
          {
            id: `cue-${Date.now()}-2`,
            action_type: "audio_chime",
            target_type: "all",
            parameters: { sound: "bell", volume: 0.8 },
            sequence: 2,
            timeout_seconds: 30,
          },
        ],
      });
      showSuccess("New Orchestra Session Created!");
      loadOrchestraData();
    } catch (err: any) {
      setError(err.message || "Failed to create orchestra session");
    } finally {
      setLoading(false);
    }
  };

  // GameMesh Join & Action Handlers
  const handleJoinMesh = async (meshId: string) => {
    try {
      setLoading(true);
      await api.joinGameMeshSession(space.id, meshId, {
        team: selectedTeam,
        role: "player",
        device_id: `dev-${currentUserId?.slice(0, 8) || "local"}`,
      });
      showSuccess(`Joined ${selectedTeam}!`);
      loadGameMeshData();
    } catch (err: any) {
      setError(err.message || "Failed to join game session");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitMeshAction = async (meshId: string, actionType: string) => {
    try {
      setLoading(true);
      const res = await api.submitGameMeshAction(space.id, meshId, {
        action_type: actionType,
        target_id: "chal-1",
        payload: { answer: meshAnswer },
        client_mutation_id: `mut-${Date.now()}`,
      });
      if (res.success) {
        showSuccess(
          `Action success: ${res.message} (+${res.points_awarded} pts)`,
        );
        setMeshAnswer("");
      } else {
        setError(res.message);
      }
      loadGameMeshData();
    } catch (err: any) {
      setError(err.message || "Action failed");
    } finally {
      setLoading(false);
    }
  };

  // Creator Platform: Create Draft from Template
  const handleCreateDraft = async () => {
    try {
      setLoading(true);
      const title =
        newDraftTitle.trim() ||
        `${selectedTemplateType.replace("_", " ").toUpperCase()} Adventure`;
      await api.createCreatorDraft(space.id, {
        title,
        description: newDraftDesc || "Created via Mosaic Creator Studio",
        template_type: selectedTemplateType,
        stages: [],
        rules: [],
        visibility: "community",
      });
      showSuccess(`Draft "${title}" created!`);
      setNewDraftTitle("");
      setNewDraftDesc("");
      loadCreatorData();
    } catch (err: any) {
      setError(err.message || "Failed to create draft");
    } finally {
      setLoading(false);
    }
  };

  const selectedOrchestra = orchestraSessions.find(
    (s) => s.id === selectedOrchestraId,
  );
  const selectedMesh = gameMeshSessions.find((s) => s.id === selectedMeshId);

  return (
    <div className="orchestra-container">
      {/* Screen Flash Overlay when visual cue fires */}
      {cueFlashColor && (
        <div
          className="cue-flash-overlay"
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: cueFlashColor,
            opacity: 0.85,
            zIndex: 99999,
            pointerEvents: "none",
            transition: "opacity 0.3s ease-out",
          }}
        />
      )}

      {/* Header Banner */}
      <div className="orchestra-header-card">
        <div className="orchestra-title-row">
          <div className="orchestra-badge">
            <Radio size={20} className="orchestra-pulse" />
            <span>Phase 9 Unified Interactive Platform</span>
          </div>
          <div className="orchestra-subnav">
            <button
              className={`orchestra-subnav-btn ${activeSubTab === "orchestra" ? "active" : ""}`}
              onClick={() => setActiveSubTab("orchestra")}
            >
              <Cpu size={16} /> Device Orchestra
            </button>
            <button
              className={`orchestra-subnav-btn ${activeSubTab === "gamemesh" ? "active" : ""}`}
              onClick={() => setActiveSubTab("gamemesh")}
            >
              <Users size={16} /> GameMesh Arena
            </button>
            <button
              className={`orchestra-subnav-btn ${activeSubTab === "creator" ? "active" : ""}`}
              onClick={() => setActiveSubTab("creator")}
            >
              <Layers size={16} /> Creator Platform
            </button>
          </div>
        </div>
      </div>

      {/* Status Messages */}
      {error && (
        <div className="orchestra-alert error">
          <AlertTriangle size={18} />
          <span>{error}</span>
          <button onClick={() => setError(null)}>×</button>
        </div>
      )}
      {successMsg && (
        <div className="orchestra-alert success">
          <CheckCircle2 size={18} />
          <span>{successMsg}</span>
        </div>
      )}

      {/* ========================================================= */}
      {/* SUBTAB 1: DEVICE ORCHESTRA                                */}
      {/* ========================================================= */}
      {activeSubTab === "orchestra" && (
        <div className="orchestra-content-grid">
          {/* Left Column: Device Registry */}
          <div className="orchestra-card">
            <div className="card-header-flex">
              <div>
                <h3>Connected Devices</h3>
                <p className="card-subtitle">
                  Local capability registry & permission status
                </p>
              </div>
              <Button
                size="sm"
                variant="secondary"
                onClick={probeAndRegisterCapabilities}
              >
                <RefreshCw size={14} /> Probe My Device
              </Button>
            </div>

            <div className="device-registry-list">
              {devices.length === 0 ? (
                <div className="orchestra-empty-card">
                  <Cpu size={32} />
                  <p>No devices registered yet in this Space.</p>
                  <Button size="sm" onClick={probeAndRegisterCapabilities}>
                    Register This Device
                  </Button>
                </div>
              ) : (
                devices.map((dev) => (
                  <div key={dev.device_id} className="device-card-item">
                    <div className="device-info">
                      <strong>{dev.device_label || dev.device_id}</strong>
                      <span className="client-badge">{dev.client_type}</span>
                    </div>
                    <div className="capability-chips">
                      {Object.entries(dev.capabilities).map(([k, cap]) => (
                        <span
                          key={k}
                          className={`cap-chip ${cap.supported && cap.permitted ? "ready" : "disabled"}`}
                        >
                          {k === "display" && <Tv size={12} />}
                          {k === "audio" && <Volume2 size={12} />}
                          {k === "vibrate" && <Vibrate size={12} />}
                          {k === "countdown" && <Clock size={12} />}
                          {k}
                        </span>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Right Column: Orchestra Sessions */}
          <div className="orchestra-card">
            <div className="card-header-flex">
              <div>
                <h3>Synchronized Action Plans</h3>
                <p className="card-subtitle">
                  Dispatched visual, audio & vibration cues
                </p>
              </div>
              {isHost && (
                <Button
                  size="sm"
                  onClick={handleCreateDemoOrchestra}
                  disabled={loading}
                >
                  <Plus size={14} /> New Session
                </Button>
              )}
            </div>

            {orchestraSessions.length === 0 ? (
              <div className="orchestra-empty-card">
                <Sliders size={32} />
                <p>No active Orchestra sessions.</p>
                {isHost && (
                  <Button size="sm" onClick={handleCreateDemoOrchestra}>
                    Create Sync Cue Demo
                  </Button>
                )}
              </div>
            ) : (
              <div className="orchestra-session-view">
                <div className="session-selector-row">
                  {orchestraSessions.map((s) => (
                    <button
                      key={s.id}
                      className={`session-tab-pill ${s.id === selectedOrchestraId ? "active" : ""}`}
                      onClick={() => setSelectedOrchestraId(s.id)}
                    >
                      <span>{s.title}</span>
                      <span className={`status-pill ${s.status}`}>
                        {s.status}
                      </span>
                    </button>
                  ))}
                </div>

                {selectedOrchestra && (
                  <div className="active-session-details">
                    <div className="action-plan-list">
                      <h4>
                        Action Plan ({selectedOrchestra.action_plan.length}{" "}
                        steps)
                      </h4>
                      {selectedOrchestra.action_plan.map((act, idx) => (
                        <div key={act.id} className="action-step-card">
                          <div className="action-step-info">
                            <span className="step-number">#{idx + 1}</span>
                            <div>
                              <strong>{act.action_type}</strong>
                              <p className="step-param-text">
                                Target: {act.target_type} | Timeout:{" "}
                                {act.timeout_seconds}s
                              </p>
                            </div>
                          </div>
                          {isHost && (
                            <Button
                              size="sm"
                              onClick={() =>
                                handleDispatchAction(selectedOrchestra.id, idx)
                              }
                              disabled={loading}
                            >
                              <Play size={12} /> Dispatch Cue
                            </Button>
                          )}
                        </div>
                      ))}
                    </div>

                    <div className="device-acks-summary">
                      <h4>Execution Receipts</h4>
                      {Object.keys(selectedOrchestra.action_states).length ===
                      0 ? (
                        <p className="muted-text">No actions dispatched yet.</p>
                      ) : (
                        Object.entries(selectedOrchestra.action_states).map(
                          ([actId, devMap]) => (
                            <div key={actId} className="ack-row">
                              <span className="ack-action-id">{actId}</span>
                              <div className="ack-devices">
                                {Object.entries(devMap).map(([devId, st]) => (
                                  <span
                                    key={devId}
                                    className={`ack-badge ${st}`}
                                  >
                                    {devId}: {st}
                                  </span>
                                ))}
                              </div>
                            </div>
                          ),
                        )
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* SUBTAB 2: GAMEMESH ARENA                                  */}
      {/* ========================================================= */}
      {activeSubTab === "gamemesh" && (
        <div className="orchestra-content-grid">
          {/* Active Sessions & Teams */}
          <div className="orchestra-card">
            <div className="card-header-flex">
              <div>
                <h3>GameMesh Multiplayer Sessions</h3>
                <p className="card-subtitle">
                  Real-time team synchronization & scoreboards
                </p>
              </div>
              <Button size="sm" variant="secondary" onClick={loadGameMeshData}>
                <RefreshCw size={14} /> Refresh
              </Button>
            </div>

            {gameMeshSessions.length === 0 ? (
              <div className="orchestra-empty-card">
                <Users size={32} />
                <p>No multiplayer game sessions active in this Space.</p>
                <p className="muted-text">
                  Create a game in the Creator Platform or IRL Games tab first.
                </p>
              </div>
            ) : (
              <div className="gamemesh-list">
                {gameMeshSessions.map((mesh) => (
                  <div
                    key={mesh.id}
                    className={`mesh-session-item ${mesh.id === selectedMeshId ? "selected" : ""}`}
                    onClick={() => setSelectedMeshId(mesh.id)}
                  >
                    <div className="mesh-item-top">
                      <strong>{mesh.title}</strong>
                      <span className={`status-pill ${mesh.status}`}>
                        {mesh.status}
                      </span>
                    </div>
                    <div className="mesh-meta-row">
                      <span>Version: {mesh.game_version}</span>
                      <span>Sync Seq: #{mesh.state_version}</span>
                      <span>Players: {mesh.participants.length}</span>
                    </div>
                    {mesh.team_mode && (
                      <div className="team-score-pills">
                        {Object.entries(mesh.team_scores).map(([team, sc]) => (
                          <span key={team} className="team-pill">
                            {team}: {sc} pts
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Interactive Arena Controls */}
          <div className="orchestra-card">
            <h3>Live Arena Console</h3>
            {selectedMesh ? (
              <div className="arena-console-body">
                <div className="arena-status-bar">
                  <div>
                    <strong>{selectedMesh.title}</strong>
                    <span className="sync-seq">
                      State Version: #{selectedMesh.state_version}
                    </span>
                  </div>
                  <span className={`status-pill ${selectedMesh.status}`}>
                    {selectedMesh.status}
                  </span>
                </div>

                {/* Team Selection */}
                <div className="team-select-box">
                  <label>Choose Your Team:</label>
                  <div className="team-btn-group">
                    {["Red Dragons", "Blue Titans"].map((t) => (
                      <button
                        key={t}
                        className={`team-choice-btn ${selectedTeam === t ? "active" : ""}`}
                        onClick={() => setSelectedTeam(t)}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                  <Button
                    size="sm"
                    onClick={() => handleJoinMesh(selectedMesh.id)}
                    disabled={loading}
                  >
                    Join Team
                  </Button>
                </div>

                {/* Live Action Submissions */}
                <div className="arena-actions-box">
                  <h4>Submit Arena Action</h4>
                  <div className="mesh-input-row">
                    <input
                      type="text"
                      className="mosaic-input"
                      placeholder="Enter challenge answer or passkey..."
                      value={meshAnswer}
                      onChange={(e) => setMeshAnswer(e.target.value)}
                    />
                    <Button
                      size="sm"
                      onClick={() =>
                        handleSubmitMeshAction(selectedMesh.id, "submit_answer")
                      }
                      disabled={!meshAnswer.trim() || loading}
                    >
                      <Send size={14} /> Submit
                    </Button>
                  </div>

                  <div className="buzzer-action-row">
                    <Button
                      variant="secondary"
                      onClick={() =>
                        handleSubmitMeshAction(selectedMesh.id, "buzzer_press")
                      }
                      disabled={loading}
                    >
                      <Zap size={16} /> Hit Team Buzzer (+10 pts)
                    </Button>
                  </div>
                </div>

                {/* Participants Leaderboard */}
                <div className="mesh-participants-roster">
                  <h4>Roster & Scores</h4>
                  {selectedMesh.participants.map((p) => (
                    <div key={p.user_id} className="participant-roster-item">
                      <span>
                        {p.display_name} ({p.team || "Solo"})
                      </span>
                      <strong className="participant-score">
                        {p.score} pts
                      </strong>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="orchestra-empty-card">
                <p>
                  Select a GameMesh session on the left to join and compete.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* SUBTAB 3: CREATOR PLATFORM                                */}
      {/* ========================================================= */}
      {activeSubTab === "creator" && (
        <div className="creator-container-grid">
          {/* Left: Template Presets & Draft Studio */}
          <div className="orchestra-card">
            <h3>Verified Starter Templates</h3>
            <p className="card-subtitle">
              One-click no-code starters with pre-validated rules
            </p>
            <div className="template-cards-grid">
              {templates.map((tmpl) => (
                <div
                  key={tmpl.template_type}
                  className={`template-card-item ${selectedTemplateType === tmpl.template_type ? "selected" : ""}`}
                  onClick={() => setSelectedTemplateType(tmpl.template_type)}
                >
                  <div className="tmpl-header">
                    <strong>{tmpl.name}</strong>
                    <span className="tmpl-category">{tmpl.category}</span>
                  </div>
                  <p className="tmpl-desc">{tmpl.description}</p>
                  <div className="tmpl-caps">
                    {tmpl.required_capabilities.map((c) => (
                      <span key={c} className="cap-pill">
                        {c}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {/* Quick Draft Creator */}
            <div className="draft-creator-form">
              <h4>
                Create New Draft from &ldquo;{selectedTemplateType}&rdquo;
              </h4>
              <input
                type="text"
                className="mosaic-input"
                placeholder="Game Title (e.g. Mountain Expedition)"
                value={newDraftTitle}
                onChange={(e) => setNewDraftTitle(e.target.value)}
              />
              <input
                type="text"
                className="mosaic-input"
                placeholder="Short Description..."
                value={newDraftDesc}
                onChange={(e) => setNewDraftDesc(e.target.value)}
              />
              <Button onClick={handleCreateDraft} disabled={loading}>
                <Plus size={16} /> Initialize Game Draft
              </Button>
            </div>
          </div>

          {/* Right: Community Discovery & Cross-Space Cloning */}
          <div className="orchestra-card">
            <div className="card-header-flex">
              <div>
                <h3>Community Game Discovery</h3>
                <p className="card-subtitle">
                  Clone and adapt reusable shared games
                </p>
              </div>
              <Button size="sm" variant="secondary" onClick={loadCreatorData}>
                <RefreshCw size={14} /> Refresh
              </Button>
            </div>

            {discoverGames.length === 0 ? (
              <div className="orchestra-empty-card">
                <Globe size={32} />
                <p>No community games published yet.</p>
                <p className="muted-text">
                  Publish a draft with community visibility to share it across
                  Mosaic.
                </p>
              </div>
            ) : (
              <div className="community-games-list">
                {discoverGames.map((game) => (
                  <div key={game.game_id} className="discovery-item-card">
                    <div className="discovery-top">
                      <div>
                        <strong>{game.title}</strong>
                        <p className="muted-text">{game.description}</p>
                      </div>
                      <span className="version-pill">
                        {game.latest_version}
                      </span>
                    </div>
                    <div className="discovery-actions">
                      <span className="creator-byline">
                        By {game.creator_name}
                      </span>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={async () => {
                          try {
                            await api.cloneGameToSpace(space.id, game.game_id, {
                              target_space_id: space.id,
                              new_title: `${game.title} (Clone)`,
                            });
                            showSuccess(`Game cloned into ${space.title}!`);
                          } catch (err: any) {
                            setError(err.message || "Failed to clone game");
                          }
                        }}
                      >
                        <Copy size={12} /> Clone to This Space
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
