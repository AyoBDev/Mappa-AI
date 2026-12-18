import type { ServerOptions } from "vite";

/** Dev-server settings for the laptop demo (CORE section 3): HTTPS on the LAN and an /api proxy. */
const DEV_SERVER_HOST = "0.0.0.0";
const DEV_SERVER_PORT = 5173;
const API_TARGET = "http://127.0.0.1:8000";

interface CertFilesystem {
  exists: (path: string) => boolean;
  read: (path: string) => string;
}

export interface ServerBuild {
  server: ServerOptions;
  /** True when no mkcert files were found, so the caller adds the self-signed fallback plugin. */
  needsBasicSsl: boolean;
}

export interface ServerBuildOptions {
  /**
   * False turns off Vite's hot-reload socket. Vite's page client reloads the whole page when that
   * socket reconnects after a dev-server restart, which would wipe the laptop's live session.
   */
  hotReload?: boolean;
}

export function buildServerOptions(
  certDir: string,
  files: CertFilesystem,
  warn: (message: string) => void,
  { hotReload = true }: ServerBuildOptions = {},
): ServerBuild {
  const certPath = `${certDir}/cert.pem`;
  const keyPath = `${certDir}/key.pem`;
  const hasCerts = files.exists(certPath) && files.exists(keyPath);
  if (!hasCerts) {
    warn(`No mkcert files in ${certDir}/. Using a self-signed certificate; phones will not trust it. Run scripts/make_cert.sh.`);
  }
  return {
    needsBasicSsl: !hasCerts,
    server: {
      host: DEV_SERVER_HOST,
      port: DEV_SERVER_PORT,
      strictPort: true,
      https: hasCerts ? { cert: files.read(certPath), key: files.read(keyPath) } : undefined,
      hmr: hotReload ? undefined : false,
      proxy: { "/api": { target: API_TARGET, ws: true, xfwd: true } },
    },
  };
}
