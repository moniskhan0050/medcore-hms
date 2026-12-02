'use client';

import type { NotificationDto } from '@medcore/types';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { SOCKET_PATH, SOCKET_URL } from '@/constants';
import { io } from 'socket.io-client';
import { toast } from 'sonner';
import { useNotificationStore } from '@/store/notificationStore';

const ENTITY_TO_RESOURCE: Record<string, string[]> = {
  Appointment: ['appointments', 'slots'],
  LabOrder: ['lab-orders'],
  Invoice: ['invoices'],
  Prescription: ['prescriptions'],
  MedicineBatch: ['medicines'],
  InsuranceClaim: ['insurance-claims'],
};

/** Socket.IO connection (authenticated by the httpOnly `at` cookie) → toast + store + cache refresh. */
export function useRealtime(enabled: boolean) {
  const push = useNotificationStore((s) => s.push);
  const qc = useQueryClient();

  useEffect(() => {
    if (!enabled) return;
    const socket = io(SOCKET_URL, { path: SOCKET_PATH, withCredentials: true, transports: ['polling', 'websocket'] });
    socket.on('notification', (n: Omit<NotificationDto, 'id' | 'isRead'>) => {
      push({ ...n, id: `live-${Date.now()}`, isRead: false });
      toast(n.message);
      qc.invalidateQueries({ queryKey: ['notifications'] });
      for (const resource of ENTITY_TO_RESOURCE[n.entityType] ?? []) qc.invalidateQueries({ queryKey: [resource] });
    });
    return () => {
      socket.disconnect();
    };
  }, [enabled, push, qc]);
}
