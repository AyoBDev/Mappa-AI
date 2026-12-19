import { fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { makeDomainView } from "@/test/fixtures";
import { makeFakeDataSource, renderWithSource } from "@/test/render";
import type { DomainName } from "@/lib/schemas";
import { DomainLensPanel } from "./DomainLensPanel";
import { DomainTabs } from "./DomainTabs";
import { useActiveDomain } from "./useActiveDomain";

const VIEWS: Record<string, ReturnType<typeof makeDomainView>> = {
  government: makeDomainView({ domain: "government", relevance: "Government relevance text.", workflowItem: "Inspection item", cannotConclude: ["Repair cost"] }),
  insurance: makeDomainView({ domain: "insurance", relevance: "Insurance relevance text.", workflowItem: "Property evidence item", cannotConclude: ["Premium", "Underwriting decision"] }),
};

function sourceWithViews() {
  return makeFakeDataSource({ getDomainView: async (_id, domain) => VIEWS[domain] });
}

function Harness({ initial }: { initial: DomainName }) {
  const [domain, setDomain] = useState<DomainName>(initial);
  return (
    <>
      <DomainTabs value={domain} onChange={setDomain} />
      <DomainLensPanel observationId="D-001" domain={domain} />
    </>
  );
}

describe("DomainLensPanel", () => {
  it("shows the lens text for the active domain", async () => {
    renderWithSource(<DomainLensPanel observationId="D-001" domain="government" />, sourceWithViews());
    expect(await screen.findByText("Government relevance text.")).toBeInTheDocument();
    expect(screen.getByText("Inspection item")).toBeInTheDocument();
  });

  it("switching domain changes the relevance and workflow text but not the observation ID", async () => {
    renderWithSource(<Harness initial="government" />, sourceWithViews());
    expect(await screen.findByText("Government relevance text.")).toBeInTheDocument();
    expect(screen.getByText("D-001")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "Insurance" }));
    expect(await screen.findByText("Insurance relevance text.")).toBeInTheDocument();
    expect(screen.getByText("Property evidence item")).toBeInTheDocument();
    expect(screen.queryByText("Government relevance text.")).toBeNull();
    expect(screen.getByText("D-001")).toBeInTheDocument();
  });

  it("does not show a Cannot conclude section (removed on purpose)", async () => {
    renderWithSource(<DomainLensPanel observationId="D-001" domain="insurance" />, sourceWithViews());
    expect(await screen.findByText("Insurance relevance text.")).toBeInTheDocument();
    expect(screen.queryByText("Cannot conclude")).toBeNull();
    expect(screen.queryByText("Premium")).toBeNull();
    expect(screen.queryByText("Underwriting decision")).toBeNull();
  });

  it("shows what it can conclude, actions and required inputs", async () => {
    renderWithSource(<DomainLensPanel observationId="D-001" domain="government" />, sourceWithViews());
    expect(await screen.findByText("A visual candidate was recorded")).toBeInTheDocument();
    expect(screen.getByText("Schedule inspection")).toBeInTheDocument();
    expect(screen.getByText("Site photo")).toBeInTheDocument();
  });

  it("says the lens is read-only and does not change the record", async () => {
    renderWithSource(<DomainLensPanel observationId="D-001" domain="government" />, sourceWithViews());
    expect(await screen.findByText(/read-only/i)).toBeInTheDocument();
  });

  it("shows an error message when the lens cannot be loaded", async () => {
    const source = makeFakeDataSource({
      getDomainView: async () => {
        throw new Error("Lens failed");
      },
    });
    renderWithSource(<DomainLensPanel observationId="D-001" domain="government" />, source);
    expect(await screen.findByRole("alert")).toHaveTextContent("Lens failed");
  });
});

describe("useActiveDomain", () => {
  function wrapperFor(route: string) {
    return ({ children }: { children: React.ReactNode }) => <MemoryRouter initialEntries={[route]}>{children}</MemoryRouter>;
  }

  it("defaults to government when the query is missing or invalid", () => {
    expect(renderHook(() => useActiveDomain(), { wrapper: wrapperFor("/command") }).result.current[0]).toBe("government");
    expect(renderHook(() => useActiveDomain(), { wrapper: wrapperFor("/command?domain=military") }).result.current[0]).toBe("government");
  });

  it("reads a valid domain from ?domain=", () => {
    expect(renderHook(() => useActiveDomain(), { wrapper: wrapperFor("/command?domain=telecom") }).result.current[0]).toBe("telecom");
  });

  it("writes the domain to the URL query", async () => {
    let search = "";
    function Probe() {
      const [domain, setDomain] = useActiveDomain();
      search = useLocation().search;
      return <button onClick={() => setDomain("emergency")}>{domain}</button>;
    }
    render(<MemoryRouter initialEntries={["/command"]}><Probe /></MemoryRouter>);
    fireEvent.click(screen.getByRole("button", { name: "government" }));
    await waitFor(() => expect(search).toBe("?domain=emergency"));
  });
});
