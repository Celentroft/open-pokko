import { SharedGate } from "@/components/shared/shared-gate";

// Une mini-app ouverte par son lien de partage, sans compte. Le lien est le secret : jamais indexé, jamais transmis ailleurs.
export const metadata = { title: "Mini-app", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default function SharedPage() {
  return <SharedGate />;
}
