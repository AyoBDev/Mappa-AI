import { useState } from "react";
import { Band, Burst, CurlyArrow, Sticker, SpeechBubble, Underline } from "@/components/brand";
import { Button, Card, CardTitle, Caption, Input, PillTabs, Stat } from "@/components/ui";
import { cn } from "@/lib/cn";

const colours = [
  { name: "lime", hex: "#D8FF00", cls: "bg-lime text-navy" },
  { name: "navy", hex: "#102C40", cls: "bg-navy text-paper" },
  { name: "navy-deep", hex: "#0A1C29", cls: "bg-navy-deep text-paper" },
  { name: "navy-soft", hex: "#1E4A69", cls: "bg-navy-soft text-paper" },
  { name: "paper", hex: "#F7FAFC", cls: "bg-paper text-navy" },
  { name: "white", hex: "#FFFFFF", cls: "bg-white text-navy" },
  { name: "mist", hex: "#EEF2F5", cls: "bg-mist text-navy" },
  { name: "line", hex: "#DDE3E8", cls: "bg-line text-navy" },
  { name: "slate", hex: "#5A6E7C", cls: "bg-slate text-white" },
];

const radii = [
  { name: "radius-sm", cls: "rounded-sm", px: "16px" },
  { name: "radius-card", cls: "rounded-card", px: "26px" },
  { name: "radius-sticker", cls: "rounded-sticker", px: "40px" },
  { name: "radius-pill", cls: "rounded-pill", px: "999px" },
];

const tabs = [
  { value: "week", label: "This week" },
  { value: "month", label: "This month" },
  { value: "all", label: "All time" },
] as const;

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-6">
      <h2 className="type-band w-fit -rotate-1 bg-navy px-4 py-2 text-paper">{title}</h2>
      {children}
    </section>
  );
}

export default function Design() {
  const [tab, setTab] = useState<(typeof tabs)[number]["value"]>("week");

  return (
    <main className="bg-ground min-h-dvh px-edge py-edge">
      <div className="mx-auto flex max-w-300 flex-col gap-20">
        {/* Hero, mirrors the poster composition */}
        <header className="relative flex flex-col gap-6">
          <div className="flex items-start gap-4">
            <p className="type-byline">Ayomikun Ayobami</p>
            <CurlyArrow className="-mt-2 h-28 w-20" />
          </div>
          <h1 className="type-headline text-center">
            AI built it…
            <br />
            nobody came!
          </h1>
          <div className="flex flex-col items-center">
            <Band>From code to customers is the real gap</Band>
            <Underline className="mt-3 w-96" />
          </div>
          <div className="relative mt-6 flex justify-center">
            <Sticker rotate={-3} className="w-full max-w-xl p-6">
              <div className="grid grid-cols-2 gap-4">
                <Stat hero label="Signups" value="0" caption="since launch" className="col-span-2" />
                <Stat label="Visitors" value="0" caption="last 7 days" />
                <Stat label="Revenue" value="₦0" caption="so far" />
              </div>
            </Sticker>
            <Burst className="absolute -top-6 right-24 h-20 w-20 rotate-12" />
            <SpeechBubble className="absolute -top-10 right-0">Hello? Is anyone out there?</SpeechBubble>
          </div>
        </header>

        <Section title="Colour">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            {colours.map((c) => (
              <div key={c.name} className={cn("rounded-card border-2 border-navy/10 p-4", c.cls)}>
                <p className="type-card-title">{c.name}</p>
                <p className="type-caption">{c.hex}</p>
              </div>
            ))}
          </div>
        </Section>

        <Section title="Typography">
          <Card className="flex flex-col gap-4">
            <p className="type-headline truncate">Headline</p>
            <p className="type-headline-landscape truncate">Headline landscape</p>
            <p className="type-band">Band line</p>
            <p className="type-byline">Byline · Ayomikun Ayobami</p>
            <p className="type-bubble-title">Bubble title</p>
            <p className="type-bubble-body">Bubble body</p>
            <hr className="border-line" />
            <p className="type-stat">1,284</p>
            <p className="type-greeting">Good morning, Ayomikun</p>
            <CardTitle>Card title</CardTitle>
            <p className="type-body">Body copy sits at 15px in Urbanist 500.</p>
            <Caption>Caption, slate on white only</Caption>
          </Card>
        </Section>

        <Section title="Radius, shadow, spacing">
          <div className="flex flex-wrap items-end gap-6">
            {radii.map((r) => (
              <div key={r.name} className="flex flex-col items-center gap-2">
                <div className={cn("h-24 w-32 border-4 border-navy bg-white", r.cls)} />
                <p className="type-caption text-navy">{r.name} · {r.px}</p>
              </div>
            ))}
            <div className="h-24 w-32 rounded-card bg-white shadow-sticker" />
            <div className="h-24 w-32 rounded-card bg-white shadow-bubble" />
          </div>
        </Section>

        <Section title="Components">
          <Card tone="mist" className="flex flex-col gap-8">
            <div className="flex flex-wrap items-center gap-4">
              <Button>Primary</Button>
              <Button variant="secondary">Secondary</Button>
              <Button variant="ghost">Ghost</Button>
              <div className="rounded-card bg-navy p-3">
                <Button variant="accent">Accent on navy</Button>
              </div>
              <Button size="sm">Small</Button>
              <Button size="lg">Large</Button>
            </div>
            <PillTabs tabs={tabs} value={tab} onChange={setTab} />
            <Input label="Email" placeholder="you@example.com" hint="We never share it." />
          </Card>
        </Section>
      </div>
    </main>
  );
}
