import { Button } from '@patternfly/react-core';
import { DownloadIcon } from '@patternfly/react-icons';
import JSZip from 'jszip';
import { buildHandoffFiles, handoffZipFilename } from '@shared/handoffBundle';
import { usePlan } from '../hooks/usePlan';

export function HandoffDownloadButton() {
  const { plan, exportPlanJson, setStatusMessage } = usePlan();

  const download = async () => {
    const planJson = exportPlanJson();
    const files = buildHandoffFiles(plan, planJson);
    const zip = new JSZip();
    for (const file of files) {
      zip.file(file.filename, file.content);
    }
    const blob = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = handoffZipFilename(plan.name);
    a.click();
    URL.revokeObjectURL(url);
    setStatusMessage('Customer handoff ZIP downloaded');
  };

  return (
    <Button icon={<DownloadIcon />} onClick={() => void download()}>
      Download customer handoff (ZIP)
    </Button>
  );
}
