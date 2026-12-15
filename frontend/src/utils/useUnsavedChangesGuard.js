import { useEffect } from 'react';

/**
 * Warns before the tab is closed or reloaded while there are unsaved changes.
 * (The app uses <BrowserRouter>, which has no in-app navigation blocker; wizard
 * drafts are autosaved per account, so in-app navigation does not lose data.)
 */
export function useUnsavedChangesGuard(active, message) {
  useEffect(() => {
    if (!active) return undefined;
    function handleBeforeUnload(event) {
      event.preventDefault();
      event.returnValue = message;
      return message;
    }
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [active, message]);
}
