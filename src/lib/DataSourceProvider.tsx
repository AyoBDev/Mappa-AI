import { createContext, useContext, useMemo, type ReactNode } from "react";
import type { DataSource } from "./dataSource";
import { ApiDataSource } from "./dataSource.api";

const DataSourceContext = createContext<DataSource | null>(null);

interface DataSourceProviderProps {
  /** Defaults to the live API. Tests and the Block I showcase pass their own. */
  source?: DataSource;
  children: ReactNode;
}

export function DataSourceProvider({ source, children }: DataSourceProviderProps) {
  const value = useMemo(() => source ?? new ApiDataSource(), [source]);
  return <DataSourceContext.Provider value={value}>{children}</DataSourceContext.Provider>;
}

export function useDataSource(): DataSource {
  const source = useContext(DataSourceContext);
  if (!source) throw new Error("useDataSource must be used inside a DataSourceProvider");
  return source;
}
