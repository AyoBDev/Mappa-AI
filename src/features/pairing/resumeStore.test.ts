import { describe, expect, it } from "vitest";
import { createResumeStore } from "./resumeStore";

const SESSION = { sessionId: "session-1", phoneSecret: "phone-secret" };

function memoryStorage() {
  const entries = new Map<string, string>();
  return {
    entries,
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => void entries.set(key, value),
    removeItem: (key: string) => void entries.delete(key),
  };
}

describe("createResumeStore", () => {
  it("returns what was saved for the same link token", () => {
    const store = createResumeStore(memoryStorage());

    store.save("link-token", SESSION);

    expect(store.load("link-token")).toEqual(SESSION);
  });

  it("returns nothing for a token that was never saved", () => {
    const store = createResumeStore(memoryStorage());
    store.save("link-token", SESSION);

    expect(store.load("another-token")).toBeNull();
  });

  it("forgets an entry once cleared", () => {
    const store = createResumeStore(memoryStorage());
    store.save("link-token", SESSION);

    store.clear("link-token");

    expect(store.load("link-token")).toBeNull();
  });

  it("ignores an entry that is not valid", () => {
    const storage = memoryStorage();
    const store = createResumeStore(storage);
    store.save("link-token", SESSION);
    const [key] = [...storage.entries.keys()];
    storage.entries.set(key, "{not json");

    expect(store.load("link-token")).toBeNull();
  });

  it("ignores an entry with a missing secret", () => {
    const storage = memoryStorage();
    const store = createResumeStore(storage);
    store.save("link-token", SESSION);
    const [key] = [...storage.entries.keys()];
    storage.entries.set(key, JSON.stringify({ sessionId: "session-1" }));

    expect(store.load("link-token")).toBeNull();
  });

  it("keeps working when the browser refuses to store anything", () => {
    const refusing = {
      getItem: () => {
        throw new Error("storage blocked");
      },
      setItem: () => {
        throw new Error("storage blocked");
      },
      removeItem: () => {
        throw new Error("storage blocked");
      },
    };
    const store = createResumeStore(refusing);

    expect(() => store.save("link-token", SESSION)).not.toThrow();
    expect(store.load("link-token")).toBeNull();
    expect(() => store.clear("link-token")).not.toThrow();
  });
});
