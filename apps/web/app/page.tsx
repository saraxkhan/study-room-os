import Link from 'next/link';
import { ArrowRight, Clock, PenTool, FileText, Mic, Sparkles, Brain } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function LandingPage() {
  return (
    <div className="flex min-h-dvh flex-col bg-bg text-fg">
      {/* Navigation */}
      <header className="border-b border-border/40 bg-surface/40 backdrop-blur-md sticky top-0 z-50">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-accent/20 border border-accent/40 flex items-center justify-center font-mono font-bold text-accent">
              SR
            </div>
            <span className="font-bold text-lg tracking-tight">Study Room OS</span>
          </div>
          <div className="flex items-center gap-3">
            <Link href="/login">
              <Button variant="ghost" size="sm">Sign In</Button>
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
          <div className="mx-auto max-w-5xl px-4 sm:px-6 text-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-border px-3 py-1 text-xs text-muted mb-8 backdrop-blur-sm bg-surface/50">
              <span className="h-2 w-2 rounded-full bg-break animate-pulse" />
              <span>Virtual study room for college & exam-prep groups</span>
            </div>

            <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight text-fg max-w-3xl mx-auto leading-tight">
              Study with friends, <br />
              <span className="bg-gradient-to-r from-accent via-cyan to-break bg-clip-text text-transparent">
                even when you&apos;re not in the same city.
              </span>
            </h1>

            <p className="mt-6 text-lg sm:text-xl text-muted max-w-2xl mx-auto leading-relaxed">
              Real-time whiteboard, collaborative notes, server-synced Pomodoro timer, 
              focus mode voice chat, and AI flashcards.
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
        <section className="py-16 border-t border-border/40 bg-surface/20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="text-center mb-16">
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">Everything you need to focus together</h2>
              <p className="mt-2 text-muted text-sm sm:text-base">Built with real-time CRDTs, server-authoritative state, and low-latency audio.</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              <div className="panel p-6 space-y-3">
                <div className="h-10 w-10 rounded-lg bg-accent/10 border border-accent/20 flex items-center justify-center text-accent">
                  <Clock className="h-5 w-5" />
                </div>
                <h3 className="font-semibold text-lg">Synced Pomodoro Timer</h3>
                <p className="text-sm text-muted">
                  Server-authoritative timer synchronized across all participants with clock skew compensation.
                </p>
              </div>

              <div className="panel p-6 space-y-3">
                <div className="h-10 w-10 rounded-lg bg-cyan/10 border border-cyan/20 flex items-center justify-center text-cyan">
                  <PenTool className="h-5 w-5" />
                </div>
                <h3 className="font-semibold text-lg">Shared Whiteboard</h3>
                <p className="text-sm text-muted">
                  Interactive real-time canvas powered by tldraw and Yjs for conflict-free visual collaboration.
                </p>
              </div>

              <div className="panel p-6 space-y-3">
                <div className="h-10 w-10 rounded-lg bg-break/10 border border-break/20 flex items-center justify-center text-break">
                  <FileText className="h-5 w-5" />
                </div>
                <h3 className="font-semibold text-lg">Collaborative Notes</h3>
                <p className="text-sm text-muted">
                  Rich-text notes editor powered by Tiptap with live multi-user cursors and instant persistence.
                </p>
              </div>

              <div className="panel p-6 space-y-3">
                <div className="h-10 w-10 rounded-lg bg-warn/10 border border-warn/20 flex items-center justify-center text-warn">
                  <Mic className="h-5 w-5" />
                </div>
                <h3 className="font-semibold text-lg">Voice Chat & Focus Mode</h3>
                <p className="text-sm text-muted">
                  Low-latency voice chat with an intelligent focus mode that auto-mutes participants during focus blocks.
                </p>
              </div>

              <div className="panel p-6 space-y-3">
                <div className="h-10 w-10 rounded-lg bg-accent/10 border border-accent/20 flex items-center justify-center text-accent">
                  <Sparkles className="h-5 w-5" />
                </div>
                <h3 className="font-semibold text-lg">AI Session Summaries</h3>
                <p className="text-sm text-muted">
                  Consensual audio transcription via Groq Whisper with structured session reports and automatic flashcard extraction.
                </p>
              </div>

              <div className="panel p-6 space-y-3">
                <div className="h-10 w-10 rounded-lg bg-danger/10 border border-danger/20 flex items-center justify-center text-danger">
                  <Brain className="h-5 w-5" />
                </div>
                <h3 className="font-semibold text-lg">Spaced Repetition (SM-2)</h3>
                <p className="text-sm text-muted">
                  SuperMemo SM-2 algorithm to review generated flashcards with due dates, retention tracking, and heatmaps.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-border/40 py-8 bg-surface/30">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-muted">
          <p>© {new Date().getFullYear()} Study Room OS. Free tier deployable.</p>
          <div className="flex items-center gap-6">
            <Link href="/login" className="hover:text-fg transition-colors">Sign In</Link>
            <Link href="/dashboard" className="hover:text-fg transition-colors">Dashboard</Link>
            <Link href="/study" className="hover:text-fg transition-colors">Study Cards</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
