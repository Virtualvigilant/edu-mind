'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import Image from 'next/image'
import { createBrowserClient } from '@/lib/supabase/client'

export default function LandingPage() {
  const router = useRouter()
  const [checking, setChecking] = useState(true)

  useEffect(() => {
    const checkAuth = async () => {
      const supabase = createBrowserClient()
      const { data: { user } } = await supabase.auth.getUser()

      if (!user) {
        setChecking(false)
        return
      }

      const { data: profile } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .single()

      if (!profile) {
        // Profile missing — auto-create
        const meta = user.user_metadata ?? {}
        const fullName = meta.full_name || user.email?.split('@')[0] || 'User'
        const { data: insts } = await supabase.from('institutions').select('id').limit(1).single()
        const res = await fetch('/api/profile/create', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ user_id: user.id, full_name: fullName, role: 'student', institution_id: insts?.id ?? null }),
        })
        router.replace(res.ok ? '/student' : '/login')
        return
      }

      if (profile.role === 'admin') router.replace('/admin')
      else if (profile.role === 'teacher') router.replace('/teacher')
      else router.replace('/student')
    }

    checkAuth()
  }, [router])

  if (checking) {
    return (
      <div className="min-h-screen bg-[#eaf0fb] flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <Image src="/logo.jpg" alt="EduMind" width={80} height={80} className="animate-pulse" style={{ width: 'auto', height: 'auto' }} />
          <div className="flex gap-1.5">
            {[0, 1, 2].map(i => (
              <div key={i} className="w-2 h-2 rounded-full bg-blue-400 animate-bounce" style={{ animationDelay: `${i * 0.15}s` }} />
            ))}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#eaf0fb] overflow-hidden">
      {/* ── Navbar ─────────────────────────────────────────────── */}
      <nav className="fixed top-0 inset-x-0 z-50 backdrop-blur-xl bg-white/70 border-b border-white/40">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Image src="/logo.jpg" alt="EduMind" width={36} height={36} loading="eager" style={{ width: 'auto', height: 'auto' }} />
            <span className="font-display font-bold text-navy text-lg tracking-tight">EduMind</span>
          </div>
          <div className="hidden md:flex items-center gap-8 text-sm font-medium text-slate-600">
            <a href="#features" className="hover:text-blue-600 transition-colors">Features</a>
            <a href="#how-it-works" className="hover:text-blue-600 transition-colors">How It Works</a>
            <a href="#roles" className="hover:text-blue-600 transition-colors">For You</a>
          </div>
          <div className="flex items-center gap-3">
            <Link href="/login" className="text-sm font-semibold text-navy hover:text-blue-600 transition-colors px-4 py-2">
              Sign in
            </Link>
            <Link href="/signup" className="bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm rounded-2xl px-5 py-2.5 shadow-lg shadow-blue-500/25 hover:shadow-blue-500/40 transition-all duration-200 active:scale-[0.97]">
              Get Started
            </Link>
          </div>
        </div>
      </nav>

      {/* ── Hero ───────────────────────────────────────────────── */}
      <section className="relative pt-32 pb-20 md:pt-40 md:pb-32 px-6">
        {/* Decorative blobs */}
        <div className="absolute -top-40 -left-40 w-[600px] h-[600px] bg-blue-300/30 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-20 -right-40 w-[500px] h-[500px] bg-indigo-300/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute top-1/3 left-1/2 w-[300px] h-[300px] bg-cyan-200/20 rounded-full blur-3xl pointer-events-none" />

        <div className="max-w-6xl mx-auto grid md:grid-cols-2 gap-12 items-center relative z-10">
          <div className="flex flex-col gap-6 animate-slide-up">
            <div className="inline-flex items-center gap-2 bg-blue-50 border border-blue-100 text-blue-700 text-xs font-semibold px-4 py-1.5 rounded-full w-fit">
              <span className="w-2 h-2 rounded-full bg-blue-500 animate-pulse" />
              Powered by AI & Bayesian Knowledge Tracing
            </div>

            <h1 className="font-display font-extrabold text-4xl md:text-5xl lg:text-6xl text-navy leading-[1.1] tracking-tight">
              Learn <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-indigo-600">smarter</span>,{' '}
              not harder.
            </h1>

            <p className="text-slate-600 text-lg md:text-xl leading-relaxed max-w-lg">
              EduMind uses AI to track exactly what each student knows, then generates
              <strong className="text-navy"> personalised tasks</strong> to close knowledge gaps — automatically.
            </p>

            <div className="flex flex-wrap gap-3 mt-2">
              <Link href="/signup" className="bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-2xl px-8 py-4 shadow-lg shadow-blue-500/30 hover:shadow-blue-500/50 transition-all duration-200 active:scale-[0.97] text-base">
                Start Learning Free →
              </Link>
              <a href="#how-it-works" className="glass text-navy font-semibold rounded-2xl px-8 py-4 hover:bg-white/90 transition-all duration-200 active:scale-[0.97] text-base">
                See How It Works
              </a>
            </div>

            <div className="flex items-center gap-6 mt-4 text-sm text-slate-500">
              <div className="flex items-center gap-2">
                <span className="text-emerald-500 text-lg">✓</span> Free for students
              </div>
              <div className="flex items-center gap-2">
                <span className="text-emerald-500 text-lg">✓</span> No credit card
              </div>
              <div className="flex items-center gap-2">
                <span className="text-emerald-500 text-lg">✓</span> AI-powered
              </div>
            </div>
          </div>

          <div className="relative flex items-center justify-center animate-fade-in">
            <div className="absolute inset-0 bg-gradient-to-br from-blue-400/20 to-indigo-400/20 rounded-[3rem] blur-2xl" />
            <Image
              src="/hero.png"
              alt="Students learning with AI"
              width={600}
              height={500}
              className="relative z-10 rounded-3xl drop-shadow-2xl"
              style={{ width: 'auto', height: 'auto' }}
              priority
            />
          </div>
        </div>
      </section>

      {/* ── Features ───────────────────────────────────────────── */}
      <section id="features" className="py-24 px-6 relative">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-16">
            <p className="text-blue-600 font-semibold text-sm mb-2 uppercase tracking-wider">Features</p>
            <h2 className="font-display font-bold text-3xl md:text-4xl text-navy">
              Everything you need for smarter learning
            </h2>
            <p className="text-slate-500 mt-3 max-w-xl mx-auto">
              Built for Kenyan classrooms and beyond — EduMind brings world-class AI to every student.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            {[
              {
                icon: '🧠',
                title: 'Bayesian Knowledge Tracing',
                desc: 'We model exactly what each student knows using probability theory — not just test scores.',
                gradient: 'from-blue-500/10 to-indigo-500/10',
              },
              {
                icon: '🤖',
                title: 'AI-Generated Tasks',
                desc: 'Groq AI creates personalised revision tasks, practice problems, and challenges for each topic.',
                gradient: 'from-emerald-500/10 to-teal-500/10',
              },
              {
                icon: '📊',
                title: 'Real-Time Mastery Tracking',
                desc: 'Students and teachers see live mastery levels — mastered, developing, struggling — updated after every exam.',
                gradient: 'from-amber-500/10 to-orange-500/10',
              },
              {
                icon: '⚡',
                title: 'Instant Mark Entry',
                desc: 'Keyboard-driven mark entry with auto-advance. Teachers can mark a full class in minutes.',
                gradient: 'from-rose-500/10 to-pink-500/10',
              },
              {
                icon: '🎯',
                title: 'Per-Topic Analytics',
                desc: 'See which topics the class struggles with most. Drill down to individual student progress.',
                gradient: 'from-purple-500/10 to-violet-500/10',
              },
              {
                icon: '🌍',
                title: 'Built for Africa',
                desc: 'Designed for Kenyan CBC & secondary schools. Works on any device, even with slow internet.',
                gradient: 'from-cyan-500/10 to-sky-500/10',
              },
            ].map((f, i) => (
              <div
                key={f.title}
                className={`glass rounded-3xl p-6 hover:scale-[1.02] transition-all duration-300 group cursor-default`}
                style={{ animationDelay: `${i * 80}ms` }}
              >
                <div className={`w-14 h-14 rounded-2xl bg-gradient-to-br ${f.gradient} flex items-center justify-center text-2xl mb-4 group-hover:scale-110 transition-transform duration-300`}>
                  {f.icon}
                </div>
                <h3 className="font-display font-bold text-navy text-base mb-2">{f.title}</h3>
                <p className="text-slate-500 text-sm leading-relaxed">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── How It Works ───────────────────────────────────────── */}
      <section id="how-it-works" className="py-24 px-6 bg-gradient-to-b from-white/50 to-transparent">
        <div className="max-w-4xl mx-auto">
          <div className="text-center mb-16">
            <p className="text-blue-600 font-semibold text-sm mb-2 uppercase tracking-wider">How It Works</p>
            <h2 className="font-display font-bold text-3xl md:text-4xl text-navy">
              Three steps to personalised learning
            </h2>
          </div>

          <div className="flex flex-col gap-8">
            {[
              {
                step: '01',
                title: 'Teacher enters marks',
                desc: 'After an exam, the teacher marks each question as passed or failed using our fast keyboard-driven interface.',
                color: 'bg-blue-600',
              },
              {
                step: '02',
                title: 'AI analyses knowledge',
                desc: 'EduMind runs Bayesian Knowledge Tracing on every topic, calculating each student\'s true mastery probability.',
                color: 'bg-indigo-600',
              },
              {
                step: '03',
                title: 'Students get personalised tasks',
                desc: 'AI generates specific revision, practice, or challenge tasks tailored to each student\'s weak areas.',
                color: 'bg-violet-600',
              },
            ].map((s, i) => (
              <div key={s.step} className="glass rounded-3xl p-6 md:p-8 flex gap-6 items-start hover:shadow-xl transition-shadow duration-300">
                <div className={`${s.color} w-12 h-12 rounded-2xl flex items-center justify-center text-white font-display font-bold text-lg shrink-0 shadow-lg`}>
                  {s.step}
                </div>
                <div>
                  <h3 className="font-display font-bold text-navy text-lg mb-1">{s.title}</h3>
                  <p className="text-slate-500 leading-relaxed">{s.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── For Students / Teachers ─────────────────────────────── */}
      <section id="roles" className="py-24 px-6">
        <div className="max-w-6xl mx-auto grid md:grid-cols-2 gap-8">
          {/* Students */}
          <div className="glass rounded-[2rem] p-8 md:p-10 border border-blue-100/50 relative overflow-hidden group">
            <div className="absolute -top-20 -right-20 w-40 h-40 bg-blue-200/30 rounded-full blur-2xl group-hover:bg-blue-200/50 transition-colors duration-500" />
            <span className="text-5xl mb-4 block">🎓</span>
            <h3 className="font-display font-bold text-navy text-2xl mb-3">For Students</h3>
            <ul className="flex flex-col gap-3 mb-6 text-slate-600">
              {[
                'See your mastery level for every topic',
                'Get AI-generated tasks to close knowledge gaps',
                'Track your progress over time',
                'Know exactly what to study next',
              ].map(item => (
                <li key={item} className="flex items-start gap-2 text-sm">
                  <span className="text-emerald-500 mt-0.5 shrink-0">✓</span>
                  {item}
                </li>
              ))}
            </ul>
            <Link href="/signup" className="inline-block bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-2xl px-6 py-3 shadow-lg shadow-blue-500/25 transition-all duration-200 active:scale-[0.97] text-sm">
              Join as Student →
            </Link>
          </div>

          {/* Teachers */}
          <div className="glass-dark rounded-[2rem] p-8 md:p-10 relative overflow-hidden group">
            <div className="absolute -top-20 -right-20 w-40 h-40 bg-blue-500/10 rounded-full blur-2xl group-hover:bg-blue-500/20 transition-colors duration-500" />
            <span className="text-5xl mb-4 block">👨‍🏫</span>
            <h3 className="font-display font-bold text-white text-2xl mb-3">For Teachers</h3>
            <ul className="flex flex-col gap-3 mb-6 text-blue-100/80">
              {[
                'Enter marks in seconds with keyboard shortcuts',
                'See class-wide knowledge gaps at a glance',
                'Auto-generate personalised homework',
                'Create exams with topic-linked questions',
              ].map(item => (
                <li key={item} className="flex items-start gap-2 text-sm">
                  <span className="text-blue-400 mt-0.5 shrink-0">✓</span>
                  {item}
                </li>
              ))}
            </ul>
            <Link href="/signup" className="inline-block bg-white hover:bg-blue-50 text-navy font-semibold rounded-2xl px-6 py-3 shadow-lg transition-all duration-200 active:scale-[0.97] text-sm">
              Join as Teacher →
            </Link>
          </div>
        </div>
      </section>

      {/* ── CTA Banner ──────────────────────────────────────────── */}
      <section className="py-24 px-6">
        <div className="max-w-4xl mx-auto bg-gradient-to-br from-blue-600 via-blue-700 to-indigo-800 rounded-[2.5rem] p-10 md:p-16 text-center relative overflow-hidden">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_50%,rgba(255,255,255,0.1),transparent)] pointer-events-none" />
          <div className="absolute -top-16 -right-16 w-56 h-56 bg-white/5 rounded-full blur-xl" />
          <div className="relative z-10">
            <h2 className="font-display font-extrabold text-white text-3xl md:text-4xl mb-4 leading-tight">
              Ready to transform your classroom?
            </h2>
            <p className="text-blue-100 max-w-lg mx-auto mb-8 text-lg">
              Join EduMind today and give every student a personalised learning path — powered by AI.
            </p>
            <div className="flex flex-wrap justify-center gap-4">
              <Link href="/signup" className="bg-white text-blue-700 font-bold rounded-2xl px-8 py-4 shadow-lg hover:shadow-xl transition-all duration-200 active:scale-[0.97] text-base">
                Get Started Free →
              </Link>
              <Link href="/login" className="border-2 border-white/30 text-white font-semibold rounded-2xl px-8 py-4 hover:bg-white/10 transition-all duration-200 active:scale-[0.97] text-base">
                Sign In
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ── Footer ──────────────────────────────────────────────── */}
      <footer className="py-12 px-6 border-t border-slate-200/50">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Image src="/logo.jpg" alt="EduMind" width={28} height={28} style={{ width: 'auto', height: 'auto' }} />
            <span className="font-display font-bold text-navy text-sm">EduMind</span>
          </div>
          <p className="text-slate-400 text-sm">
            © {new Date().getFullYear()} EduMind. Adaptive learning for every student.
          </p>
          <div className="flex items-center gap-6 text-sm text-slate-500">
            <Link href="/login" className="hover:text-blue-600 transition-colors">Sign In</Link>
            <Link href="/signup" className="hover:text-blue-600 transition-colors">Sign Up</Link>
          </div>
        </div>
      </footer>
    </div>
  )
}
