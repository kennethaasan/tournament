import {
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  MonitorPlay,
  ShieldCheck,
  Users,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { Button } from "@/ui/components/button";
import { LandingScoreboardPreview } from "@/ui/components/landing-scoreboard-preview";
import { SiteNavbar } from "@/ui/components/site-navbar";

const FEATURES = [
  {
    icon: CalendarClock,
    title: "Kampoppsett uten regneark",
    description:
      "Generer terminlister automatisk for gruppespill og utslagsrunder. Arenaer, tider og sluttspillplassholdere holdes synkronisert når noe flyttes.",
  },
  {
    icon: MonitorPlay,
    title: "Storskjerm i klubbens egne farger",
    description:
      "Publikumsvisningen roterer mellom kamper, tabeller og toppscorere automatisk, med egne profilfarger og sesongtemaer som juletema for julecup.",
  },
  {
    icon: Users,
    title: "Selvbetjent lagledelse og påmelding",
    description:
      "Lagledere melder på lag, oppdaterer spillertropper og tildeler draktnummer selv. Arrangører godkjenner med ett klikk.",
  },
  {
    icon: ShieldCheck,
    title: "Trygg drift fra sidelinja",
    description:
      "Før mål, kort og resultater direkte fra mobilen med rollebasert tilgangsstyring og full revisjonslogg på alle endringer.",
  },
];

const ENTRY_POINTS: Array<{
  title: string;
  description: string;
  href: Route;
}> = [
  {
    title: "Opprett ny turnering",
    description:
      "Sett opp konkurranse, første utgave, påmeldingsvindu og storskjermtema på få minutter.",
    href: "/dashboard/competitions/new",
  },
  {
    title: "Gå til kontrollpanelet",
    description:
      "Administrer dine konkurranser, godkjenn påmeldte lag og før resultater live på kampdag.",
    href: "/dashboard",
  },
  {
    title: "Logg inn som lagleder",
    description:
      "Hold spillertropp, draktnummer og lagnavn oppdatert frem til påmeldingsfristen.",
    href: "/auth/login",
  },
  {
    title: "Brukerveiledning",
    description:
      "Steg-for-steg guide til kampoppsett, lagledelse, resultater og storskjermvisning.",
    href: "/hjelp",
  },
];

export default function LandingPage() {
  return (
    <div className="page-shell min-h-screen">
      <SiteNavbar layout="hero" />

      <main>
        {/* Full-bleed Nordic Floodlight Hero */}
        <section className="hero-pitch-bg relative -mt-14 pt-20 pb-16 text-white sm:-mt-16 sm:pt-24 sm:pb-20">
          <div className="mx-auto max-w-[1440px] px-4 sm:px-6">
            <div className="mx-auto max-w-4xl text-center">
              <h1 className="font-display text-[clamp(1.85rem,1rem+3.8vw,4.5rem)] font-bold leading-[1.02] tracking-[-0.03em] text-white">
                Gjør turneringshverdagen enklere
              </h1>
              <p className="mx-auto mt-5 max-w-[54ch] text-base leading-relaxed text-blue-100/90 sm:text-lg">
                Planlegg kampoppsett, før resultater fra sidelinja og vis live
                tabeller på storskjerm i én samlet plattform.
              </p>
              <div className="mt-7 flex justify-center">
                <Button
                  asChild
                  size="lg"
                  className="bg-white text-[#0b1936] hover:bg-blue-50"
                >
                  <Link href="/dashboard">
                    <span>Kom i gang</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </Button>
              </div>
            </div>

            {/* Wide interactive scoreboard stage visible above/across the fold */}
            <div className="mx-auto mt-10 max-w-5xl sm:mt-12">
              <LandingScoreboardPreview />
            </div>
          </div>
        </section>

        {/* Editorial Capabilities Band */}
        <section className="mx-auto max-w-[1440px] px-4 py-20 sm:px-6 sm:py-24">
          <div className="max-w-2xl space-y-3">
            <h2 className="font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              Bygget for tempoet på kampdag
            </h2>
            <p className="max-w-[60ch] text-base text-muted-foreground">
              Fra første påmelding til siste finale blåses av har arrangører,
              dommere, lagledere og publikum alltid oppdaterte tall.
            </p>
          </div>

          <div className="mt-12 grid gap-x-10 gap-y-10 border-t border-border pt-10 md:grid-cols-2">
            {FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <div key={feature.title} className="flex items-start gap-4">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent text-primary">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="text-base font-semibold text-foreground">
                      {feature.title}
                    </h3>
                    <p className="max-w-[55ch] text-base leading-relaxed text-muted-foreground">
                      {feature.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Sensible Role-Based Entry Points */}
        <section className="border-t border-border bg-muted/40 py-20">
          <div className="mx-auto max-w-[1440px] space-y-8 px-4 sm:px-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="space-y-2">
                <h2 className="font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                  Kom raskt i gang
                </h2>
                <p className="max-w-[60ch] text-base text-muted-foreground">
                  Velg inngangen som passer rollen din som arrangør eller
                  lagleder.
                </p>
              </div>
              <Button asChild variant="outline" className="w-fit">
                <Link href="/dashboard">
                  <span>Gå til hoveddashboard</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </Button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {ENTRY_POINTS.map((item) => (
                <Link
                  key={item.title}
                  href={item.href}
                  className="group flex flex-col justify-between gap-3 rounded-xl border border-border bg-card p-5 transition-[border-color,background-color,box-shadow] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-primary/50 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-base font-semibold text-foreground transition-colors group-hover:text-primary">
                        {item.title}
                      </h3>
                      <ArrowUpRight
                        className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary"
                        aria-hidden="true"
                      />
                    </div>
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      {item.description}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* Documentation / Support Band */}
        <section className="border-t border-border py-20">
          <div className="mx-auto flex max-w-[1440px] flex-col items-start justify-between gap-6 px-4 sm:flex-row sm:items-center sm:px-6">
            <div className="space-y-2">
              <h2 className="font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                Trenger du hjelp?
              </h2>
              <p className="max-w-[60ch] text-base text-muted-foreground">
                Brukerveiledningen tar deg gjennom alt fra din første turnering
                til kampoppsett, resultater og storskjerm.
              </p>
            </div>
            <Button asChild size="lg" variant="secondary">
              <Link href="/hjelp">Les brukerveiledning</Link>
            </Button>
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-card py-10">
        <div className="mx-auto flex max-w-[1440px] flex-col items-center justify-between gap-4 px-4 text-sm text-muted-foreground sm:flex-row sm:px-6">
          <p>
            &copy; {new Date().getFullYear()} Turneringsadmin.
            Turneringsadministrasjon for moderne fotball.
          </p>
          <div className="flex items-center gap-6">
            <Link
              href="/hjelp"
              className="hover:text-foreground hover:underline"
            >
              Se brukerveiledning
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
