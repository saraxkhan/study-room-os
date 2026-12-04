import Link from 'next/link';
import {
  ArrowRight,
  Brain,
  Clock,
  FileText,
  Lock,
  Mic,
  PenTool,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Logo } from '@/components/Logo';
import { ThemeToggle } from '@/components/ThemeToggle';

const FAQS = [
  {
    q: 'Do friends need an account to join my study room?',
    a: 'No. Share your private invite link (/r/...) and friends can click "Continue as Guest" to join in seconds, or sign in with a magic link.',
  },
  {
    q: 'How does AI transcription handle privacy?',
    a: 'Room transcription defaults to OFF. When an owner enables it and starts a transcription session, every participant sees a consent dialog. Declining sends zero audio. Audio is processed in memory during breaks only and never stored.',
  },
  {
    q: 'Is focus-mode auto-mute strictly enforced on the server?',
    a: 'Focus-mode muting is currently client-enforced via the LiveKit SDK during running focus blocks. It keeps well-intentioned groups distraction-free, though a modified client could bypass it.',
  },
  {
    q: 'Why does the whiteboard or notes take a moment to wake up sometimes?',
    a: 'When hosted on $0 free tiers (such as Render Free for the WebSocket collab server), idle servers sleep after ~15 minutes and take up to ~50 seconds on the first reconnect.',
  },
];

export default function LandingPage() {
  return (
    <div className="bg-bg text-fg flex min-h-dvh flex-col">
      <header className="border-border/40 bg-surface/60 sticky top-0 z-40 border-b backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Logo href="/" />
          <div className="flex items-center gap-2 sm:gap-3">
            <Link href="/login">
              <Button variant="ghost" size="sm">
                Sign In
              </Button>
            </Link>
            <Link href="/dashboard">
              <Button variant="primary" size="sm">
                Create a Room <ArrowRight className="ml-1 size-4" />
              </Button>
            </Link>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero */}
        <section className="relative overflow-hidden py-20 sm:py-28">
          <div className="bg-grid bg-grid-fade pointer-events-none absolute inset-0" />
          <div className="relative mx-auto max-w-5xl px-4 text-center sm:px-6">
            <div className="border-border bg-surface/70 text-muted mb-6 inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs backdrop-blur-sm">
              <span className="bg-break size-2 animate-pulse rounded-full" />
              <span>Private study rooms for long-distance friends &amp; study groups</span>
            </div>

            <h1 className="mx-auto max-w-3xl text-4xl font-extrabold leading-tight tracking-tight sm:text-6xl">
              Study with friends, <br />
              <span className="text-gradient">even when you&apos;re not in the same city.</span>
            </h1>

            <p className="text-muted mx-auto mt-6 max-w-2xl text-base leading-relaxed sm:text-lg">
              A calm, distraction-free virtual room with a server-synced Pomodoro timer, shared
              whiteboard, collaborative notes, focus-mode voice chat, and consent-first AI
              flashcards.
            </p>

            <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
              <Link href="/dashboard">
                <Button variant="primary" size="lg" className="h-12 px-8 text-base">
                  Create a Room <ArrowRight className="ml-2 size-5" />
                </Button>
              </Link>
              <Link href="/login">
                <Button variant="outline" size="lg" className="h-12 px-8 text-base">
                  Sign In with Magic Link
                </Button>
              </Link>
            </div>

            {/* Demo Preview Card */}
            <div className="panel border-border-strong mx-auto mt-14 max-w-4xl overflow-hidden p-4 text-left sm:p-6">
              <div className="border-border/60 flex items-center justify-between border-b pb-3">
                <div className="flex items-center gap-2">
                  <span className="bg-danger/70 size-2.5 rounded-full" />
                  <span className="bg-warn/70 size-2.5 rounded-full" />
                  <span className="bg-break/70 size-2.5 rounded-full" />
                  <span className="text-muted ml-2 font-mono text-xs">
                    ROOM · ALGORITHMS MIDTERM PREP
                  </span>
                </div>
                <span className="text-break font-mono text-[11px]">SYNC: CONNECTED</span>
              </div>
              <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
                <div className="border-border/60 bg-surface-2 rounded-lg border p-4">
                  <p className="label-mono">Focus Block · Cycle 2</p>
                  <p className="text-accent mt-2 font-mono text-3xl font-bold">24:18</p>
                  <p className="text-muted mt-2 text-xs">
                    Mics muted during focus. Voice unlocks automatically at break.
                  </p>
                </div>
                <div className="border-border/60 bg-surface-2 rounded-lg border p-4 md:col-span-2">
                  <p className="label-mono">Shared Notes + Whiteboard (Yjs CRDT)</p>
                  <p className="text-fg/90 mt-2 text-sm">
                    • Dijkstra vs Bellman-Ford: negative edge weights require Bellman-Ford (O(VE)).
                  </p>
                  <p className="text-muted mt-1 text-xs">
                    End the session to turn notes, board labels, and optional break transcripts into
                    spaced-repetition flashcards.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section className="border-border/40 bg-surface/20 border-t py-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mb-12 text-center">
              <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">How it works</h2>
              <p className="text-muted mt-2 text-sm sm:text-base">
                Open a room in seconds and build a consistent study habit together.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
              {[
                {
                  step: '01',
                  title: 'Share one private link',
                  desc: 'Create a room and send the invite link. Friends can join immediately as guests or sign in to keep streaks and flashcards.',
                },
                {
                  step: '02',
                  title: 'Focus in synced blocks',
                  desc: 'Run a server-authoritative Pomodoro timer. Sketch on the whiteboard, take shared notes, and talk during breaks.',
                },
                {
                  step: '03',
                  title: 'Review with SM-2 flashcards',
                  desc: 'End the session for a structured summary, key concepts, action items, and flashcards ready for spaced repetition.',
                },
              ].map((item) => (
                <div key={item.step} className="panel space-y-2 p-6">
                  <span className="text-accent font-mono text-xs font-semibold">
                    STEP {item.step}
                  </span>
                  <h3 className="text-lg font-semibold">{item.title}</h3>
                  <p className="text-muted text-sm">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Features */}
        <section className="border-border/40 border-t py-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mb-12 text-center">
              <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
                Everything you need to focus together
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              <FeatureCard
                icon={<Clock className="size-5" />}
                tone="text-accent bg-accent-soft border-accent/20"
                title="Synced Pomodoro Timer"
                desc="Server-authoritative timer with clock-skew compensation so everyone stays on the exact same second."
              />
              <FeatureCard
                icon={<PenTool className="size-5" />}
                tone="text-cyan bg-cyan-soft border-cyan/20"
                title="Shared Whiteboard"
                desc="Real-time tldraw canvas synced via Yjs with live collaborator cursors and a lightweight canvas fallback."
              />
              <FeatureCard
                icon={<FileText className="size-5" />}
                tone="text-break bg-break-soft border-break/20"
                title="Collaborative Notes"
                desc="Tiptap rich-text notes with task lists, code blocks, live cursors, and Split View beside the whiteboard."
              />
              <FeatureCard
                icon={<Mic className="size-5" />}
                tone="text-warn bg-warn/10 border-warn/20"
                title="Voice Chat & Focus Mode"
                desc="WebRTC audio via LiveKit with focus-mode auto-mute during focus blocks (client-enforced)."
              />
              <FeatureCard
                icon={<Sparkles className="size-5" />}
                tone="text-accent bg-accent-soft border-accent/20"
                title="Consent-First AI Reports"
                desc="Summarizes notes, whiteboard labels, and optional break-time transcripts into structured study reports."
              />
              <FeatureCard
                icon={<Brain className="size-5" />}
                tone="text-danger bg-danger-soft border-danger/20"
                title="Spaced Repetition (SM-2)"
                desc="Review extracted flashcards with keyboard shortcuts, undo support, and 26-week focus heatmaps."
              />
            </div>
          </div>
        </section>

        {/* Privacy & Trust */}
        <section className="border-border/40 bg-surface/20 border-t py-16">
          <div className="mx-auto max-w-5xl px-4 sm:px-6">
            <div className="panel grid grid-cols-1 gap-6 p-8 md:grid-cols-2">
              <div className="space-y-3">
                <div className="text-break inline-flex items-center gap-2 text-sm font-semibold">
                  <ShieldCheck className="size-5" />
                  <span>Privacy by Default</span>
                </div>
                <h2 className="text-2xl font-bold tracking-tight">
                  Your voice is never recorded without explicit consent.
                </h2>
                <p className="text-muted text-sm leading-relaxed">
                  AI transcription is off by default on every room. When enabled, every member gets
                  a clear Allow / Decline prompt. Declined participants send zero audio. Audio
                  chunks are transcribed in memory and discarded immediately.
                </p>
              </div>
              <div className="border-border/60 bg-surface-2 text-muted space-y-3 rounded-lg border p-5 text-sm">
                <div className="text-fg flex items-center gap-2 font-medium">
                  <Lock className="text-accent size-4" />
                  <span>Row-Level Security &amp; Honest Limits</span>
                </div>
                <ul className="list-disc space-y-2 pl-4 text-xs leading-relaxed">
                  <li>Every Postgres table enforces Row-Level Security by room membership.</li>
                  <li>Focus-mode mic muting is client-enforced via the LiveKit client SDK.</li>
                  <li>
                    App boots cleanly even when optional AI/voice keys are omitted (features degrade
                    gracefully).
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="border-border/40 border-t py-16">
          <div className="mx-auto max-w-4xl space-y-6 px-4 sm:px-6">
            <h2 className="text-center text-2xl font-bold tracking-tight">FAQ</h2>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {FAQS.map((item) => (
                <div key={item.q} className="panel space-y-2 p-5">
                  <h3 className="text-fg text-sm font-semibold">{item.q}</h3>
                  <p className="text-muted text-xs leading-relaxed">{item.a}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-border/40 bg-surface/30 border-t py-8">
        <div className="text-muted mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 text-xs sm:flex-row sm:px-6">
          <p>© {new Date().getFullYear()} Study Room OS. Free-tier deployable.</p>
          <div className="flex items-center gap-6">
            <Link href="/login" className="hover:text-fg transition-colors">
              Sign In
            </Link>
            <Link href="/dashboard" className="hover:text-fg transition-colors">
              Dashboard
            </Link>
            <Link href="/study" className="hover:text-fg transition-colors">
              Study Cards
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

function FeatureCard({
  icon,
  tone,
  title,
  desc,
}: {
  icon: React.ReactNode;
  tone: string;
  title: string;
  desc: string;
}) {
  return (
    <div className="panel space-y-3 p-6">
      <div className={`flex size-10 items-center justify-center rounded-lg border ${tone}`}>
        {icon}
      </div>
      <h3 className="text-lg font-semibold">{title}</h3>
      <p className="text-muted text-sm">{desc}</p>
    </div>
  );
}
