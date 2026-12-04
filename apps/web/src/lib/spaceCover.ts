/**
 * Builds cohesive tonal gradients and template summaries for Space cards & banners
 * so each Space's cover color looks crisp instead of blending into muddy purple.
 */

const HARMONIOUS_COVER_GRADIENTS: Record<string, string> = {
  "#246A5A": "linear-gradient(135deg, #0D9488 0%, #115E59 55%, #134E4A 100%)",
  "#4F46E5": "linear-gradient(135deg, #6366F1 0%, #4F46E5 55%, #3730A3 100%)",
  "#6366F1": "linear-gradient(135deg, #6366F1 0%, #4F46E5 55%, #3730A3 100%)",
  "#9E2A2B": "linear-gradient(135deg, #E11D48 0%, #9F1239 55%, #881337 100%)",
  "#0284C7": "linear-gradient(135deg, #0EA5E9 0%, #0284C7 55%, #0369A1 100%)",
  "#059669": "linear-gradient(135deg, #10B981 0%, #059669 55%, #047857 100%)",
  "#D97706": "linear-gradient(135deg, #F59E0B 0%, #D97706 55%, #B45309 100%)",
  "#1E40AF": "linear-gradient(135deg, #3B82F6 0%, #1D4ED8 55%, #1E3A8A 100%)",
  "#7C3AED": "linear-gradient(135deg, #8B5CF6 0%, #7C3AED 55%, #5B21B6 100%)",
  "#BE185D": "linear-gradient(135deg, #EC4899 0%, #BE185D 55%, #9D174D 100%)",
  "#B45309": "linear-gradient(135deg, #F59E0B 0%, #D97706 55%, #92400E 100%)",
  "#0F766E": "linear-gradient(135deg, #14B8A6 0%, #0F766E 55%, #115E59 100%)",
  "#374151": "linear-gradient(135deg, #4B5563 0%, #374151 55%, #1F2937 100%)",
};

export function getSpaceCoverGradient(coverColor?: string | null): string {
  const normalized = (coverColor || "").trim().toUpperCase();
  if (normalized && HARMONIOUS_COVER_GRADIENTS[normalized]) {
    return HARMONIOUS_COVER_GRADIENTS[normalized];
  }
  if (coverColor && coverColor.trim()) {
    return `linear-gradient(135deg, ${coverColor} 0%, color-mix(in srgb, ${coverColor} 70%, #0F172A) 100%)`;
  }
  return HARMONIOUS_COVER_GRADIENTS["#4F46E5"];
}

const TEMPLATE_SUBTITLES: Record<string, string> = {
  trip: "Itineraries, packing lists, shared photos & split expenses.",
  hackathon: "Team sprint board, live chat, file drops & demo expo.",
  wedding: "Ceremony albums, guestbook wishes & live photo wall.",
  conference: "Stage schedule, audience Q&A, passes & community.",
  team: "Topic channels, sprint checklists & focus huddles.",
  gathering: "Group chat, polls, party games & shared moments.",
  custom: "Shared timeline, group chat, gallery & decisions.",
};

export function getSpaceTemplateSubtitle(template?: string | null): string {
  const key = (template || "custom").toLowerCase();
  return TEMPLATE_SUBTITLES[key] || TEMPLATE_SUBTITLES.custom;
}

const TEMPLATE_LABELS: Record<string, string> = {
  trip: "Trip",
  hackathon: "Hackathon",
  wedding: "Wedding",
  conference: "Conference",
  team: "Team",
  gathering: "Gathering",
  custom: "Space",
};

export function getSpaceTemplateLabel(template?: string | null): string {
  const key = (template || "custom").toLowerCase();
  return TEMPLATE_LABELS[key] || template || "Space";
}
