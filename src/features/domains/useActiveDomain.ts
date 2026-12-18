import { useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import { DOMAIN_NAMES, type DomainName } from "@/lib/schemas";

export const DEFAULT_DOMAIN: DomainName = "government";
const QUERY_KEY = "domain";

function isDomain(value: string | null): value is DomainName {
  return value !== null && (DOMAIN_NAMES as readonly string[]).includes(value);
}

/** The active lens lives in the URL (`?domain=`) so a refresh or a shared link keeps it. */
export function useActiveDomain(): [DomainName, (domain: DomainName) => void] {
  const [params, setParams] = useSearchParams();
  const raw = params.get(QUERY_KEY);
  const domain = isDomain(raw) ? raw : DEFAULT_DOMAIN;
  const setDomain = useCallback(
    (next: DomainName) =>
      setParams(
        (current) => {
          const updated = new URLSearchParams(current);
          updated.set(QUERY_KEY, next);
          return updated;
        },
        { replace: true },
      ),
    [setParams],
  );
  return [domain, setDomain];
}
