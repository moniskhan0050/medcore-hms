import type { NotificationDto } from '@medcore/types';
import { create } from 'zustand';

interface NotificationState {
  items: NotificationDto[];
  unread: number;
  setAll: (items: NotificationDto[], unread: number) => void;
  push: (item: NotificationDto) => void;
  markRead: (id: string) => void;
  markAllRead: () => void;
}

export const useNotificationStore = create<NotificationState>((set) => ({
  items: [],
  unread: 0,
  setAll: (items, unread) => set({ items, unread }),
  push: (item) => set((s) => ({ items: [item, ...s.items].slice(0, 50), unread: s.unread + 1 })),
  markRead: (id) =>
    set((s) => ({
      items: s.items.map((n) => (n.id === id ? { ...n, isRead: true } : n)),
      unread: Math.max(0, s.unread - (s.items.find((n) => n.id === id && !n.isRead) ? 1 : 0)),
    })),
  markAllRead: () => set((s) => ({ items: s.items.map((n) => ({ ...n, isRead: true })), unread: 0 })),
}));
