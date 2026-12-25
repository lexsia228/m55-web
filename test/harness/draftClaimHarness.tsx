import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { DraftClaimOnLogin } from '../../components/dtr/DraftClaimOnLogin';
import type { DtrDraftSyncPayload } from '../../lib/m55/dtrDraftClientSync';
import {
  getDtrDraftAuthEpochForTest,
  isDtrDraftAuthEpochCurrent,
  queueDtrDraftSync,
} from '../../lib/m55/dtrDraftClientSync';
import {
  setHarnessClerkAuth,
  type HarnessClerkAuthSnapshot,
} from './stubs/clerk-nextjs';

declare global {
  interface Window {
    __m55DraftClaimHarness?: {
      setClerk: (snapshot: HarnessClerkAuthSnapshot) => void;
      queueDtrDraftSync: (userId: string | null, profile: DtrDraftSyncPayload) => void;
      isDtrDraftAuthEpochCurrent: (userId: string | null | undefined, epoch: number) => boolean;
      getAuthEpoch: () => number;
    };
  }
}

function HarnessApp() {
  const [clerk, setClerk] = useState<HarnessClerkAuthSnapshot>({
    isLoaded: false,
    userId: null,
  });

  useEffect(() => {
    window.__m55DraftClaimHarness = {
      setClerk: (snapshot) => {
        setHarnessClerkAuth(snapshot);
        setClerk(snapshot);
      },
      queueDtrDraftSync,
      isDtrDraftAuthEpochCurrent,
      getAuthEpoch: getDtrDraftAuthEpochForTest,
    };
  }, []);

  return <DraftClaimOnLogin />;
}

const mountNode = document.getElementById('root');
if (mountNode) {
  createRoot(mountNode).render(<HarnessApp />);
}