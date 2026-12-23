import { useEffect, useRef, useState } from 'react';
import { loadGisScript } from '../../utils/googleDrive';
import type { WindowWithGis } from '../../utils/googleDrive';

interface GoogleSignInButtonProps {
  clientId: string | null | undefined;
  dark: boolean;
  text?: 'continue_with' | 'signup_with';
  onCredential: (credential: string) => void;
}

/** Google's own button. It hands back a signed credential that the server verifies. */
export default function GoogleSignInButton({
  clientId,
  dark,
  text = 'continue_with',
  onCredential,
}: GoogleSignInButtonProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const onCredentialRef = useRef(onCredential);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    onCredentialRef.current = onCredential;
  }, [onCredential]);

  useEffect(() => {
    if (!clientId) return;
    let cancelled = false;
    loadGisScript()
      .then(() => {
        const api = (window as WindowWithGis).google?.accounts?.id;
        const el = containerRef.current;
        if (cancelled || !el) return;
        if (!api) {
          setFailed(true);
          return;
        }
        api.initialize({
          client_id: clientId,
          callback: (res) => onCredentialRef.current(res.credential),
        });
        el.replaceChildren();
        api.renderButton(el, {
          theme: dark ? 'filled_black' : 'outline',
          size: 'large',
          text,
          width: Math.min(400, Math.max(200, el.offsetWidth)),
        });
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [clientId, dark, text]);

  if (failed) {
    return (
      <p className="text-xs text-center text-rose-600 dark:text-rose-400">
        Google sign-in could not load. Check your connection or ad blocker, then reload.
      </p>
    );
  }
  return <div ref={containerRef} className="w-full min-h-[44px] flex justify-center" />;
}
