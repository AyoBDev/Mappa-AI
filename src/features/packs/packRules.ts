import type { PromptSpec, VisionRules } from "@/lib/schemas";

const THRESHOLD_DECIMALS = 2;

/** `IDEA-Research/grounding-dino-tiny` is shown as `grounding-dino-tiny`, like the header chip. */
export function modelDisplayName(modelId: string): string {
  return modelId.split("/").pop() || modelId;
}

/** The one line under the class tables: the global thresholds and the model, exactly as the server runs them. */
export function describeThresholds(rules: Pick<VisionRules, "boxThreshold" | "textThreshold" | "modelId">): string {
  const box = rules.boxThreshold.toFixed(THRESHOLD_DECIMALS);
  const text = rules.textThreshold.toFixed(THRESHOLD_DECIMALS);
  return `Thresholds for every class: box ≥ ${box} · text ≥ ${text} · model ${modelDisplayName(rules.modelId)}`;
}

export function matchWordsText(prompt: Pick<PromptSpec, "matchTerms">): string {
  return prompt.matchTerms.join(", ");
}
