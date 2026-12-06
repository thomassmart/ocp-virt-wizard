import { useMemo, useState } from 'react';
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuList,
  Popper,
  SearchInput,
  MenuToggle,
} from '@patternfly/react-core';
import { findCpu, searchCpus } from '@shared/cpuCatalog';
import { usePlan } from '../hooks/usePlan';

interface Props {
  id: string;
  label: string;
  isRequired?: boolean;
  validated?: 'default' | 'error';
}

export function CpuSearchField({ id, label, isRequired, validated }: Props) {
  const { plan, setAnswers } = usePlan();
  const selected = findCpu(plan.answers.cpuModelId);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const results = useMemo(() => searchCpus(query), [query]);

  const clearCpu = () => {
    setAnswers({
      cpuModelId: '',
    });
    setQuery('');
    setOpen(false);
  };

  const selectCpu = (cpuId: string) => {
    if (!cpuId || cpuId === 'none') return;
    if (cpuId === '__clear__') {
      clearCpu();
      return;
    }
    const cpu = findCpu(cpuId);
    if (!cpu) return;
    // Single batched update so CPU fields stay consistent (no half-applied selection).
    setAnswers({
      cpuModelId: cpu.id,
      coresPerSocket: cpu.coresPerSocket,
      cpuArch: cpu.arch,
    });
    setOpen(false);
    setQuery('');
  };

  const toggle = (
    <MenuToggle
      id={id}
      onClick={() => setOpen(!open)}
      isExpanded={open}
      style={{ width: '100%' }}
      aria-label={label}
      aria-invalid={validated === 'error'}
      aria-required={isRequired}
    >
      {selected
        ? `${selected.vendor} ${selected.name} (${selected.coresPerSocket} cores/socket)`
        : 'Search AMD / Intel CPUs…'}
    </MenuToggle>
  );

  const menu = (
    <Menu onSelect={(_e, itemId) => selectCpu(String(itemId))}>
      <MenuContent>
        <div className="pf-v6-u-p-sm">
          <SearchInput
            placeholder="e.g. EPYC, Gold 6248, i9-13900, Xeon…"
            value={query}
            onChange={(_e, v) => setQuery(v)}
            onClear={() => setQuery('')}
            aria-label="Search CPUs"
          />
        </div>
        <MenuList style={{ maxHeight: '16rem', overflowY: 'auto' }}>
          {selected && (
            <MenuItem itemId="__clear__">Clear CPU selection</MenuItem>
          )}
          {results.length === 0 ? (
            <MenuItem isDisabled itemId="none">
              No matches
            </MenuItem>
          ) : (
            results.map((cpu) => (
              <MenuItem
                key={cpu.id}
                itemId={cpu.id}
                description={`${cpu.coresPerSocket} cores/socket · HT×${cpu.threadsPerCore}${
                  cpu.codeName ? ` · ${cpu.codeName}` : ''
                }`}
                isSelected={cpu.id === plan.answers.cpuModelId}
              >
                {cpu.vendor} {cpu.name}
              </MenuItem>
            ))
          )}
        </MenuList>
      </MenuContent>
    </Menu>
  );

  return (
    <Popper
      trigger={toggle}
      popper={menu}
      isVisible={open}
      onDocumentClick={(event) => {
        const target = event?.target as HTMLElement | null;
        if (target?.closest?.('.pf-v6-c-menu') || target?.closest?.('.pf-v6-c-menu-toggle')) {
          return;
        }
        setOpen(false);
      }}
    />
  );
}
