// Small presentation helpers shared across components.

/** Turn an uploaded filename into a calmer reading title. */
export function prettyTitle(filename: string): string {
  const base = filename.replace(/\.pdf$/i, "");
  const spaced = base.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  return spaced || filename;
}

/** Format an ISO timestamp as a short human date, or "" if invalid. */
export function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

/** Extract a human-readable message from an unknown thrown value. */
export function messageOf(error: unknown): string {
  if (error instanceof Error) return error.message;
  return "Something went wrong. Please try again.";
}
