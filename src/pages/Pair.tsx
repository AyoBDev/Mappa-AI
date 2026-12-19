import { useMemo, useState, type FormEvent } from "react";
import { Button, Card, Input } from "@/components/ui";
import { createBrowserCaptureDeps, type CaptureDeps } from "@/features/pairing/captureDeps";
import { CaptureFlow } from "@/features/pairing/CaptureFlow";

const CODE_LENGTH = 6;

interface PairProps {
  deps?: CaptureDeps;
}

/** /pair: for a phone that cannot scan the QR code. Same flow, joined with the typed code. */
export default function Pair({ deps }: PairProps) {
  const [code, setCode] = useState("");
  const [confirmedCode, setConfirmedCode] = useState<string | null>(null);
  const browserDeps = useMemo(() => deps ?? createBrowserCaptureDeps(), [deps]);

  if (confirmedCode) return <CaptureFlow credential={{ code: confirmedCode }} deps={browserDeps} />;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (code.length === CODE_LENGTH) setConfirmedCode(code);
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-4 bg-mist p-edge">
      <Card>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <h1 className="type-greeting">Enter the 6-digit code</h1>
          <Input
            label="6-digit code"
            hint="The code is shown on the laptop, under the QR code."
            inputMode="numeric"
            autoComplete="one-time-code"
            value={code}
            onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, CODE_LENGTH))}
          />
          <Button type="submit" size="lg" variant="accent" disabled={code.length !== CODE_LENGTH}>
            Continue
          </Button>
        </form>
      </Card>
    </main>
  );
}
