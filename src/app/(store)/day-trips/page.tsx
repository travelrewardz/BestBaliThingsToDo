import { permanentRedirect } from "next/navigation";

/** Moved: the 1 Day Trips listing now lives at /bali-activities. */
export default function DayTripsPage() {
  permanentRedirect("/bali-activities");
}
