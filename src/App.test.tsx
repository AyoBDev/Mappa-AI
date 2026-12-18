import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import type { DataSource } from "@/lib/dataSource";
import { DataSourceProvider } from "@/lib/DataSourceProvider";
import { makeFakeDataSource } from "@/test/render";
import { AppRoutes } from "./App";

vi.mock("maplibre-gl", async () => (await import("@/test/fakeMaplibre")).fakeMaplibreModule());
vi.mock("pmtiles", () => ({ Protocol: class { tile = vi.fn(); } }));

function renderAt(route: string) {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <DataSourceProvider source={makeFakeDataSource() as unknown as DataSource}>
        <AppRoutes />
      </DataSourceProvider>
    </MemoryRouter>,
  );
}

describe("AppRoutes", () => {
  it("/ is the landing page with the band and a button to /command", () => {
    renderAt("/");
    expect(screen.getByText("Connect a device. Observe the world.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Open command centre/ })).toHaveAttribute("href", "/command");
  });

  it("/command is the command centre", async () => {
    renderAt("/command");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Mappa · Infrastructure Intelligence");
    await screen.findAllByRole("button", { name: /possible pothole/ });
  });

  it("/observations/:id is the detail page", async () => {
    renderAt("/observations/D-001");
    expect(await screen.findByRole("link", { name: /Back to command centre/ })).toBeInTheDocument();
  });

  it("/demo is the demo page", () => {
    renderAt("/demo");
    expect(screen.getByRole("heading", { name: "Demo checklist" })).toBeInTheDocument();
  });

  it("/design keeps the design-system showcase", () => {
    renderAt("/design");
    expect(screen.getByText("Colour")).toBeInTheDocument();
  });

  it("/pair asks for the six-digit code", () => {
    renderAt("/pair");
    expect(screen.getByRole("heading", { name: "Enter the 6-digit code" })).toBeInTheDocument();
  });

  it("/capture/:token is the phone page, and without a camera API it says the page is not secure", () => {
    // jsdom has no navigator.mediaDevices, which is what an insecure page looks like to the app.
    renderAt("/capture/abc123");
    expect(screen.getByText(/this page is not secure, so the camera cannot open/i)).toBeInTheDocument();
  });

  it("an unknown route says so and links home", () => {
    renderAt("/nowhere");
    expect(screen.getByText("Page not found")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Go to the start page" })).toHaveAttribute("href", "/");
  });
});
