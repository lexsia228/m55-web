import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import DtrLpPremiumContinuityIntro from '../../components/dtr/DtrLpPremiumContinuityIntro';
import DtrPaidResultContextStrip from '../../components/dtr/DtrPaidResultContextStrip';
import {
  setHarnessClerkAuth,
  type HarnessClerkAuthSnapshot,
} from './stubs/clerk-nextjs';

declare global {
  interface Window {
    __m55PremiumOwnerHarness?: {
      setClerk: (snapshot: HarnessClerkAuthSnapshot) => void;
    };
  }
}

function HarnessApp() {
  const [clerk, setClerk] = useState<HarnessClerkAuthSnapshot>({
    isLoaded: false,
    userId: null,
  });

  useEffect(() => {
    window.__m55PremiumOwnerHarness = {
      setClerk: (snapshot) => {
        setHarnessClerkAuth(snapshot);
        setClerk(snapshot);
      },
    };
  }, []);

  return (
    <div data-testid="m55-premium-owner-harness-root">
      <DtrLpPremiumContinuityIntro />
      <DtrPaidResultContextStrip ownerId={clerk.userId} ownerReady={clerk.isLoaded} />
    </div>
  );
}

const mountNode = document.getElementById('root');
if (mountNode) {
  createRoot(mountNode).render(<HarnessApp />);
}