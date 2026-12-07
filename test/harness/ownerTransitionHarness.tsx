import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { CoreEssencePanelBody } from '../../components/core/CoreEssencePanel';

export type HarnessClerkSnapshot = {
  isLoaded: boolean;
  userId: string | null;
};

declare global {
  interface Window {
    __m55OwnerHarness?: {
      setClerk: (snapshot: HarnessClerkSnapshot) => void;
      getMountCount: () => number;
    };
    __m55OwnerHarnessMountCount?: number;
  }
}

function HarnessApp() {
  const [clerk, setClerk] = useState<HarnessClerkSnapshot>({
    isLoaded: false,
    userId: null,
  });

  useEffect(() => {
    window.__m55OwnerHarnessMountCount = (window.__m55OwnerHarnessMountCount ?? 0) + 1;
    window.__m55OwnerHarness = {
      setClerk: (snapshot) => setClerk(snapshot),
      getMountCount: () => window.__m55OwnerHarnessMountCount ?? 0,
    };
  }, []);

  return <CoreEssencePanelBody isLoaded={clerk.isLoaded} userId={clerk.userId} />;
}

const mountNode = document.getElementById('root');
if (mountNode) {
  createRoot(mountNode).render(<HarnessApp />);
}