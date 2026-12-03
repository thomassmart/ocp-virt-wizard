import { Button } from '@patternfly/react-core';
import { ShareIcon } from '@patternfly/react-icons';
import { useCallback } from 'react';
import { api } from '../lib/api';
import { usePlan } from '../hooks/usePlan';

export function ReadOnlyShareButton() {
  const { plan, setStatusMessage } = usePlan();

  const share = useCallback(async () => {
    try {
      const { token, url } = await api.createShareToken(plan.id);
      const full = `${window.location.origin}${url}`;
      await navigator.clipboard.writeText(full);
      setStatusMessage(`Read-only link copied (expires in 7 days, token ${token.slice(0, 8)}…)`);
    } catch (e) {
      setStatusMessage(`Share link failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  }, [plan.id, setStatusMessage]);

  return (
    <Button variant="secondary" icon={<ShareIcon />} onClick={() => void share()}>
      Copy read-only share link
    </Button>
  );
}
