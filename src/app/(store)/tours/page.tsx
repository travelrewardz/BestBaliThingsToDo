import type { Metadata } from "next";
import { TourListing } from "@/components/TourListing";
import { buildMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = buildMetadata({
  title: "Bali Tours",
  description:
    "Every published Bali tour, activity and experience in one place — compare prices, read verified reviews and book online with trusted local suppliers.",
  path: "/tours",
});

export default function ToursPage() {
  return (
    <TourListing
      title="Tours"
      icon="🧭"
      blurb="Every published Bali tour and experience — day trips, multi-day packages and transfers, all bookable online with instant confirmation."
      links={[
        { label: "1 Day Trips", href: "/bali-activities" },
        { label: "Multi-day packages", href: "/bali-package-tours" },
        { label: "Transfers", href: "/bali-transfer-services" },
      ]}
    />
  );
}
