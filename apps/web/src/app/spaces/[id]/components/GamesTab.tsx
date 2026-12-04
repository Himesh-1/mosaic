"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Gamepad2,
  Compass,
  Trophy,
  Sparkles,
  MapPin,
  HelpCircle,
  CheckCircle2,
  Lock,
  Unlock,
  Play,
  Pause,
  Plus,
  Trash2,
  Edit2,
  Navigation,
  Send,
  Award,
  Zap,
  Eye,
  AlertCircle,
  X,
  Radio,
  Gift,
  Shuffle,
} from "lucide-react";
import {
  SpaceResponse,
  GameResponse,
  GameProgressResponse,
  LeaderboardEntry,
  CreateGameRequest,
  StageDefinition,
  ChallengeDefinition,
  CheckpointDef,
  RealityRule,
  ArtifactResponse,
} from "@mosaic/contracts";
import { api } from "../../../../lib/api";
import { Button } from "../../../../components/Button";
import { useToast } from "../../../../context/ToastContext";
import { SecretSantaCard } from "./secretsanta/SecretSantaCard";
import { CreateSecretSantaModal } from "../../../../components/CreateSecretSantaModal";

const TEMPLATE_DEFAULTS = {
  mystery_trail: {
    title: "The Mystery Trail Adventure",
    desc: "A collaborative riddle and checkpoint hunt across the space.",
  },
  scavenger_hunt: {
    title: "Wilderness Scavenger Hunt",
    desc: "A physical checkpoint and item exploration quest.",
  },
  trivia_trail: {
    title: "The Trivia Challenge Trail",
    desc: "Fast-paced interactive trivia checkpoints with instant live scoring.",
  },
};

interface GamesTabProps {
  space: SpaceResponse;
  currentUserId?: string;
  isHost: boolean;
  isCompleted: boolean;
  artifacts?: ArtifactResponse[];
  onRefreshArtifacts?: () => void;
}

export function GamesTab({
  space,
  currentUserId,
  isHost,
  isCompleted,
  artifacts = [],
  onRefreshArtifacts,
}: GamesTabProps) {
  const { toast, confirm } = useToast();
  const [activeGameSection, setActiveGameSection] = useState<"quests" | "santa">("quests");
  const [isSantaModalOpen, setIsSantaModalOpen] = useState(false);
  const [games, setGames] = useState<GameResponse[]>([]);
  const [selectedGameId, setSelectedGameId] = useState<string | null>(null);
  const [progress, setProgress] = useState<GameProgressResponse | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Gameplay state
  const [challengeAnswers, setChallengeAnswers] = useState<Record<string, string>>({});
  const [submissionFeedback, setSubmissionFeedback] = useState<{
    message: string;
    isCorrect: boolean;
  } | null>(null);
  const [submittingChallengeId, setSubmittingChallengeId] = useState<string | null>(null);
  const [isCheckingIn, setIsCheckingIn] = useState(false);

  // Builder Modal State
  const [isBuilderOpen, setIsBuilderOpen] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState<
    "mystery_trail" | "scavenger_hunt" | "trivia_trail"
  >("mystery_trail");
  const [gameTitle, setGameTitle] = useState("The Mystery Trail Adventure");
  const [gameDesc, setGameDesc] = useState(TEMPLATE_DEFAULTS.mystery_trail.desc);
  const [gameMode, setGameMode] = useState<"shared" | "individual">("shared");
  const [activateImmediately, setActivateImmediately] = useState(true);

  const openBuilderWithTemplate = (
    tpl: "mystery_trail" | "scavenger_hunt" | "trivia_trail",
  ) => {
    setSelectedTemplate(tpl);
    setGameTitle(TEMPLATE_DEFAULTS[tpl].title);
    setGameDesc(TEMPLATE_DEFAULTS[tpl].desc);
    setActivateImmediately(true);
    setIsBuilderOpen(true);
  };

  // Load games in this space
  const loadGames = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const list = await api.listGames(space.id);
      setGames(list);
      if (list.length > 0 && !selectedGameId) {
        // Pick first active or first game
        const activeOne = list.find((g) => g.status === "active") || list[0];
        setSelectedGameId(activeOne.id);
      }
    } catch (err: any) {
      if (space.id === "demo") {
        setGames([]);
      } else {
        setError(err?.message || "Failed to load games.");
      }
    } finally {
      setLoading(false);
    }
  }, [space.id, selectedGameId]);

  useEffect(() => {
    loadGames();
  }, [loadGames]);

  // Load progress & leaderboard for selected game
  const loadGameData = useCallback(
    async (gId: string) => {
      try {
        const [prog, lead] = await Promise.all([
          api.getGameProgress(space.id, gId),
          api.getGameLeaderboard(space.id, gId),
        ]);
        setProgress(prog);
        setLeaderboard(lead);
      } catch (err: any) {
        console.warn("Failed to fetch game progress/leaderboard:", err);
      }
    },
    [space.id],
  );

  useEffect(() => {
    if (selectedGameId) {
      loadGameData(selectedGameId);
    }
  }, [selectedGameId, loadGameData]);

  // Handle challenge submission
  const handleSubmitChallenge = async (challengeId: string) => {
    if (!selectedGameId) return;
    const ans = challengeAnswers[challengeId];
    if (!ans || !ans.trim()) return;

    setSubmittingChallengeId(challengeId);
    setSubmissionFeedback(null);
    try {
      const res = await api.submitGameChallenge(space.id, selectedGameId, {
        challenge_id: challengeId,
        answer: ans.trim(),
      });
      setSubmissionFeedback({
        message: res.message,
        isCorrect: res.is_correct,
      });
      if (res.is_correct) {
        setChallengeAnswers((prev) => ({ ...prev, [challengeId]: "" }));
      }
      await loadGameData(selectedGameId);
    } catch (err: any) {
      setSubmissionFeedback({
        message: err?.message || "Submission failed.",
        isCorrect: false,
      });
    } finally {
      setSubmittingChallengeId(null);
    }
  };

  // Handle checkpoint check-in
  const handleCheckpointCheckin = async (
    checkpointId: string,
    useGps: boolean,
  ) => {
    if (!selectedGameId) return;
    setIsCheckingIn(true);
    setSubmissionFeedback(null);

    const performCheckin = async (
      lat?: number,
      lon?: number,
      fallback: boolean = false,
    ) => {
      try {
        const res = await api.checkinGameCheckpoint(space.id, selectedGameId, {
          checkpoint_id: checkpointId,
          latitude: lat,
          longitude: lon,
          manual_fallback: fallback,
        });
        setSubmissionFeedback({
          message: res.message,
          isCorrect: res.verified,
        });
        await loadGameData(selectedGameId);
      } catch (err: any) {
        setSubmissionFeedback({
          message: err?.message || "Check-in failed.",
          isCorrect: false,
        });
      } finally {
        setIsCheckingIn(false);
      }
    };

    if (useGps && "geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) =>
          performCheckin(pos.coords.latitude, pos.coords.longitude, false),
        () => performCheckin(undefined, undefined, true),
        { timeout: 8000 },
      );
    } else {
      performCheckin(undefined, undefined, true);
    }
  };

  // Publish / Pause / Complete game actions
  const handlePublishGame = async (gId: string) => {
    try {
      await api.publishGame(space.id, gId);
      await loadGames();
      toast.success("Game published!");
    } catch (err: any) {
      toast.error(err?.message || "Failed to publish game.");
    }
  };

  const handleUpdateGameStatus = async (gId: string, newStatus: any) => {
    try {
      await api.updateGame(space.id, gId, { status: newStatus });
      await loadGames();
    } catch (err: any) {
      toast.error(err?.message || "Failed to update game status.");
    }
  };

  const handleDeleteGame = async (gId: string) => {
    const ok = await confirm({
      title: "Delete Game",
      message: "Are you sure you want to delete this game?",
      confirmLabel: "Delete",
      danger: true,
    });
    if (!ok) return;
    try {
      await api.deleteGame(space.id, gId);
      setSelectedGameId(null);
      await loadGames();
      toast.info("Game deleted");
    } catch (err: any) {
      toast.error(err?.message || "Failed to delete game.");
    }
  };

  // Handle Game Creation from Template
  const handleCreateGame = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gameTitle.trim()) return;

    try {
      const templateData = await api.getGameTemplate(
        space.id,
        selectedTemplate,
      );
      const created = await api.createGame(space.id, {
        title: gameTitle.trim(),
        description: gameDesc.trim() || undefined,
        template: selectedTemplate,
        stages: templateData.stages,
        rules: templateData.rules,
        mode: gameMode,
      });

      if (activateImmediately) {
        try {
          await api.publishGame(space.id, created.id);
        } catch (pubErr) {
          console.warn("Could not auto-publish game:", pubErr);
        }
      }

      setIsBuilderOpen(false);
      setGameTitle("");
      setGameDesc("");
      setSelectedGameId(created.id);
      await loadGames();
      toast.success("Quest created!");
    } catch (err: any) {
      toast.error(err?.message || "Failed to create game.");
    }
  };

  const selectedGame = games.find((g) => g.id === selectedGameId);
  const currentStageIndex = progress?.current_stage_index ?? 0;
  const currentStage = selectedGame?.stages[currentStageIndex];
  const isGameComplete =
    progress?.status === "completed" ||
    (selectedGame && currentStageIndex >= selectedGame.stages.length);

  const santaArtifacts = (artifacts || []).filter((a) => a.type === "secret_santa");

  return (
    <div className="games-tab">
      {/* Games & Mystery Sub-Navigation Tabs */}
      <div className="mosaic-pill-row" style={{ marginBottom: "20px" }}>
        <button
          type="button"
          onClick={() => setActiveGameSection("quests")}
          className={`mosaic-pill ${activeGameSection === "quests" ? "is-active" : ""}`}
        >
          <Compass size={15} aria-hidden="true" />
          <span>Adventure Quests ({games.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveGameSection("santa")}
          className={`mosaic-pill ${activeGameSection === "santa" ? "is-active" : ""}`}
        >
          <Gift size={15} aria-hidden="true" />
          <span>Secret Santa &amp; Mystery Pairing ({santaArtifacts.length})</span>
        </button>
      </div>

      {activeGameSection === "santa" ? (
        <div className="secret-santa-section">
          {/* Header */}
          <div
            className="mosaic-card"
            style={{
              padding: "20px 24px",
              marginBottom: "20px",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: "16px",
              flexWrap: "wrap",
            }}
          >
            <div>
              <h3
                style={{
                  fontSize: "1.25rem",
                  fontWeight: 800,
                  color: "var(--mosaic-color-text-primary)",
                  margin: "0 0 4px",
                }}
              >
                🎁 Secret Santa &amp; Mystery Pairing
              </h3>
              <p
                style={{
                  fontSize: "0.8125rem",
                  color: "var(--mosaic-color-text-secondary)",
                  margin: 0,
                }}
              >
                Run holiday gift drawings, coffee swaps, and mystery partner pairings with secret scratch-to-reveal match cards.
              </p>
            </div>

            {!isCompleted && (
              <Button
                variant="primary"
                onClick={() => setIsSantaModalOpen(true)}
                style={{
                  background: "var(--mosaic-color-action-danger)",
                  borderColor: "var(--mosaic-color-action-danger)",
                  color: "#ffffff",
                  fontWeight: 700,
                }}
              >
                <Plus size={16} style={{ marginRight: "4px" }} aria-hidden="true" />
                <span>Launch Secret Santa</span>
              </Button>
            )}
          </div>

          {/* Santa Artifacts List */}
          {santaArtifacts.length > 0 ? (
            <div>
              {santaArtifacts.map((art) => (
                <SecretSantaCard
                  key={art.id}
                  artifact={art}
                  currentUserId={currentUserId}
                  isHost={isHost}
                  isCompleted={isCompleted}
                  onRefresh={() => {
                    if (onRefreshArtifacts) onRefreshArtifacts();
                  }}
                />
              ))}
            </div>
          ) : (
            /* Empty State */
            <div className="mosaic-empty-state">
              <div
                style={{
                  width: "56px",
                  height: "56px",
                  borderRadius: "16px",
                  backgroundColor: "var(--mosaic-color-status-danger-subtle)",
                  color: "var(--mosaic-color-status-danger)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  margin: "0 auto 16px",
                }}
              >
                <Gift size={28} aria-hidden="true" />
              </div>
              <h4
                style={{
                  fontSize: "1.125rem",
                  fontWeight: 800,
                  color: "var(--mosaic-color-text-primary)",
                  margin: "0 0 6px",
                }}
              >
                No Gift Exchanges Active Yet
              </h4>
              <p
                style={{
                  fontSize: "0.875rem",
                  color: "var(--mosaic-color-text-secondary)",
                  maxWidth: "400px",
                  margin: "0 auto 20px",
                }}
              >
                Start a holiday Secret Santa, coffee swap, or mystery lunch roulette for your squad!
              </p>
              {!isCompleted && (
                <Button
                  variant="primary"
                  onClick={() => setIsSantaModalOpen(true)}
                  style={{
                    background: "var(--mosaic-color-action-danger)",
                    borderColor: "var(--mosaic-color-action-danger)",
                    color: "#ffffff",
                    fontWeight: 700,
                  }}
                >
                  <Gift size={16} style={{ marginRight: "4px" }} aria-hidden="true" />
                  <span>Launch Secret Santa</span>
                </Button>
              )}
            </div>
          )}

          <CreateSecretSantaModal
            isOpen={isSantaModalOpen}
            onClose={() => setIsSantaModalOpen(false)}
            spaceId={space.id}
            onCreated={() => {
              if (onRefreshArtifacts) onRefreshArtifacts();
            }}
          />
        </div>
      ) : (
        <>
          {/* Top Header */}
          <div className="games-header">
        <div>
          <h2 className="games-title">IRL Games & Mystery</h2>
          <p className="games-desc">
            Interactive real-world group experiences powered by Mosaic&apos;s
            RealityEngine. Solve clues, explore checkpoints, and advance
            together.
          </p>
        </div>
        {isHost && !isCompleted && (
          <Button
            variant="primary"
            onClick={() => openBuilderWithTemplate("mystery_trail")}
            className="new-game-btn"
          >
            <Plus size={16} />
            <span>New IRL Game</span>
          </Button>
        )}
      </div>

      {error && (
        <div className="intelligence-error-banner">
          <span>{error}</span>
        </div>
      )}

      {/* Game Selector Bar (if multiple games exist) */}
      {games.length > 0 && (
        <div className="game-selector-bar">
          <div className="game-pills">
            {games.map((g) => (
              <button
                key={g.id}
                type="button"
                className={`game-pill ${selectedGameId === g.id ? "active" : ""}`}
                onClick={() => setSelectedGameId(g.id)}
              >
                <Gamepad2 size={16} />
                <span>{g.title}</span>
                <span className={`game-status-dot status-${g.status}`} />
              </button>
            ))}
          </div>

          {isHost && selectedGame && (
            <div className="game-host-actions">
              {selectedGame.status === "draft" && (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => handlePublishGame(selectedGame.id)}
                >
                  <Play size={14} />
                  <span>Publish & Activate</span>
                </Button>
              )}
              {selectedGame.status === "active" && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    handleUpdateGameStatus(selectedGame.id, "paused")
                  }
                >
                  <Pause size={14} />
                  <span>Pause</span>
                </Button>
              )}
              {selectedGame.status === "paused" && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    handleUpdateGameStatus(selectedGame.id, "active")
                  }
                >
                  <Play size={14} />
                  <span>Resume</span>
                </Button>
              )}
              <Button
                variant="secondary"
                size="sm"
                onClick={() => handleDeleteGame(selectedGame.id)}
                className="danger-btn"
              >
                <Trash2 size={14} />
              </Button>
            </div>
          )}
        </div>
      )}

      {loading ? (
        <div className="intelligence-loading">Loading adventures...</div>
      ) : games.length === 0 ? (
        <div className="intelligence-empty-state">
          <Gamepad2 size={44} style={{ color: "var(--mosaic-color-brand-primary)" }} />
          <h3 style={{ fontSize: "1.1875rem", fontWeight: 700, margin: "8px 0 4px" }}>
            No active IRL games in this space yet
          </h3>
          <p style={{ color: "var(--mosaic-color-text-muted)", maxWidth: "540px", fontSize: "0.875rem", margin: "0 auto 16px" }}>
            Real-world quests, checkpoint discovery, and live trivia powered by RealityEngine. Launch an adventure for your group with one click.
          </p>
          {isHost && !isCompleted && (
            <div className="empty-game-launchpad">
              <div className="empty-launchpad-title">Choose an Adventure to Launch</div>
              <div className="empty-templates-grid">
                <button
                  type="button"
                  className="empty-template-card"
                  style={{ textAlign: "left" }}
                  onClick={() => openBuilderWithTemplate("mystery_trail")}
                >
                  <div className="empty-template-icon-wrap">
                    <Compass size={22} aria-hidden="true" />
                  </div>
                  <h4>Mystery Trail</h4>
                  <p>Story-driven clue discovery with checkpoints and staged riddle reveals.</p>
                  <span className="empty-template-badge">Launch Quest →</span>
                </button>

                <button
                  type="button"
                  className="empty-template-card"
                  style={{ textAlign: "left" }}
                  onClick={() => openBuilderWithTemplate("scavenger_hunt")}
                >
                  <div className="empty-template-icon-wrap">
                    <MapPin size={22} aria-hidden="true" />
                  </div>
                  <h4>Scavenger Hunt</h4>
                  <p>Multi-station checkpoint and physical item discovery quest.</p>
                  <span className="empty-template-badge">Launch Hunt →</span>
                </button>

                <button
                  type="button"
                  className="empty-template-card"
                  style={{ textAlign: "left" }}
                  onClick={() => openBuilderWithTemplate("trivia_trail")}
                >
                  <div className="empty-template-icon-wrap">
                    <Trophy size={22} aria-hidden="true" />
                  </div>
                  <h4>Trivia Trail</h4>
                  <p>Interactive multiple-choice quiz checkpoints with instant live scoring.</p>
                  <span className="empty-template-badge">Launch Trivia →</span>
                </button>
              </div>
            </div>
          )}
        </div>
      ) : !selectedGame ? (
        <div className="intelligence-empty-state">
          <p>Select a game to view the adventure.</p>
        </div>
      ) : (
        <div className="gameplay-container">
          {/* Main Quest / Stage View */}
          <div className="gameplay-main">
            {/* Stage Progress Bar */}
            <div className="stage-progress-card">
              <div className="progress-card-top">
                <div className="stage-title-group">
                  <span className="template-badge">
                    {selectedGame.template.replace("_", " ")}
                  </span>
                  <h3 className="stage-card-title">{selectedGame.title}</h3>
                </div>
                <div className="score-badge">
                  <Trophy size={16} />
                  <span>Score: {progress?.score || 0} pts</span>
                </div>
              </div>

              {/* Progress Stepper */}
              <div className="stage-stepper">
                {selectedGame.stages.map((stg, idx) => {
                  const isDone = idx < currentStageIndex;
                  const isCurrent =
                    idx === currentStageIndex && !isGameComplete;
                  return (
                    <div
                      key={idx}
                      className={`stepper-step ${isDone ? "done" : ""} ${isCurrent ? "active" : ""}`}
                    >
                      <div className="step-circle">
                        {isDone ? <CheckCircle2 size={14} /> : idx + 1}
                      </div>
                      <span className="step-label">{stg.title}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Victory / Game Complete Card */}
            {isGameComplete ? (
              <div className="victory-card">
                <Sparkles size={48} className="victory-sparkle-icon" />
                <h2>Adventure Completed!</h2>
                <p>
                  Congratulations! All checkpoints and challenges were
                  successfully resolved by the group.
                </p>
                <div className="final-score-pill">
                  Final Score: {progress?.score || 0} Points
                </div>
              </div>
            ) : currentStage ? (
              <div className="active-stage-card">
                {/* Draft Banner if game not yet active */}
                {selectedGame.status === "draft" && (
                  <div className="draft-game-banner">
                    <div className="draft-banner-content">
                      <AlertCircle size={20} className="draft-icon" />
                      <div>
                        <strong>Adventure is currently in Draft Mode</strong>
                        <p>Only organizers can view this stage. Publish & activate the adventure so all members can solve challenges.</p>
                      </div>
                    </div>
                    {isHost && (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => handlePublishGame(selectedGame.id)}
                      >
                        <Play size={14} />
                        <span>Publish & Activate Now</span>
                      </Button>
                    )}
                  </div>
                )}

                {/* Paused Banner */}
                {selectedGame.status === "paused" && (
                  <div className="draft-game-banner paused">
                    <div className="draft-banner-content">
                      <Pause size={20} className="paused-icon" />
                      <div>
                        <strong>Adventure Paused</strong>
                        <p>Gameplay actions are temporarily paused by the organizer.</p>
                      </div>
                    </div>
                    {isHost && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => handleUpdateGameStatus(selectedGame.id, "active")}
                      >
                        <Play size={14} />
                        <span>Resume Adventure</span>
                      </Button>
                    )}
                  </div>
                )}

                <div className="stage-header-row">
                  <div>
                    <span className="stage-counter">
                      Stage {currentStageIndex + 1} of{" "}
                      {selectedGame.stages.length}
                    </span>
                    <h3 className="stage-title">{currentStage.title}</h3>
                  </div>
                  {currentStage.clue && (
                    <div className="stage-clue-pill">
                      <Zap size={14} />
                      <span>Clue Available</span>
                    </div>
                  )}
                </div>

                {currentStage.description && (
                  <p className="stage-desc">{currentStage.description}</p>
                )}

                {/* Mystery Clue Box */}
                {currentStage.clue && (
                  <div className="clue-reveal-box">
                    <div className="clue-box-header">
                      <Sparkles size={16} />
                      <span>Active Clue</span>
                    </div>
                    <p className="clue-body">
                      &ldquo;{currentStage.clue}&rdquo;
                    </p>
                  </div>
                )}

                {/* Challenges Section */}
                <div className="challenges-section">
                  <h4>Stage Challenges</h4>
                  {currentStage.challenges.map((ch) => {
                    const isCompletedChallenge =
                      progress?.completed_challenge_ids.includes(ch.id);
                    return (
                      <div
                        key={ch.id}
                        className={`challenge-card ${isCompletedChallenge ? "completed" : ""}`}
                      >
                        <div className="challenge-card-top">
                          <span className="challenge-type-pill">
                            {ch.challenge_type}
                          </span>
                          <span className="challenge-points">
                            +{ch.points} pts
                          </span>
                        </div>

                        <h4 className="challenge-question">{ch.question}</h4>

                        {isCompletedChallenge ? (
                          <div className="challenge-solved-badge">
                            <CheckCircle2 size={16} />
                            <span>Challenge Solved!</span>
                          </div>
                        ) : (
                          <div className="challenge-interaction">
                            {ch.challenge_type === "choice" && ch.options && (
                              <div className="options-grid">
                                {ch.options.map((opt) => (
                                  <button
                                    key={opt}
                                    type="button"
                                    className={`option-btn ${challengeAnswers[ch.id] === opt ? "selected" : ""}`}
                                    onClick={() =>
                                      setChallengeAnswers((prev) => ({
                                        ...prev,
                                        [ch.id]: opt,
                                      }))
                                    }
                                  >
                                    <Radio size={14} />
                                    <span>{opt}</span>
                                  </button>
                                ))}
                              </div>
                            )}

                            {ch.challenge_type !== "choice" && (
                              <div className="text-answer-row">
                                <input
                                  type="text"
                                  placeholder="Type your answer here..."
                                  value={challengeAnswers[ch.id] || ""}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setChallengeAnswers((prev) => ({
                                      ...prev,
                                      [ch.id]: val,
                                    }));
                                  }}
                                  className="answer-input"
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter")
                                      handleSubmitChallenge(ch.id);
                                  }}
                                />
                              </div>
                            )}

                            <Button
                              variant="primary"
                              disabled={
                                submittingChallengeId === ch.id ||
                                !(
                                  challengeAnswers[ch.id] &&
                                  challengeAnswers[ch.id].trim()
                                )
                              }
                              onClick={() => handleSubmitChallenge(ch.id)}
                              className="submit-answer-btn"
                            >
                              <Send size={14} />
                              <span>
                                {submittingChallengeId === ch.id
                                  ? "Verifying..."
                                  : "Submit Answer"}
                              </span>
                            </Button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Checkpoint Check-in Section (if checkpoint defined) */}
                {currentStage.checkpoint && (
                  <div className="checkpoint-box">
                    <div className="checkpoint-header">
                      <div className="cp-title-group">
                        <MapPin size={18} className="cp-icon" />
                        <div>
                          <h4 className="cp-name">
                            {currentStage.checkpoint.name}
                          </h4>
                          {currentStage.checkpoint.instructions && (
                            <p className="cp-instructions">
                              {currentStage.checkpoint.instructions}
                            </p>
                          )}
                        </div>
                      </div>
                      {progress?.verified_checkpoint_ids.includes(
                        currentStage.checkpoint.id,
                      ) ? (
                        <span className="verified-badge">
                          <CheckCircle2 size={14} /> Verified Arrival
                        </span>
                      ) : (
                        <div className="cp-actions">
                          <Button
                            variant="primary"
                            size="sm"
                            disabled={isCheckingIn}
                            onClick={() =>
                              handleCheckpointCheckin(
                                currentStage.checkpoint!.id,
                                true,
                              )
                            }
                          >
                            <Navigation size={14} />
                            <span>GPS Check In</span>
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            disabled={isCheckingIn}
                            onClick={() =>
                              handleCheckpointCheckin(
                                currentStage.checkpoint!.id,
                                false,
                              )
                            }
                          >
                            <span>Manual Check In</span>
                          </Button>
                        </div>
                      )}
                    </div>

                    {currentStage.checkpoint.clue_revealed_on_checkin &&
                      progress?.verified_checkpoint_ids.includes(
                        currentStage.checkpoint.id,
                      ) && (
                        <div className="cp-revealed-clue">
                          <strong>Arrival Clue:</strong> &ldquo;
                          {currentStage.checkpoint.clue_revealed_on_checkin}
                          &rdquo;
                        </div>
                      )}
                  </div>
                )}

                {/* Submission Feedback Toast */}
                {submissionFeedback && (
                  <div
                    className={`feedback-alert ${submissionFeedback.isCorrect ? "success" : "error"}`}
                  >
                    {submissionFeedback.isCorrect ? (
                      <CheckCircle2 size={18} />
                    ) : (
                      <AlertCircle size={18} />
                    )}
                    <span>{submissionFeedback.message}</span>
                  </div>
                )}
              </div>
            ) : null}
          </div>

          {/* Sidebar: Leaderboard & Reality Rules */}
          <div className="gameplay-sidebar">
            {/* Leaderboard Card */}
            <div className="sidebar-card">
              <div className="sidebar-card-header">
                <Trophy size={18} className="trophy-icon" />
                <h4>Leaderboard</h4>
              </div>

              {leaderboard.length === 0 ? (
                <div className="sidebar-empty">No scores recorded yet.</div>
              ) : (
                <div className="leaderboard-list">
                  {leaderboard.map((entry, idx) => (
                    <div key={idx} className="leaderboard-item">
                      <div className="lead-rank">#{idx + 1}</div>
                      <div className="lead-info">
                        <span className="lead-name">
                          {entry.participant_name}
                        </span>
                        <span className="lead-stage">
                          Stage {entry.current_stage_index + 1}
                        </span>
                      </div>
                      <div className="lead-score">{entry.score} pts</div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* RealityEngine Rules Preview */}
            {selectedGame.rules && selectedGame.rules.length > 0 && (
              <div className="sidebar-card">
                <div className="sidebar-card-header">
                  <Zap size={18} className="zap-icon" />
                  <h4>RealityEngine Rules</h4>
                </div>
                <div className="rules-list">
                  {selectedGame.rules.map((r) => (
                    <div key={r.id} className="rule-item">
                      <div className="rule-name">{r.name}</div>
                      <div className="rule-badge">
                        WHEN {r.trigger.trigger_type}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: NO-CODE IRL GAME BUILDER                                           */}
      {/* ========================================================================= */}
      {isBuilderOpen && (
        <div
          className="mosaic-modal-overlay"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsBuilderOpen(false);
          }}
        >
          <div className="mosaic-modal-card large">
            <div className="mosaic-modal-header">
              <h3>Create IRL Experience with RealityEngine</h3>
              <button
                type="button"
                className="mosaic-modal-close"
                onClick={() => setIsBuilderOpen(false)}
                aria-label="Close modal"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateGame} className="mosaic-modal-form">
              {/* Template Picker */}
              <div className="form-group">
                <label>Choose Adventure Template</label>
                <div className="template-picker-grid">
                  {[
                    {
                      id: "mystery_trail",
                      title: "Mystery Trail",
                      desc: "Story-driven clue discovery with checkpoints and staged riddle reveals.",
                      icon: Compass,
                    },
                    {
                      id: "scavenger_hunt",
                      title: "Scavenger Hunt",
                      desc: "Multi-station checkpoint and physical item discovery quest.",
                      icon: MapPin,
                    },
                    {
                      id: "trivia_trail",
                      title: "Trivia Trail",
                      desc: "Interactive multiple-choice quiz checkpoints with instant scoring.",
                      icon: Trophy,
                    },
                  ].map((tpl) => {
                    const Icon = tpl.icon;
                    return (
                      <div
                        key={tpl.id}
                        className={`template-card ${selectedTemplate === tpl.id ? "selected" : ""}`}
                        onClick={() => {
                          const id = tpl.id as any;
                          setSelectedTemplate(id);
                          const prevDefault = Object.values(TEMPLATE_DEFAULTS).map(
                            (d) => d.title,
                          );
                          if (!gameTitle.trim() || prevDefault.includes(gameTitle)) {
                            setGameTitle(
                              TEMPLATE_DEFAULTS[
                                id as keyof typeof TEMPLATE_DEFAULTS
                              ].title,
                            );
                          }
                          const prevDesc = Object.values(TEMPLATE_DEFAULTS).map(
                            (d) => d.desc,
                          );
                          if (!gameDesc.trim() || prevDesc.includes(gameDesc)) {
                            setGameDesc(
                              TEMPLATE_DEFAULTS[
                                id as keyof typeof TEMPLATE_DEFAULTS
                              ].desc,
                            );
                          }
                        }}
                      >
                        <Icon size={24} className="template-icon" />
                        <h4 className="template-title">{tpl.title}</h4>
                        <p className="template-desc">{tpl.desc}</p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Game Metadata */}
              <div className="form-group">
                <label>Adventure Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Mystery of the Old Citadel"
                  value={gameTitle}
                  onChange={(e) => setGameTitle(e.target.value)}
                />
              </div>

              <div className="form-row">
                <div className="form-group flex-2">
                  <label>Description</label>
                  <input
                    type="text"
                    placeholder="Brief group lore or mission briefing..."
                    value={gameDesc}
                    onChange={(e) => setGameDesc(e.target.value)}
                  />
                </div>
                <div className="form-group flex-1">
                  <label>Gameplay Mode</label>
                  <select
                    value={gameMode}
                    onChange={(e) => setGameMode(e.target.value as any)}
                  >
                    <option value="shared">Shared (Group Co-op)</option>
                    <option value="individual">Individual (Competitive)</option>
                  </select>
                </div>
              </div>

              {/* Activate Immediately Checkbox */}
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "10px",
                  marginTop: "4px",
                }}
              >
                <input
                  type="checkbox"
                  id="activateImmediatelyCheck"
                  checked={activateImmediately}
                  onChange={(e) => setActivateImmediately(e.target.checked)}
                  style={{
                    width: "18px",
                    height: "18px",
                    cursor: "pointer",
                    accentColor: "var(--mosaic-color-brand-primary)",
                  }}
                />
                <label
                  htmlFor="activateImmediatelyCheck"
                  style={{
                    fontSize: "0.875rem",
                    fontWeight: 600,
                    color: "var(--mosaic-color-text-primary)",
                    cursor: "pointer",
                  }}
                >
                  Activate adventure immediately (ready for participants to play now)
                </label>
              </div>

              <div className="reality-info-box">
                <Zap size={16} />
                <span>
                  RealityEngine will automatically configure safe trigger
                  evaluation, condition guards, and secret answer validation for
                  this template.
                </span>
              </div>

              <div className="mosaic-modal-actions">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setIsBuilderOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" variant="primary">
                  Initialize Game
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
}
