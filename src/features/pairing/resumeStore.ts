/**
 * Remembers a paired phone session for the life of the browser tab, so a page reload (Chrome
 * reloads the page when the phone is unlocked) can rejoin without a new one-use link.
 *
 * The secret lives in sessionStorage only, under the link token. It is never put in a URL.
 */

export interface StoredSession {
  sessionId: string;
  phoneSecret: string;
}

export interface ResumeStore {
  load(token: string): StoredSession | null;
  save(token: string, session: StoredSession): void;
  clear(token: string): void;
}

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const KEY_PREFIX = "mappa.capture.session.";

function keyFor(token: string): string {
  return `${KEY_PREFIX}${token}`;
}

function parseStoredSession(raw: string | null): StoredSession | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null) return null;
    const { sessionId, phoneSecret } = value as Partial<StoredSession>;
    return typeof sessionId === "string" && typeof phoneSecret === "string" ? { sessionId, phoneSecret } : null;
  } catch {
    return null;
  }
}

/** Storage can be blocked (private mode, policy). Then the phone simply cannot resume. */
export function createResumeStore(storage: StorageLike): ResumeStore {
  return {
    load(token) {
      try {
        return parseStoredSession(storage.getItem(keyFor(token)));
      } catch {
        return null;
      }
    },
    save(token, session) {
      try {
        storage.setItem(keyFor(token), JSON.stringify(session));
      } catch {
        // Not being able to remember only costs the resume; pairing already worked.
      }
    },
    clear(token) {
      try {
        storage.removeItem(keyFor(token));
      } catch {
        // Nothing to clear if storage is blocked.
      }
    },
  };
}
