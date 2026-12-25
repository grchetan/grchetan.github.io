import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { About, TechStack } from "@/components/site/about";
import { EntryShowcase } from "@/components/site/catalog";
import { Hero } from "@/components/site/hero";
import { LeetCodeCard } from "@/components/site/leetcode";
import { Section, SectionHeading } from "@/components/site/primitives";
import { SiteShell } from "@/components/site/shell";
import { Process, Testimonials } from "@/components/site/showcase";
import { useEntries } from "@/lib/content";
import { profile } from "@/data/portfolio";

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "Person",
  name: profile.name,
  jobTitle: "Full Stack Web Developer",
  description: profile.tagline,
  email: `mailto:${profile.email}`,
  knowsAbout: ["React", "Next.js", "TypeScript", "Node.js", "Firebase", "React Native"],
  sameAs: [profile.socials.github, profile.socials.linkedin, profile.socials.twitter],
};

const title = "Chetan Prajapat — Full Stack Web Developer & Startup Founder";
const description =
  "Chetan Prajapat builds fast, scalable websites, web apps and mobile apps — founder of the SiteReadyPro startup (2025).";

export const Route = createFileRoute("/")({
  component: Home,
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "profile" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: title },
      { name: "twitter:description", content: description },
    ],
    scripts: [{ type: "application/ld+json", children: JSON.stringify(jsonLd) }],
  }),
});

function Home() {
  const projectsQuery = useEntries("project");
  const appsQuery = useEntries("app");
  const freelanceQuery = useEntries("freelance");

  const projects = projectsQuery.data ?? [];
  const apps = appsQuery.data ?? [];
  const freelance = freelanceQuery.data ?? [];

  const pick = (list: typeof projects = []) => {
    const arr = list ?? [];
    return arr.filter((e) => Boolean(e?.featured));
  };

  return (
    <SiteShell>
      <Hero />

      <About figure="02" />

      <Section id="leetcode-stats" className="pt-0">
        <SectionHeading
          eyebrow="Problem Solving"
          figure="03"
          title="LeetCode Live Statistics"
          description="Solved problems, ranking, and activity heatmap synced directly from LeetCode."
        />
        <LeetCodeCard className="mt-10" />
      </Section>

      <TechStack figure="04" tint />

      <Section id="work">
        <SectionHeading
          eyebrow="Featured Work"
          figure="05"
          title="Featured Projects"
          description="Full-stack web applications and client projects with complete case studies and live demos."
        />
        <EntryShowcase entries={pick(projects)} isLoading={projectsQuery.isFetching} className="mt-12" />
        <Link to="/projects" className="press-btn mt-10">
          All projects <ArrowRight className="size-3.5" strokeWidth={1.5} />
        </Link>
      </Section>

      <Section id="apps" tint>
        <SectionHeading
          eyebrow="Applications"
          figure="06"
          title="Mobile & Web Applications"
          description="Cross-platform mobile apps and utilities built for seamless usability and performance."
        />
        <EntryShowcase entries={pick(apps)} isLoading={appsQuery.isFetching} className="mt-12" />
        <Link to="/apps" className="press-btn mt-10">
          All apps <ArrowRight className="size-3.5" strokeWidth={1.5} />
        </Link>
      </Section>

      <Section id="freelance">
        <SectionHeading
          eyebrow="Client Work"
          figure="07"
          title="Freelance Client Projects"
          description="Production web applications and business solutions delivered for freelance clients."
        />
        <EntryShowcase entries={pick(freelance)} isLoading={freelanceQuery.isFetching} className="mt-12" />
        <Link to="/freelance" className="press-btn mt-10">
          All freelance work <ArrowRight className="size-3.5" strokeWidth={1.5} />
        </Link>
      </Section>

      <Testimonials figure="08" tint />
      <Process figure="09" tint={false} />

      <section
        id="cta"
        className="group/cta relative z-10 m-0 w-full overflow-hidden rounded-none border-y border-neutral-900/15 bg-neutral-950 text-white dark:border-white/15 dark:bg-[#0b0a14]"
      >
        {/* Subtle hairline top accent */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/45 to-transparent"
        />

        {/* Architectural subtle grid texture */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.07] [background-image:linear-gradient(to_right,#fff_1px,transparent_1px),linear-gradient(to_bottom,#fff_1px,transparent_1px)] [background-size:48px_48px]"
        />

        {/* Soft drifting ambient light beam on hover */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 size-80 rounded-full bg-white/[0.06] blur-3xl transition-transform duration-700 ease-out group-hover/cta:-translate-x-10 group-hover/cta:translate-y-6"
        />

        <div className="relative mx-auto flex w-full max-w-[84rem] flex-col items-start justify-between gap-6 px-5 py-12 sm:px-8 sm:py-14 md:flex-row md:items-center lg:px-14 lg:py-16">
          <div className="min-w-0">
            <span className="font-mono text-[0.65rem] uppercase tracking-[0.26em] text-white/55">
              Get in Touch
            </span>
            <h2 className="mt-3 text-[clamp(1.65rem,3.6vw,2.75rem)] font-bold leading-tight tracking-tight text-white">
              Have a project in mind?
            </h2>
            <p className="mt-2 max-w-xl text-[0.95rem] leading-relaxed text-white/70">
              Available for full-stack development, web applications, and technical consulting.
            </p>
          </div>

          <Link
            to="/contact"
            className="group/btn inline-flex shrink-0 items-center gap-3 rounded-none border border-white bg-white px-7 py-3.5 font-mono text-[0.72rem] font-semibold uppercase tracking-[0.2em] text-neutral-950 transition-all duration-300 hover:-translate-y-0.5 hover:bg-transparent hover:text-white"
          >
            Get in Touch
            <ArrowRight
              className="size-4 transition-transform duration-300 group-hover/btn:translate-x-1"
              strokeWidth={1.75}
            />
          </Link>
        </div>
      </section>
    </SiteShell>
  );
}
