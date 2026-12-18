import { describe, expect, it, vi } from "vitest";
import { buildServerOptions } from "./vite.server";

const CERT_DIR = "certs";

function filesystem(existing: Record<string, string>) {
  return {
    exists: (path: string) => path in existing,
    read: (path: string) => existing[path],
  };
}

describe("buildServerOptions", () => {
  it("listens on every interface on a fixed port so the phone can reach it", () => {
    const { server } = buildServerOptions(CERT_DIR, filesystem({}), vi.fn());
    expect(server.host).toBe("0.0.0.0");
    expect(server.port).toBe(5173);
    expect(server.strictPort).toBe(true);
  });

  it("proxies /api, websockets included, to the local FastAPI server with the client address", () => {
    const { server } = buildServerOptions(CERT_DIR, filesystem({}), vi.fn());
    expect(server.proxy).toEqual({ "/api": { target: "http://127.0.0.1:8000", ws: true, xfwd: true } });
  });

  it("serves HTTPS from the mkcert files when both exist", () => {
    const files = { "certs/cert.pem": "CERT", "certs/key.pem": "KEY" };
    const { server, needsBasicSsl } = buildServerOptions(CERT_DIR, filesystem(files), vi.fn());
    expect(server.https).toEqual({ cert: "CERT", key: "KEY" });
    expect(needsBasicSsl).toBe(false);
  });

  it("falls back to a self-signed certificate and warns when the mkcert files are missing", () => {
    const warn = vi.fn();
    const { server, needsBasicSsl } = buildServerOptions(CERT_DIR, filesystem({ "certs/cert.pem": "CERT" }), warn);
    expect(server.https).toBeUndefined();
    expect(needsBasicSsl).toBe(true);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("scripts/make_cert.sh"));
  });

  it("keeps hot reload on by default, for normal development", () => {
    const { server } = buildServerOptions(CERT_DIR, filesystem({}), vi.fn());
    expect(server.hmr).toBeUndefined();
  });

  it("can turn hot reload off, so a restarted dev server does not reload the open page", () => {
    const { server } = buildServerOptions(CERT_DIR, filesystem({}), vi.fn(), { hotReload: false });
    expect(server.hmr).toBe(false);
  });
});
