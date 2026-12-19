import { useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Button, Card, CardTitle, Caption, Input } from "@/components/ui";
import { DEMO_RESET_CONFIRMATION, getHealth, resetDemo } from "@/lib/api";
import { useAsync } from "@/lib/useAsync";
import type { CheckRow, CheckState } from "@/features/demo/demoChecklist";
import { createBrowserDemoChecksDeps, useDemoChecklist, type DemoChecksDeps } from "@/features/demo/useDemoChecklist";
import { CLIP_LINK_PARAM, CLIP_LINK_VALUE } from "@/features/pairing/useClipFromLink";

function Alert({ message }: { message: string }) {
  return (
    <p role="alert" className="type-caption rounded-sm bg-navy p-2 font-bold text-paper">
      {message}
    </p>
  );
}

const CHECK_WORDS: Record<CheckState, string> = { pass: "PASS", fail: "FAIL", checking: "CHECKING" };
const CLIP_LINK = `/command?${CLIP_LINK_PARAM}=${CLIP_LINK_VALUE}`;

function ChecklistRow({ check }: { check: CheckRow }) {
  return (
    <li className="flex items-baseline gap-3 border-b-2 border-line py-2">
      <span
        className={`type-caption w-20 shrink-0 rounded-sm px-2 py-0.5 text-center font-bold ${
          check.state === "fail" ? "bg-navy text-paper" : check.state === "pass" ? "bg-lime text-navy" : "border-2 border-dashed border-navy"
        }`}
      >
        {CHECK_WORDS[check.state]}
      </span>
      <div className="min-w-0">
        <p className="type-body font-bold">{check.label}</p>
        <Caption>{check.detail}</Caption>
      </div>
    </li>
  );
}

interface DemoProps {
  /** Tests pass fakes; the app uses the real browser and API. */
  checks?: DemoChecksDeps;
}

/** Pre-flight checklist for demo day, a warm-up for the model, and the reset. */
export default function Demo({ checks }: DemoProps) {
  const health = useAsync(() => getHealth(), []);
  const checkDeps = useMemo(() => checks ?? createBrowserDemoChecksDeps(), [checks]);
  const checklist = useDemoChecklist(health.data, health.error?.message ?? null, checkDeps);
  const [typed, setTyped] = useState("");
  const [includeLive, setIncludeLive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function reset(event: FormEvent) {
    event.preventDefault();
    if (typed !== DEMO_RESET_CONFIRMATION || busy) return;
    setBusy(true);
    setMessage(null);
    setError(null);
    try {
      await resetDemo(includeLive);
      setMessage("Demo data was reset.");
      setTyped("");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Reset failed.");
    } finally {
      setBusy(false);
    }
  }

  const phoneUrl = health.data?.publicAppUrl;
  return (
    <main className="min-h-dvh bg-mist p-6">
      <div className="mx-auto flex max-w-2xl flex-col gap-4">
        <Link to="/command" className="type-body font-bold underline">
          ← Back to command centre
        </Link>
        <Card>
          <CardTitle>Address for the phone</CardTitle>
          {phoneUrl ? (
            <h2 className="type-greeting break-all font-bold">{phoneUrl}</h2>
          ) : (
            <Caption>{health.data ? "The app URL is not set." : "Waiting for the server…"}</Caption>
          )}
        </Card>
        <Card>
          <h1 className="type-greeting">Demo checklist</h1>
          {health.error && <Alert message={health.error.message} />}
          <p className="type-body mt-2 font-bold">
            {checklist.allRequiredPass
              ? "All required checks pass"
              : `${checklist.failingCount} ${checklist.failingCount === 1 ? "check" : "checks"} not passing`}
          </p>
          <ul className="mt-2">
            {checklist.rows.map((check) => (
              <ChecklistRow key={check.id} check={check} />
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Button onClick={checklist.runTestInference} disabled={checklist.warmUp.state === "running"}>
              Run test inference
            </Button>
            {checklist.clipAvailable && (
              <Link to={CLIP_LINK} className="type-body font-bold underline">
                Open the command centre with the prerecorded clip
              </Link>
            )}
          </div>
        </Card>
        <Card>
          <CardTitle>Reset demo data</CardTitle>
          <Caption>Deletes the synthetic records' review actions and re-creates the five seed records.</Caption>
          <form onSubmit={reset} className="mt-3 flex flex-col gap-3">
            <Input label={`Type ${DEMO_RESET_CONFIRMATION} to confirm`} value={typed} onChange={(event) => setTyped(event.target.value)} />
            <label className="type-body flex items-center gap-2">
              <input type="checkbox" checked={includeLive} onChange={(event) => setIncludeLive(event.target.checked)} />
              Also delete my live captures
            </label>
            <Button type="submit" disabled={typed !== DEMO_RESET_CONFIRMATION || busy} className="self-start">
              Reset demo data
            </Button>
          </form>
          {message && <p className="type-body mt-3 font-bold">{message}</p>}
          {error && <Alert message={error} />}
        </Card>
      </div>
    </main>
  );
}
