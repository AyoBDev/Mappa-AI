import { z } from "zod";
import { config } from "@/config";
import { apiFetch, type FetchFn } from "@/lib/api";

const PHOTOS_API_PATH = "/api/demo/photos";
const PHOTOS_PUBLIC_PATH = "/demo/photos";
const HTML_CONTENT_TYPE = "text/html";

const defaultFetch: FetchFn = (...args) => fetch(...args);

const demoPhotosSchema = z.object({ photos: z.array(z.string()) });

export async function listDemoPhotos(fetchFn: FetchFn = defaultFetch): Promise<string[]> {
  return (await apiFetch(fetchFn, PHOTOS_API_PATH, demoPhotosSchema)).photos;
}

export function demoPhotoUrl(name: string): string {
  return `${PHOTOS_PUBLIC_PATH}/${encodeURIComponent(name)}`;
}

export async function fetchDemoPhoto(name: string, fetchFn: FetchFn = defaultFetch): Promise<Blob> {
  const response = await fetchFn(demoPhotoUrl(name));
  if (!response.ok) throw new Error(`Could not read ${name}`);
  return response.blob();
}

/**
 * True when the offline map file is served. The dev server answers a missing file with the app's own
 * HTML page and status 200, so an HTML answer counts as missing.
 */
export async function isMapFilePresent(fetchFn: typeof fetch = defaultFetch): Promise<boolean> {
  try {
    const response = await fetchFn(config.mapPmtilesUrl, { method: "HEAD" });
    const contentType = response.headers.get("content-type") ?? "";
    return response.ok && !contentType.startsWith(HTML_CONTENT_TYPE);
  } catch {
    return false;
  }
}
