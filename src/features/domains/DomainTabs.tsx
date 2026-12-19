import { PillTabs } from "@/components/ui";
import type { DomainName } from "@/lib/schemas";

export const DOMAIN_TABS: readonly { value: DomainName; label: string }[] = [
  { value: "government", label: "Government" },
  { value: "insurance", label: "Insurance" },
  { value: "telecom", label: "Telecom" },
  { value: "emergency", label: "Emergency" },
];

interface DomainTabsProps {
  value: DomainName;
  onChange: (domain: DomainName) => void;
  className?: string;
}

export function DomainTabs({ value, onChange, className }: DomainTabsProps) {
  return <PillTabs tabs={DOMAIN_TABS} value={value} onChange={onChange} className={className} />;
}
