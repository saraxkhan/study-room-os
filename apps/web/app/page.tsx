import Link from 'next/link';
import { ArrowRight, Clock, PenTool, FileText, Mic, Sparkles, Brain } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function LandingPage() {
  return (
    <div className="bg-bg text-fg flex min-h-dvh flex-col">
      {/* Navigation */}
      <header className="border-border/40 bg-surface/40 sticky top-0 z-50 border-b backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2">
            <div className="bg-accent/20 border-accent/40 text-accent flex h-8 w-8 items-center justify-center rounded-lg border font-mono font-bold">
              SR
            </div>
            <span className="text-lg font-bold tracking-tight">Study Room OS</span>
          </div>
          <div className="flex items-center gap-3">
            <Link href="/login">
              <Button variant="ghost" size="sm">
                Sign In
              </Button>
            </Link>
            <Link href="/dashboard">
              <Button variant="primary" size="sm">
                Open Dashboard <ArrowRight className="ml-1 h-4 w-4" />
              </Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <main className="flex-1">
        <section className="relative overflow-hidden py-24 sm:py-32">
          <div className="mx-auto max-w-5xl px-4 text-center sm:px-6">
            <div className="border-border text-muted bg-surface/50 mb-8 inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs backdrop-blur-sm">
              <span className="bg-break h-2 w-2 animate-pulse rounded-full" />
              <span>Virtual study room for college & exam-prep groups</span>
            </div>

            <h1 className="text-fg mx-auto max-w-3xl text-4xl font-extrabold leading-tight tracking-tight sm:text-6xl">
              Study with friends, <br />
              <span className="from-accent via-cyan to-break bg-gradient-to-r bg-clip-text text-transparent">
                even when you&apos;re not in the same city.
              </span>
            </h1>

            <p className="text-muted mx-auto mt-6 max-w-2xl text-lg leading-relaxed sm:text-xl">
              Real-time whiteboard, collaborative notes, server-synced Pomodoro timer, focus mode
              voice chat, and AI flashcards.
            </p>

            <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
              <Link href="/dashboard">
                <Button variant="primary" size="lg" className="h-12 px-8 text-base">
                  Start Studying Now <ArrowRight className="ml-2 h-5 w-5" />
                </Button>
              </Link>
              <Link href="/login">
                <Button variant="outline" size="lg" className="h-12 px-8 text-base">
                  Sign In with Magic Link
                </Button>
              </Link>
            </div>
          </div>
        </section>

        {/* Feature Grid */}
        <section className="border-border/40 bg-surface/20 border-t py-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mb-16 text-center">
              <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
                Everything you need to focus together
              </h2>
              <p className="text-muted mt-2 text-sm sm:text-base">
                Built with real-time CRDTs, server-authoritative state, and low-latency audio.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              <div className="panel space-y-3 p-6">
                <div className="bg-accent/10 border-accent/20 text-accent flex h-10 w-10 items-center justify-center rounded-lg border">
                  <Clock className="h-5 w-5" />
                </div>
                <h3 className="text-lg font-semibold">Synced Pomodoro Timer</h3>
                <p className="text-muted text-sm">
                  Server-authoritative timer synchronized across all participants with clock skew
                  compensation.
                </p>
              </div>

              <div className="panel space-y-3 p-6">
                <div className="bg-cyan/10 border-cyan/20 text-cyan flex h-10 w-10 items-center justify-center rounded-lg border">
                  <PenTool className="h-5 w-5" />
                </div>
                <h3 className="text-lg font-semibold">Shared Whiteboard</h3>
                <p className="text-muted text-sm">
                  Interactive real-time canvas powered by tldraw and Yjs for conflict-free visual
                  collaboration.
                </p>
              </div>

              <div className="panel space-y-3 p-6">
                <div className="bg-break/10 border-break/20 text-break flex h-10 w-10 items-center justify-center rounded-lg border">
                  <FileText className="h-5 w-5" />
                </div>
                <h3 className="text-lg font-semibold">Collaborative Notes</h3>
                <p className="text-muted text-sm">
                  Rich-text notes editor powered by Tiptap with live multi-user cursors and instant
                  persistence.
                </p>
              </div>

              <div className="panel space-y-3 p-6">
                <div className="bg-warn/10 border-warn/20 text-warn flex h-10 w-10 items-center justify-center rounded-lg border">
                  <Mic className="h-5 w-5" />
                </div>
                <h3 className="text-lg font-semibold">Voice Chat & Focus Mode</h3>
                <p className="text-muted text-sm">
                  Low-latency voice chat with an intelligent focus mode that auto-mutes participants
                  during focus blocks.
                </p>
              </div>

              <div className="panel space-y-3 p-6">
                <div className="bg-accent/10 border-accent/20 text-accent flex h-10 w-10 items-center justify-center rounded-lg border">
                  <Sparkles className="h-5 w-5" />
                </div>
                <h3 className="text-lg font-semibold">AI Session Summaries</h3>
                <p className="text-muted text-sm">
                  Consensual audio transcription via Groq Whisper with structured session reports
                  and automatic flashcard extraction.
                </p>
              </div>

              <div className="panel space-y-3 p-6">
                <div className="bg-danger/10 border-danger/20 text-danger flex h-10 w-10 items-center justify-center rounded-lg border">
                  <Brain className="h-5 w-5" />
                </div>
                <h3 className="text-lg font-semibold">Spaced Repetition (SM-2)</h3>
                <p className="text-muted text-sm">
                  SuperMemo SM-2 algorithm to review generated flashcards with due dates, retention
                  tracking, and heatmaps.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-border/40 bg-surface/30 border-t py-8">
        <div className="text-muted mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 text-xs sm:flex-row sm:px-6">
          <p>© {new Date().getFullYear()} Study Room OS. Free tier deployable.</p>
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
