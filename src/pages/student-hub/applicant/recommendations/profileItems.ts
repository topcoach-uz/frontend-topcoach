import type { ActivitiesProfile } from "src/app/services/student-hub/types";

export type ImportKind = "activities" | "awards";

const SOURCES: Record<ImportKind, (keyof ActivitiesProfile)[]> = {
  activities: [
    "extracurricularActivities", "leadershipRoles", "volunteerWork", "workExperience",
    "researchExperience", "sports", "arts",
  ],
  awards: ["awards", "competitions", "certifications", "publications"],
};

const text = (value: unknown) =>
  typeof value === "string" ? value.trim() : typeof value === "number" ? String(value) : "";

function describe(entry: unknown): string {
  if (!entry || typeof entry !== "object") return text(entry);
  const item = entry as Record<string, unknown>;
  const first = (...keys: string[]) => keys.map((key) => text(item[key])).find(Boolean) ?? "";
  const name = first("name", "title", "role", "activity", "position");
  if (!name) return "";
  const details = [
    first("position", "role", "level", "result"),
    first("organization", "issuer", "company"),
    first("duration", "year", "date"),
  ].filter((value, index, all) => value && value !== name && all.indexOf(value) === index);
  const description = first("description");
  return [name, ...details].join(", ") + (description ? `: ${description}` : "");
}

/** Readable, de-duplicated lines the student can choose from. */
export function profileItems(profile: ActivitiesProfile | undefined, kind: ImportKind): string[] {
  const lines = SOURCES[kind].flatMap((source) => {
    const entries = profile?.[source];
    return Array.isArray(entries) ? entries.map(describe) : [];
  });
  return [...new Set(lines.filter(Boolean))];
}

export function appendItems(current: string, items: string[]) {
  const added = items.filter((item) => !current.includes(item)).map((item) => `• ${item}`);
  return [current.trimEnd(), ...added].filter(Boolean).join("\n");
}
