'use client'

import Link from 'next/link'
import Image from 'next/image'
import { usePathname, useRouter } from 'next/navigation'
import { clsx } from 'clsx'
import { createBrowserClient } from '@/lib/supabase/client'

interface NavItem {
  href: string
  label: string
  icon: string
}

const TEACHER_NAV: NavItem[] = [
  { href: '/teacher', label: 'Dashboard', icon: '⊞' },
  { href: '/teacher/students', label: 'Students', icon: '🧑‍🎓' },
  { href: '/teacher/exams', label: 'Exams', icon: '📋' },
  { href: '/teacher/marks', label: 'Marks', icon: '✏️' },
  { href: '/teacher/settings', label: 'Settings', icon: '⚙️' },
]

const STUDENT_NAV: NavItem[] = [
  { href: '/student', label: 'Dashboard', icon: '⊞' },
  { href: '/student/tasks', label: 'Tasks', icon: '✅' },
  { href: '/student/progress', label: 'Progress', icon: '📈' },
]

const ADMIN_NAV: NavItem[] = [
  { href: '/admin', label: 'Overview', icon: '⊞' },
  { href: '/admin/courses', label: 'Courses', icon: '📚' },
  { href: '/admin/teachers', label: 'Teachers', icon: '👨‍🏫' },
  { href: '/admin/students', label: 'Students', icon: '🧑‍🎓' },
]

interface SidebarProps {
  role: 'teacher' | 'student' | 'admin'
  userName: string
  className?: string
}

export default function Sidebar({ role, userName, className }: SidebarProps) {
  const pathname = usePathname()
  const router = useRouter()

  const nav = role === 'teacher' ? TEACHER_NAV : role === 'admin' ? ADMIN_NAV : STUDENT_NAV

  const handleSignOut = async () => {
    const supabase = createBrowserClient()
    await supabase.auth.signOut()
    router.replace('/login')
  }

  const initials = userName
    .split(' ')
    .map(n => n[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()

  return (
    <aside className={clsx(
      'hidden lg:flex flex-col w-64 min-h-screen glass-dark rounded-r-[2rem] sticky top-0 py-8 px-5 shrink-0 z-30',
      className
    )}>
      {/* Logo */}
      <div className="flex items-center gap-3 mb-10 px-1">
        <Image src="/logo.jpg" alt="EduMind" width={32} height={32} className="shrink-0" />
        <span className="font-display font-bold text-white text-lg tracking-tight">EduMind</span>
      </div>

      {/* Nav links */}
      <nav className="flex flex-col gap-1 flex-1">
        {nav.map(item => {
          const active = pathname === item.href || (item.href !== '/teacher' && item.href !== '/student' && item.href !== '/admin' && pathname.startsWith(item.href))
          return (
            <Link
              key={item.href}
              href={item.href}
              className={clsx(
                'flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-medium transition-all duration-150',
                active
                  ? 'bg-blue-600 text-white shadow-blue'
                  : 'text-blue-100/70 hover:text-white hover:bg-white/10'
              )}
            >
              <span className="text-base">{item.icon}</span>
              {item.label}
            </Link>
          )
        })}
      </nav>

      {/* User profile */}
      <div className="border-t border-white/10 pt-5 mt-5">
        <div className="flex items-center gap-3 px-2">
          <div className="w-9 h-9 rounded-full bg-blue-500 flex items-center justify-center shrink-0">
            <span className="text-white text-xs font-bold">{initials}</span>
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-white text-sm font-medium truncate">{userName}</p>
            <p className="text-blue-200/60 text-xs capitalize">{role}</p>
          </div>
          <button
            onClick={handleSignOut}
            className="text-blue-200/50 hover:text-white transition-colors p-1 rounded-lg hover:bg-white/10"
            title="Sign out"
          >
            →
          </button>
        </div>
      </div>
    </aside>
  )
}

// ── Mobile bottom nav ────────────────────────────────────────────────
export function MobileNav({ role }: { role: 'teacher' | 'student' | 'admin' }) {
  const pathname = usePathname()
  const nav = role === 'teacher' ? TEACHER_NAV : role === 'admin' ? ADMIN_NAV : STUDENT_NAV

  return (
    <nav className="lg:hidden fixed bottom-4 left-1/2 -translate-x-1/2 z-50">
      <div className="glass-dark rounded-3xl px-3 py-2 flex items-center gap-1 shadow-glass-lg border border-white/10">
        {nav.map(item => {
          const active = pathname === item.href || (item.href !== '/teacher' && item.href !== '/student' && item.href !== '/admin' && pathname.startsWith(item.href))
          return (
            <Link
              key={item.href}
              href={item.href}
              className={clsx(
                'flex flex-col items-center gap-0.5 px-4 py-2 rounded-2xl transition-all duration-150 min-w-[56px]',
                active ? 'bg-blue-600 shadow-blue' : 'hover:bg-white/10'
              )}
            >
              <span className="text-base leading-none">{item.icon}</span>
              <span className={clsx('text-[10px] font-medium', active ? 'text-white' : 'text-blue-200/60')}>
                {item.label}
              </span>
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
