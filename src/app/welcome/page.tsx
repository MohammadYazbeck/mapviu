import { LandingPage } from "@/components/landing-page";
import { getLocale } from "@/lib/locale-server";

export default async function WelcomePage() {
  return <LandingPage locale={await getLocale()} />;
}
