import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import type { DataSource } from "@/lib/dataSource";
import { DataSourceProvider } from "@/lib/DataSourceProvider";
import { makeObservation } from "@/test/fixtures";
import { makeFakeDataSource } from "@/test/render";
import { useObservations } from "./useObservations";

function wrapperFor(source: ReturnType<typeof makeFakeDataSource>) {
  return ({ children }: { children: ReactNode }) => (
    <DataSourceProvider source={source as unknown as DataSource}>{children}</DataSourceProvider>
  );
}

describe("useObservations", () => {
  it("loads the list, including synthetic records, newest first", async () => {
    const older = makeObservation({ id: "A", observedAt: "2026-12-18T09:00:00Z" });
    const newer = makeObservation({ id: "B", observedAt: "2026-12-18T11:00:00Z" });
    const source = makeFakeDataSource({ listObservations: async () => [older, newer] });
    const { result } = renderHook(() => useObservations(), { wrapper: wrapperFor(source) });
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.observations.map((item) => item.id)).toEqual(["B", "A"]);
    expect(source.listObservations).toHaveBeenCalledWith({ includeSynthetic: true });
  });

  it("reports hasSynthetic when any record is synthetic", async () => {
    const source = makeFakeDataSource({ listObservations: async () => [makeObservation({ isSynthetic: true })] });
    const { result } = renderHook(() => useObservations(), { wrapper: wrapperFor(source) });
    await waitFor(() => expect(result.current.hasSynthetic).toBe(true));
  });

  it("exposes the error and an empty list when loading fails", async () => {
    const source = makeFakeDataSource({
      listObservations: async () => {
        throw new Error("Server down");
      },
    });
    const { result } = renderHook(() => useObservations(), { wrapper: wrapperFor(source) });
    await waitFor(() => expect(result.current.error?.message).toBe("Server down"));
    expect(result.current.observations).toEqual([]);
  });

  it("refresh loads the list again", async () => {
    const source = makeFakeDataSource();
    const { result } = renderHook(() => useObservations(), { wrapper: wrapperFor(source) });
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => result.current.refresh());
    await waitFor(() => expect(source.listObservations).toHaveBeenCalledTimes(2));
  });
});
