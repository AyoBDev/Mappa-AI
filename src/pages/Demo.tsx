import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Button, Card, CardTitle, Caption, Input } from "@/components/ui";
import { DEMO_RESET_CONFIRMATION, getHealth, resetDemo } from "@/lib/api";
import { useAsync } from "@/lib/useAsync";

function Row({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 border-b-2 border-line py-2">
      <dt className="type-body">{term}</dt>
      <dd className="type-body font-bold">{children}</dd>
    </div>
  );
}

function Alert({ message }: { message: string }) {
  return (
    <p role="alert" className="type-caption rounded-sm bg-navy p-2 font-bold text-paper">
      {message}
    </p>
  );
}

/** Placeholder checklist and reset. Expanded in Block G. */
export default function Demo() {
  const health = useAsync(() => getHealth(), []);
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

  const status = health.data;
  return (
    <main className="min-h-dvh bg-mist p-6">
      <div className="mx-auto flex max-w-2xl flex-col gap-4">
        <Link to="/command" className="type-body font-bold underline">
          ← Back to command centre
        </Link>
        <Card>
          <h1 className="type-greeting">Demo checklist</h1>
          <Caption>Read from the server. More checks arrive in a later block.</Caption>
          {health.error && <Alert message={health.error.message} />}
          {status && (
            <dl className="mt-3">
              <Row term="Database">{status.db}</Row>
              <Row term="AI vision">
                {status.vision.status === "ready" ? `${status.vision.model} on ${status.vision.device}` : status.vision.status}
              </Row>
              <Row term="Laptop LAN IP">{status.lanIp ?? "not found"}</Row>
              <Row term="App URL">{status.publicAppUrl || "not set"}</Row>
              <Row term="Certificate covers LAN IP">{status.certCoversLanIp ? "yes" : "no"}</Row>
              <Row term="Map mode">{status.mapMode}</Row>
            </dl>
          )}
          {!status && !health.error && <Caption>Checking the server…</Caption>}
        </Card>
        <Card>
          <CardTitle>Reset demo data</CardTitle>
          <Caption>Deletes the synthetic records' review actions and re-creates the five seed records.</Caption>
          <form onSubmit={reset} className="mt-3 flex flex-col gap-3">
            <Input label={`Type ${DEMO_RESET_CONFIRMATION} to confirm`} value={typed} onChange={(event) => setTyped(event.target.value)} />
            <label className="type-body flex items-center gap-2">
              <input type="checkbox" checked={includeLive} onChange={(event) => setIncludeLive(event.target.checked)} />
              Also delete live captures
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
