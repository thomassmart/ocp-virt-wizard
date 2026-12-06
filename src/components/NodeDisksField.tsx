import {
  Button,
  Flex,
  FlexItem,
  FormSelect,
  FormSelectOption,
  InputGroup,
  InputGroupItem,
  InputGroupText,
  TextInput,
} from '@patternfly/react-core';
import { MinusCircleIcon, PlusCircleIcon } from '@patternfly/react-icons';
import type { AdditionalDisk, DiskMediaType, DiskPurpose } from '@shared/planSchema';
import { defaultDiskPurpose } from '@shared/answerDerivations';
import { usePlan } from '../hooks/usePlan';

const MEDIA_OPTIONS: Array<{ value: DiskMediaType; label: string }> = [
  { value: 'nvme', label: 'NVMe' },
  { value: 'ssd', label: 'SSD' },
  { value: 'sata-ssd', label: 'SATA SSD' },
  { value: 'sas', label: 'SAS' },
  { value: 'hdd', label: 'HDD' },
  { value: 'other', label: 'Other' },
];

const PURPOSE_OPTIONS: Array<{ value: DiskPurpose | ''; label: string }> = [
  { value: '', label: 'Purpose (optional)' },
  { value: 'os', label: 'OS' },
  { value: 'odf', label: 'ODF' },
  { value: 'lvms', label: 'Local (LVMS)' },
  { value: 'scratch', label: 'Scratch' },
  { value: 'other', label: 'Other' },
];

function newDisk(storageProvider: Parameters<typeof defaultDiskPurpose>[0]): AdditionalDisk {
  return {
    id: crypto.randomUUID(),
    mediaType: 'nvme',
    sizeGiB: 1000,
    purpose: defaultDiskPurpose(storageProvider),
  };
}

export function NodeDisksField() {
  const { plan, setAnswer } = usePlan();
  const disks = plan.answers.additionalDisks ?? [];
  const storageProvider = plan.answers.storageProvider;

  const update = (next: AdditionalDisk[]) => {
    setAnswer('additionalDisks', next);
  };

  const patchDisk = (id: string, patch: Partial<AdditionalDisk>) => {
    update(disks.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  };

  return (
    <div className="planner-disk-list">
      {disks.length === 0 && (
        <p className="pf-v6-u-color-200 pf-v6-u-mb-sm">
          No additional disks yet. Add disks for ODF OSDs, Local (LVMS), scratch, or other capacity.
        </p>
      )}
      {disks.map((disk, index) => (
        <Flex
          key={disk.id}
          className="planner-disk-row"
          alignItems={{ default: 'alignItemsCenter' }}
          spaceItems={{ default: 'spaceItemsMd' }}
          flexWrap={{ default: 'nowrap' }}
        >
          <FlexItem flex={{ default: 'flex_1' }} style={{ minWidth: '7rem' }}>
            <FormSelect
              id={`disk-media-${disk.id}`}
              aria-label={`Disk ${index + 1} media type`}
              value={disk.mediaType}
              onChange={(_e, v) => patchDisk(disk.id, { mediaType: v as DiskMediaType })}
            >
              {MEDIA_OPTIONS.map((o) => (
                <FormSelectOption key={o.value} value={o.value} label={o.label} />
              ))}
            </FormSelect>
          </FlexItem>
          <FlexItem style={{ minWidth: '9rem', maxWidth: '11rem' }}>
            <InputGroup>
              <InputGroupItem isFill>
                <TextInput
                  id={`disk-size-${disk.id}`}
                  type="number"
                  min={1}
                  aria-label={`Disk ${index + 1} size GiB`}
                  value={disk.sizeGiB}
                  onChange={(_e, v) =>
                    patchDisk(disk.id, { sizeGiB: Math.max(1, Number(v) || 1) })
                  }
                  validated="default"
                />
              </InputGroupItem>
              <InputGroupText id={`disk-size-unit-${disk.id}`}>GiB</InputGroupText>
            </InputGroup>
          </FlexItem>
          <FlexItem flex={{ default: 'flex_1' }} style={{ minWidth: '8rem' }}>
            <FormSelect
              id={`disk-purpose-${disk.id}`}
              aria-label={`Disk ${index + 1} purpose`}
              value={disk.purpose ?? ''}
              onChange={(_e, v) =>
                patchDisk(disk.id, {
                  purpose: v ? (v as DiskPurpose) : undefined,
                })
              }
            >
              {PURPOSE_OPTIONS.map((o) => (
                <FormSelectOption key={o.label} value={o.value} label={o.label} />
              ))}
            </FormSelect>
          </FlexItem>
          <FlexItem>
            <Button
              variant="plain"
              icon={<MinusCircleIcon />}
              aria-label={`Remove disk ${index + 1}`}
              onClick={() => update(disks.filter((d) => d.id !== disk.id))}
            />
          </FlexItem>
        </Flex>
      ))}
      <Button
        variant="link"
        icon={<PlusCircleIcon />}
        onClick={() => update([...disks, newDisk(storageProvider)])}
        className="pf-v6-u-mt-sm"
      >
        Add disk
      </Button>
    </div>
  );
}
