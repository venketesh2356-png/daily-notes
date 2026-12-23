import client from '../api/client';

// Which account on this browser turned notifications on.
const OWNER_KEY = 'daily-notes-push-owner';

export type PushSupport = 'ok' | 'needs-home-screen' | 'blocked' | 'unsupported';

export function pushSupport(): PushSupport {
  if ((window as { Capacitor?: unknown }).Capacitor) return 'unsupported';
  if (
    !('serviceWorker' in navigator) ||
    !('PushManager' in window) ||
    !('Notification' in window)
  ) {
    const isApple =
      /iPhone|iPad|iPod/.test(navigator.userAgent) ||
      (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    return isApple ? 'needs-home-screen' : 'unsupported';
  }
  return Notification.permission === 'denied' ? 'blocked' : 'ok';
}

async function currentSubscription(): Promise<PushSubscription | null> {
  if (!('serviceWorker' in navigator)) return null;
  const registration = await navigator.serviceWorker.getRegistration();
  return (await registration?.pushManager?.getSubscription()) ?? null;
}

export async function isPushOn(userId: number): Promise<boolean> {
  return (
    pushSupport() === 'ok' &&
    Notification.permission === 'granted' &&
    localStorage.getItem(OWNER_KEY) === String(userId) &&
    (await currentSubscription()) !== null
  );
}

async function register(sayHello: boolean): Promise<void> {
  const registration = await Promise.race([
    navigator.serviceWorker.ready,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('Reload the app and try again')), 10_000)
    ),
  ]);
  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    const { data } = await client.get<{ publicKey: string | null }>('/push/config');
    if (!data.publicKey) throw new Error('Notifications are not available yet');
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: data.publicKey,
    });
  }
  await client.post('/push/device', { ...subscription.toJSON(), sayHello });
}

/** Call from a click: browsers only ask for permission then. */
export async function turnOnPush(userId: number): Promise<void> {
  if ((await Notification.requestPermission()) !== 'granted') {
    throw new Error('Notifications were not allowed');
  }
  try {
    // Start clean, in case an old subscription no longer works.
    await (await currentSubscription())?.unsubscribe();
    await register(true);
    localStorage.setItem(OWNER_KEY, String(userId));
  } catch (err) {
    await (await currentSubscription())?.unsubscribe();
    throw err;
  }
}

export async function turnOffPush(): Promise<void> {
  localStorage.removeItem(OWNER_KEY);
  const subscription = await currentSubscription();
  if (!subscription) return;
  // Without its subscription this browser gets nothing, even if the API call fails.
  await Promise.allSettled([
    client.delete('/push/device', { data: { endpoint: subscription.endpoint } }),
    subscription.unsubscribe(),
  ]);
}

/** After signing in: keep this person's notifications going, and stop anyone else's. */
export async function resumePush(userId: number): Promise<void> {
  try {
    const owner = localStorage.getItem(OWNER_KEY);
    if (owner === null && !(await currentSubscription())) return;
    if (owner !== String(userId)) {
      await turnOffPush();
    } else if (pushSupport() === 'ok' && Notification.permission === 'granted') {
      await register(false);
    }
  } catch {
    // Offline, for example. It is tried again next time the app opens.
  }
}
