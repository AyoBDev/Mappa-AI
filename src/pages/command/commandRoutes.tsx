import { Route } from "react-router-dom";
import LiveCapture from "./LiveCapture";
import Lenses from "./Lenses";
import MapReview from "./MapReview";

/**
 * The three workspaces, as children of the `/command` shell route. Shared by the app and by tests,
 * so both mount the same tree.
 */
export const commandChildRoutes = (
  <>
    <Route index element={<LiveCapture />} />
    <Route path="map" element={<MapReview />} />
    <Route path="lenses" element={<Lenses />} />
  </>
);
