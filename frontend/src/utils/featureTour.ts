const TOUR_STORAGE_PREFIX = 'daily-notes-tour-seen-v1:';

export function hasCompletedFeatureTour(userId: number): boolean {
  try {
    return localStorage.getItem(`${TOUR_STORAGE_PREFIX}${userId}`) === 'true';
  } catch {
    return false;
  }
}

export function markFeatureTourCompleted(userId: number): void {
  try {
    localStorage.setItem(`${TOUR_STORAGE_PREFIX}${userId}`, 'true');
  } catch {
    // ignore storage errors
  }
}
