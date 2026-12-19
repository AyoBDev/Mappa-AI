import { Button, Card, CardTitle } from "@/components/ui";
import { VIDEO_STAGE_CLASS } from "@/features/stream/viewerLayout";
import { ClipOption } from "./ClipOption";
import { ConnectPhoneCard } from "./ConnectPhoneCard";
import { PhoneVideoPanel } from "./PhoneVideoPanel";
import type { PhoneConnection } from "./usePhoneConnection";

function Notice({ title, message, children }: { title: string; message?: string; children?: React.ReactNode }) {
  return (
    <Card className="flex flex-col items-start gap-3">
      <CardTitle>{title}</CardTitle>
      {message && <p className="type-body">{message}</p>}
      {children}
    </Card>
  );
}

/** After a page reload the laptop has no session; this tells the operator how to get one. */
export const RELOAD_HINT = "Reloaded? Click Connect phone and scan again. On the phone, tap Stop first.";

/** The left-column slot: no phone, QR card, live video, or what went wrong. */
export function PhoneConnectionPanel({ phone }: { phone: PhoneConnection }) {
  const showsClipOption = phone.phase !== "connected" && phone.phase !== "creating";
  return (
    <div className="flex flex-col gap-3">
      <PhoneConnectionStage phone={phone} />
      {showsClipOption && <ClipOption available={phone.clipAvailable} onUse={phone.startClip} />}
    </div>
  );
}

function PhoneConnectionStage({ phone }: { phone: PhoneConnection }) {
  switch (phone.phase) {
    case "idle":
      return (
        <div data-testid="video-stage" className={`${VIDEO_STAGE_CLASS} p-6 text-center`}>
          <div className="space-y-2">
            <p className="type-body text-paper">No phone connected. Live video appears here once a phone is paired.</p>
            <p className="type-body text-paper">{RELOAD_HINT}</p>
          </div>
        </div>
      );
    case "creating":
      return <Notice title="Connect phone" message="Creating a session…" />;
    case "waiting":
    case "expired":
      return phone.created ? (
        <ConnectPhoneCard session={phone.created} nowMs={phone.nowMs} onNewCode={phone.connect} />
      ) : null;
    case "connected":
      return phone.source ? <PhoneVideoPanel phone={phone} source={phone.source} /> : null;
    case "ended":
      return (
        <Notice title="Session ended." message="The phone was told to stop sending.">
          <Button onClick={phone.connect}>New code</Button>
        </Notice>
      );
    case "locked":
      return (
        <Notice title="Pairing locked" message="Too many wrong codes were tried, so this session was closed.">
          <Button onClick={phone.connect}>New code</Button>
        </Notice>
      );
    case "error":
      return (
        <Card className="flex flex-col items-start gap-3">
          <p role="alert" className="type-body rounded-sm bg-navy p-3 font-bold text-paper">
            {phone.error}
          </p>
          <Button onClick={phone.connect}>Try again</Button>
        </Card>
      );
  }
}
