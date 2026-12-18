import { useMemo } from "react";
import { useDataSource } from "@/lib/DataSourceProvider";
import type { Observation } from "@/lib/schemas";
import { useAsync } from "@/lib/useAsync";
import { newestFirst } from "./format";

export interface ObservationsState {
  observations: Observation[];
  loading: boolean;
  error: Error | null;
  /** True when any listed record is synthetic (the header then shows DEMO MODE). */
  hasSynthetic: boolean;
  refresh: () => void;
}

export function useObservations(): ObservationsState {
  const source = useDataSource();
  const { data, error, loading, reload } = useAsync(() => source.listObservations({ includeSynthetic: true }), [source]);
  const observations = useMemo(() => newestFirst(data ?? []), [data]);
  return {
    observations,
    loading,
    error,
    hasSynthetic: observations.some((observation) => observation.isSynthetic),
    refresh: reload,
  };
}
