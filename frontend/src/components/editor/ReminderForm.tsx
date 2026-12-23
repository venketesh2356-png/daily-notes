import { useState } from 'react';
import toast from 'react-hot-toast';
import type { ReminderRepeat } from '../../types';
import {
  REPEAT_LABELS,
  defaultReminderTime,
  quickReminderTimes,
  toDateAndTime,
} from '../../utils/reminderTimes';

interface ReminderFormProps {
  onAdd: (
    remindAtIso: string,
    message: string,
    repeat: ReminderRepeat | null
  ) => Promise<void>;
}

const FIELD =
  'block w-full min-w-0 h-9 px-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0f1117] text-zinc-900 dark:text-zinc-100';

/** Date and time are apart and already filled in: iPhones show an empty one as a blank box. */
export default function ReminderForm({ onAdd }: ReminderFormProps) {
  const [when, setWhen] = useState(() => toDateAndTime(defaultReminderTime(new Date())));
  const [quickTimes] = useState(() => quickReminderTimes(new Date()));
  const [repeat, setRepeat] = useState<ReminderRepeat | ''>('');
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const at = new Date(`${when.date}T${when.time}`);
    if (Number.isNaN(at.getTime())) {
      toast.error('Choose a date and a time');
      return;
    }
    if (at.getTime() <= Date.now()) {
      toast.error('That time has already passed. Choose a later one.');
      return;
    }
    setSaving(true);
    try {
      await onAdd(at.toISOString(), message, repeat || null);
      setMessage('');
      setRepeat('');
      setWhen(toDateAndTime(defaultReminderTime(new Date())));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="space-y-2 border-t border-zinc-200 dark:border-zinc-800 pt-2"
    >
      <div className="flex flex-wrap gap-1.5">
        {quickTimes.map(({ label, at }) => {
          const value = toDateAndTime(at);
          const chosen = value.date === when.date && value.time === when.time;
          return (
            <button
              key={label}
              type="button"
              onClick={() => setWhen(value)}
              className={`px-2 py-1.5 rounded-lg border text-[11px] font-medium ${
                chosen
                  ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                  : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>
      <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
        Date
        <input
          type="date"
          value={when.date}
          onChange={(e) => setWhen((w) => ({ ...w, date: e.target.value }))}
          className={`mt-1 ${FIELD}`}
        />
      </label>
      <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
        Time
        <input
          type="time"
          value={when.time}
          onChange={(e) => setWhen((w) => ({ ...w, time: e.target.value }))}
          className={`mt-1 ${FIELD}`}
        />
      </label>
      <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
        Repeat
        <select
          value={repeat}
          onChange={(e) => setRepeat(e.target.value as ReminderRepeat | '')}
          className={`mt-1 ${FIELD}`}
        >
          <option value="">Never</option>
          {Object.entries(REPEAT_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {repeat === 'monthly' && Number(when.date.slice(8)) > 28 && (
        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
          In shorter months, it arrives on the last day.
        </p>
      )}
      <input
        type="text"
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        placeholder="Reminder message (optional)"
        className={FIELD}
      />
      <button
        type="submit"
        disabled={saving}
        className="w-full py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-medium"
      >
        Set Reminder
      </button>
    </form>
  );
}
