import { Alert } from '@patternfly/react-core';
import type { ThirdPartyStorageVendor } from '@shared/planSchema';

const VENDOR_LABELS: Record<Exclude<ThirdPartyStorageVendor, 'tbd'>, string> = {
  pure: 'Pure Storage',
  netapp: 'NetApp',
  dell: 'Dell (PowerFlex / PowerStore / PowerMax)',
  portworx: 'Portworx',
  'ibm-fusion-hci': 'IBM Fusion HCI',
  'ibm-fusion-sds': 'IBM Fusion SDS',
  ibm: 'IBM Storage (FlashSystem / other CSI)',
  hitachi: 'Hitachi Vantara',
  other: 'Other vendor',
};

interface Props {
  vendor: ThirdPartyStorageVendor;
}

export function ThirdPartyStorageAlert({ vendor }: Props) {
  if (vendor === 'tbd') return null;
  const label = VENDOR_LABELS[vendor] ?? vendor;
  return (
    <Alert variant="warning" isInline title={`${label} is not yet supported by this tool`} className="pf-v6-u-mb-md">
      Planning, analysis, and YAML export are limited to generic external-CSI stubs. Capture
      vendor-specific requirements in <strong>Storage notes</strong> and consult{' '}
      <a href="https://red.ht/workswithvirt" target="_blank" rel="noreferrer">
        works with virt
      </a>
      .
    </Alert>
  );
}
