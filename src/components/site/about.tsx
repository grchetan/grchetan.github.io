import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import {
  Code2,
  Coffee,
  Gauge,
  Globe,
  KeyRound,
  Search,
  ShieldCheck,
  Smartphone,
  Terminal,
} from "lucide-react";
import AnimatedBorderTrail from "@/components/ui/animated-border-trail";
import inkTexture from "@/assets/texture-ink.jpg";
import { Counter, RegMark, Reveal, Rule, Section, SectionHeading } from "@/components/site/primitives";
import { aboutParagraphs, aboutStats, education, services, techStack, workExperiences } from "@/data/portfolio";
import { TechIconCloud } from "@/components/mage-ui/icon/icon-cloud";
import { getLeetCodeStats } from "@/lib/leetcode.functions";
import { ExperienceTimeline } from "@/components/site/experience-timeline";

/* ---------------- About: editorial column set ---------------- */

export function About({ figure = "02" }: { figure?: string } = {}) {
  const { data: leetcodeData } = useQuery({
    queryKey: ["leetcode", "chetanprajapat07"],
    queryFn: () => getLeetCodeStats("chetanprajapat07"),
    staleTime: 30_000,
  });

  const stats = aboutStats.map((s) =>
    s.label === "LeetCode Solved" && leetcodeData?.total
      ? { ...s, value: leetcodeData.total }
      : s
  );

  return (
    <Section id="about">
      <div className="grid gap-12 lg:grid-cols-12 lg:gap-10">
        <div className="lg:col-span-7">
          <SectionHeading
            eyebrow="About"
            figure={figure}
            title="Building Modern Web Applications"
          />

          <div className="mt-10 grid gap-x-10 gap-y-6 sm:grid-cols-2">
            {aboutParagraphs.map((p, i) => (
              <Reveal key={i} delay={i * 0.06}>
                <p className="text-[0.98rem] leading-[1.8] text-ink-soft">
                  {p}
                </p>
              </Reveal>
            ))}
          </div>
        </div>

        {/* measurements table — breaks the margin on large screens */}
        <div className="lg:col-span-5 lg:-mr-6 lg:pt-24">
          <AnimatedBorderTrail
            duration="7s"
            trailSize="lg"
            trailColor="var(--chrome-2)"
            className="rounded-[var(--radius-lg)]"
            contentClassName="plate-tint relative p-6 sm:p-8"
          >
            <RegMark className="absolute right-4 top-4" />
            <span className="label">Key Statistics</span>
            <Rule className="mt-3" />
            <dl>
              {stats.map((s, i) => (
                <motion.div
                  key={s.label}
                  initial={{ opacity: 0, y: 10 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "-40px" }}
                  transition={{ duration: 0.6, delay: i * 0.05 }}
                  className="flex items-baseline justify-between gap-4 border-b border-ink/10 py-3.5 last:border-b-0"
                >
                  <dt className="caption">{s.label}</dt>
                  <dd className="font-display text-[1.6rem] leading-none text-ink">
                    <Counter to={s.value} suffix={s.suffix} />
                  </dd>
                </motion.div>
              ))}
            </dl>
          </AnimatedBorderTrail>
          <p className="caption mt-3 pl-1">Key metrics and verified project milestones.</p>
        </div>
      </div>
    </Section>
  );
}

/* ---------------- Tech stack: type specimen ---------------- */

const TECH_BRAND_SLUGS: Record<string, { slug: string; invertDark?: boolean }> = {
  React: { slug: "react" },
  JavaScript: { slug: "javascript" },
  HTML5: { slug: "html5" },
  CSS3: { slug: "css" },
  "Tailwind CSS": { slug: "tailwindcss" },
  "Node.js": { slug: "nodedotjs" },
  "Express.js": { slug: "express", invertDark: true },
  MongoDB: { slug: "mongodb" },
  MySQL: { slug: "mysql" },
  Firebase: { slug: "firebase" },
  Supabase: { slug: "supabase" },
  "Linux (Kali Linux)": { slug: "kalilinux" },
  Git: { slug: "git" },
  GitHub: { slug: "github", invertDark: true },
  Postman: { slug: "postman" },
  Figma: { slug: "figma" },
  Vercel: { slug: "vercel", invertDark: true },
  Netlify: { slug: "netlify" },
};

function TechMarqueeLogo({ name }: { name: string }) {
  const [imgFailed, setImgFailed] = useState(false);
  const brand = TECH_BRAND_SLUGS[name];

  if (brand && !imgFailed) {
    return (
      <img
        src={`https://cdn.simpleicons.org/${brand.slug}`}
        alt=""
        aria-hidden
        width={15}
        height={15}
        loading="lazy"
        decoding="async"
        onError={() => setImgFailed(true)}
        className={`size-[15px] shrink-0 object-contain ${
          brand.invertDark ? "dark:brightness-0 dark:invert" : ""
        }`}
      />
    );
  }

  const iconCls = "size-3.5 shrink-0 text-[var(--chrome-2)]";
  switch (name) {
    case "Java":
      return <Coffee className={iconCls} aria-hidden />;
    case "VS Code":
      return <Code2 className={iconCls} aria-hidden />;
    case "Linux (Kali Linux)":
      return <Terminal className={iconCls} aria-hidden />;
    case "REST APIs":
      return <Globe className={iconCls} aria-hidden />;
    case "JWT":
      return <KeyRound className={iconCls} aria-hidden />;
    case "Authentication":
      return <ShieldCheck className={iconCls} aria-hidden />;
    case "Responsive Design":
      return <Smartphone className={iconCls} aria-hidden />;
    case "SEO":
      return <Search className={iconCls} aria-hidden />;
    default:
      return <Gauge className={iconCls} aria-hidden />;
  }
}

export function TechStack({
  figure = "03",
  tint = true,
}: {
  figure?: string;
  tint?: boolean;
} = {}) {
  const marquee = techStack.flatMap((g) => g.items);

  return (
    <Section id="stack" tint={tint} className="py-20 md:py-28">
      <SectionHeading eyebrow="Skills" figure={figure} title="Technologies & Tools" />

      <div className="mt-14 grid gap-12 lg:grid-cols-12 lg:gap-10">
        <div className="space-y-10 lg:col-span-8">
          {techStack.map((group, gi) => (
            <div key={group.category} className="grid gap-4 lg:grid-cols-12 lg:gap-8">
              <div className="lg:col-span-4">
                <span className="label">{`0${gi + 1} / ${group.category}`}</span>
                <Rule className="mt-3 lg:mt-4" />
              </div>
              <div className="lg:col-span-8">
                <Reveal delay={gi * 0.04}>
                  <ul className="flex flex-wrap items-center gap-2.5">
                    {group.items.map((item) => (
                      <li
                        key={item}
                        className="rounded-xl border border-ink/10 bg-ink/[0.03] px-3.5 py-1.5 font-mono text-[11px] font-bold uppercase tracking-widest text-ink/80 shadow-sm transition-colors duration-200 hover:-translate-y-0.5 hover:border-violet-500/30 hover:bg-violet-500/5 hover:text-violet-600 dark:hover:text-violet-400"
                      >
                        {item}
                      </li>
                    ))}
                  </ul>
                </Reveal>
              </div>
            </div>
          ))}
        </div>

        <motion.div
          initial={{ opacity: 0, scale: 0.94 }}
          whileInView={{ opacity: 1, scale: 1 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
          className="lg:col-span-4"
        >
          <div className="sticky top-28">
            <span className="label">Interactive Stack Cloud</span>
            <Rule className="mt-3" />
            <TechIconCloud className="mt-6 flex w-full items-center justify-center" />
          </div>
        </motion.div>
      </div>


      {/* running foot: the same words with crisp brand logos, endless */}
      <div className="group relative mt-16 overflow-hidden border-y border-ink/15 py-3.5">
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-y-0 left-0 z-10 w-10 bg-gradient-to-r to-transparent ${
            tint ? "from-paper-tint" : "from-paper"
          }`}
        />
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-y-0 right-0 z-10 w-10 bg-gradient-to-l to-transparent ${
            tint ? "from-paper-tint" : "from-paper"
          }`}
        />
        <div className="marquee-track flex w-max gap-8 whitespace-nowrap group-hover:[animation-play-state:paused]">
          {[0, 1].map((dup) => (
            <div key={dup} className="flex items-center gap-8">
              {marquee.map((m) => (
                <span
                  key={`${dup}-${m}`}
                  className="inline-flex items-center gap-2 font-mono text-[0.7rem] font-medium uppercase tracking-[0.18em] text-muted-foreground transition-colors duration-200 hover:text-ink"
                >
                  <TechMarqueeLogo name={m} />
                  <span>{m}</span>
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>
    </Section>
  );
}

/* ---------------- Services: numbered index ---------------- */

export function Services({
  figure = "04",
  tint = false,
}: {
  figure?: string;
  tint?: boolean;
} = {}) {
  return (
    <Section id="services" tint={tint}>
      <img
        loading="lazy"
        decoding="async"
        aria-hidden
        src={inkTexture}
        alt=""
        width={1280}
        height={912}
        className="pointer-events-none absolute -right-48 top-8 hidden w-[38rem] rotate-[172deg] opacity-[0.12] mix-blend-screen [filter:invert(1)_hue-rotate(190deg)_saturate(1.6)_blur(1px)] lg:block"
      />

      <div className="relative grid gap-10 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <SectionHeading
            eyebrow="Services"
            figure={figure}
            title="Services Offered"
            description="Custom web development services tailored to your project requirements and business goals."
          />
        </div>

        <div className="lg:col-span-8 lg:pt-6">
          <Rule />
          <ul>
            {services.map((s, i) => (
              <motion.li
                key={s.title}
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-40px" }}
                transition={{ duration: 0.6, delay: (i % 4) * 0.04 }}
                className="group grid grid-cols-[2.6rem_minmax(0,1fr)] items-baseline gap-x-4 border-b border-ink/10 py-5 transition-colors hover:bg-ink/[0.035] sm:grid-cols-[3.4rem_minmax(0,18rem)_minmax(0,1fr)] sm:gap-x-6"
              >
                <span className="caption tracking-[0.2em]">{String(i + 1).padStart(2, "0")}</span>
                <h3 className="text-[1.35rem] leading-tight text-ink">{s.title}</h3>
                <p className="col-span-2 mt-1.5 text-[0.86rem] leading-relaxed text-muted-foreground sm:col-span-1 sm:mt-0">
                  {s.desc}
                </p>
              </motion.li>
            ))}
          </ul>
        </div>
      </div>
    </Section>
  );
}

/* ---------------- Education: timeline of schooling ---------------- */

export function Education({ figure = "04" }: { figure?: string } = {}) {
  return (
    <Section id="education" className="pt-0">
      <SectionHeading
        eyebrow="Education"
        figure={figure}
        title="Education & Background"
        description="Academic education and practical technical training in software engineering."
      />

      <div className="mt-12 grid gap-4 lg:grid-cols-2">
        {education.map((e, i) => (
          <motion.article
            key={e.degree}
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ duration: 0.6, delay: i * 0.07, ease: [0.16, 1, 0.3, 1] }}
            className="plate-tint relative p-6 sm:p-7"
          >
            <RegMark className="absolute right-4 top-4" />
            <span className="label">{e.years}</span>
            <h3 className="mt-4 text-[1.25rem] leading-tight text-ink">{e.degree}</h3>
            <p className="mt-2 font-mono text-[0.72rem] uppercase tracking-[0.14em] text-ink-soft">{e.school}</p>
            <Rule className="mt-4" />
            <p className="mt-4 text-[0.9rem] leading-[1.75] text-ink-soft">{e.note}</p>
          </motion.article>
        ))}
      </div>
    </Section>
  );
}

/* ---------------- Work Experience: scroll-moving car timeline ---------------- */

export function WorkExperienceSection({ figure = "02" }: { figure?: string } = {}) {
  return <ExperienceTimeline figure={figure} />;
}
