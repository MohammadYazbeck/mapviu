import Image from "next/image";
import Link from "next/link";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { landingContent } from "@/lib/landing-content";
import type { Locale } from "@/lib/locale";
import "@/app/landing.css";

export function LandingPage({ locale }: { locale: Locale }) {
  const content = landingContent[locale];

  return <div className="landing-page">
    <header className="landing-header">
      <div className="landing-container landing-header-inner">
        <Link href="/" aria-label="MAPIVU" className="landing-logo">
          <Image src="/logo.png" alt="MAPIVU" width={178} height={55} priority />
        </Link>
        <nav className="landing-nav" aria-label={locale === "ar" ? "أقسام الصفحة" : "Page sections"}>
          <a href="#platform">{content.nav.platform}</a>
          <a href="#workflow">{content.nav.workflow}</a>
        </nav>
        <div className="landing-header-actions">
          <LocaleSwitcher />
          <Link href="/sign-in" className="landing-sign-in">{content.nav.signIn}</Link>
          <Link href="/sign-in?mode=register" className="landing-header-cta">{content.nav.start}</Link>
        </div>
      </div>
    </header>

    <main>
      <section className="landing-hero" aria-labelledby="landing-title">
        <picture className="landing-hero-media">
          <source media="(max-width: 700px)" srcSet="/landing-hero-mobile.webp" type="image/webp" />
          <Image src="/landing-hero.webp" alt="" fill sizes="100vw" fetchPriority="high" />
        </picture>
        <div className="landing-hero-shade" />
        <div className="landing-container landing-hero-content">
          <p className="landing-hero-eyebrow">{content.hero.eyebrow}</p>
          <h1 id="landing-title">{content.hero.title}</h1>
          <p className="landing-hero-description">{content.hero.description}</p>
          <div className="landing-hero-actions">
            <Link href="/sign-in?mode=register" className="landing-button landing-button-primary">{content.cta.action}</Link>
            <a href="#platform" className="landing-button landing-button-outline">{content.hero.explore}</a>
          </div>
        </div>
      </section>

      <section className="landing-highlights" aria-label={locale === "ar" ? "مزايا المنصة" : "Platform highlights"}>
        <div className="landing-container landing-highlights-grid">
          {content.highlights.map((item) => <div key={item.title} className="landing-highlight">
            <h2>{item.title}</h2><p>{item.description}</p>
          </div>)}
        </div>
      </section>

      <section id="platform" className="landing-section landing-platform" aria-labelledby="platform-title">
        <div className="landing-container landing-platform-grid">
          <div className="landing-section-intro">
            <p className="landing-eyebrow">{content.platform.eyebrow}</p>
            <h2 id="platform-title">{content.platform.title}</h2>
            <p>{content.platform.description}</p>
          </div>
          <div className="landing-feature-grid">
            {content.platform.features.map((feature) => <article key={feature.title} className="landing-feature">
              <h3>{feature.title}</h3><p>{feature.description}</p>
            </article>)}
          </div>
        </div>
      </section>

      <section className="landing-section landing-sharing" aria-labelledby="sharing-title">
        <div className="landing-container landing-sharing-grid">
          <div className="landing-sharing-image">
            <Image src="/landing-interior.webp" alt={content.sharing.imageAlt} fill sizes="(max-width: 800px) 100vw, 48vw" />
          </div>
          <div className="landing-sharing-copy">
            <p className="landing-eyebrow">{content.sharing.eyebrow}</p>
            <h2 id="sharing-title">{content.sharing.title}</h2>
            <p>{content.sharing.description}</p>
            <ul>{content.sharing.points.map((point) => <li key={point}>{point}</li>)}</ul>
          </div>
        </div>
      </section>

      <section id="workflow" className="landing-section landing-workflow" aria-labelledby="workflow-title">
        <div className="landing-container">
          <p className="landing-eyebrow">{content.workflow.eyebrow}</p>
          <h2 id="workflow-title">{content.workflow.title}</h2>
          <div className="landing-steps">
            {content.workflow.steps.map((step) => <article key={step.number} className="landing-step">
              <span className="landing-step-number" aria-hidden="true">{step.number}</span>
              <h3>{step.title}</h3><p>{step.description}</p>
            </article>)}
          </div>
        </div>
      </section>

      <section className="landing-cta" aria-labelledby="landing-cta-title">
        <div className="landing-container landing-cta-inner">
          <div><h2 id="landing-cta-title">{content.cta.title}</h2><p>{content.cta.description}</p></div>
          <Link href="/sign-in?mode=register" className="landing-button landing-button-primary">{content.cta.action}</Link>
        </div>
      </section>
    </main>

    <footer className="landing-footer">
      <div className="landing-container landing-footer-inner">
        <div><Image src="/logo.png" alt="MAPIVU" width={178} height={55} /><p>{content.footer.note}</p></div>
        <div className="landing-footer-meta"><Link href="/sign-in">{content.nav.signIn}</Link><span>{content.footer.imagery}</span></div>
      </div>
    </footer>
  </div>;
}
