'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import Image from 'next/image'
import { createBrowserClient } from '@/lib/supabase/client'
import { Spinner } from '@/components/ui'

export default function LoginPage() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    const supabase = createBrowserClient()
    const { data, error: authError } = await supabase.auth.signInWithPassword({ email, password })

    if (authError || !data.user) {
      setError(authError?.message ?? 'Invalid credentials')
      setLoading(false)
      return
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', data.user.id)
      .single()

    if (!profile) {
      // Profile doesn't exist — auto-create one from auth metadata
      const meta = data.user.user_metadata ?? {}
      const fullName = meta.full_name || email.split('@')[0]

      const { data: insts } = await supabase.from('institutions').select('id').limit(1).single()
      const res = await fetch('/api/profile/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: data.user.id,
          full_name: fullName,
          role: 'student', // default role
          institution_id: insts?.id ?? null,
        }),
      })

      if (!res.ok) {
        setError('Could not set up your profile. Please try again.')
        setLoading(false)
        return
      }

      router.replace('/student')
      return
    }

    if (profile.role === 'admin') router.replace('/admin')
    else if (profile.role === 'teacher') router.replace('/teacher')
    else router.replace('/student')
  }

  return (
    <div className="page-container flex items-center justify-center min-h-screen p-4">
      {/* Background blobs */}
      <div className="page-blob w-[500px] h-[500px] bg-blue-300 -top-32 -right-32" />
      <div className="page-blob w-[400px] h-[400px] bg-navy/20 -bottom-20 -left-20" />
      <div className="page-blob w-[300px] h-[300px] bg-blue-200 top-1/3 left-1/4" />

      <div className="w-full max-w-sm animate-slide-up relative z-10">
        {/* Logo */}
        <div className="flex flex-col items-center mb-8">
          <Image src="/logo.jpg" alt="EduMind" width={64} height={64} className="mb-4" style={{ width: 'auto', height: 'auto' }} />
          <h1 className="font-display font-bold text-navy text-2xl">Welcome back</h1>
          <p className="text-slate-500 text-sm mt-1">Sign in to EduMind</p>
        </div>

        {/* Card */}
        <div className="glass rounded-4xl p-7 shadow-glass-lg">
          <form onSubmit={handleLogin} className="flex flex-col gap-4">
            <div>
              <label className="label">Email address</label>
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="input"
                required
                autoFocus
              />
            </div>

            <div>
              <label className="label">Password</label>
              <input
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="••••••••"
                className="input"
                required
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
              {loading ? <Spinner size="sm" /> : null}
              {loading ? 'Signing in…' : 'Sign in'}
            </button>
          </form>
        </div>

        <p className="text-center text-sm text-slate-500 mt-6">
          New to EduMind?{' '}
          <Link href="/signup" className="text-blue-600 font-semibold hover:underline">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  )
}
