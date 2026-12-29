import Image from "next/image";
import Link from "next/link";
import { LocaleSwitcher } from "./locale-switcher";

export function PublicHeader() {
  return <header className="public-bar">
    <div>
      <Link href="/" aria-label="MAPIVU"><Image src="/logo.png" width={178} height={55} alt="Mapivu" priority /></Link>
      <LocaleSwitcher />
    </div>
  </header>;
}
