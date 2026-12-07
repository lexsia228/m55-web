import { useEffect, useState, type ReactNode } from 'react';

export type HarnessClerkAuthSnapshot = {
  isLoaded: boolean;
  userId: string | null;
};

let clerkSnap: HarnessClerkAuthSnapshot = { isLoaded: false, userId: null };
const clerkListeners = new Set<() => void>();

export function setHarnessClerkAuth(next: HarnessClerkAuthSnapshot): void {
  clerkSnap = next;
  for (const listener of clerkListeners) listener();
}

export function getHarnessClerkAuth(): HarnessClerkAuthSnapshot {
  return clerkSnap;
}

function useHarnessClerk(): HarnessClerkAuthSnapshot {
  const [, tick] = useState(0);
  useEffect(() => {
    const sub = () => tick((n) => n + 1);
    clerkListeners.add(sub);
    return () => {
      clerkListeners.delete(sub);
    };
  }, []);
  return clerkSnap;
}

export function useUser() {
  const auth = useHarnessClerk();
  return {
    user: auth.userId ? { id: auth.userId } : null,
    isLoaded: auth.isLoaded,
    isSignedIn: Boolean(auth.userId),
  };
}

export function useAuth() {
  const auth = useHarnessClerk();
  return {
    userId: auth.userId,
    isLoaded: auth.isLoaded,
    isSignedIn: Boolean(auth.userId),
  };
}

export function SignInButton({ children }: { children?: ReactNode }) {
  return <span data-testid="stub-sign-in">{children}</span>;
}

export function SignedIn({ children }: { children?: ReactNode }) {
  const { isSignedIn } = useAuth();
  return isSignedIn ? <>{children}</> : null;
}

export function SignedOut({ children }: { children?: ReactNode }) {
  const { isSignedIn } = useAuth();
  return isSignedIn ? null : <>{children}</>;
}

export function UserButton() {
  return null;
}