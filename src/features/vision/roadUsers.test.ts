import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { ROAD_USER_PHRASES } from "./roadUsers";

const SERVER_PROMPT_SET = resolve(__dirname, "../../../server/app/domain/packs/road_users.json");

describe("the road-user phrases", () => {
  it("match the server's road-user prompt set, in order, so the two cannot drift", () => {
    const serverPhrases = (JSON.parse(readFileSync(SERVER_PROMPT_SET, "utf-8")) as { prompts: { phrase: string }[] })
      .prompts.map((prompt) => prompt.phrase);

    expect(ROAD_USER_PHRASES).toEqual(serverPhrases);
  });
});
