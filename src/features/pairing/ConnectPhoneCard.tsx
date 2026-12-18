import { QRCodeSVG } from "qrcode.react";
import { Button, Caption, Card, CardTitle } from "@/components/ui";
import { formatClockDuration } from "./deviceState";
import type { CaptureSessionCreated } from "@/lib/schemas";

const QR_SIZE_PX = 220;
const QR_QUIET_ZONE_MODULES = 4;

interface ConnectPhoneCardProps {
  session: CaptureSessionCreated;
  nowMs: number;
  onNewCode: () => void;
  /** Lay out without its own card, for use inside another card (no cards in cards). */
  flat?: boolean;
}

/** Idle card while waiting for a phone: QR code, six-digit code, link and a countdown. */
export function ConnectPhoneCard({ session, nowMs, onNewCode, flat = false }: ConnectPhoneCardProps) {
  const Wrapper = flat ? "div" : Card;
  const msLeft = Date.parse(session.expiresAt) - nowMs;
  if (msLeft <= 0) {
    return (
      <Wrapper className="flex flex-col items-start gap-3">
        <CardTitle>Connect phone</CardTitle>
        <p className="type-body font-bold">This code has expired.</p>
        <Button onClick={onNewCode}>New code</Button>
      </Wrapper>
    );
  }
  return (
    <Wrapper className="flex items-center gap-6">
      <div role="img" aria-label="QR code to join this Mappa session" className="shrink-0 rounded-sm bg-white p-1">
        <QRCodeSVG value={session.pairingUrl} size={QR_SIZE_PX} level="M" marginSize={QR_QUIET_ZONE_MODULES} />
      </div>
      <div className="flex min-w-0 flex-col gap-2">
        <CardTitle>Connect phone</CardTitle>
        <p className="type-body">Join the Mappa hotspot, then scan with your phone camera.</p>
        <p className="type-caption">Or open the pair page on the phone and type this code:</p>
        <p className="type-greeting font-bold tracking-widest">{session.pairingCode}</p>
        <Caption className="break-all">{session.pairingUrl}</Caption>
        <Caption>Expires in {formatClockDuration(msLeft)}</Caption>
      </div>
    </Wrapper>
  );
}
