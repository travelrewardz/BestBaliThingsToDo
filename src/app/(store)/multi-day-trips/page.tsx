import { permanentRedirect } from "next/navigation";

/** Moved: the Multi-day Trips listing now lives at /bali-package-tours. */
export default function MultiDayTripsPage() {
  permanentRedirect("/bali-package-tours");
}
