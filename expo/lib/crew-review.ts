export type CrewChoice = { accept: boolean; reason: string };
export type CrewDecision = { entryId: string; accept: boolean; reason?: string };

/**
 * The decisions to send for a crew's entries, or what still stops them: every entry needs a choice, and
 * every rejection a reason the crew can read.
 */
export function crewDecisions(
  entryIds: readonly string[],
  choices: Readonly<Record<string, CrewChoice | undefined>>,
): { problem: string | null; decisions: CrewDecision[] } {
  const undecided = entryIds.filter((id) => !choices[id]).length;
  if (undecided > 0) {
    return { problem: `Accept or reject ${undecided === 1 ? "the last entry" : `${undecided} more entries`} first.`, decisions: [] };
  }
  const decisions = entryIds.flatMap((entryId): CrewDecision[] => {
    const choice = choices[entryId];
    if (!choice) return [];
    return choice.accept ? [{ entryId, accept: true }] : [{ entryId, accept: false, reason: choice.reason.trim() }];
  });
  if (decisions.some((decision) => !decision.accept && !decision.reason)) {
    return { problem: "Write why each rejected entry is rejected. The crew will see it.", decisions: [] };
  }
  return { problem: null, decisions };
}

/** "Jun 18" for a saved work date such as "2026-06-18"; the text as saved when it isn't a date. */
export function workDate(saved: string | null): string | null {
  if (!saved) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(saved);
  if (!match) return saved;
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const month = months[Number(match[2]) - 1];
  return month ? `${month} ${Number(match[3])}` : saved;
}
