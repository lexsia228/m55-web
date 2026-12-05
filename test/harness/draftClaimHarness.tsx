import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { DraftClaimOnLogin } from '../../components/dtr/DraftClaimOnLogin';
import {
  getDtrDraftAuthEpochForTest,
  isDtrDraftAuthEpochCurrent,
  queueDtrDraftSync,
} from '../../lib/m55/dtrDraftClientSync';
import {
  setHarnessClerkAuth,
  type HarnessClerkAuthSnapshot,
} from './stubs/clerk-nextjs';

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