"use client";

import React, { useState, useEffect, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Trophy,
  Flame,
  Clock,
  Sparkles,
  Play,
  RotateCcw,
  ChevronRight,
  Eye,
  CheckCircle2,
  XCircle,
  Plus,
  Trash2,
  Tv,
  HelpCircle,
} from "lucide-react";
import {
  ArtifactResponse,
  TriviaQuizContent,
  TriviaQuestion,
  CreateTriviaQuizRequest,
  AdvanceTriviaRequest,
  SubmitTriviaAnswerRequest,
  TriviaAnswerRecord,
} from "@mosaic/contracts";
import { api } from "../../../../../lib/api";
import { Button } from "../../../../../components/Button";
import { triggerConfetti } from "../../../../../components/ConfettiCanvas";
import { useToast } from "../../../../../context/ToastContext";

// Procedural Web Audio Sound Generator
function playTriviaSound(type: "lock" | "correct" | "wrong" | "tick" | "win") {
  if (typeof window === "undefined") return;
  try {
    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    const now = ctx.currentTime;

    if (type === "tick") {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(800, now);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.05);
    } else if (type === "lock") {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.exponentialRampToValueAtTime(1320, now + 0.12);
      gain.gain.setValueAtTime(0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.12);
    } else if (type === "correct") {
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now + i * 0.08);
        gain.gain.setValueAtTime(0.18, now + i * 0.08);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.25);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.08);
        osc.stop(now + i * 0.08 + 0.25);
      });
    } else if (type === "wrong") {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(260, now);
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.3);
      gain.gain.setValueAtTime(0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.3);
    } else if (type === "win") {
      [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, now + i * 0.1);
        gain.gain.setValueAtTime(0.2, now + i * 0.1);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.1 + 0.4);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.1);
        osc.stop(now + i * 0.1 + 0.4);
      });
    }
  } catch {
    // Audio playback error tolerance
  }
}

// Preset Quizzes
const PRESET_QUIZZES: Array<{
  title: string;
  timeLimit: number;
  questions: TriviaQuestion[];
}> = [
  {
    title: "⚡ Web & Hacker Lore (Live)",
    timeLimit: 20,
    questions: [
      {
        id: "q1",
        question: "In what year was the first Web page published by Tim Berners-Lee?",
        options: [
          { id: "opt-1", text: "1983", color: "red", symbol: "▲" },
          { id: "opt-2", text: "1991", color: "blue", symbol: "◆" },
          { id: "opt-3", text: "1995", color: "yellow", symbol: "●" },
          { id: "opt-4", text: "2000", color: "green", symbol: "■" },
        ],
        correct_option_id: "opt-2",
        explanation: "Tim Berners-Lee launched info.cern.ch on August 6, 1991 at CERN in Geneva.",
      },
      {
        id: "q2",
        question: "Which browser protocol powers direct peer-to-peer data and media streaming?",
        options: [
          { id: "opt-1", text: "HTTP/3", color: "red", symbol: "▲" },
          { id: "opt-2", text: "WebSockets", color: "blue", symbol: "◆" },
          { id: "opt-3", text: "WebRTC", color: "yellow", symbol: "●" },
          { id: "opt-4", text: "gRPC-Web", color: "green", symbol: "■" },
        ],
        correct_option_id: "opt-3",
        explanation: "WebRTC (Web Real-Time Communication) provides direct browser-to-browser DataChannels.",
      },
      {
        id: "q3",
        question: "What was JavaScript originally named during its 10-day creation at Netscape?",
        options: [
          { id: "opt-1", text: "Mocha", color: "red", symbol: "▲" },
          { id: "opt-2", text: "LiveScript", color: "blue", symbol: "◆" },
          { id: "opt-3", text: "ActionScript", color: "yellow", symbol: "●" },
          { id: "opt-4", text: "CoffeeScript", color: "green", symbol: "■" },
        ],
        correct_option_id: "opt-1",
        explanation: "Brendan Eich built 'Mocha' in May 1995, renamed to LiveScript, then JavaScript.",
      },
      {
        id: "q4",
        question: "What is the HTTP status code for 'I'm a teapot'?",
        options: [
          { id: "opt-1", text: "404", color: "red", symbol: "▲" },
          { id: "opt-2", text: "418", color: "blue", symbol: "◆" },
          { id: "opt-3", text: "429", color: "yellow", symbol: "●" },
          { id: "opt-4", text: "451", color: "green", symbol: "■" },
        ],
        correct_option_id: "opt-2",
        explanation: "RFC 2324 defined HTTP 418 I'm a Teapot as an April Fools joke in 1998.",
      },
    ],
  },
  {
    title: "🍕 Pop Culture & Midnight Memes",
    timeLimit: 15,
    questions: [
      {
        id: "p1",
        question: "Which dog breed is the mascot of the famous Doge meme?",
        options: [
          { id: "opt-1", text: "Corgi", color: "red", symbol: "▲" },
          { id: "opt-2", text: "Shiba Inu", color: "blue", symbol: "◆" },
          { id: "opt-3", text: "Akita", color: "yellow", symbol: "●" },
          { id: "opt-4", text: "Samoyed", color: "green", symbol: "■" },
        ],
        correct_option_id: "opt-2",
        explanation: "Kabosu, the legendary rescue Shiba Inu from Japan, became the face of Doge.",
      },
      {
        id: "p2",
        question: "In The Matrix, which pill did Neo choose to learn the truth?",
        options: [
          { id: "opt-1", text: "Red Pill", color: "red", symbol: "▲" },
          { id: "opt-2", text: "Blue Pill", color: "blue", symbol: "◆" },
          { id: "opt-3", text: "Green Pill", color: "yellow", symbol: "●" },
          { id: "opt-4", text: "Gold Pill", color: "green", symbol: "■" },
        ],
        correct_option_id: "opt-1",
        explanation: "Neo took the Red pill from Morpheus to see how deep the rabbit hole goes.",
      },
    ],
  },
];

interface TriviaTabProps {
  spaceId: string;
  currentUserId?: string;
  isHost: boolean;
  isCompleted: boolean;
}

export function TriviaTab({
  spaceId,
  currentUserId,
  isHost,
  isCompleted,
}: TriviaTabProps) {
  const queryClient = useQueryClient();
  const { toast, confirm } = useToast();
  const [isCreating, setIsCreating] = useState(false);
  const [selectedPresetIndex, setSelectedPresetIndex] = useState(0);

  useEffect(() => {
    if (!isCreating) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsCreating(false);
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isCreating]);

  // Active quiz query
  const { data, isLoading } = useQuery({
    queryKey: ["space-artifacts", spaceId, "trivia_quiz"],
    queryFn: () => api.listArtifacts(spaceId, "trivia_quiz", 10),
    refetchInterval: 3000,
    enabled: !!spaceId,
  });

  const quizzes: ArtifactResponse[] = data?.artifacts || [];
  const activeQuiz = quizzes[0];
  const content = (activeQuiz?.content as TriviaQuizContent) || null;

  // Question countdown state
  const [timeLeft, setTimeLeft] = useState<number>(20);
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);
  const startTimeRef = useRef<number>(Date.now());
  const timerIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Sync timer with current question
  useEffect(() => {
    if (!content || content.phase !== "question") {
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
      return;
    }

    const timeLimit = content.time_limit_seconds || 20;
    const qStartedAt = content.question_started_at
      ? new Date(content.question_started_at).getTime()
      : Date.now();

    const updateTimer = () => {
      const elapsed = (Date.now() - qStartedAt) / 1000;
      const remaining = Math.max(0, Math.ceil(timeLimit - elapsed));
      setTimeLeft(remaining);

      if (remaining <= 5 && remaining > 0) {
        playTriviaSound("tick");
      }

      if (remaining <= 0 && timerIntervalRef.current) {
        clearInterval(timerIntervalRef.current);
      }
    };

    startTimeRef.current = qStartedAt;
    updateTimer();
    timerIntervalRef.current = setInterval(updateTimer, 500);

    return () => {
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [content?.phase, content?.current_question_index, content?.question_started_at]);

  useEffect(() => {
    setSelectedOptionId(null);
  }, [content?.current_question_index]);

  const prevPhaseRef = useRef<string | null>(null);
  useEffect(() => {
    if (!content) return;
    if (prevPhaseRef.current !== content.phase) {
      if (content.phase === "revealed") {
        const currQ = content.questions[content.current_question_index];
        const userMap = currentUserId ? content.answers?.[currentUserId] : null;
        const myAns = currQ && userMap ? (userMap[currQ.id] as TriviaAnswerRecord | null) : null;
        if (myAns?.is_correct) {
          playTriviaSound("correct");
        } else if (myAns) {
          playTriviaSound("wrong");
        }
      } else if (content.phase === "finished") {
        playTriviaSound("win");
        triggerConfetti(90);
      }
      prevPhaseRef.current = content.phase;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [content?.phase, content?.current_question_index, currentUserId]);

  // Mutations
  const createQuizMutation = useMutation({
    mutationFn: (payload: CreateTriviaQuizRequest) => api.createTriviaQuiz(spaceId, payload),
    onSuccess: () => {
      setIsCreating(false);
      queryClient.invalidateQueries({ queryKey: ["space-artifacts", spaceId] });
      triggerConfetti(40);
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to create trivia round.");
    },
  });

  const advanceMutation = useMutation({
    mutationFn: (action: "start" | "next" | "reveal" | "end") =>
      api.advanceTriviaQuiz(spaceId, activeQuiz.id, { action }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["space-artifacts", spaceId] });
    },
  });

  const answerMutation = useMutation({
    mutationFn: (optionId: string) => {
      const elapsed = Math.max(0.1, (Date.now() - startTimeRef.current) / 1000);
      const currQ = content?.questions[content.current_question_index];
      return api.submitTriviaAnswer(spaceId, activeQuiz.id, {
        question_id: currQ!.id,
        option_id: optionId,
        elapsed_seconds: elapsed,
      });
    },
    onSuccess: () => {
      playTriviaSound("lock");
      queryClient.invalidateQueries({ queryKey: ["space-artifacts", spaceId] });
    },
    onError: (err: any) => {
      toast.error(err?.message || "Answer submission error.");
    },
  });

  const deleteQuizMutation = useMutation({
    mutationFn: () => api.deleteTriviaQuiz(spaceId, activeQuiz.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["space-artifacts", spaceId] });
    },
  });

  const handleSelectOption = (optId: string) => {
    if (selectedOptionId || content?.phase !== "question") return;
    setSelectedOptionId(optId);
    answerMutation.mutate(optId);
  };

  const handleLaunchPreset = () => {
    const preset = PRESET_QUIZZES[selectedPresetIndex];
    createQuizMutation.mutate({
      title: preset.title,
      time_limit_seconds: preset.timeLimit,
      questions: preset.questions,
    });
  };

  // 1. EMPTY STATE: NO ACTIVE QUIZ
  if (!activeQuiz || !content) {
    return (
      <div style={{ maxWidth: "860px", margin: "0 auto", padding: "8px 0 40px" }}>
        <div
          style={{
            background: "linear-gradient(135deg, rgba(245, 158, 11, 0.12) 0%, rgba(168, 85, 247, 0.08) 100%)",
            border: "1px solid rgba(245, 158, 11, 0.25)",
            borderRadius: "var(--mosaic-radius-xl, 16px)",
            padding: "32px 28px",
            textAlign: "center",
            position: "relative",
            overflow: "hidden",
          }}
        >
          <div
            style={{
              width: "60px",
              height: "60px",
              borderRadius: "16px",
              background: "var(--mosaic-color-status-warning-subtle)",
              border: "1px solid var(--mosaic-color-status-warning)",
              color: "var(--mosaic-color-status-warning)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              margin: "0 auto 16px",
              boxShadow: "var(--mosaic-shadow-sm)",
            }}
          >
            <Trophy size={32} aria-hidden="true" />
          </div>
          <h2 style={{ fontSize: "1.5rem", fontWeight: 800, color: "var(--mosaic-color-text-primary)", marginBottom: "8px", letterSpacing: "-0.02em" }}>
            Live Stage Pub Trivia &amp; Quiz Engine
          </h2>
          <p style={{ color: "var(--mosaic-color-text-secondary)", maxWidth: "520px", margin: "0 auto 24px", fontSize: "0.9375rem", lineHeight: 1.6 }}>
            Turn every phone into a color-buzzer with millisecond speed scoring, live podium leaderboards, and zero app installs.
          </p>

          {/* Feature Cards Grid */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
              gap: "12px",
              maxWidth: "600px",
              margin: "0 auto 28px",
              textAlign: "left",
            }}
          >
            <div className="mosaic-card" style={{ display: "flex", alignItems: "center", gap: "12px", padding: "12px 16px", fontSize: "0.8125rem", color: "var(--mosaic-color-text-primary)" }}>
              <span style={{ width: "28px", height: "28px", borderRadius: "8px", backgroundColor: "var(--mosaic-color-status-danger-subtle)", color: "var(--mosaic-color-status-danger)", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: "bold", flexShrink: 0 }}>▲</span>
              <span style={{ fontWeight: 600 }}>4 Tactile Color-Coded Buzzer Buttons</span>
            </div>
            <div className="mosaic-card" style={{ display: "flex", alignItems: "center", gap: "12px", padding: "12px 16px", fontSize: "0.8125rem", color: "var(--mosaic-color-text-primary)" }}>
              <span style={{ width: "28px", height: "28px", borderRadius: "8px", backgroundColor: "var(--mosaic-color-status-warning-subtle)", color: "var(--mosaic-color-status-warning)", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: "bold", flexShrink: 0 }}>⚡</span>
              <span style={{ fontWeight: 600 }}>Speed Bonus (Faster answers up to 1000 pts)</span>
            </div>
            <div className="mosaic-card" style={{ display: "flex", alignItems: "center", gap: "12px", padding: "12px 16px", fontSize: "0.8125rem", color: "var(--mosaic-color-text-primary)" }}>
              <span style={{ width: "28px", height: "28px", borderRadius: "8px", backgroundColor: "var(--mosaic-color-status-info-subtle)", color: "var(--mosaic-color-status-info)", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: "bold", flexShrink: 0 }}>◆</span>
              <span style={{ fontWeight: 600 }}>Stage Projector Wall Sync &amp; Bar Charts</span>
            </div>
            <div className="mosaic-card" style={{ display: "flex", alignItems: "center", gap: "12px", padding: "12px 16px", fontSize: "0.8125rem", color: "var(--mosaic-color-text-primary)" }}>
              <span style={{ width: "28px", height: "28px", borderRadius: "8px", backgroundColor: "var(--mosaic-color-status-success-subtle)", color: "var(--mosaic-color-status-success)", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: "bold", flexShrink: 0 }}>🥇</span>
              <span style={{ fontWeight: 600 }}>Live Podium Leaderboard &amp; Celebrations</span>
            </div>
          </div>

          {/* Action Row */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "14px", flexWrap: "wrap" }}>
            <Button
              variant="primary"
              size="md"
              onClick={() => setIsCreating(true)}
              style={{
                background: "var(--mosaic-color-action-warning)",
                borderColor: "var(--mosaic-color-action-warning)",
                color: "#ffffff",
                fontWeight: 700,
              }}
            >
              <Plus size={16} style={{ marginRight: "6px" }} /> Launch Quiz Game
            </Button>

            <a
              href={`/spaces/${spaceId}/projector`}
              target="_blank"
              rel="noreferrer"
              className="mosaic-card"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
                padding: "10px 20px",
                color: "var(--mosaic-color-text-primary)",
                fontSize: "0.875rem",
                fontWeight: 600,
                textDecoration: "none",
              }}
            >
              <Tv size={16} style={{ color: "var(--mosaic-color-status-warning)" }} aria-hidden="true" /> Open Stage Projector
            </a>
          </div>
        </div>

        {/* QUIZ LAUNCHER MODAL */}
        {isCreating && (
          <div
            className="mosaic-modal-backdrop"
            onClick={(e) => {
              if (e.target === e.currentTarget) setIsCreating(false);
            }}
          >
            <div
              className="mosaic-modal-panel"
              role="dialog"
              aria-modal="true"
              aria-labelledby="trivia-picker-title"
              style={{ maxWidth: "520px", padding: "28px" }}
            >
              <h3 id="trivia-picker-title" style={{ fontSize: "1.25rem", fontWeight: 800, color: "var(--mosaic-color-text-primary)", marginBottom: "4px", marginTop: 0 }}>Pick a Trivia Game</h3>
              <p style={{ fontSize: "0.8125rem", color: "var(--mosaic-color-text-muted)", marginBottom: "20px" }}>
                Select a high-energy preset or launch directly for the crowd.
              </p>

              <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginBottom: "24px" }}>
                {PRESET_QUIZZES.map((preset, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setSelectedPresetIndex(idx)}
                    style={{
                      width: "100%",
                      textAlign: "left",
                      padding: "16px",
                      borderRadius: "14px",
                      border: selectedPresetIndex === idx ? "2px solid var(--mosaic-color-status-warning)" : "1px solid var(--mosaic-color-border-card)",
                      backgroundColor: selectedPresetIndex === idx ? "var(--mosaic-color-status-warning-subtle)" : "var(--mosaic-color-surface-subtle)",
                      cursor: "pointer",
                      transition: "all 0.15s ease",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", flexWrap: "wrap", marginBottom: "4px" }}>
                      <span style={{ fontWeight: 700, fontSize: "0.9375rem", color: "var(--mosaic-color-text-primary)" }}>{preset.title}</span>
                      <span style={{ fontSize: "0.75rem", color: "var(--mosaic-color-status-warning)", backgroundColor: "var(--mosaic-color-surface-card)", border: "1px solid var(--mosaic-color-border-subtle)", padding: "2px 8px", borderRadius: "999px", fontFamily: "monospace", fontWeight: 700 }}>
                        {preset.questions.length} Questions • {preset.timeLimit}s
                      </span>
                    </div>
                    <p style={{ fontSize: "0.75rem", color: "var(--mosaic-color-text-muted)", margin: 0 }}>
                      Sample: &ldquo;{preset.questions[0].question}&rdquo;
                    </p>
                  </button>
                ))}
              </div>

              <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: "12px" }}>
                <Button variant="secondary" onClick={() => setIsCreating(false)}>
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  disabled={createQuizMutation.isPending}
                  onClick={handleLaunchPreset}
                  style={{
                    background: "var(--mosaic-color-action-warning)",
                    borderColor: "var(--mosaic-color-action-warning)",
                    color: "#ffffff",
                    fontWeight: 700,
                  }}
                >
                  {createQuizMutation.isPending ? "Starting Engine..." : "Start Game Session"}
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ACTIVE QUIZ DATA
  const questions = content.questions || [];
  const currIdx = content.current_question_index || 0;
  const currentQuestion = questions[currIdx];
  const userAnswers = (currentUserId && content.answers?.[currentUserId]) || {};
  const myAnswer = currentQuestion ? userAnswers[currentQuestion.id] : null;
  const hasAnsweredCurrent = !!myAnswer || !!selectedOptionId;

  // Calculate live question response stats for revealed phase
  const allUserAnswers = Object.values(content.answers || {});
  const optionResponseCounts: Record<string, number> = {};
  let totalResponsesThisQ = 0;
  if (currentQuestion) {
    currentQuestion.options.forEach((opt) => (optionResponseCounts[opt.id] = 0));
    allUserAnswers.forEach((uAns) => {
      const qAns = uAns[currentQuestion.id];
      if (qAns && optionResponseCounts[qAns.option_id] !== undefined) {
        optionResponseCounts[qAns.option_id]++;
        totalResponsesThisQ++;
      }
    });
  }

  return (
    <div style={{ maxWidth: "860px", margin: "0 auto", padding: "8px 0 40px" }}>
      {/* HOST CONTROLS BAR */}
      {(isHost || activeQuiz.created_by === currentUserId) && (
        <div
          style={{
            backgroundColor: "var(--mosaic-color-surface-card)",
            border: "1px solid var(--mosaic-color-status-warning)",
            borderRadius: "var(--mosaic-radius-xl, 16px)",
            padding: "14px 20px",
            boxShadow: "var(--mosaic-shadow-md)",
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "12px",
            marginBottom: "20px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <span style={{ width: "8px", height: "8px", borderRadius: "50%", backgroundColor: "var(--mosaic-color-status-success)", boxShadow: "0 0 8px var(--mosaic-color-status-success)" }} />
            <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--mosaic-color-status-warning)", textTransform: "uppercase", letterSpacing: "0.06em" }}>
              Host Master Deck
            </span>
            <span style={{ fontSize: "0.75rem", color: "var(--mosaic-color-text-muted)" }}>
              • Round {currIdx + 1} / {questions.length} • Phase:{" "}
              <strong style={{ color: "var(--mosaic-color-text-primary)", textTransform: "uppercase", fontFamily: "monospace" }}>{content.phase}</strong>
            </span>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            {content.phase === "waiting" && (
              <Button
                variant="primary"
                size="sm"
                disabled={advanceMutation.isPending}
                onClick={() => advanceMutation.mutate("start")}
                style={{ background: "var(--mosaic-color-action-success)", borderColor: "var(--mosaic-color-action-success)", color: "#ffffff", fontWeight: 600 }}
              >
                <Play size={14} style={{ marginRight: "4px" }} /> Start Round 1
              </Button>
            )}

            {content.phase === "question" && (
              <Button
                variant="primary"
                size="sm"
                disabled={advanceMutation.isPending}
                onClick={() => advanceMutation.mutate("reveal")}
                style={{ background: "var(--mosaic-color-action-warning)", borderColor: "var(--mosaic-color-action-warning)", color: "#ffffff", fontWeight: 600 }}
              >
                <Eye size={14} style={{ marginRight: "4px" }} /> Reveal Answer
              </Button>
            )}

            {content.phase === "revealed" && (
              <Button
                variant="primary"
                size="sm"
                disabled={advanceMutation.isPending}
                onClick={() => advanceMutation.mutate("next")}
                style={{ background: "var(--mosaic-color-action-info)", borderColor: "var(--mosaic-color-action-info)", color: "#ffffff", fontWeight: 600 }}
              >
                {currIdx + 1 < questions.length ? (
                  <>Next Question <ChevronRight size={14} style={{ marginLeft: "4px" }} /></>
                ) : (
                  <>Show Final Podium <Trophy size={14} style={{ marginLeft: "4px" }} /></>
                )}
              </Button>
            )}

            {content.phase === "finished" && (
              <Button
                variant="secondary"
                size="sm"
                disabled={advanceMutation.isPending}
                onClick={() => advanceMutation.mutate("start")}
              >
                <RotateCcw size={14} style={{ marginRight: "4px" }} /> Restart
              </Button>
            )}

            <Button
              variant="secondary"
              size="sm"
              aria-label="End and dismiss trivia game"
              onClick={async () => {
                const ok = await confirm({
                  title: "End Trivia Game",
                  message: "End and dismiss this trivia game for everyone?",
                  confirmLabel: "End Game",
                  danger: true,
                });
                if (ok) {
                  deleteQuizMutation.mutate();
                }
              }}
              style={{ color: "var(--mosaic-color-status-danger)" }}
            >
              <Trash2 size={14} />
            </Button>
          </div>
        </div>
      )}

      {/* STAGE HEADER & METRICS */}
      <div
        className="mosaic-card"
        style={{
          padding: "18px 24px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "12px",
          flexWrap: "wrap",
          marginBottom: "20px",
        }}
      >
        <div>
          <h3 style={{ fontWeight: 800, fontSize: "1.125rem", color: "var(--mosaic-color-text-primary)", display: "flex", alignItems: "center", gap: "8px", margin: 0 }}>
            <Trophy size={20} color="var(--mosaic-color-status-warning)" />
            {content.title}
          </h3>
          <p style={{ fontSize: "0.75rem", color: "var(--mosaic-color-text-muted)", margin: "4px 0 0 0" }}>
            {content.leaderboard?.length || 0} Players Competing • {questions.length} Rounds
          </p>
        </div>

        {content.phase === "question" && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
              padding: "6px 16px",
              borderRadius: "999px",
              fontFamily: "monospace",
              fontSize: "0.9375rem",
              fontWeight: 800,
              border: timeLeft <= 5 ? "1px solid var(--mosaic-color-status-danger)" : "1px solid var(--mosaic-color-status-warning)",
              backgroundColor: timeLeft <= 5 ? "var(--mosaic-color-status-danger-subtle)" : "var(--mosaic-color-status-warning-subtle)",
              color: timeLeft <= 5 ? "var(--mosaic-color-status-danger)" : "var(--mosaic-color-status-warning)",
            }}
          >
            <Clock size={16} />
            <span>{timeLeft}s</span>
          </div>
        )}
      </div>

      {/* PHASE 1: WAITING LOBBY */}
      {content.phase === "waiting" && (
        <div
          className="mosaic-card"
          style={{
            padding: "36px 24px",
            textAlign: "center",
            marginBottom: "20px",
          }}
        >
          <div
            style={{
              width: "60px",
              height: "60px",
              borderRadius: "50%",
              backgroundColor: "var(--mosaic-color-status-warning-subtle)",
              color: "var(--mosaic-color-status-warning)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              margin: "0 auto 16px",
            }}
          >
            <Clock size={28} />
          </div>
          <h3 style={{ fontSize: "1.25rem", fontWeight: 800, color: "var(--mosaic-color-text-primary)", marginBottom: "8px" }}>Get Ready to Buzz!</h3>
          <p style={{ fontSize: "0.875rem", color: "var(--mosaic-color-text-secondary)", maxWidth: "460px", margin: "0 auto 20px" }}>
            The host will kick off Question 1 momentarily. Faster responses score higher points. Keep your thumbs ready!
          </p>
          <div style={{ display: "flex", justifyContent: "center", flexWrap: "wrap", gap: "12px", fontSize: "0.75rem", color: "var(--mosaic-color-text-muted)" }}>
            <span>▲ Red: Option 1</span>
            <span>◆ Blue: Option 2</span>
            <span>● Yellow: Option 3</span>
            <span>■ Green: Option 4</span>
          </div>
        </div>
      )}

      {/* PHASE 2: ACTIVE QUESTION (THE BUZZER) */}
      {content.phase === "question" && currentQuestion && (
        <div style={{ display: "flex", flexDirection: "column", gap: "16px", marginBottom: "24px" }}>
          {/* Question Card */}
          <div
            className="mosaic-card"
            style={{
              padding: "28px 24px",
              textAlign: "center",
              boxShadow: "var(--mosaic-shadow-md)",
            }}
          >
            <div style={{ fontSize: "0.75rem", textTransform: "uppercase", fontFamily: "monospace", letterSpacing: "0.08em", color: "var(--mosaic-color-status-warning)", fontWeight: 800, marginBottom: "8px" }}>
              Question {currIdx + 1} of {questions.length}
            </div>
            <h2 style={{ fontSize: "1.375rem", fontWeight: 800, color: "var(--mosaic-color-text-primary)", lineHeight: 1.4, margin: 0 }}>
              {currentQuestion.question}
            </h2>

            {hasAnsweredCurrent && (
              <div
                style={{
                  marginTop: "16px",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  padding: "6px 14px",
                  borderRadius: "999px",
                  backgroundColor: "var(--mosaic-color-status-success-subtle)",
                  border: "1px solid var(--mosaic-color-status-success)",
                  color: "var(--mosaic-color-status-success)",
                  fontSize: "0.75rem",
                  fontWeight: 700,
                }}
              >
                <CheckCircle2 size={14} /> Answer Locked In! Waiting for round timer...
              </div>
            )}
          </div>

          {/* 4 KAHOOT-STYLE TACTILE COLOR BUTTONS */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 260px), 1fr))",
              gap: "14px",
            }}
          >
            {currentQuestion.options.map((option) => {
              const isSelected = (selectedOptionId || myAnswer?.option_id) === option.id;

              let bg = "var(--mosaic-gradient-brand)";
              let shadow = "none";
              let textColor = "#ffffff";

              if (option.color === "red") {
                bg = isSelected
                  ? "linear-gradient(135deg, #f43f5e, #be123c)"
                  : "linear-gradient(135deg, #e11d48, #be123c)";
                shadow = "0 6px 20px rgba(225, 29, 72, 0.3)";
              } else if (option.color === "blue") {
                bg = isSelected
                  ? "linear-gradient(135deg, #3b82f6, #1d4ed8)"
                  : "linear-gradient(135deg, #2563eb, #1d4ed8)";
                shadow = "0 6px 20px rgba(37, 99, 235, 0.3)";
              } else if (option.color === "yellow") {
                bg = isSelected
                  ? "linear-gradient(135deg, #fbbf24, #d97706)"
                  : "linear-gradient(135deg, #f59e0b, #d97706)";
                shadow = "0 6px 20px rgba(245, 158, 11, 0.3)";
                textColor = "#0f172a";
              } else if (option.color === "green") {
                bg = isSelected
                  ? "linear-gradient(135deg, #10b981, #047857)"
                  : "linear-gradient(135deg, #059669, #047857)";
                shadow = "0 6px 20px rgba(5, 150, 105, 0.3)";
              }

              return (
                <button
                  key={option.id}
                  type="button"
                  disabled={hasAnsweredCurrent}
                  onClick={() => handleSelectOption(option.id)}
                  style={{
                    background: bg,
                    color: textColor,
                    padding: "20px 24px",
                    borderRadius: "16px",
                    display: "flex",
                    alignItems: "center",
                    gap: "16px",
                    cursor: hasAnsweredCurrent ? "not-allowed" : "pointer",
                    boxShadow: shadow,
                    border: isSelected ? "3px solid var(--mosaic-color-text-primary)" : "none",
                    opacity: hasAnsweredCurrent && !isSelected ? 0.35 : 1,
                    transform: isSelected ? "scale(1.02)" : "scale(1)",
                    transition: "all 0.15s ease",
                    textAlign: "left",
                  }}
                >
                  <span
                    style={{
                      width: "42px",
                      height: "42px",
                      borderRadius: "10px",
                      backgroundColor: "rgba(0, 0, 0, 0.2)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: "1.375rem",
                      fontWeight: 900,
                      flexShrink: 0,
                    }}
                  >
                    {option.symbol}
                  </span>
                  <span style={{ fontSize: "1.125rem", fontWeight: 700, flex: 1 }}>
                    {option.text}
                  </span>
                  {isSelected && (
                    <CheckCircle2 size={24} style={{ flexShrink: 0 }} />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* PHASE 3: REVEALED RESULTS */}
      {content.phase === "revealed" && currentQuestion && (
        <div style={{ display: "flex", flexDirection: "column", gap: "16px", marginBottom: "24px" }}>
          {myAnswer && (
            <div
              style={{
                padding: "20px",
                borderRadius: "16px",
                textAlign: "center",
                backgroundColor: myAnswer.is_correct ? "var(--mosaic-color-status-success-subtle)" : "var(--mosaic-color-status-danger-subtle)",
                border: myAnswer.is_correct ? "1px solid var(--mosaic-color-status-success)" : "1px solid var(--mosaic-color-status-danger)",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "8px", fontSize: "1.5rem", fontWeight: 900, color: myAnswer.is_correct ? "var(--mosaic-color-status-success)" : "var(--mosaic-color-status-danger)", marginBottom: "4px" }}>
                {myAnswer.is_correct ? (
                  <>
                    <CheckCircle2 size={28} />
                    <span>CORRECT! +{myAnswer.points} pts</span>
                  </>
                ) : (
                  <>
                    <XCircle size={28} />
                    <span>NOT QUITE! +0 pts</span>
                  </>
                )}
              </div>
              <p style={{ fontSize: "0.75rem", color: "var(--mosaic-color-text-secondary)", margin: 0 }}>
                Answered in {myAnswer.elapsed_seconds}s • Speed Bonus Applied
              </p>
            </div>
          )}

          {/* Question & Distribution Bars */}
          <div className="mosaic-card" style={{ padding: "24px" }}>
            <h3 style={{ fontWeight: 800, color: "var(--mosaic-color-text-primary)", fontSize: "1.125rem", marginBottom: "16px", textAlign: "center" }}>
              {currentQuestion.question}
            </h3>

            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              {currentQuestion.options.map((option) => {
                const isCorrect = option.id === currentQuestion.correct_option_id;
                const count = optionResponseCounts[option.id] || 0;
                const percent = totalResponsesThisQ > 0 ? Math.round((count / totalResponsesThisQ) * 100) : 0;

                return (
                  <div
                    key={option.id}
                    style={{
                      position: "relative",
                      padding: "14px 18px",
                      borderRadius: "12px",
                      border: isCorrect ? "1.5px solid var(--mosaic-color-status-success)" : "1px solid var(--mosaic-color-border-card)",
                      backgroundColor: isCorrect ? "var(--mosaic-color-status-success-subtle)" : "var(--mosaic-color-surface-subtle)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      overflow: "hidden",
                    }}
                  >
                    <div
                      style={{
                        position: "absolute",
                        top: 0,
                        bottom: 0,
                        left: 0,
                        width: `${percent}%`,
                        backgroundColor: isCorrect ? "var(--mosaic-color-status-success-subtle)" : "var(--mosaic-color-surface-hover)",
                        transition: "width 0.6s ease",
                      }}
                    />
                    <div style={{ position: "relative", display: "flex", alignItems: "center", gap: "10px" }}>
                      <span style={{ fontFamily: "monospace", fontSize: "0.875rem", fontWeight: 700, color: "var(--mosaic-color-text-primary)" }}>{option.symbol}</span>
                      <span style={{ fontSize: "0.875rem", fontWeight: isCorrect ? 700 : 500, color: "var(--mosaic-color-text-primary)" }}>{option.text}</span>
                      {isCorrect && (
                        <span style={{ fontSize: "0.6875rem", backgroundColor: "var(--mosaic-color-action-success)", color: "#ffffff", padding: "1px 6px", borderRadius: "4px", fontWeight: 800, textTransform: "uppercase" }}>
                          Correct
                        </span>
                      )}
                    </div>
                    <span style={{ position: "relative", fontFamily: "monospace", fontSize: "0.8125rem", fontWeight: 700, color: "var(--mosaic-color-text-muted)" }}>
                      {count} ({percent}%)
                    </span>
                  </div>
                );
              })}
            </div>

            {currentQuestion.explanation && (
              <div
                style={{
                  marginTop: "16px",
                  padding: "12px 16px",
                  borderRadius: "10px",
                  backgroundColor: "var(--mosaic-color-status-warning-subtle)",
                  border: "1px solid var(--mosaic-color-status-warning)",
                  fontSize: "0.8125rem",
                  color: "var(--mosaic-color-text-primary)",
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                }}
              >
                <HelpCircle size={16} color="var(--mosaic-color-status-warning)" style={{ flexShrink: 0 }} />
                <span>{currentQuestion.explanation}</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* PHASE 4: FINAL PODIUM */}
      {content.phase === "finished" && (
        <div
          className="mosaic-card"
          style={{
            background: "linear-gradient(135deg, var(--mosaic-color-status-warning-subtle) 0%, var(--mosaic-color-accent-peach) 100%)",
            border: "2px solid var(--mosaic-color-status-warning)",
            padding: "36px 24px",
            textAlign: "center",
            boxShadow: "var(--mosaic-shadow-lg)",
            marginBottom: "24px",
          }}
        >
          <div
            style={{
              width: "60px",
              height: "60px",
              borderRadius: "16px",
              backgroundColor: "var(--mosaic-color-status-warning-subtle)",
              color: "var(--mosaic-color-status-warning)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              margin: "0 auto 12px",
            }}
          >
            <Trophy size={32} />
          </div>
          <h2 style={{ fontSize: "1.75rem", fontWeight: 900, color: "var(--mosaic-color-text-primary)", marginBottom: "4px" }}>
            Grand Finale Podium!
          </h2>
          <p style={{ fontSize: "0.8125rem", color: "var(--mosaic-color-text-secondary)", marginBottom: "28px" }}>
            Congratulations to our top stage champions!
          </p>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1.2fr) minmax(0, 1fr)",
              gap: "12px",
              maxWidth: "500px",
              margin: "0 auto",
              alignItems: "end",
            }}
          >
            {/* 2nd Place */}
            <div style={{ backgroundColor: "var(--mosaic-color-surface-card)", border: "1px solid var(--mosaic-color-border-card)", borderRadius: "14px", padding: "16px 10px", minWidth: 0 }}>
              <span style={{ fontSize: "2rem" }}>🥈</span>
              <div style={{ fontWeight: 700, color: "var(--mosaic-color-text-primary)", fontSize: "0.875rem", marginTop: "4px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {content.leaderboard?.[1]?.user_name || "Runner Up"}
              </div>
              <div style={{ color: "var(--mosaic-color-status-warning)", fontFamily: "monospace", fontSize: "0.8125rem", fontWeight: 700 }}>
                {content.leaderboard?.[1]?.score || 0} pts
              </div>
            </div>

            {/* 1st Place */}
            <div style={{ backgroundColor: "var(--mosaic-color-surface-card)", border: "2px solid var(--mosaic-color-status-warning)", borderRadius: "16px", padding: "20px 10px", boxShadow: "var(--mosaic-shadow-md)", minWidth: 0 }}>
              <span style={{ fontSize: "2.5rem" }}>👑</span>
              <div style={{ fontWeight: 900, color: "var(--mosaic-color-text-primary)", fontSize: "1rem", marginTop: "4px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {content.leaderboard?.[0]?.user_name || "Champion"}
              </div>
              <div style={{ color: "var(--mosaic-color-status-warning)", fontFamily: "monospace", fontSize: "0.9375rem", fontWeight: 900 }}>
                {content.leaderboard?.[0]?.score || 0} pts
              </div>
            </div>

            {/* 3rd Place */}
            <div style={{ backgroundColor: "var(--mosaic-color-surface-card)", border: "1px solid var(--mosaic-color-border-card)", borderRadius: "14px", padding: "16px 10px", minWidth: 0 }}>
              <span style={{ fontSize: "2rem" }}>🥉</span>
              <div style={{ fontWeight: 700, color: "var(--mosaic-color-text-primary)", fontSize: "0.875rem", marginTop: "4px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {content.leaderboard?.[2]?.user_name || "Contender"}
              </div>
              <div style={{ color: "var(--mosaic-color-status-warning)", fontFamily: "monospace", fontSize: "0.8125rem", fontWeight: 700 }}>
                {content.leaderboard?.[2]?.score || 0} pts
              </div>
            </div>
          </div>
        </div>
      )}

      {/* LIVE LEADERBOARD */}
      <div className="mosaic-card" style={{ padding: "20px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "14px" }}>
          <span style={{ fontSize: "0.75rem", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--mosaic-color-text-muted)" }}>
            Live Arena Leaderboard
          </span>
          <span style={{ fontSize: "0.75rem", color: "var(--mosaic-color-text-muted)" }}>
            {content.leaderboard?.length || 0} Ranked
          </span>
        </div>

        {(!content.leaderboard || content.leaderboard.length === 0) ? (
          <p style={{ fontSize: "0.8125rem", color: "var(--mosaic-color-text-muted)", fontStyle: "italic", textAlign: "center", padding: "12px 0" }}>
            Scores will populate as players submit answers.
          </p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
            {content.leaderboard.slice(0, 8).map((entry, idx) => {
              const isMe = entry.user_id === currentUserId;
              return (
                <div
                  key={entry.user_id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "10px 14px",
                    borderRadius: "10px",
                    backgroundColor: isMe ? "var(--mosaic-color-status-warning-subtle)" : "var(--mosaic-color-surface-subtle)",
                    border: isMe ? "1px solid var(--mosaic-color-status-warning)" : "1px solid var(--mosaic-color-border-subtle)",
                    fontSize: "0.8125rem",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                    <span style={{ width: "24px", fontFamily: "monospace", fontWeight: 700, color: "var(--mosaic-color-text-muted)" }}>
                      {idx === 0 ? "🥇" : idx === 1 ? "🥈" : idx === 2 ? "🥉" : `#${idx + 1}`}
                    </span>
                    <span style={{ fontWeight: isMe ? 700 : 500, color: "var(--mosaic-color-text-primary)" }}>
                      {entry.user_name} {isMe && "(You)"}
                    </span>
                    {entry.streak > 1 && (
                      <span style={{ display: "inline-flex", alignItems: "center", fontSize: "0.6875rem", backgroundColor: "var(--mosaic-color-status-danger-subtle)", color: "var(--mosaic-color-status-danger)", padding: "1px 6px", borderRadius: "999px", fontWeight: 700 }}>
                        <Flame size={12} color="var(--mosaic-color-status-danger)" style={{ marginRight: "2px" }} /> {entry.streak}x
                      </span>
                    )}
                  </div>
                  <span style={{ fontFamily: "monospace", fontWeight: 800, color: "var(--mosaic-color-status-warning)" }}>
                    {entry.score} pts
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
