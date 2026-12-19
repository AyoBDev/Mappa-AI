import { useEffect, useState } from "react";
import { useDataSource } from "@/lib/DataSourceProvider";
import type { DomainName } from "@/lib/schemas";
import { DOMAIN_TABS } from "./DomainTabs";
import type { LensState } from "./LensCard";

type LensStates = Record<DomainName, LensState>;

function allLoading(): LensStates {
  return Object.fromEntries(DOMAIN_TABS.map((tab) => [tab.value, { status: "loading" }])) as LensStates;
}

/** Fetches the domain view of one observation for every domain, each on its own so one failure shows alone. */
export function useDomainViews(observationId: string | null): LensStates {
  const source = useDataSource();
  const [states, setStates] = useState<LensStates>(allLoading);

  useEffect(() => {
    if (!observationId) return;
    let current = true;
    setStates(allLoading());
    for (const { value: domain } of DOMAIN_TABS) {
      source.getDomainView(observationId, domain).then(
        (view) => current && setStates((previous) => ({ ...previous, [domain]: { status: "ready", view } })),
        (failure: unknown) =>
          current &&
          setStates((previous) => ({ ...previous, [domain]: { status: "error", message: failure instanceof Error ? failure.message : "The lens failed to load." } })),
      );
    }
    return () => {
      current = false;
    };
  }, [source, observationId]);

  return states;
}
