import { Link } from "react-router-dom";
import { Card, CardTitle, Caption } from "@/components/ui";

interface PlaceholderProps {
  title: string;
  block: string;
}

/** A route that exists so links work, but is honest that the feature is not built yet. */
export default function Placeholder({ title, block }: PlaceholderProps) {
  return (
    <main className="min-h-dvh bg-mist p-6">
      <Card className="mx-auto max-w-xl">
        <CardTitle>{title}</CardTitle>
        <p className="type-body mt-2">This screen is not built yet. It comes in {block}.</p>
        <Caption className="mt-2">Nothing on this page connects to a phone or camera.</Caption>
        <Link to="/command" className="type-body mt-4 inline-block font-bold underline">
          Back to command centre
        </Link>
      </Card>
    </main>
  );
}
