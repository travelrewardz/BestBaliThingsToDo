import type { Metadata } from "next";
import { TripLengthListing } from "@/components/TripLengthListing";
import { buildMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = buildMetadata({
  title: "Bali Activities — 1 Day Trips",
  description:
    "All the 1 day trips in Bali — same-day tours and activities that start and finish in one day, from half-day escapes to full-day adventures.",
  path: "/bali-activities",
});

export default function BaliActivitiesPage() {
  return <TripLengthListing length="day" />;
}
