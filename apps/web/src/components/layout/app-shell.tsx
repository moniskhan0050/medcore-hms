'use client';

import type { AuthUser, NotificationDto, SearchResults } from '@medcore/types';
import { useQuery } from '@tanstack/react-query';
import { Bell, LogOut, Menu, PanelLeftClose, PanelLeftOpen, Pill, Search, Stethoscope, User, UserRound } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { Logo, LogoMark } from '@/components/shared/logo';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useAuth } from '@/hooks/useAuth';
import { useDebounce } from '@/hooks/useDebounce';
import { useRealtime } from '@/hooks/useRealtime';
import { api, qs } from '@/lib/api';
import { navFor, PORTAL_NAV } from '@/lib/nav';
import type { NavItem } from '@/types';
import { cn, formatDateTime, initials, titleCase } from '@/lib/utils';
import { useResource } from '@/services/hooks';
import { useNotificationStore } from '@/store/notificationStore';
import { useSidebarStore } from '@/store/sidebarStore';

/** Role-aware chrome: grouped sidebar (from the RBAC nav map), ⌘K global search, live notifications, user menu. */
export function AppShell({ user: initialUser, area, children }: { user: AuthUser; area: 'dashboard' | 'portal'; children: ReactNode }) {
  const { user, logout } = useAuth(initialUser);
  const nav: NavItem[] = area === 'portal' ? PORTAL_NAV : navFor(initialUser.role);
  const { collapsed, toggleCollapsed, mobileOpen, setMobileOpen } = useSidebarStore();
  const pathname = usePathname();
  useRealtime(true);

  useEffect(() => setMobileOpen(false), [pathname, setMobileOpen]);
  const me = user ?? initialUser;
  const home = area === 'portal' ? '/portal' : '/dashboard';
  const narrow = collapsed && !mobileOpen;

  return (
    <div className="flex min-h-screen bg-background">
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex flex-col border-r bg-card transition-[width,transform] duration-200 ease-out lg:sticky lg:top-0 lg:h-screen',
          collapsed ? 'lg:w-[68px]' : 'lg:w-[248px]',
          mobileOpen ? 'w-[272px] translate-x-0 shadow-pop' : 'w-[272px] -translate-x-full lg:translate-x-0',
        )}
      >
        <Link href={home} className={cn('flex h-14 shrink-0 items-center border-b px-4', narrow && 'lg:justify-center lg:px-0')} aria-label="MedCore HMS home">
          {narrow ? <LogoMark /> : <Logo sub={me.hospitalName ?? 'All hospitals'} />}
        </Link>
        <nav className="flex flex-1 flex-col gap-0.5 overflow-y-auto px-3 py-3" aria-label="Main navigation">
          {nav.map((item, i) => {
            const active = item.href === pathname || (item.href !== '/dashboard' && item.href !== '/portal' && pathname.startsWith(item.href));
            const newGroup = item.group && item.group !== nav[i - 1]?.group;
            return (
              <Fragment key={item.href}>
                {newGroup &&
                  (narrow ? (
                    <div className="mx-2 my-3 hidden h-px bg-border lg:block" aria-hidden />
                  ) : (
                    <p className="mb-1.5 mt-6 px-2.5 text-xs font-medium text-muted-foreground">{item.group}</p>
                  ))}
                <Link
                  href={item.href}
                  title={narrow ? item.label : undefined}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'group flex h-8 shrink-0 items-center gap-2.5 rounded-md px-2.5 text-sm transition-colors duration-150',
                    narrow && 'lg:justify-center lg:px-0',
                    active ? 'bg-accent font-medium text-accent-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                  )}
                >
                  <item.icon className={cn('h-4 w-4 shrink-0 stroke-[1.75]', active ? 'text-primary' : 'text-muted-foreground group-hover:text-foreground')} aria-hidden />
                  <span className={cn('truncate', narrow && 'lg:sr-only')}>{item.label}</span>
                </Link>
              </Fragment>
            );
          })}
        </nav>
        <div className="hidden border-t p-3 lg:block">
          <Button variant="ghost" size="sm" className={cn('w-full', narrow ? 'justify-center px-0' : 'justify-start')} onClick={toggleCollapsed} aria-label="Toggle sidebar">
            {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />} {!collapsed && 'Collapse'}
          </Button>
        </div>
      </aside>
      {mobileOpen && <div className="fixed inset-0 z-30 bg-foreground/30 lg:hidden" onClick={() => setMobileOpen(false)} aria-hidden />}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b bg-card/85 px-4 backdrop-blur-md supports-[backdrop-filter]:bg-card/75 md:px-6">
          <Button variant="ghost" size="icon" className="-ml-1.5 lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open navigation">
            <Menu />
          </Button>
          {me.role !== 'PATIENT' ? <GlobalSearch /> : <p className="truncate text-sm font-medium">Patient portal</p>}
          <div className="ml-auto flex items-center gap-1.5">
            <NotificationBell href={me.role === 'PATIENT' ? '/portal/notifications' : '/dashboard/notifications'} />
            <span className="mx-1 hidden h-6 w-px bg-border sm:block" aria-hidden />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="flex items-center gap-2.5 rounded-md py-1 pl-1 pr-2 text-left transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label="User menu">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border bg-muted text-xs font-medium text-foreground">{initials(me.fullName)}</span>
                  <span className="hidden min-w-0 text-sm sm:block">
                    <span className="block max-w-[180px] truncate font-medium leading-tight">{me.fullName}</span>
                    <span className="block text-xs leading-tight text-muted-foreground">{titleCase(me.role)}</span>
                  </span>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60">
                <DropdownMenuLabel className="truncate">{me.email}</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link href={me.role === 'PATIENT' ? '/portal/profile' : '/dashboard/profile'}>
                    <User /> Profile
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => void logout()}>
                  <LogOut /> Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 md:px-8 md:py-8 min-[1920px]:max-w-[1600px]">
          <div className="animate-fade-up">{children}</div>
        </main>
      </div>
    </div>
  );
}

function GlobalSearch() {
  const [term, setTerm] = useState('');
  const [open, setOpen] = useState(false);
  const [mac, setMac] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const q = useDebounce(term);
  const router = useRouter();
  const { data } = useResource<SearchResults>(['search', q], q.trim().length >= 2 ? `/search${qs({ q })}` : null);
  const total = data ? data.patients.length + data.doctors.length + data.medicines.length : 0;

  useEffect(() => {
    setMac(/Mac|iPhone|iPad/.test(navigator.platform));
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
      if (((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') || (e.key === '/' && !typing)) {
        e.preventDefault();
        input.current?.focus();
        input.current?.select();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const go = (href: string) => {
    setOpen(false);
    setTerm('');
    input.current?.blur();
    router.push(href);
  };
  const groups = data
    ? [
        { label: 'Patients', icon: UserRound, rows: data.patients.map((p) => ({ id: p.id, title: p.fullName, meta: p.email, href: `/dashboard/patients/${p.id}` })) },
        { label: 'Doctors', icon: Stethoscope, rows: data.doctors.map((d) => ({ id: d.id, title: d.fullName, meta: d.specialisation, href: '/dashboard/doctors' })) },
        { label: 'Medicines', icon: Pill, rows: data.medicines.map((m) => ({ id: m.id, title: m.name, meta: 'Medicine', href: '/dashboard/pharmacy' })) },
      ].filter((g) => g.rows.length)
    : [];

  return (
    <div className="relative w-full max-w-md">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
      <input
        ref={input}
        placeholder="Search"
        aria-label="Global search"
        className="h-9 w-full rounded-md border border-transparent bg-muted pl-9 pr-14 text-sm transition-[background-color,border-color,box-shadow] duration-150 placeholder:text-muted-foreground hover:border-border focus-visible:border-primary focus-visible:bg-card focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/15"
        value={term}
        onChange={(e) => {
          setTerm(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            setOpen(false);
            e.currentTarget.blur();
          }
          if (e.key === 'Enter' && term.trim().length >= 2) go(`/dashboard/search${qs({ q: term.trim() })}`);
        }}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
      />
      <kbd className="pointer-events-none absolute right-2 top-1/2 hidden -translate-y-1/2 rounded border bg-card px-1.5 py-0.5 font-sans text-[11px] font-medium text-muted-foreground sm:block">
        {mac ? '⌘' : 'Ctrl'} K
      </kbd>
      {open && q.length >= 2 && (
        <div className="absolute left-0 right-0 top-11 z-50 max-h-[420px] overflow-y-auto rounded-lg border bg-popover p-1.5 shadow-pop">
          {!total && <p className="px-2.5 py-6 text-center text-sm text-muted-foreground">No matches for “{q}”</p>}
          {groups.map((g) => (
            <div key={g.label} className="py-1">
              <p className="px-2.5 pb-1 pt-1.5 text-xs font-medium text-muted-foreground">{g.label}</p>
              {g.rows.map((r) => (
                <button key={r.id} className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none" onMouseDown={() => go(r.href)} onKeyDown={(e) => e.key === 'Enter' && go(r.href)}>
                  <g.icon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                  <span className="truncate font-medium">{r.title}</span>
                  <span className="ml-auto truncate text-xs text-muted-foreground">{r.meta}</span>
                </button>
              ))}
            </div>
          ))}
          <button
            className="mt-1 w-full rounded-md border-t px-2.5 py-2 text-left text-xs font-medium text-primary transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
            onMouseDown={() => go(`/dashboard/search${qs({ q })}`)}
          >
            See all results{data ? ` (${data.totals.patients + data.totals.doctors + data.totals.medicines})` : ''} — filter and page through them
          </button>
        </div>
      )}
    </div>
  );
}

function NotificationBell({ href }: { href: string }) {
  const { unread, items, setAll } = useNotificationStore();
  const { data } = useQuery({ queryKey: ['notifications', 'bell'], queryFn: () => api.page<NotificationDto>('/notifications/me?limit=8') });
  useEffect(() => {
    if (data) setAll(data.data, data.meta.unread ?? 0);
  }, [data, setAll]);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={`Notifications, ${unread} unread`}>
          <Bell />
          {unread > 0 && (
            <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[11px] font-medium leading-none text-destructive-foreground ring-2 ring-card tabular-nums">
              {unread > 99 ? '99+' : unread}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between border-b px-3.5 py-2.5">
          <p className="text-sm font-medium">Notifications</p>
          {unread > 0 && <span className="text-xs text-muted-foreground tabular-nums">{unread} unread</span>}
        </div>
        <div className="max-h-80 overflow-y-auto p-1">
          {!items.length && <p className="px-3 py-8 text-center text-sm text-muted-foreground">You are all caught up.</p>}
          {items.slice(0, 6).map((n) => (
            <DropdownMenuItem key={n.id} className="items-start gap-2.5 py-2">
              <span className={cn('mt-1.5 size-1.5 shrink-0 rounded-full', n.isRead ? 'bg-transparent' : 'bg-primary')} aria-hidden />
              <span className="min-w-0">
                <span className={cn('block text-sm leading-snug', !n.isRead && 'font-medium')}>{n.message}</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">{formatDateTime(n.createdAt)}</span>
              </span>
            </DropdownMenuItem>
          ))}
        </div>
        <div className="border-t p-1">
          <DropdownMenuItem asChild>
            <Link href={href} className="justify-center font-medium text-primary">
              View all notifications
            </Link>
          </DropdownMenuItem>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
