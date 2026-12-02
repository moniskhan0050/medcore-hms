'use client';

import type { AuthUser, Permission } from '@medcore/types';
import { can } from '@medcore/types';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect } from 'react';
import { api } from '@/lib/api';
import { qk } from '@/services/keys';
import { useAuthStore } from '@/store/authStore';

export function useAuth(initialUser?: AuthUser) {
  const setUser = useAuthStore((s) => s.setUser);
  const query = useQuery({ queryKey: qk.me, queryFn: () => api.get<AuthUser>('/auth/me'), initialData: initialUser, staleTime: 60_000 });
  const qc = useQueryClient();
  const router = useRouter();

  useEffect(() => {
    if (query.data) setUser(query.data);
  }, [query.data, setUser]);

  const logout = useCallback(async () => {
    await api.post('/auth/logout').catch(() => undefined);
    setUser(null);
    qc.clear();
    router.replace('/login');
  }, [qc, router, setUser]);

  const user = query.data;
  return { user, isLoading: query.isLoading, logout, can: (p: Permission) => can(user?.role, p) };
}
