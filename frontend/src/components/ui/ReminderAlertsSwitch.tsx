import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { isPushOn, pushSupport, turnOffPush, turnOnPush } from '../../utils/pushDevice';
import ToggleSwitch from './ToggleSwitch';

const WHY_NOT = {
  'needs-home-screen':
    'On iPhone and iPad, first add Daily Notes to your Home Screen (Share → Add to Home Screen), then open it from there.',
  blocked:
    'Notifications are blocked for this site. Allow them in your browser or phone settings, then reload.',
  unsupported: 'This browser cannot show reminders while the app is closed.',
};

export default function ReminderAlertsSwitch({ userId }: { userId: number }) {
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(true);
  const [changing, setChanging] = useState(false);
  const [support, setSupport] = useState(pushSupport);

  useEffect(() => {
    let cancelled = false;
    void isPushOn(userId)
      .catch(() => false)
      .then((value) => {
        if (cancelled) return;
        setOn(value);
        setBusy(false);
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const handleChange = async () => {
    setBusy(true);
    setChanging(true);
    try {
      if (on) await turnOffPush();
      else await turnOnPush(userId);
      setOn(!on);
    } catch (err: unknown) {
      const fromApi = (err as { response?: { data?: { error?: string } } })?.response?.data?.error;
      toast.error(
        fromApi || (err instanceof Error ? err.message : 'Could not turn on notifications')
      );
    } finally {
      setSupport(pushSupport());
      setBusy(false);
      setChanging(false);
    }
  };

  return (
    <div>
      <ToggleSwitch
        checked={on}
        disabled={busy || support !== 'ok'}
        onChange={() => void handleChange()}
        label="Notify this device"
      />
      <p className="text-[11px] leading-snug text-zinc-500 dark:text-zinc-400">
        {support !== 'ok'
          ? WHY_NOT[support]
          : changing
          ? on
            ? 'Turning off…'
            : 'Turning on… this can take a few seconds.'
          : on
          ? 'Reminders arrive here even when the app is closed.'
          : 'Off: you only see reminders while the app is open.'}
      </p>
    </div>
  );
}
