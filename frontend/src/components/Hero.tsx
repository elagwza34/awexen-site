import { Link } from "react-router-dom";
import { ArrowLeft, Calculator, Monitor } from "lucide-react";
import { useCmsEditing, useSection, useSectionButtons } from "../context/CmsContext";
import { useContent } from "../context/ContentContext";
import { useLanguage } from "../context/LanguageContext";
import { AnchorLink, CountUp, Reveal } from "./ui";
import CmsEditable from "../admin/cms/CmsEditable";
import { FEATURES } from "../lib/features";

import HeroEcosystem from "./HeroEcosystem";
import HeroTypingLine, { heroTypingDuration } from "./HeroTypingLine";

/* ------------------------------- Hero ---------------------------------- */
export default function Hero() {
  const { stats } = useContent();
  const { lang, t } = useLanguage();
  const cms = useSection("hero");
  const cmsButtons = useSectionButtons("hero");
  const editing = useCmsEditing();
  const title = cms.text("title", t("hero.title1"));
  const highlight = cms.text("subtitle", t("hero.highlight"));
  const englishStatLabels = [
    "24/7 support",
    "Successful projects",
    "Years of experience",
    "Clients",
  ];

  // الزرارات: لو الـ CMS فيه أزرار محفوظة بنستخدمها، وإلا التانية المارد.
  // الشكل بيفضل زي ما هو في الحالتين.
  const heroButtons = cmsButtons.length
    ? cmsButtons.filter((button) => button.enabled).slice(0, 2)
    : [];
  const primary = heroButtons[0];
  const secondary = heroButtons[1];
  // The CMS may still hold the old in-page anchor; the CTA now opens the portfolio page.
  const secondaryTo = secondary?.link && secondary.link !== "#portfolio" ? secondary.link : "/portfolio";

  return (
    <section
      id="home"
      className="relative -mt-[74px] overflow-hidden bg-ink-950 pb-16 pt-[130px] sm:pb-20 sm:pt-[160px]"
    >
      {/* الخلفية */}
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <div className="absolute inset-0 grid-lines opacity-70" />
        <div className="hero-grid-pulse hero-grid-pulse-x hero-grid-pulse-x-forward" />
        <div className="hero-grid-pulse hero-grid-pulse-x hero-grid-pulse-x-reverse" />
        <div className="hero-grid-pulse hero-grid-pulse-y hero-grid-pulse-y-forward" />
        <div className="hero-grid-pulse hero-grid-pulse-y hero-grid-pulse-y-reverse" />
        <div className="hero-ambient-glow hero-ambient-glow-primary" />
        <div className="hero-ambient-glow hero-ambient-glow-secondary" />
        <div className="hero-ambient-glow hero-ambient-glow-tertiary" />
        <div className="absolute -bottom-24 right-[6%] h-[380px] w-[380px] rounded-full bg-orange-600/14 blur-[120px]" />
        <div className="absolute -bottom-32 left-[4%] h-[420px] w-[420px] rounded-full bg-amber-500/10 blur-[130px]" />
        <div className="noise-layer absolute inset-0 opacity-[0.05]" />
      </div>

      <div className="container-x relative">
        {/* النص */}
        <div className="mx-auto flex max-w-3xl flex-col items-center text-center">
          <Reveal instant>
            <span className="inline-flex items-center gap-2 rounded-full border border-brand-500/30 bg-brand-500/10 px-4 py-1.5 text-[13px] font-semibold text-brand-300 backdrop-blur">
              <span className="relative flex h-2 w-2">
                <span className="relative inline-flex h-2 w-2 rounded-full bg-brand-400" />
              </span>
              {t("hero.badge")}
            </span>
          </Reveal>

          <Reveal instant>
            {/* قابل للتحرير بصريًا — داخل الـCMS preview بس. العنوان الرئيسي
                جوه العنوان، والـhighlight يفضل زي ما هو دلوقتي. */}
            <CmsEditable section="hero" element="title">
              <h1
                className={`mt-7 text-[clamp(1.55rem,7.5vw,2.65rem)] font-black leading-[1.16] tracking-tight text-white sm:text-[clamp(1.35rem,6.6vw,4.4rem)] ${
                  lang === "ar"
                    ? "w-[min(94vw,62rem)] text-balance"
                    : "text-balance"
                }`}
              >
                <HeroTypingLine text={title} disabled={editing} />
                <CmsEditable section="hero" element="subtitle">
                  <span className="block">
                    <HeroTypingLine text={highlight} delay={heroTypingDuration(title)} disabled={editing} className="text-gradient-brand" />
                  </span>
                </CmsEditable>
              </h1>
            </CmsEditable>
          </Reveal>

          <Reveal instant>
            <CmsEditable section="hero" element="description">
              <p className="mt-6 max-w-[620px] text-pretty text-[15px] leading-8 text-ink-300 sm:text-[17px]">
                {cms.text("description", t("hero.desc"))}
              </p>
            </CmsEditable>
          </Reveal>

          <Reveal instant>
            <div className="mt-9 flex w-full flex-col items-center gap-3 sm:w-auto sm:flex-row">
              <CmsEditable section="hero" element="primaryButton">
                <Link
                  to={primary?.link || "/quote"}
                  {...(primary?.newTab ? { target: "_blank", rel: "noreferrer" } : {})}
                  className="group inline-flex w-full items-center justify-center gap-3 rounded-xl bg-brand-500 px-7 py-3.5 text-[15px] font-bold text-white shadow-[var(--shadow-brand)] transition-all duration-300 hover:-translate-y-0.5 hover:bg-brand-400 sm:w-auto"
                >
                  {primary?.text[lang === "ar" ? "ar" : "en"] || t("nav.startProject")}
                  <ArrowLeft className="h-[18px] w-[18px] transition-transform duration-300 group-hover:-translate-x-1" />
                </Link>
              </CmsEditable>
              {(!primary || secondary) && (
                <CmsEditable section="hero" element="secondaryButton">
                  <AnchorLink
                    to={secondaryTo}
                    {...(secondary?.newTab ? { target: "_blank", rel: "noreferrer" } : {})}
                    className="relative inline-flex w-full items-center justify-center gap-2.5 rounded-xl border border-brand-400 bg-white/[0.04] px-7 py-3.5 text-[15px] font-semibold text-white backdrop-blur transition-colors duration-300 hover:border-brand-300 hover:bg-brand-500/15 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-400 active:bg-brand-500/25 sm:w-auto"
                  >
                    <span aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-[inherit] border border-brand-400/60 opacity-0 motion-safe:animate-pulse-ring motion-safe:[animation-iteration-count:1]" />
                    <Monitor aria-hidden="true" className="h-[18px] w-[18px] text-brand-400" />
                    {secondary?.text[lang === "ar" ? "ar" : "en"] || t("hero.ctaPrimary")}
                  </AnchorLink>
                </CmsEditable>
              )}
            </div>
          </Reveal>

          {FEATURES.calculator && (
            <Reveal instant>
              <Link
                to="/project-calculator"
                className="mt-5 inline-flex items-center gap-2 rounded-full border border-brand-500/25 bg-brand-500/10 px-5 py-2.5 text-[13.5px] font-bold text-brand-200 backdrop-blur transition-colors duration-300 hover:border-brand-400 hover:bg-brand-500/20 hover:text-white"
              >
                <Calculator className="h-4 w-4" />
                {t("nav.projectCalculator")}
                <ArrowLeft className="h-4 w-4" />
              </Link>
            </Reveal>
          )}

        </div>

        {/* العنصر البصري */}
        <Reveal delay={380} dir="scale" className="hero-ecosystem-reveal mt-12 sm:mt-20">
          <HeroEcosystem />
        </Reveal>

        {/* الإحصائيات */}
        <div className="mt-16 grid grid-cols-2 gap-x-6 gap-y-9 border-t border-white/8 pt-12 lg:grid-cols-4">
          {stats.map((s, i) => (
            <Reveal key={s.label} delay={i * 90}>
              <div className="flex flex-col items-center gap-1.5 text-center">
                <CountUp
                  value={s.value}
                  className="text-[clamp(1.75rem,4vw,2.35rem)] font-black text-white"
                />
                <span className="text-[13.5px] font-semibold text-ink-400">
                  {lang === "en" ? englishStatLabels[i] ?? s.label : s.label}
                </span>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
