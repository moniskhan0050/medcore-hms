import {
  Activity,
  ArrowRight,
  BarChart3,
  BedDouble,
  CalendarCheck,
  ChevronDown,
  ClipboardList,
  FlaskConical,
  HeartPulse,
  Pill,
  Receipt,
  Stethoscope,
  UserRound,
} from 'lucide-react';
import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Logo, LogoMark } from '@/components/shared/logo';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: { absolute: 'MedCore HMS · Hospital management, one workspace' } };

const STEPS = [
  ['Book', 'Receptionist or patient', 'Choose a doctor and a free time. The same slot can never be booked twice.'],
  ['Consult', 'Doctor', 'The doctor records vitals, the diagnosis and the treatment plan in the patient’s record.'],
  ['Lab tests', 'Lab technician', 'Results are checked against normal ranges and approved before the patient sees them.'],
  ['Medicines', 'Pharmacist', 'Medicines are given from stock that has not expired. Expired stock is blocked.'],
  ['Bill', 'Accountant', 'All charges go on one bill, paid online, in cash or through insurance.'],
] as const;

const SERVICES = [
  [CalendarCheck, 'Appointments', 'Reception, patients', 'Book, reschedule and cancel visits. Reminders go out a day and an hour before.'],
  [ClipboardList, 'Patient records', 'Doctors, nurses', 'Vitals, diagnoses, allergies and vaccinations in one record. Saved notes can’t be changed.'],
  [FlaskConical, 'Laboratory', 'Lab technicians', 'Order tests, enter results and share approved reports as PDFs.'],
  [Pill, 'Pharmacy', 'Pharmacists', 'Dispense prescriptions and get alerts when stock is low or about to expire.'],
  [Receipt, 'Billing', 'Accountants', 'One bill for consultation, tests, medicines and room stay.'],
  [BedDouble, 'Wards & beds', 'Nurses', 'See which beds are free and write nursing notes for admitted patients.'],
  [UserRound, 'Patient portal', 'Patients', 'Patients see their own appointments, reports, prescriptions and bills.'],
  [BarChart3, 'Reports', 'Admins', 'Today’s visits, bed occupancy, pending tests, low stock and monthly revenue.'],
] as const;

const DEMO_ROLES = ['Admin', 'Doctor', 'Nurse', 'Reception', 'Lab', 'Pharmacy', 'Accounts', 'Patient'] as const;

const FAQ = [
  [
    'What is MedCore HMS?',
    'Software a hospital uses to manage appointments, patient records, lab tests, medicines and bills in one place.',
  ],
  [
    'Who can use it?',
    'Nine roles: super admin, hospital admin, doctor, nurse, receptionist, lab technician, pharmacist, accountant and patient. Each one sees only the screens for their job.',
  ],
  [
    'Is the demo data real?',
    'No. The demo uses made-up sample data for two hospitals: CityCare in Bengaluru and Sunrise in Pune.',
  ],
  [
    'Is patient data kept safe?',
    'Each hospital’s data is kept separate, diagnoses are encrypted, and every change is recorded with who made it and when.',
  ],
  [
    'Can patients sign up on their own?',
    'Yes. Patients register with their email, then book appointments and see their own records and bills.',
  ],
] as const;

/** Frosted round chip used for the decorative icons floating around the hero card. */
function Bubble({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <span
      className={cn(
        'absolute z-10 hidden h-12 w-12 items-center justify-center rounded-full border border-white/80 bg-white/60 text-foreground/70 shadow-pop backdrop-blur-md md:flex [&_svg]:h-[18px] [&_svg]:w-[18px]',
        className,
      )}
    >
      {children}
    </span>
  );
}

function SectionHeading({ title, sub }: { title: string; sub: string }) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <h2 className="text-3xl font-medium tracking-[-0.02em] sm:text-[34px]">{title}</h2>
      <p className="mt-3 text-[16px] leading-relaxed text-foreground/65">{sub}</p>
    </div>
  );
}

export default async function Home() {
  const signedIn = (await cookies()).has('at');
  const primary = signedIn
    ? { href: '/dashboard', label: 'Go to dashboard' }
    : { href: '/login', label: 'Open the live demo' };
  const navLink = 'text-foreground/70 transition-colors hover:text-foreground';

  return (
    // Large monitors (4K/8K after OS scaling) get the whole page scaled up instead of a narrow column.
    <div className="min-h-screen overflow-x-clip bg-[#e4e8f6] text-foreground min-[1920px]:[zoom:1.25] min-[2560px]:[zoom:1.5] min-[3200px]:[zoom:2]">
      <header className="mx-auto flex h-20 max-w-6xl items-center gap-8 px-4 sm:px-8">
        <Link href="/" className="rounded-md" aria-label="MedCore HMS home">
          <Logo />
        </Link>
        <nav className="ml-auto hidden items-center gap-7 text-[13px] font-medium md:flex" aria-label="Sections">
          <a href="#how-it-works" className={navLink}>
            How it works
          </a>
          <a href="#services" className={navLink}>
            Services
          </a>
          <a href="#demo" className={navLink}>
            Try the demo
          </a>
          <a href="#faq" className={navLink}>
            FAQ
          </a>
        </nav>
        <Button
          className="ml-auto h-10 rounded-full border border-white/80 bg-white/60 px-5 text-foreground shadow-card backdrop-blur-md hover:bg-white md:ml-0"
          asChild
        >
          <Link href={primary.href}>{signedIn ? 'Dashboard' : 'Sign in'}</Link>
        </Button>
      </header>

      <main>
        <section className="mx-auto max-w-6xl px-4 pb-24 pt-8 sm:px-8 sm:pt-12">
          <div className="animate-fade-up text-center">
            <p className="text-[14px] font-medium text-foreground/60">Hospital management software</p>
            <h1 className="mx-auto mt-4 max-w-3xl text-[36px] font-medium leading-[1.08] tracking-[-0.03em] sm:text-[52px]">
              Run your whole hospital from one simple system
            </h1>
            <p className="mx-auto mt-5 max-w-xl text-[16px] leading-relaxed text-foreground/65 sm:text-[17px]">
              Book appointments, keep patient records, run the lab and pharmacy, and send bills, all in one
              place. Every staff member sees only the work that is theirs.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Button
                size="lg"
                className="h-12 rounded-full bg-foreground px-7 text-background shadow-pop hover:bg-foreground/90"
                asChild
              >
                <Link href={primary.href}>
                  {primary.label} <ArrowRight />
                </Link>
              </Button>
              <Button
                size="lg"
                className="h-12 rounded-full border border-white/80 bg-white/60 px-7 text-foreground shadow-card backdrop-blur-md hover:bg-white"
                asChild
              >
                <a href="#how-it-works">How it works</a>
              </Button>
            </div>
          </div>

          <div className="relative mt-16 sm:mt-20">
            <div aria-hidden>
              <Bubble className="-top-14 left-[22%]">
                <Stethoscope />
              </Bubble>
              <span className="absolute -top-12 right-[22%] z-10 hidden h-14 w-14 items-center justify-center rounded-full border-4 border-white bg-[#f6d8c4] text-[#8a4b2a] shadow-pop md:flex">
                <UserRound className="h-6 w-6" />
              </span>
              <Bubble className="-right-6 bottom-[22%]">
                <UserRound />
              </Bubble>
              <Bubble className="-bottom-16 right-[14%]">
                <Activity />
              </Bubble>
              <Bubble className="-left-5 bottom-6">
                <HeartPulse />
              </Bubble>
            </div>

            <div className="relative h-[340px] overflow-hidden rounded-[28px] border border-white/80 bg-white/55 shadow-[0_40px_90px_-40px_rgba(37,56,140,0.45)] backdrop-blur-xl sm:h-[432px] lg:h-[460px]">
              {/* Illustration only: sample cards around the headline word carry no information. */}
              <div aria-hidden>
                <span className="absolute -left-16 top-[18%] h-64 w-64 rounded-full bg-[#3654c8]/70 blur-3xl" />
                <span className="absolute -bottom-20 right-[4%] h-60 w-60 rounded-full bg-[#7b93e6]/50 blur-3xl" />
                <span className="absolute -right-10 top-4 h-40 w-40 rounded-full bg-[#9fb1f0]/50 blur-3xl" />

                <div className="relative flex items-center gap-6 px-5 py-5 text-[13px] sm:px-8">
                  <span className="flex items-center gap-2 font-semibold">
                    <LogoMark className="h-6 w-6" /> MedCore
                  </span>
                  <span className="mx-auto hidden gap-10 font-medium text-foreground/70 sm:flex">
                    <span>Patients</span>
                    <span>Doctors</span>
                    <span>Laboratory</span>
                  </span>
                  <span className="ml-auto rounded-full bg-primary px-5 py-2 font-medium text-primary-foreground shadow-pop sm:ml-0">
                    Book visit
                  </span>
                </div>

                <span className="absolute right-[7%] top-[24%] hidden h-11 w-11 items-center justify-center rounded-full border border-white bg-white/70 text-foreground/70 shadow-pop sm:flex">
                  <Pill className="h-[18px] w-[18px]" />
                </span>

                <p className="absolute inset-x-0 top-[30%] text-center text-[clamp(56px,15vw,172px)] font-medium leading-none tracking-[-0.05em]">
                  Healthcare
                </p>

                <div className="absolute bottom-[14%] left-[6%] hidden sm:block">
                  <div className="w-28 rounded-2xl border border-white bg-white/85 p-4 shadow-pop">
                    <p className="text-[11px] font-medium text-foreground/60">Next visit</p>
                    <p className="mt-1 font-mono text-[13px]">10:30 AM</p>
                    <span className="mt-3 flex gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-foreground" />
                      <span className="h-2 w-2 rounded-full bg-[#7b93e6]" />
                    </span>
                  </div>
                  <div className="absolute -right-24 top-4 w-28 rounded-2xl bg-foreground p-4 text-background shadow-pop">
                    <p className="text-[11px] text-background/70">Beds free</p>
                    <p className="mt-1 font-mono text-[13px]">12 of 40</p>
                  </div>
                </div>

                <div className="absolute bottom-[11%] right-[5%] hidden w-52 rounded-2xl border border-white bg-white/80 p-4 shadow-pop lg:block">
                  <p className="text-[12px] font-medium">Lab result ready</p>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-foreground/60">
                    HbA1c 5.4%, within range. Approved and shared with the patient.
                  </p>
                </div>
              </div>

              <Link
                href={primary.href}
                className="group absolute bottom-[9%] left-1/2 flex w-[min(360px,88%)] -translate-x-1/2 items-center gap-3 rounded-full border border-white bg-white/90 py-2 pl-5 pr-2 text-[12px] shadow-pop transition-shadow hover:shadow-frame"
              >
                <span className="whitespace-nowrap font-medium">Book an appointment</span>
                <span className="h-px flex-1 bg-foreground/25" aria-hidden />
                <span className="hidden whitespace-nowrap text-foreground/60 sm:inline">Try it in the demo</span>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition-transform group-hover:translate-x-0.5">
                  <ArrowRight className="h-4 w-4" aria-hidden />
                </span>
              </Link>
            </div>
          </div>
        </section>

        <section id="how-it-works" className="mx-auto max-w-6xl scroll-mt-8 px-4 pb-24 sm:px-8">
          <SectionHeading
            title="How a patient visit works"
            sub="One visit passes through five desks. Each desk picks up the same record where the last one left it."
          />
          <ol className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {STEPS.map(([title, who, body], i) => (
              <li key={title} className="rounded-2xl bg-white p-5 shadow-card">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-muted font-mono text-[13px] text-foreground/70">
                  {i + 1}
                </span>
                <h3 className="mt-4 text-[15px] font-medium">{title}</h3>
                <p className="mt-1 text-[12px] text-foreground/55">{who}</p>
                <p className="mt-2.5 text-[13px] leading-relaxed text-foreground/60">{body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="services" className="mx-auto max-w-6xl scroll-mt-8 px-4 pb-24 sm:px-8">
          <SectionHeading
            title="Our services"
            sub="Eight parts that work together. Each card shows who uses it."
          />
          <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {SERVICES.map(([Icon, title, who, body]) => (
              <li key={title} className="flex flex-col rounded-2xl bg-white p-5 shadow-card">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-accent text-primary ring-1 ring-primary/15">
                  <Icon className="h-4 w-4" aria-hidden />
                </span>
                <h3 className="mt-4 text-[15px] font-medium">{title}</h3>
                <p className="mt-2 flex-1 text-[13px] leading-relaxed text-foreground/60">{body}</p>
                <p className="mt-4 border-t pt-3 text-[12px] text-foreground/55">
                  Used by <span className="font-medium text-foreground/80">{who}</span>
                </p>
              </li>
            ))}
          </ul>
        </section>

        <section id="demo" className="mx-auto max-w-6xl scroll-mt-8 px-4 pb-24 sm:px-8">
          <div className="rounded-[28px] border border-white/80 bg-white/55 p-6 shadow-[0_40px_90px_-40px_rgba(37,56,140,0.35)] backdrop-blur-xl sm:p-10">
            <SectionHeading title="Try it in 3 steps" sub="No sign-up needed. The demo is ready with sample data." />
            <ol className="mt-10 grid gap-4 lg:grid-cols-3">
              <li className="rounded-2xl bg-white p-5 shadow-card">
                <span className="font-mono text-[12px] text-foreground/50">Step 1</span>
                <h3 className="mt-1 text-[15px] font-medium">Open the demo</h3>
                <p className="mt-2 text-[13px] leading-relaxed text-foreground/60">
                  Click the button below. It takes you to the sign-in page.
                </p>
              </li>
              <li className="rounded-2xl bg-white p-5 shadow-card">
                <span className="font-mono text-[12px] text-foreground/50">Step 2</span>
                <h3 className="mt-1 text-[15px] font-medium">Pick a role</h3>
                <p className="mt-2 text-[13px] leading-relaxed text-foreground/60">
                  On the sign-in page, click one of these role buttons. The email and password fill in for
                  you.
                </p>
                <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Demo roles">
                  {DEMO_ROLES.map((r) => (
                    <li key={r} className="rounded-md border bg-muted/40 px-2 py-1 text-[12px] font-medium">
                      {r}
                    </li>
                  ))}
                </ul>
              </li>
              <li className="rounded-2xl bg-white p-5 shadow-card">
                <span className="font-mono text-[12px] text-foreground/50">Step 3</span>
                <h3 className="mt-1 text-[15px] font-medium">Look around</h3>
                <p className="mt-2 text-[13px] leading-relaxed text-foreground/60">
                  Each role opens its own dashboard. Switch roles any time to see the same visit from another
                  desk.
                </p>
              </li>
            </ol>
            <div className="mt-8 flex flex-col items-center gap-3">
              <Button
                size="lg"
                className="h-12 rounded-full bg-foreground px-7 text-background shadow-pop hover:bg-foreground/90"
                asChild
              >
                <Link href={primary.href}>
                  {primary.label} <ArrowRight />
                </Link>
              </Button>
              <p className="text-[13px] text-foreground/55">
                Password for every demo account: <span className="font-mono text-foreground/80">MedCore@123</span>
              </p>
            </div>
          </div>
        </section>

        <section id="faq" className="mx-auto max-w-3xl scroll-mt-8 px-4 pb-24 sm:px-8">
          <SectionHeading title="Common questions" sub="Short answers to what people ask first" />
          <div className="mt-10 space-y-3">
            {FAQ.map(([q, a]) => (
              <details key={q} className="group rounded-2xl bg-white shadow-card">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-2xl px-5 py-4 text-[15px] font-medium [&::-webkit-details-marker]:hidden">
                  {q}
                  <ChevronDown
                    className="h-4 w-4 shrink-0 text-foreground/50 transition-transform group-open:rotate-180"
                    aria-hidden
                  />
                </summary>
                <p className="px-5 pb-5 text-[14px] leading-relaxed text-foreground/65">{a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>

      <footer id="contact" className="mx-auto max-w-6xl px-4 sm:px-8">
        <div className="grid gap-10 border-t border-foreground/10 py-12 sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-foreground/10 [&>div]:lg:px-8 [&>div:first-child]:lg:pl-0">
          <div>
            <h2 className="text-lg font-medium">About</h2>
            <Logo className="mt-5" />
            <p className="mt-3 text-[13px] leading-relaxed text-foreground/60">
              A portfolio project: hospital management for appointments, patient records, lab, pharmacy and
              billing.
            </p>
          </div>
          <div>
            <h2 className="text-lg font-medium">Get started</h2>
            <ul className="mt-5 space-y-2.5 text-[13px] text-foreground/70">
              <li>
                <Link href="/login" className="hover:text-foreground">
                  Sign in
                </Link>
              </li>
              <li>
                <Link href="/register" className="hover:text-foreground">
                  Register as a patient
                </Link>
              </li>
              <li>
                <Link href="/forgot-password" className="hover:text-foreground">
                  Forgot password
                </Link>
              </li>
            </ul>
          </div>
          <div>
            <h2 className="text-lg font-medium">Demo hospitals</h2>
            <ul className="mt-5 space-y-2.5 text-[13px] text-foreground/70">
              <li>CityCare · Bengaluru</li>
              <li>Sunrise · Pune</li>
            </ul>
          </div>
          <div>
            <h2 className="text-lg font-medium">Built with</h2>
            <p className="mt-5 text-[13px] leading-relaxed text-foreground/70">
              Next.js · NestJS · PostgreSQL · Prisma · Redis · Socket.IO · Stripe & Razorpay
            </p>
          </div>
        </div>
        <div className="flex flex-col gap-3 border-t border-foreground/10 py-6 text-[13px] text-foreground/60 sm:flex-row sm:justify-between">
          <p>© 2026 MedCore HMS</p>
          <div className="flex gap-5">
            <Link href="/login" className="hover:text-foreground">
              Sign in
            </Link>
            <Link href="/register" className="hover:text-foreground">
              Register
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
