import { Link } from "react-router-dom";
import { Band } from "@/components/brand";

/** Poster style: the only page that uses the lime ground, Band and Poppins headline. */
export default function Landing() {
  return (
    <main className="bg-ground flex min-h-dvh flex-col items-start justify-center gap-8 px-edge py-edge">
      <h1 className="type-headline font-poster text-navy">Mappa AI</h1>
      <Band>Connect a device. Observe the world.</Band>
      <p className="type-bubble-body max-w-xl font-poster text-navy">
        Infrastructure observations from a phone camera, checked by a person, on a map.
      </p>
      <Link
        to="/command"
        className="type-card-title inline-flex h-14 items-center rounded-pill bg-navy px-8 font-semibold text-paper"
      >
        Open command centre
      </Link>
    </main>
  );
}
