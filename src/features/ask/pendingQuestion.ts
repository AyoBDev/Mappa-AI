/**
 * Another screen (the Domain Packs page) can send a question to the Ask card on the lenses page.
 * It travels in the router's location state, so it never shows in the address bar and a reload
 * (after the Ask card clears it) does not ask it again.
 */
export interface PendingQuestionState {
  askQuestion: string;
}

export function pendingQuestionState(question: string): PendingQuestionState {
  return { askQuestion: question };
}

export function pendingQuestionFrom(locationState: unknown): string | undefined {
  if (typeof locationState !== "object" || locationState === null) return undefined;
  const question = (locationState as Partial<PendingQuestionState>).askQuestion;
  return typeof question === "string" && question.trim() ? question : undefined;
}
