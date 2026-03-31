'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import Image from 'next/image'
import { createBrowserClient } from '@/lib/supabase/client'
import { Spinner } from '@/components/ui'
import { clsx } from 'clsx'
import type { UserRole } from '@/lib/types'

export default function SignupPage() {
  const router = useRouter()
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<UserRole>('student')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    const supabase = createBrowserClient()

    // 1. Sign up with Supabase Auth
    const { data, error: authError } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName } },
    })

    if (authError || !data.user) {
      setError(authError?.message ?? 'Signup failed')
      setLoading(false)
      return
    }

    // 2. Fetch first institution to auto-assign (pilot: single institution)
    const { data: institutions } = await supabase
      .from('institutions')
      .select('id')
      .limit(1)
      .single()

    // 3. Create profile row via server-side API (bypasses RLS)
    const profileRes = await fetch('/api/profile/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        user_id: data.user.id,
        full_name: fullName,
        role,
        institution_id: institutions?.id ?? null,
      }),
    })

    const profileData = await profileRes.json()
    if (!profileRes.ok) {
      setError(profileData.error ?? 'Profile creation failed')
      setLoading(false)
      return
    }

    if (role === 'admin') router.replace('/admin')
    else if (role === 'teacher') router.replace('/teacher')
    else router.replace('/student')
  }

  return (
    <div className="page-container flex items-center justify-center min-h-screen p-4">
      <div className="page-blob w-[500px] h-[500px] bg-blue-300 -top-32 -left-32" />
      <div className="page-blob w-[400px] h-[400px] bg-navy/10 -bottom-20 -right-20" />

      <div className="w-full max-w-sm animate-slide-up relative z-10">
        {/* Logo */}
        <div className="flex flex-col items-center mb-8">
          <Image src="/logo.jpg" alt="EduMind" width={64} height={64} className="mb-4" />
          <h1 className="font-display font-bold text-navy text-2xl">Create account</h1>
          <p className="text-slate-500 text-sm mt-1">Join EduMind today</p>
        </div>

        <div className="glass rounded-4xl p-7 shadow-glass-lg">
          <form onSubmit={handleSignup} className="flex flex-col gap-4">
            {/* Role selector */}
            <div>
              <label className="label">I am a…</label>
              <div className="grid grid-cols-2 gap-2">
                {(['student', 'teacher'] as UserRole[]).map(r => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRole(r)}
                    className={clsx(
                      'py-3 rounded-2xl text-sm font-semibold border transition-all duration-150 capitalize',
                      role === r
                        ? 'bg-blue-600 text-white border-blue-600 shadow-blue'
                        : 'glass text-navy border-transparent hover:border-blue-200'
                    )}
                  >
                    {r === 'student' ? '🎓 Student' : '👨‍🏫 Teacher'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="label">Full name</label>
              <input
                type="text"
                value={fullName}
                onChange={e => setFullName(e.target.value)}
                placeholder="Jane Wanjiru"
                className="input"
                required
              />
            </div>

            <div>
              <label className="label">Email address</label>
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="input"
                required
              />
            </div>

            <div>
              <label className="label">Password</label>
              <input
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="Min. 8 characters"
                className="input"
                required
                minLength={8}
              />
            </div>

            {error && (
              <div className="glass-blue rounded-2xl px-4 py-3 text-sm text-rose-600 font-medium">
                ⚠️ {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="btn-primary w-full flex items-center justify-center gap-2 mt-1"
            >
              {loading && <Spinner size="sm" />}
              {loading ? 'Creating account…' : 'Create account'}
            </button>
          </form>
        </div>

        <p className="text-center text-sm text-slate-500 mt-6">
          Already have an account?{' '}
          <Link href="/login" className="text-blue-600 font-semibold hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  )
}
