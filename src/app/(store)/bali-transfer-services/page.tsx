import { TourListing } from "@/components/TourListing";

export const metadata = { title: "Bali Transfer Services" };

export default function BaliTransferServicesPage() {
  return (
    <TourListing
      title="Bali Transfer Services"
      icon="＼"
      blurb="Fixed-price rides between destinations — airport taxis, shared shuttles, private cars and fast boats."
      where={{ serviceKind: "TRANSFER" }}
      emptyMessage="No transfer services published yet — check back soon."
    />
  );
}