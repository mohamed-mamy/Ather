import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authApi } from '../api/auth.api.js';
import { setUnauthorizedHandler } from '../api/client.js';
import {
  clearStoredCredential,
  getStoredCredential,
  setStoredCredential,
} from './token-storage.js';
import { demoUser, endDemo, isDemoActive, startDemo } from '../demo/demoMode.js';

const currentLocale = () => (typeof document !== 'undefined' && document.documentElement.lang === 'ar' ? 'ar' : 'en');

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [status, setStatus] = useState('checking'); // 'checking' | 'authenticated' | 'unauthenticated'
  const [user, setUser] = useState(null);
  const [demo, setDemo] = useState(() => isDemoActive());
  const [sessionCheck, setSessionCheck] = useState(0);

  const clearSession = useCallback(() => {
    clearStoredCredential();
    setUser(null);
    setStatus('unauthenticated');
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearSession();
    });
    return () => setUnauthorizedHandler(null);
  }, [clearSession]);

  useEffect(() => {
    let active = true;
    if (isDemoActive()) {
      // Demo visitor: a local, illustrative identity. No credential is created or used.
      setUser(demoUser(currentLocale()));
      setStatus('authenticated');
      setDemo(true);
      return undefined;
    }
    setDemo(false);
    const credential = getStoredCredential();

    if (!credential) {
      setStatus('unauthenticated');
      setUser(null);
      return;
    }

    authApi
      .me()
      .then((teacher) => {
        if (!active) return;
        setUser(teacher);
        setStatus('authenticated');
      })
      .catch(() => {
        if (!active) return;
        clearSession();
      });

    return () => {
      active = false;
    };
  }, [clearSession, sessionCheck]);

  const enterDemo = useCallback(() => {
    startDemo();
    setDemo(true);
    setUser(demoUser(currentLocale()));
    setStatus('authenticated');
  }, []);

  // Ends the demo and resumes the real session, if this browser had one.
  const leaveDemo = useCallback(() => {
    endDemo();
    setDemo(false);
    setUser(null);
    setStatus(getStoredCredential() ? 'checking' : 'unauthenticated');
    setSessionCheck((n) => n + 1);
  }, []);

  const signIn = useCallback(async ({ email, password }) => {
    if (isDemoActive()) {
      endDemo();
      setDemo(false);
    }
    const result = await authApi.login({ email, password });
    setStoredCredential(result.credential);
    setUser(result.user);
    setStatus('authenticated');
    return result.user;
  }, []);

  const signOut = useCallback(async () => {
    if (isDemoActive()) {
      leaveDemo();
      return;
    }
    try {
      if (getStoredCredential()) {
        await authApi.logout();
      }
    } catch {
      // Clear local session even if server revocation already expired
    } finally {
      clearSession();
    }
  }, [clearSession, leaveDemo]);

  const updateUser = useCallback((updatedTeacher) => {
    setUser(updatedTeacher);
  }, []);

  const value = useMemo(
    () => ({
      status,
      user,
      isAuthenticated: status === 'authenticated' && Boolean(user),
      isChecking: status === 'checking',
      isDemo: demo,
      enterDemo,
      leaveDemo,
      signIn,
      signOut,
      updateUser,
      clearSession,
    }),
    [status, user, demo, enterDemo, leaveDemo, signIn, signOut, updateUser, clearSession]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
