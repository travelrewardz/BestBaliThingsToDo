import type { Metadata } from "next";
import { TripLengthListing } from "@/components/TripLengthListing";
import { buildMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = buildMetadata({
  title: "Bali Package Tours — Multi-day Trips",
  description:
    "All the multi-day trips and packages in Bali — island hops, overnight journeys and adventures across Bali and beyond.",
  path: "/bali-package-tours",
});

export default function BaliPackageToursPage() {
  return <TripLengthListing length="multiday" />;
}
