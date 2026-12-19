import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it } from "vitest";
import type { DataSource } from "@/lib/dataSource";
import { DataSourceProvider } from "@/lib/DataSourceProvider";
import { makeDetail, makeDomainView } from "@/test/fixtures";
import { makeFakeDataSource } from "@/test/render";
import ObservationDetail from "./ObservationDetail";

const INFERENCE = {
  modelProvider: "huggingface",
  modelName: "grounding-dino-tiny",
  modelVersion: "1.0",
  computeDevice: "mps",
  promptSetId: "government",
  promptSetVersion: "1.1.0",
  inferenceMs: 1180,
};
const DETECTION = { label: "possible pothole", classKey: "road_surface_damage_candidate", score: 0.42, bbox: { x: 0.1, y: 0.1, width: 0.2, height: 0.2 } };

function renderPage(route = "/observations/O-9") {
  const source = makeFakeDataSource({
    getObservation: async () => makeDetail({ id: "O-9", isSynthetic: false, inference: INFERENCE, detection: DETECTION }),
    getDomainView: async (_id, domain) => makeDomainView({ domain, relevance: `${domain} relevance` }),
  });
  render(
    <MemoryRouter initialEntries={[route]}>
      <DataSourceProvider source={source as unknown as DataSource}>
        <Routes>
          <Route path="/observations/:id" element={<ObservationDetail />} />
        </Routes>
      </DataSourceProvider>
    </MemoryRouter>,
  );
  return source;
}

describe("ObservationDetail page", () => {
  it("shows the drawer content plus prompt set, model provider and version", async () => {
    renderPage();
    expect(await screen.findByText("O-9")).toBeInTheDocument();
    expect(screen.getByText("government v1.1.0")).toBeInTheDocument();
    expect(screen.getByText("huggingface")).toBeInTheDocument();
    expect(screen.getByText("1.0")).toBeInTheDocument();
    expect(screen.getByText(/grounding-dino-tiny · mps · 1180 ms/)).toBeInTheDocument();
    expect(screen.getByTestId("detection-box")).toBeInTheDocument();
  });

  it("shows the four lenses as tabs and switches between them", async () => {
    renderPage();
    expect(await screen.findByText("government relevance")).toBeInTheDocument();
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["Government", "Insurance", "Telecom", "Emergency"]);
    fireEvent.click(screen.getByRole("tab", { name: "Emergency" }));
    expect(await screen.findByText("emergency relevance")).toBeInTheDocument();
    expect(screen.getByText("O-9")).toBeInTheDocument();
  });

  it("starts on the domain in the URL", async () => {
    renderPage("/observations/O-9?domain=insurance");
    expect(await screen.findByText("insurance relevance")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Insurance" })).toHaveAttribute("aria-selected", "true");
  });

  it("links back to the command centre", async () => {
    renderPage();
    expect(await screen.findByRole("link", { name: /Back to command centre/ })).toHaveAttribute("href", "/command?domain=government");
  });
});
