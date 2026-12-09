import { Link } from 'react-router'
import { PageIntro } from '@/components/brand/PageIntro'
import { Button } from '@/components/ui/button'

interface Member {
  name: string
  initials: string
  role: string
  owns: string[]
  github: string
  linkedin: string
}

// Roles and areas from the repository's ownership table.
const team: Member[] = [
  {
    name: 'Jiawei Zhou',
    initials: 'JZ',
    role: 'Tech lead',
    owns: ['Risk engine', 'Payment gateway', 'Infrastructure and CI/CD', 'Releases'],
    github: 'AlbertChow1997',
    linkedin: 'albertchowie',
  },
  {
    name: 'Jiajun Xiao',
    initials: 'JX',
    role: 'Frontend engineer',
    owns: ['Website and web app', 'Design system', 'Accessibility'],
    github: 'jiajunxiao-work',
    linkedin: 'jiajun-work',
  },
  {
    name: 'Zheng Liu',
    initials: 'ZL',
    role: 'Machine learning engineer',
    owns: ['ML scorer', 'Model training and evaluation', 'LLM insights (proposed)'],
    github: 'zliu-59',
    linkedin: 'laura-liu-8bb530364',
  },
]

const practices = [
  'Design docs and ADRs before code',
  'Contracts first: OpenAPI and AsyncAPI',
  'Small pull requests, each reviewed by a teammate',
  'CI on every change, infrastructure as code',
  'Runbooks and an operational readiness review before release',
  'Accessibility to WCAG 2.1 AA',
]

export function AboutPage() {
  return (
    <>
      <PageIntro eyebrow="About us" title="Three engineers, one payment platform">
        <p>
          We built Sentinel Pay to practise how a product team ships a real system: from design
          review to a deployed, observable service.
        </p>
      </PageIntro>

      <section aria-labelledby="team-heading" className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <h2 id="team-heading" className="text-3xl font-bold tracking-tighter sm:text-4xl">
          The team
        </h2>
        <ul className="mt-10 grid gap-6 md:grid-cols-3">
          {team.map((member) => (
            <li key={member.name} className="flex flex-col rounded-2xl border bg-card p-8">
              <span
                aria-hidden="true"
                className="flex size-14 items-center justify-center rounded-full bg-gradient-to-br from-brand to-highlight text-lg font-semibold text-brand-foreground"
              >
                {member.initials}
              </span>
              <h3 className="mt-5 text-xl font-semibold">{member.name}</h3>
              <p className="text-sm font-medium text-brand">{member.role}</p>
              <ul className="mt-4 flex-1 space-y-1 text-sm text-muted-foreground">
                {member.owns.map((area) => (
                  <li key={area}>{area}</li>
                ))}
              </ul>
              <div className="mt-6 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                <a
                  href={`https://github.com/${member.github}`}
                  aria-label={`GitHub profile of ${member.name} (opens in a new tab)`}
                  className="font-medium underline underline-offset-4"
                  rel="noreferrer"
                  target="_blank"
                >
                  GitHub
                </a>
                <a
                  href={`https://www.linkedin.com/in/${member.linkedin}/`}
                  aria-label={`LinkedIn profile of ${member.name} (opens in a new tab)`}
                  className="font-medium underline underline-offset-4"
                  rel="noreferrer"
                  target="_blank"
                >
                  LinkedIn
                </a>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="story-heading" className="border-y bg-muted">
        <div className="mx-auto grid max-w-6xl gap-10 border-x px-4 py-20 sm:px-8 lg:grid-cols-2">
          <div>
            <h2 id="story-heading" className="text-3xl font-bold tracking-tighter sm:text-4xl">
              The story
            </h2>
            <div className="mt-6 space-y-4 text-muted-foreground">
              <p>
                Sentinel Pay started as a risk engine: rules and a machine-learning model that score
                a payment and explain the result. It grew into a small payment platform with a
                gateway, an event stream, an analyst review queue and an advisory AI summary.
              </p>
              <p>
                We run it like an enterprise team would, on a deliberately small AWS footprint, and
                we write down every decision so others can follow the reasoning.
              </p>
            </div>
          </div>
          <div>
            <h2 className="text-xs font-semibold tracking-widest text-muted-foreground uppercase">
              How we work
            </h2>
            <ul className="mt-6 divide-y border-y">
              {practices.map((practice) => (
                <li key={practice} className="py-3">
                  {practice}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="mx-auto flex max-w-6xl flex-col items-start gap-4 px-4 py-20 sm:px-6">
        <p className="text-lg">See what we built.</p>
        <Button asChild size="lg">
          <Link to="/sample">Try the sample</Link>
        </Button>
      </section>
    </>
  )
}
