import { useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  linkWithCredential,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { auth, googleProvider } from '../../firebaseApp';

export function useAuth(showToast: (message: string) => void) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authVersion, setAuthVersion] = useState(0);
  const [authDialogOpen, setAuthDialogOpen] = useState(false);

  useEffect(
    () =>
      onAuthStateChanged(auth, (nextUser) => {
        setUser(nextUser);
        setAuthReady(true);
      }),
    [],
  );

  // Existing entry points now open the unified sign-in dialog.
  const handleSignIn = async (): Promise<void> => { setAuthDialogOpen(true); };
  const closeAuthDialog = () => setAuthDialogOpen(false);

  const handleGoogleSignIn = async (): Promise<void> => {
    await signInWithPopup(auth, googleProvider);
    closeAuthDialog();
    showToast('Вы вошли в аккаунт Ленты');
  };

  const handleEmailSignIn = async (email: string, password: string): Promise<boolean> => {
    const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
    if (credential.user.emailVerified) {
      closeAuthDialog();
      showToast('Вы вошли в аккаунт Ленты');
    }
    return credential.user.emailVerified;
  };

  const handleEmailRegister = async (email: string, password: string): Promise<void> => {
    const credential = await createUserWithEmailAndPassword(auth, email.trim(), password);
    await sendEmailVerification(credential.user);
    showToast('Отправлено письмо для подтверждения адреса');
  };

  const handlePasswordReset = (email: string): Promise<void> =>
    sendPasswordResetEmail(auth, email.trim());

  const handleResendVerification = async (): Promise<void> => {
    const current = auth.currentUser;
    if (!current) throw new Error('Войдите в аккаунт.');
    if (current.emailVerified) return;
    await sendEmailVerification(current);
    showToast('Письмо подтверждения отправлено повторно');
  };

  const handleCheckVerification = async (): Promise<boolean> => {
    const current = auth.currentUser;
    if (!current) throw new Error('Войдите в аккаунт.');
    await reload(current);
    await current.getIdToken(true);
    // Firebase updates the same User object in place. Force a new render and
    // a Firestore-profile refresh after emailVerified changes.
    setAuthVersion((version) => version + 1);
    if (current.emailVerified) {
      closeAuthDialog();
      showToast('Электронная почта подтверждена');
    }
    return current.emailVerified;
  };

  const handleLinkPassword = async (password: string): Promise<void> => {
    const current = auth.currentUser;
    if (!current?.email) throw new Error('У аккаунта нет адреса электронной почты.');
    if (current.providerData.some((provider) => provider.providerId === 'password')) {
      throw new Error('Пароль уже подключён к этому аккаунту.');
    }
    await linkWithCredential(current, EmailAuthProvider.credential(current.email, password));
    setAuthVersion((version) => version + 1);
    showToast('Вход по паролю привязан к вашему аккаунту');
  };

  const handleSignOut = async (): Promise<void> => {
    try {
      await signOut(auth);
      closeAuthDialog();
      showToast('Вы вышли из аккаунта');
    } catch (err) {
      console.error('Sign out failed:', err);
      showToast('Не удалось выйти из аккаунта.');
    }
  };

  return {
    user,
    authReady,
    authVersion,
    authDialogOpen,
    handleSignIn,
    closeAuthDialog,
    handleGoogleSignIn,
    handleEmailSignIn,
    handleEmailRegister,
    handlePasswordReset,
    handleResendVerification,
    handleCheckVerification,
    handleLinkPassword,
    handleSignOut,
  };
}
