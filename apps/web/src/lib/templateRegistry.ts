/**
 * Mosaic Template & Modular Component Registry
 * Defines core baseline capabilities, modular add-on components, and template presets.
 */

export type ModuleCategory = "core" | "stage" | "logistics" | "celebration" | "social";

export interface SpaceModuleDefinition {
  id: string;
  name: string;
  category: ModuleCategory;
  description: string;
  iconName: string;
  badge?: string;
  isCore?: boolean;
}

export interface SpaceTemplateDefinition {
  id: string;
  label: string;
  tag: string;
  color: string;
  defaultTheme: string;
  description: string;
  heroHeadline: string;
  iconName: string;
  defaultCapabilities: string[];
  starterPack?: {
    description: string;
    checklist?: { title: string; items: string[] };
    poll?: { question: string; options: string[] };
    announcement?: { title: string; body: string };
  };
}

/**
 * The 5 Non-Negotiable Core Components
 * Every Mosaic Space retains these components as the bedrock of collaboration.
 */
export const CORE_CAPABILITIES = [
  "timeline",
  "chat",
  "gallery",
  "organize",
  "people",
] as const;

export const MODULE_REGISTRY: Record<string, SpaceModuleDefinition> = {
  // --- CORE MODULES (Locked) ---
  timeline: {
    id: "timeline",
    name: "Activity Timeline",
    category: "core",
    description: "Chronological pulse of the space with announcements, key events, and updates.",
    iconName: "Activity",
    isCore: true,
  },
  chat: {
    id: "chat",
    name: "Channels & Voice",
    category: "core",
    description: "Real-time topic channels, drop-in WebRTC voice rooms, and rich media sharing.",
    iconName: "MessageSquare",
    isCore: true,
  },
  gallery: {
    id: "gallery",
    name: "Shared Media Gallery",
    category: "core",
    description: "High-resolution photos, videos, and original file downloads for all participants.",
    iconName: "ImageIcon",
    isCore: true,
  },
  organize: {
    id: "organize",
    name: "Polls & Checklists",
    category: "core",
    description: "Collaborative to-do checklists and interactive multi-choice group polls.",
    iconName: "Vote",
    isCore: true,
  },
  people: {
    id: "people",
    name: "Members & Access",
    category: "core",
    description: "Participant directory, host/curator roles, QR codes, and secure invite links.",
    iconName: "Users",
    isCore: true,
  },

  // --- STAGE & EVENT OS ADD-ONS ---
  event: {
    id: "event",
    name: "Event OS & Agendas",
    category: "stage",
    description: "Schedules, timelines, digital passes, stage venues, and live countdowns.",
    iconName: "CalendarDays",
    badge: "Stage",
  },
  qa: {
    id: "qa",
    name: "Audience Live Q&A",
    category: "stage",
    description: "Crowdsourced questions with live attendee upvoting for speakers and hosts.",
    iconName: "HelpCircle",
    badge: "Interactive",
  },
  expo: {
    id: "expo",
    name: "Project Expo & Showcase",
    category: "stage",
    description: "Demo tables, project presentations, and interactive project directory.",
    iconName: "Award",
    badge: "Showcase",
  },
  sponsors: {
    id: "sponsors",
    name: "Sponsor Directory",
    category: "stage",
    description: "Partner logos, promotional banners, tiered sponsors, and booth links.",
    iconName: "Sparkles",
    badge: "Partners",
  },
  teams: {
    id: "teams",
    name: "Team Formation & Workspaces",
    category: "stage",
    description: "Skills-based matchmaking, team registration, and private child team spaces.",
    iconName: "Users",
    badge: "Collab",
  },

  // --- MONEY & LOGISTICS ADD-ONS ---
  bills: {
    id: "bills",
    name: "Group Tab & Bill Splitter",
    category: "logistics",
    description: "Multi-currency expense tracking, pairwise debt minimization, and settlements.",
    iconName: "Receipt",
    badge: "Finance",
  },
  foodrun: {
    id: "foodrun",
    name: "Food Runs & Orders",
    category: "logistics",
    description: "Organize group coffee, meal, and snack pool runs with live claim states.",
    iconName: "Coffee",
    badge: "Logistics",
  },
  focus: {
    id: "focus",
    name: "Focus Huddle & Timer",
    category: "logistics",
    description: "Synchronized Pomodoro focus sessions and audio-accompanied sprint timers.",
    iconName: "Timer",
    badge: "Productivity",
  },

  // --- WEDDING & CELEBRATIONS ADD-ONS ---
  wedding_suite: {
    id: "wedding_suite",
    name: "Indian Wedding Suite",
    category: "celebration",
    description: "Multi-function galleries (Haldi, Sangeet, etc.), table QR codes, live photo wall, and memory vault.",
    iconName: "Heart",
    badge: "Celebration",
  },
  guestbook: {
    id: "guestbook",
    name: "Wedding Guestbook",
    category: "celebration",
    description: "Blessings, photo/video toasts, live emoji reactions, and organizer pinning.",
    iconName: "Heart",
    badge: "Blessings",
  },

  // --- SOCIAL & ENTERTAINMENT ADD-ONS ---
  secretsanta: {
    id: "secretsanta",
    name: "Secret Santa Draw",
    category: "social",
    description: "Automated anonymous gift pairing and festive wishlists for holiday groups.",
    iconName: "Gift",
    badge: "Festive",
  },
  games: {
    id: "games",
    name: "Party Games",
    category: "social",
    description: "Casual multiplayer icebreakers, drawing games, and group fun.",
    iconName: "Gamepad2",
    badge: "Fun",
  },
  trivia: {
    id: "trivia",
    name: "Live Trivia Battles",
    category: "social",
    description: "Multi-round real-time trivia competitions with automated scoring.",
    iconName: "Trophy",
    badge: "Competitions",
  },
  orchestra: {
    id: "orchestra",
    name: "PartyMesh Audio Sync",
    category: "social",
    description: "Low-latency synchronized audio and haptic playback across all phones in the room.",
    iconName: "Radio",
    badge: "P2P",
  },
};

export const TEMPLATE_REGISTRY: Record<string, SpaceTemplateDefinition> = {
  wedding: {
    id: "wedding",
    label: "Wedding & Celebrations",
    tag: "Royal Celebration",
    color: "#9E2A2B",
    defaultTheme: "paper",
    heroHeadline: "A Crowdsourced Digital Home for Wedding Memories & Blessings",
    iconName: "Heart",
    description: "Tailored for weddings with Haldi, Mehendi, Sangeet & Reception albums, table QR photo drop, guestbook, live photo wall, and vault.",
    defaultCapabilities: [
      ...CORE_CAPABILITIES,
      "wedding_suite",
      "guestbook",
      "event",
      "foodrun",
    ],
    starterPack: {
      description: "Preconfigures Indian wedding ceremonies (Haldi, Mehendi, Sangeet, Phere, Reception), photo drop, and guestbook.",
      checklist: {
        title: "Wedding Setup & Logistics",
        items: [
          "Haldi turmeric & floral setup confirmed",
          "Mehendi bridal artists & seating arranged",
          "Sangeet dance floor playlist & soundcheck",
          "Table QR scan cards placed for guest photo drop",
        ],
      },
      poll: {
        question: "Sangeet Dance Floor Anthem?",
        options: ["High-Energy Punjabi Dhol & Bhangra", "Bollywood Dance Remixes", "Classic 90s Romantic Melodies"],
      },
      announcement: {
        title: "Welcome to our Wedding Celebration!",
        body: "Scan table QR codes or use the Photo Drop to share your favorite moments and blessings across all functions!",
      },
    },
  },

  hackathon: {
    id: "hackathon",
    label: "Hackathon & Dev Fest",
    tag: "Tech & Build",
    color: "#4F46E5",
    defaultTheme: "obsidian",
    heroHeadline: "Form Teams, Sprint on Ideas, and Showcase Hackathon Projects",
    iconName: "Code",
    description: "Builder sprints and hackathons with team formation, child workspaces, countdown to code freeze, voice rooms, and project expo.",
    defaultCapabilities: [
      ...CORE_CAPABILITIES,
      "teams",
      "event",
      "focus",
      "expo",
      "qa",
    ],
    starterPack: {
      description: "Preconfigures sprint milestones checklist, demo focus poll, and kick-off announcement.",
      checklist: {
        title: "Hackathon Sprint Milestones",
        items: [
          "Architecture & API contracts finalized",
          "Frontend shell & state models wired",
          "Pitch deck & demo slides complete",
          "Final code freeze and rehearsal",
        ],
      },
      poll: {
        question: "Core Demo Focus Area?",
        options: ["Direct WebRTC P2P Transfer", "Offline Sync & PWA Resiliency", "EventOS Timeline & Intelligence"],
      },
      announcement: {
        title: "HackSprint is Underway!",
        body: "Code freeze is 2 hours before the final pitch. Let's build something great!",
      },
    },
  },

  conference: {
    id: "conference",
    label: "Conference & Summit",
    tag: "Executive & Stage",
    color: "#0284C7",
    defaultTheme: "obsidian",
    heroHeadline: "Multi-Track Keynotes, Live Audience Q&A, and Networking",
    iconName: "Mic",
    description: "Professional gatherings with multi-track agendas, speaker Q&A, digital passes, sponsor hall, and networking.",
    defaultCapabilities: [
      ...CORE_CAPABILITIES,
      "event",
      "qa",
      "sponsors",
      "expo",
    ],
    starterPack: {
      description: "Preconfigures conference speaker checklist, session feedback poll, and welcome note.",
      checklist: {
        title: "Conference Day 1 Essentials",
        items: [
          "Collect attendee badge at check-in",
          "Review main stage keynote schedule",
          "Submit questions to Live Q&A channel",
        ],
      },
      poll: {
        question: "Which Afternoon Track are you joining?",
        options: ["AI & Distributed Systems", "Web Performance & PWA", "Product Design & UX"],
      },
      announcement: {
        title: "Welcome to the Summit!",
        body: "Check the Event OS tab for today's track agendas and participate in live stage Q&A.",
      },
    },
  },

  trip: {
    id: "trip",
    label: "Trip & Travel Adventure",
    tag: "Travel & Outdoors",
    color: "#246A5A",
    defaultTheme: "paper",
    heroHeadline: "Itineraries, Shared Packing, and Effortless Expense Splitting",
    iconName: "Compass",
    description: "Group vacations and road trips with shared packing lists, multi-currency bill splitting (who owes who), and food runs.",
    defaultCapabilities: [
      ...CORE_CAPABILITIES,
      "bills",
      "foodrun",
    ],
    starterPack: {
      description: "Preconfigures packing checklist, group dinner poll, and welcome announcement.",
      checklist: {
        title: "Trip Packing & Essentials",
        items: [
          "ID & Travel Documents",
          "First aid & Medications",
          "Offline maps & routes saved",
          "Portable power bank & cables",
        ],
      },
      poll: {
        question: "First Group Dinner Preference?",
        options: ["Local Specialties & Tavern", "Casual Street Food / Market", "Quiet Sit-Down Bistro"],
      },
      announcement: {
        title: "Welcome to our Trip!",
        body: "Check the packing list, vote on dinner, and upload your trip photos!",
      },
    },
  },

  team: {
    id: "team",
    label: "Team & Sprint Workspace",
    tag: "Team Sprint",
    color: "#059669",
    defaultTheme: "obsidian",
    heroHeadline: "Focused Task Checklists, Sprint Timers, and Voice Lounges",
    iconName: "Users",
    description: "Dedicated team project space with sprint checklists, drop-in voice rooms, and focus huddle timer.",
    defaultCapabilities: [
      ...CORE_CAPABILITIES,
      "focus",
    ],
    starterPack: {
      description: "Preconfigures weekly sprint checklist, meeting standup poll, and team kick-off note.",
      checklist: {
        title: "Sprint Tasks & Deliverables",
        items: [
          "Sprint backlog items groomed",
          "PR reviews completed",
          "End-of-week release build validated",
        ],
      },
      poll: {
        question: "Daily Standup Format?",
        options: ["Asynchronous in #team-chat", "15-minute Voice Lounge Huddle", "End-of-day bullet summary"],
      },
      announcement: {
        title: "Sprint Kick-Off",
        body: "Let's focus on our core deliverables. Use the Focus Huddle tab for joint deep work.",
      },
    },
  },

  gathering: {
    id: "gathering",
    label: "Social Gathering & Party",
    tag: "Party & Hangout",
    color: "#D97706",
    defaultTheme: "paper",
    heroHeadline: "Party Prep, Music Vibe Polls, Group Games, and Shared Memories",
    iconName: "Sparkles",
    description: "House parties, dinners, and game nights with music polls, party trivia, Secret Santa, and food runs.",
    defaultCapabilities: [
      ...CORE_CAPABILITIES,
      "games",
      "trivia",
      "secretsanta",
      "foodrun",
      "bills",
    ],
    starterPack: {
      description: "Preconfigures party preparation checklist, soundtrack poll, and welcome banner.",
      checklist: {
        title: "Party Prep & Setup",
        items: [
          "Cake & party snacks ready",
          "Party playlist queued",
          "Beverage coolers stocked",
          "Photo spot & decorations ready",
        ],
      },
      poll: {
        question: "Evening Soundtrack Vibe?",
        options: ["Late-night Synthwave & Indie", "Upbeat Dance & Pop Hits", "Acoustic & Low-Fi Chill"],
      },
      announcement: {
        title: "Welcome to the Celebration!",
        body: "Capture every moment! Drop photos directly into our shared gallery.",
      },
    },
  },

  custom: {
    id: "custom",
    label: "Blank Canvas / Custom",
    tag: "Modular",
    color: "#6366F1",
    defaultTheme: "paper",
    heroHeadline: "A Clean Slate — Tailor Every Component As You Need",
    iconName: "Plus",
    description: "Starts with the 5 core baseline components only. Pick and install whatever tools you need from the component catalog.",
    defaultCapabilities: [...CORE_CAPABILITIES],
  },
};

/**
 * Returns whether a capability is a non-negotiable core capability.
 */
export function isCoreCapability(capabilityId: string): boolean {
  return (CORE_CAPABILITIES as readonly string[]).includes(capabilityId);
}

/**
 * Resolves the default capabilities array for a given template.
 */
export function getDefaultCapabilitiesForTemplate(templateId: string): string[] {
  const tmpl = TEMPLATE_REGISTRY[templateId];
  if (tmpl) return [...tmpl.defaultCapabilities];
  return [...CORE_CAPABILITIES];
}

/**
 * Helper to get module metadata by id.
 */
export function getModuleDefinition(moduleId: string): SpaceModuleDefinition | undefined {
  return MODULE_REGISTRY[moduleId];
}
