"use client";

import { useEffect, useRef, useState } from "react";
import { Phone } from "lucide-react";

export function FloatingBrokerCall({ phone, label }: { phone: string; label: string }) {
  const link = useRef<HTMLAnchorElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const header = link.current?.closest(".shared-contact-panel");
    if (!header) return;
    const observer = new IntersectionObserver(([entry]) => {
      setVisible(!entry.isIntersecting && entry.boundingClientRect.bottom <= 0);
    });
    observer.observe(header);
    return () => observer.disconnect();
  }, []);

  return <a ref={link} hidden={!visible} className="shared-floating-call"
    href={`tel:${phone}`} title={label} aria-label={label}>
    <Phone size={22} aria-hidden="true" />
  </a>;
}
