import { useEffect } from "react";

export const PRODUCT_NAME = "Mappa AI";

/** Sets the browser tab title to `Mappa AI · <page>`. */
export function usePageTitle(page: string): void {
  useEffect(() => {
    document.title = `${PRODUCT_NAME} · ${page}`;
  }, [page]);
}
