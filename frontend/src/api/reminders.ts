import client from './client';
import type { Reminder, ReminderRepeat } from '../types';

export const remindersApi = {
  getReminders: async (): Promise<Reminder[]> => {
    const res = await client.get<Reminder[]>('/reminders');
    return res.data;
  },

  getDueReminders: async (): Promise<Reminder[]> => {
    const res = await client.get<Reminder[]>('/reminders/due');
    return res.data;
  },

  createReminder: async (data: {
    noteId: number;
    remindAt: string;
    message?: string;
    repeat?: ReminderRepeat | null;
    timeZone?: string;
  }): Promise<Reminder> => {
    const res = await client.post<Reminder>('/reminders', {
      ...data,
      timeZone: data.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
    });
    return res.data;
  },

  updateReminder: async (
    id: number,
    data: { remindAt?: string; message?: string; fired?: boolean }
  ): Promise<Reminder> => {
    const res = await client.patch<Reminder>(`/reminders/${id}`, data);
    return res.data;
  },

  deleteReminder: async (id: number): Promise<void> => {
    await client.delete(`/reminders/${id}`);
  },

  acknowledgeReminder: async (id: number): Promise<Reminder> => {
    const res = await client.post<Reminder>(`/reminders/${id}/acknowledge`);
    return res.data;
  },
};
