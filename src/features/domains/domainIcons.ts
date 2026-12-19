import { Landmark, RadioTower, ShieldCheck, Siren, type LucideIcon } from "lucide-react";
import type { DomainName } from "@/lib/schemas";

/** One line icon per domain pack. Shared by the lens cards and (later) the pack cards. */
export const DOMAIN_ICONS: Record<DomainName, LucideIcon> = {
  government: Landmark,
  insurance: ShieldCheck,
  telecom: RadioTower,
  emergency: Siren,
};
