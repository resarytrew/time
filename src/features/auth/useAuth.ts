import { useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { auth, googleProvider } from '../../firebase';

export function useAuth(showToast: (message: string) => void) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  useEffect(
    () =>
      onAuthStateChanged(auth, (nextUser) => {
        setUser(nextUser);
        setAuthReady(true);
      }),
    [],
  );
  const handleSignIn = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('Вы вошли в аккаунт Ленты');
    } catch (err) {
      console.error('Sign in failed:', err);
      showToast('Вход через Google не выполнен.');
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      showToast('Вы вышли из аккаунта');
    } catch (err) {
      console.error('Sign out failed:', err);
      showToast('Не удалось выйти из аккаунта.');
    }
  };
  return { user, authReady, handleSignIn, handleSignOut };
}
