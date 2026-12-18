import { createElement, useEffect, useRef } from 'react';
import toast from 'react-hot-toast';
import { remindersApi } from '../api/reminders';

export function useReminderPoller(
  enabled: boolean,
  onSelectNote?: (noteId: number) => void
) {
  const shownIdsRef = useRef<Set<number>>(new Set());

  useEffect(() => {
    if (!enabled) {
      shownIdsRef.current.clear();
      return;
    }

    const checkDue = async () => {
      try {
        const due = await remindersApi.getDueReminders();
        for (const rem of due) {
          if (shownIdsRef.current.has(rem.id)) continue;
          shownIdsRef.current.add(rem.id);

          if (
            typeof Notification !== 'undefined' &&
            Notification.permission === 'granted'
          ) {
            new Notification(rem.note?.title || 'Note Reminder', {
              body: rem.message || 'Scheduled reminder is due',
            });
          }

          toast(
            (t) =>
              createElement(
                'div',
                { className: 'flex items-center gap-3 text-xs' },
                createElement(
                  'div',
                  { className: 'min-w-0' },
                  createElement(
                    'div',
                    { className: 'font-semibold text-zinc-900 truncate' },
                    `${rem.note?.icon ? `${rem.note.icon} ` : '⏰ '}${rem.note?.title || 'Note Reminder'}`
                  ),
                  rem.message
                    ? createElement(
                        'div',
                        { className: 'text-zinc-500 truncate' },
                        rem.message
                      )
                    : null
                ),
                createElement(
                  'div',
                  { className: 'flex items-center gap-1 shrink-0' },
                  onSelectNote && rem.note?.id
                    ? createElement(
                        'button',
                        {
                          type: 'button',
                          onClick: () => {
                            onSelectNote(rem.note!.id);
                            toast.dismiss(t.id);
                          },
                          className:
                            'px-2 py-1 rounded bg-indigo-600 text-white hover:bg-indigo-700',
                        },
                        'Open'
                      )
                    : null,
                  createElement(
                    'button',
                    {
                      type: 'button',
                      onClick: async () => {
                        await remindersApi.acknowledgeReminder(rem.id);
                        toast.dismiss(t.id);
                      },
                      className:
                        'px-2 py-1 rounded bg-zinc-200 text-zinc-700 hover:bg-zinc-300',
                    },
                    'Dismiss'
                  )
                )
              ),
            { duration: 15000 }
          );
        }
      } catch {
        // ignore transient polling errors
      }
    };

    void checkDue();
    const interval = window.setInterval(checkDue, 30000);
    return () => window.clearInterval(interval);
  }, [enabled, onSelectNote]);
}
