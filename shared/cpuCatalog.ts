export interface CpuModel {
  id: string;
  vendor: 'Intel' | 'AMD';
  name: string;
  /** Physical cores per socket */
  coresPerSocket: number;
  /** Threads per core (SMT / Hyper-Threading) */
  threadsPerCore: number;
  arch: 'x86_64';
  /** Code name / microarchitecture (searchable) */
  codeName?: string;
  /** Virt extensions present (VT-x / AMD-V) — true for all catalog SKUs */
  virtExtensions: true;
}

function cpu(
  id: string,
  vendor: 'Intel' | 'AMD',
  name: string,
  cores: number,
  codeName?: string,
  threads = 2,
): CpuModel {
  return {
    id,
    vendor,
    name,
    coresPerSocket: cores,
    threadsPerCore: threads,
    arch: 'x86_64',
    ...(codeName ? { codeName } : {}),
    virtExtensions: true,
  };
}

/** Representative x86 CPUs (~2011–2026), server + desktop/workstation/HEDT. */
export const CPU_CATALOG: CpuModel[] = [
  // --- Intel Xeon E5 (Sandy Bridge–Broadwell, 2012–2016) ---
  cpu('intel-xeon-e5-2620', 'Intel', 'Xeon E5-2620', 6, 'Sandy Bridge-EP'),
  cpu('intel-xeon-e5-2630', 'Intel', 'Xeon E5-2630', 6, 'Sandy Bridge-EP'),
  cpu('intel-xeon-e5-2640', 'Intel', 'Xeon E5-2640', 6, 'Sandy Bridge-EP'),
  cpu('intel-xeon-e5-2650', 'Intel', 'Xeon E5-2650', 8, 'Sandy Bridge-EP'),
  cpu('intel-xeon-e5-2660', 'Intel', 'Xeon E5-2660', 8, 'Sandy Bridge-EP'),
  cpu('intel-xeon-e5-2670', 'Intel', 'Xeon E5-2670', 8, 'Sandy Bridge-EP'),
  cpu('intel-xeon-e5-2680', 'Intel', 'Xeon E5-2680', 8, 'Sandy Bridge-EP'),
  cpu('intel-xeon-e5-2690', 'Intel', 'Xeon E5-2690', 8, 'Sandy Bridge-EP'),
  cpu('intel-xeon-e5-2650v2', 'Intel', 'Xeon E5-2650 v2', 8, 'Ivy Bridge-EP'),
  cpu('intel-xeon-e5-2660v2', 'Intel', 'Xeon E5-2660 v2', 10, 'Ivy Bridge-EP'),
  cpu('intel-xeon-e5-2670v2', 'Intel', 'Xeon E5-2670 v2', 10, 'Ivy Bridge-EP'),
  cpu('intel-xeon-e5-2680v2', 'Intel', 'Xeon E5-2680 v2', 10, 'Ivy Bridge-EP'),
  cpu('intel-xeon-e5-2690v2', 'Intel', 'Xeon E5-2690 v2', 10, 'Ivy Bridge-EP'),
  cpu('intel-xeon-e5-2697v2', 'Intel', 'Xeon E5-2697 v2', 12, 'Ivy Bridge-EP'),
  cpu('intel-xeon-e5-2620v3', 'Intel', 'Xeon E5-2620 v3', 6, 'Haswell-EP'),
  cpu('intel-xeon-e5-2630v3', 'Intel', 'Xeon E5-2630 v3', 8, 'Haswell-EP'),
  cpu('intel-xeon-e5-2640v3', 'Intel', 'Xeon E5-2640 v3', 8, 'Haswell-EP'),
  cpu('intel-xeon-e5-2650v3', 'Intel', 'Xeon E5-2650 v3', 10, 'Haswell-EP'),
  cpu('intel-xeon-e5-2660v3', 'Intel', 'Xeon E5-2660 v3', 10, 'Haswell-EP'),
  cpu('intel-xeon-e5-2670v3', 'Intel', 'Xeon E5-2670 v3', 12, 'Haswell-EP'),
  cpu('intel-xeon-e5-2680v3', 'Intel', 'Xeon E5-2680 v3', 12, 'Haswell-EP'),
  cpu('intel-xeon-e5-2690v3', 'Intel', 'Xeon E5-2690 v3', 12, 'Haswell-EP'),
  cpu('intel-xeon-e5-2697v3', 'Intel', 'Xeon E5-2697 v3', 14, 'Haswell-EP'),
  cpu('intel-xeon-e5-2699v3', 'Intel', 'Xeon E5-2699 v3', 18, 'Haswell-EP'),
  cpu('intel-xeon-e5-2620v4', 'Intel', 'Xeon E5-2620 v4', 8, 'Broadwell-EP'),
  cpu('intel-xeon-e5-2630v4', 'Intel', 'Xeon E5-2630 v4', 10, 'Broadwell-EP'),
  cpu('intel-xeon-e5-2650v4', 'Intel', 'Xeon E5-2650 v4', 12, 'Broadwell-EP'),
  cpu('intel-xeon-e5-2660v4', 'Intel', 'Xeon E5-2660 v4', 14, 'Broadwell-EP'),
  cpu('intel-xeon-e5-2680v4', 'Intel', 'Xeon E5-2680 v4', 14, 'Broadwell-EP'),
  cpu('intel-xeon-e5-2690v4', 'Intel', 'Xeon E5-2690 v4', 14, 'Broadwell-EP'),
  cpu('intel-xeon-e5-2697v4', 'Intel', 'Xeon E5-2697 v4', 18, 'Broadwell-EP'),
  cpu('intel-xeon-e5-2699v4', 'Intel', 'Xeon E5-2699 v4', 22, 'Broadwell-EP'),

  // --- Intel Xeon E7 (2011–2016) ---
  cpu('intel-xeon-e7-4830', 'Intel', 'Xeon E7-4830', 8, 'Westmere-EX'),
  cpu('intel-xeon-e7-4850', 'Intel', 'Xeon E7-4850', 10, 'Westmere-EX'),
  cpu('intel-xeon-e7-4870', 'Intel', 'Xeon E7-4870', 10, 'Westmere-EX'),
  cpu('intel-xeon-e7-8850', 'Intel', 'Xeon E7-8850', 10, 'Westmere-EX'),
  cpu('intel-xeon-e7-4830v2', 'Intel', 'Xeon E7-4830 v2', 10, 'Ivy Bridge-EX'),
  cpu('intel-xeon-e7-4850v2', 'Intel', 'Xeon E7-4850 v2', 12, 'Ivy Bridge-EX'),
  cpu('intel-xeon-e7-4870v2', 'Intel', 'Xeon E7-4870 v2', 15, 'Ivy Bridge-EX'),
  cpu('intel-xeon-e7-8890v2', 'Intel', 'Xeon E7-8890 v2', 15, 'Ivy Bridge-EX'),
  cpu('intel-xeon-e7-4850v3', 'Intel', 'Xeon E7-4850 v3', 14, 'Haswell-EX'),
  cpu('intel-xeon-e7-8880v3', 'Intel', 'Xeon E7-8880 v3', 18, 'Haswell-EX'),
  cpu('intel-xeon-e7-8890v3', 'Intel', 'Xeon E7-8890 v3', 18, 'Haswell-EX'),
  cpu('intel-xeon-e7-8890v4', 'Intel', 'Xeon E7-8890 v4', 24, 'Broadwell-EX'),

  // --- Intel Xeon Scalable 1st gen (Skylake-SP, 2017) ---
  cpu('intel-xeon-bronze-3104', 'Intel', 'Xeon Bronze 3104', 6, 'Skylake-SP'),
  cpu('intel-xeon-bronze-3106', 'Intel', 'Xeon Bronze 3106', 8, 'Skylake-SP'),
  cpu('intel-xeon-silver-4110', 'Intel', 'Xeon Silver 4110', 8, 'Skylake-SP'),
  cpu('intel-xeon-silver-4114', 'Intel', 'Xeon Silver 4114', 10, 'Skylake-SP'),
  cpu('intel-xeon-silver-4116', 'Intel', 'Xeon Silver 4116', 12, 'Skylake-SP'),
  cpu('intel-xeon-gold-5115', 'Intel', 'Xeon Gold 5115', 10, 'Skylake-SP'),
  cpu('intel-xeon-gold-5118', 'Intel', 'Xeon Gold 5118', 12, 'Skylake-SP'),
  cpu('intel-xeon-gold-5120', 'Intel', 'Xeon Gold 5120', 14, 'Skylake-SP'),
  cpu('intel-xeon-gold-6126', 'Intel', 'Xeon Gold 6126', 12, 'Skylake-SP'),
  cpu('intel-xeon-gold-6130', 'Intel', 'Xeon Gold 6130', 16, 'Skylake-SP'),
  cpu('intel-xeon-gold-6138', 'Intel', 'Xeon Gold 6138', 20, 'Skylake-SP'),
  cpu('intel-xeon-gold-6140', 'Intel', 'Xeon Gold 6140', 18, 'Skylake-SP'),
  cpu('intel-xeon-gold-6148', 'Intel', 'Xeon Gold 6148', 20, 'Skylake-SP'),
  cpu('intel-xeon-gold-6154', 'Intel', 'Xeon Gold 6154', 18, 'Skylake-SP'),
  cpu('intel-xeon-platinum-8153', 'Intel', 'Xeon Platinum 8153', 16, 'Skylake-SP'),
  cpu('intel-xeon-platinum-8160', 'Intel', 'Xeon Platinum 8160', 24, 'Skylake-SP'),
  cpu('intel-xeon-platinum-8168', 'Intel', 'Xeon Platinum 8168', 24, 'Skylake-SP'),
  cpu('intel-xeon-platinum-8176', 'Intel', 'Xeon Platinum 8176', 28, 'Skylake-SP'),
  cpu('intel-xeon-platinum-8180', 'Intel', 'Xeon Platinum 8180', 28, 'Skylake-SP'),

  // --- Intel Xeon Scalable 2nd gen (Cascade Lake, 2019) ---
  cpu('intel-xeon-bronze-3204', 'Intel', 'Xeon Bronze 3204', 6, 'Cascade Lake'),
  cpu('intel-xeon-silver-4208', 'Intel', 'Xeon Silver 4208', 8, 'Cascade Lake'),
  cpu('intel-xeon-silver-4210', 'Intel', 'Xeon Silver 4210', 10, 'Cascade Lake'),
  cpu('intel-xeon-silver-4214', 'Intel', 'Xeon Silver 4214', 12, 'Cascade Lake'),
  cpu('intel-xeon-silver-4216', 'Intel', 'Xeon Silver 4216', 16, 'Cascade Lake'),
  cpu('intel-xeon-gold-5215', 'Intel', 'Xeon Gold 5215', 10, 'Cascade Lake'),
  cpu('intel-xeon-gold-5218', 'Intel', 'Xeon Gold 5218', 16, 'Cascade Lake'),
  cpu('intel-xeon-gold-5220', 'Intel', 'Xeon Gold 5220', 18, 'Cascade Lake'),
  cpu('intel-xeon-gold-6230', 'Intel', 'Xeon Gold 6230', 20, 'Cascade Lake'),
  cpu('intel-xeon-gold-6238', 'Intel', 'Xeon Gold 6238', 22, 'Cascade Lake'),
  cpu('intel-xeon-gold-6240', 'Intel', 'Xeon Gold 6240', 18, 'Cascade Lake'),
  cpu('intel-xeon-gold-6248', 'Intel', 'Xeon Gold 6248', 20, 'Cascade Lake'),
  cpu('intel-xeon-gold-6252', 'Intel', 'Xeon Gold 6252', 24, 'Cascade Lake'),
  cpu('intel-xeon-gold-6254', 'Intel', 'Xeon Gold 6254', 18, 'Cascade Lake'),
  cpu('intel-xeon-gold-6258r', 'Intel', 'Xeon Gold 6258R', 28, 'Cascade Lake'),
  cpu('intel-xeon-platinum-8253', 'Intel', 'Xeon Platinum 8253', 16, 'Cascade Lake'),
  cpu('intel-xeon-platinum-8260', 'Intel', 'Xeon Platinum 8260', 24, 'Cascade Lake'),
  cpu('intel-xeon-platinum-8270', 'Intel', 'Xeon Platinum 8270', 26, 'Cascade Lake'),
  cpu('intel-xeon-platinum-8280', 'Intel', 'Xeon Platinum 8280', 28, 'Cascade Lake'),

  // --- Intel Xeon Scalable 3rd gen (Ice Lake-SP, 2021) ---
  cpu('intel-xeon-silver-4309y', 'Intel', 'Xeon Silver 4309Y', 8, 'Ice Lake-SP'),
  cpu('intel-xeon-silver-4310', 'Intel', 'Xeon Silver 4310', 12, 'Ice Lake-SP'),
  cpu('intel-xeon-silver-4314', 'Intel', 'Xeon Silver 4314', 16, 'Ice Lake-SP'),
  cpu('intel-xeon-silver-4316', 'Intel', 'Xeon Silver 4316', 20, 'Ice Lake-SP'),
  cpu('intel-xeon-gold-5315y', 'Intel', 'Xeon Gold 5315Y', 8, 'Ice Lake-SP'),
  cpu('intel-xeon-gold-5317', 'Intel', 'Xeon Gold 5317', 12, 'Ice Lake-SP'),
  cpu('intel-xeon-gold-5318y', 'Intel', 'Xeon Gold 5318Y', 24, 'Ice Lake-SP'),
  cpu('intel-xeon-gold-5320', 'Intel', 'Xeon Gold 5320', 26, 'Ice Lake-SP'),
  cpu('intel-xeon-gold-6330', 'Intel', 'Xeon Gold 6330', 28, 'Ice Lake-SP'),
  cpu('intel-xeon-gold-6338', 'Intel', 'Xeon Gold 6338', 32, 'Ice Lake-SP'),
  cpu('intel-xeon-gold-6342', 'Intel', 'Xeon Gold 6342', 24, 'Ice Lake-SP'),
  cpu('intel-xeon-gold-6348', 'Intel', 'Xeon Gold 6348', 28, 'Ice Lake-SP'),
  cpu('intel-xeon-gold-6354', 'Intel', 'Xeon Gold 6354', 18, 'Ice Lake-SP'),
  cpu('intel-xeon-platinum-8352y', 'Intel', 'Xeon Platinum 8352Y', 32, 'Ice Lake-SP'),
  cpu('intel-xeon-platinum-8358', 'Intel', 'Xeon Platinum 8358', 32, 'Ice Lake-SP'),
  cpu('intel-xeon-platinum-8360y', 'Intel', 'Xeon Platinum 8360Y', 36, 'Ice Lake-SP'),
  cpu('intel-xeon-platinum-8362', 'Intel', 'Xeon Platinum 8362', 32, 'Ice Lake-SP'),
  cpu('intel-xeon-platinum-8368', 'Intel', 'Xeon Platinum 8368', 38, 'Ice Lake-SP'),
  cpu('intel-xeon-platinum-8370c', 'Intel', 'Xeon Platinum 8370C', 32, 'Ice Lake-SP'),
  cpu('intel-xeon-platinum-8380', 'Intel', 'Xeon Platinum 8380', 40, 'Ice Lake-SP'),

  // --- Intel Xeon Scalable 4th gen (Sapphire Rapids, 2023) ---
  cpu('intel-xeon-bronze-3408u', 'Intel', 'Xeon Bronze 3408U', 8, 'Sapphire Rapids'),
  cpu('intel-xeon-silver-4410y', 'Intel', 'Xeon Silver 4410Y', 12, 'Sapphire Rapids'),
  cpu('intel-xeon-silver-4416+', 'Intel', 'Xeon Silver 4416+', 20, 'Sapphire Rapids'),
  cpu('intel-xeon-gold-5415+', 'Intel', 'Xeon Gold 5415+', 8, 'Sapphire Rapids'),
  cpu('intel-xeon-gold-5418y', 'Intel', 'Xeon Gold 5418Y', 24, 'Sapphire Rapids'),
  cpu('intel-xeon-gold-5420+', 'Intel', 'Xeon Gold 5420+', 28, 'Sapphire Rapids'),
  cpu('intel-xeon-gold-6430', 'Intel', 'Xeon Gold 6430', 32, 'Sapphire Rapids'),
  cpu('intel-xeon-gold-6442y', 'Intel', 'Xeon Gold 6442Y', 24, 'Sapphire Rapids'),
  cpu('intel-xeon-gold-6448y', 'Intel', 'Xeon Gold 6448Y', 32, 'Sapphire Rapids'),
  cpu('intel-xeon-gold-6454s', 'Intel', 'Xeon Gold 6454S', 32, 'Sapphire Rapids'),
  cpu('intel-xeon-platinum-8444h', 'Intel', 'Xeon Platinum 8444H', 16, 'Sapphire Rapids'),
  cpu('intel-xeon-platinum-8452y', 'Intel', 'Xeon Platinum 8452Y', 36, 'Sapphire Rapids'),
  cpu('intel-xeon-platinum-8460y+', 'Intel', 'Xeon Platinum 8460Y+', 40, 'Sapphire Rapids'),
  cpu('intel-xeon-platinum-8468', 'Intel', 'Xeon Platinum 8468', 48, 'Sapphire Rapids'),
  cpu('intel-xeon-platinum-8470', 'Intel', 'Xeon Platinum 8470', 52, 'Sapphire Rapids'),
  cpu('intel-xeon-platinum-8480+', 'Intel', 'Xeon Platinum 8480+', 56, 'Sapphire Rapids'),
  cpu('intel-xeon-platinum-8490h', 'Intel', 'Xeon Platinum 8490H', 60, 'Sapphire Rapids'),

  // --- Intel Xeon Scalable 5th gen (Emerald Rapids, 2023–2024) ---
  cpu('intel-xeon-bronze-3508u', 'Intel', 'Xeon Bronze 3508U', 8, 'Emerald Rapids'),
  cpu('intel-xeon-silver-4509y', 'Intel', 'Xeon Silver 4509Y', 8, 'Emerald Rapids'),
  cpu('intel-xeon-silver-4510', 'Intel', 'Xeon Silver 4510', 12, 'Emerald Rapids'),
  cpu('intel-xeon-silver-4514y', 'Intel', 'Xeon Silver 4514Y', 16, 'Emerald Rapids'),
  cpu('intel-xeon-gold-5515+', 'Intel', 'Xeon Gold 5515+', 8, 'Emerald Rapids'),
  cpu('intel-xeon-gold-5520+', 'Intel', 'Xeon Gold 5520+', 28, 'Emerald Rapids'),
  cpu('intel-xeon-gold-6530', 'Intel', 'Xeon Gold 6530', 32, 'Emerald Rapids'),
  cpu('intel-xeon-gold-6542y', 'Intel', 'Xeon Gold 6542Y', 24, 'Emerald Rapids'),
  cpu('intel-xeon-gold-6548y', 'Intel', 'Xeon Gold 6548Y', 32, 'Emerald Rapids'),
  cpu('intel-xeon-gold-6554s', 'Intel', 'Xeon Gold 6554S', 36, 'Emerald Rapids'),
  cpu('intel-xeon-platinum-8558', 'Intel', 'Xeon Platinum 8558', 48, 'Emerald Rapids'),
  cpu('intel-xeon-platinum-8562y+', 'Intel', 'Xeon Platinum 8562Y+', 32, 'Emerald Rapids'),
  cpu('intel-xeon-platinum-8568y+', 'Intel', 'Xeon Platinum 8568Y+', 48, 'Emerald Rapids'),
  cpu('intel-xeon-platinum-8570', 'Intel', 'Xeon Platinum 8570', 56, 'Emerald Rapids'),
  cpu('intel-xeon-platinum-8592+', 'Intel', 'Xeon Platinum 8592+', 64, 'Emerald Rapids'),

  // --- Intel Xeon 6 (Granite Rapids / Sierra Forest, 2024–2025) ---
  cpu('intel-xeon-6700p-6740p', 'Intel', 'Xeon 6740P', 48, 'Granite Rapids'),
  cpu('intel-xeon-6700p-6760p', 'Intel', 'Xeon 6760P', 64, 'Granite Rapids'),
  cpu('intel-xeon-6700p-6780p', 'Intel', 'Xeon 6780P', 86, 'Granite Rapids'),
  cpu('intel-xeon-6900p-6980p', 'Intel', 'Xeon 6980P', 128, 'Granite Rapids'),
  cpu('intel-xeon-6700e-6710e', 'Intel', 'Xeon 6710E', 64, 'Sierra Forest'),
  cpu('intel-xeon-6700e-6740e', 'Intel', 'Xeon 6740E', 96, 'Sierra Forest'),
  cpu('intel-xeon-6700e-6780e', 'Intel', 'Xeon 6780E', 144, 'Sierra Forest'),

  // --- Intel Xeon W workstation (2017–2024) ---
  cpu('intel-xeon-w-2123', 'Intel', 'Xeon W-2123', 4, 'Skylake-W'),
  cpu('intel-xeon-w-2133', 'Intel', 'Xeon W-2133', 6, 'Skylake-W'),
  cpu('intel-xeon-w-2145', 'Intel', 'Xeon W-2145', 8, 'Skylake-W'),
  cpu('intel-xeon-w-2155', 'Intel', 'Xeon W-2155', 10, 'Skylake-W'),
  cpu('intel-xeon-w-2175', 'Intel', 'Xeon W-2175', 14, 'Skylake-W'),
  cpu('intel-xeon-w-2195', 'Intel', 'Xeon W-2195', 18, 'Skylake-W'),
  cpu('intel-xeon-w-2223', 'Intel', 'Xeon W-2223', 4, 'Cascade Lake-W'),
  cpu('intel-xeon-w-2245', 'Intel', 'Xeon W-2245', 8, 'Cascade Lake-W'),
  cpu('intel-xeon-w-2255', 'Intel', 'Xeon W-2255', 10, 'Cascade Lake-W'),
  cpu('intel-xeon-w-2275', 'Intel', 'Xeon W-2275', 14, 'Cascade Lake-W'),
  cpu('intel-xeon-w-2295', 'Intel', 'Xeon W-2295', 18, 'Cascade Lake-W'),
  cpu('intel-xeon-w-3223', 'Intel', 'Xeon W-3223', 8, 'Cascade Lake-W'),
  cpu('intel-xeon-w-3245', 'Intel', 'Xeon W-3245', 16, 'Cascade Lake-W'),
  cpu('intel-xeon-w-3275', 'Intel', 'Xeon W-3275', 28, 'Cascade Lake-W'),
  cpu('intel-xeon-w-3323', 'Intel', 'Xeon W-3323', 12, 'Ice Lake-W'),
  cpu('intel-xeon-w-3335', 'Intel', 'Xeon W-3335', 16, 'Ice Lake-W'),
  cpu('intel-xeon-w-3345', 'Intel', 'Xeon W-3345', 24, 'Ice Lake-W'),
  cpu('intel-xeon-w-3365', 'Intel', 'Xeon W-3365', 32, 'Ice Lake-W'),
  cpu('intel-xeon-w-3375', 'Intel', 'Xeon W-3375', 38, 'Ice Lake-W'),
  cpu('intel-xeon-w5-3425', 'Intel', 'Xeon w5-3425', 12, 'Sapphire Rapids-W'),
  cpu('intel-xeon-w5-3435x', 'Intel', 'Xeon w5-3435X', 16, 'Sapphire Rapids-W'),
  cpu('intel-xeon-w7-3445', 'Intel', 'Xeon w7-3445', 20, 'Sapphire Rapids-W'),
  cpu('intel-xeon-w7-3465x', 'Intel', 'Xeon w7-3465X', 28, 'Sapphire Rapids-W'),
  cpu('intel-xeon-w9-3475x', 'Intel', 'Xeon w9-3475X', 36, 'Sapphire Rapids-W'),
  cpu('intel-xeon-w9-3495x', 'Intel', 'Xeon w9-3495X', 56, 'Sapphire Rapids-W'),

  // --- Intel Core desktop 2nd–6th gen (2011–2015) ---
  cpu('intel-core-i5-2500k', 'Intel', 'Core i5-2500K', 4, 'Sandy Bridge'),
  cpu('intel-core-i7-2600k', 'Intel', 'Core i7-2600K', 4, 'Sandy Bridge'),
  cpu('intel-core-i7-2700k', 'Intel', 'Core i7-2700K', 4, 'Sandy Bridge'),
  cpu('intel-core-i5-3570k', 'Intel', 'Core i5-3570K', 4, 'Ivy Bridge'),
  cpu('intel-core-i7-3770k', 'Intel', 'Core i7-3770K', 4, 'Ivy Bridge'),
  cpu('intel-core-i5-4670k', 'Intel', 'Core i5-4670K', 4, 'Haswell'),
  cpu('intel-core-i7-4770k', 'Intel', 'Core i7-4770K', 4, 'Haswell'),
  cpu('intel-core-i7-4790k', 'Intel', 'Core i7-4790K', 4, 'Haswell'),
  cpu('intel-core-i5-4690k', 'Intel', 'Core i5-4690K', 4, 'Haswell'),
  cpu('intel-core-i7-5775c', 'Intel', 'Core i7-5775C', 4, 'Broadwell'),
  cpu('intel-core-i5-6600k', 'Intel', 'Core i5-6600K', 4, 'Skylake'),
  cpu('intel-core-i7-6700k', 'Intel', 'Core i7-6700K', 4, 'Skylake'),

  // --- Intel Core desktop 7th–10th gen (2016–2020) ---
  cpu('intel-core-i5-7600k', 'Intel', 'Core i5-7600K', 4, 'Kaby Lake'),
  cpu('intel-core-i7-7700k', 'Intel', 'Core i7-7700K', 4, 'Kaby Lake'),
  cpu('intel-core-i3-8100', 'Intel', 'Core i3-8100', 4, 'Coffee Lake', 1),
  cpu('intel-core-i5-8400', 'Intel', 'Core i5-8400', 6, 'Coffee Lake', 1),
  cpu('intel-core-i5-8600k', 'Intel', 'Core i5-8600K', 6, 'Coffee Lake', 1),
  cpu('intel-core-i7-8700k', 'Intel', 'Core i7-8700K', 6, 'Coffee Lake'),
  cpu('intel-core-i9-9900k', 'Intel', 'Core i9-9900K', 8, 'Coffee Lake'),
  cpu('intel-core-i3-9100', 'Intel', 'Core i3-9100', 4, 'Coffee Lake', 1),
  cpu('intel-core-i5-9600k', 'Intel', 'Core i5-9600K', 6, 'Coffee Lake', 1),
  cpu('intel-core-i7-9700k', 'Intel', 'Core i7-9700K', 8, 'Coffee Lake', 1),
  cpu('intel-core-i9-9900ks', 'Intel', 'Core i9-9900KS', 8, 'Coffee Lake'),
  cpu('intel-core-i3-10100', 'Intel', 'Core i3-10100', 4, 'Comet Lake'),
  cpu('intel-core-i5-10400', 'Intel', 'Core i5-10400', 6, 'Comet Lake'),
  cpu('intel-core-i5-10600k', 'Intel', 'Core i5-10600K', 6, 'Comet Lake'),
  cpu('intel-core-i7-10700k', 'Intel', 'Core i7-10700K', 8, 'Comet Lake'),
  cpu('intel-core-i9-10900k', 'Intel', 'Core i9-10900K', 10, 'Comet Lake'),

  // --- Intel Core desktop 11th–14th gen + Ultra (2021–2024) ---
  cpu('intel-core-i5-11400', 'Intel', 'Core i5-11400', 6, 'Rocket Lake'),
  cpu('intel-core-i5-11600k', 'Intel', 'Core i5-11600K', 6, 'Rocket Lake'),
  cpu('intel-core-i7-11700k', 'Intel', 'Core i7-11700K', 8, 'Rocket Lake'),
  cpu('intel-core-i9-11900k', 'Intel', 'Core i9-11900K', 8, 'Rocket Lake'),
  cpu('intel-core-i3-12100', 'Intel', 'Core i3-12100', 4, 'Alder Lake'),
  cpu('intel-core-i5-12400', 'Intel', 'Core i5-12400', 6, 'Alder Lake'),
  cpu('intel-core-i5-12600k', 'Intel', 'Core i5-12600K', 10, 'Alder Lake'),
  cpu('intel-core-i7-12700k', 'Intel', 'Core i7-12700K', 12, 'Alder Lake'),
  cpu('intel-core-i9-12900k', 'Intel', 'Core i9-12900K', 16, 'Alder Lake'),
  cpu('intel-core-i5-13400', 'Intel', 'Core i5-13400', 10, 'Raptor Lake'),
  cpu('intel-core-i5-13600k', 'Intel', 'Core i5-13600K', 14, 'Raptor Lake'),
  cpu('intel-core-i7-13700k', 'Intel', 'Core i7-13700K', 16, 'Raptor Lake'),
  cpu('intel-core-i9-13900k', 'Intel', 'Core i9-13900K', 24, 'Raptor Lake'),
  cpu('intel-core-i9-13900', 'Intel', 'Core i9-13900', 24, 'Raptor Lake'),
  cpu('intel-core-i5-14600k', 'Intel', 'Core i5-14600K', 14, 'Raptor Lake Refresh'),
  cpu('intel-core-i7-14700k', 'Intel', 'Core i7-14700K', 20, 'Raptor Lake Refresh'),
  cpu('intel-core-i9-14900k', 'Intel', 'Core i9-14900K', 24, 'Raptor Lake Refresh'),
  cpu('intel-core-ultra-5-245k', 'Intel', 'Core Ultra 5 245K', 14, 'Arrow Lake'),
  cpu('intel-core-ultra-7-265k', 'Intel', 'Core Ultra 7 265K', 20, 'Arrow Lake'),
  cpu('intel-core-ultra-9-285k', 'Intel', 'Core Ultra 9 285K', 24, 'Arrow Lake'),

  // --- Intel Core X / HEDT (2011–2019) ---
  cpu('intel-core-i7-3820', 'Intel', 'Core i7-3820', 4, 'Sandy Bridge-E'),
  cpu('intel-core-i7-3930k', 'Intel', 'Core i7-3930K', 6, 'Sandy Bridge-E'),
  cpu('intel-core-i7-3960x', 'Intel', 'Core i7-3960X', 6, 'Sandy Bridge-E'),
  cpu('intel-core-i7-4820k', 'Intel', 'Core i7-4820K', 4, 'Ivy Bridge-E'),
  cpu('intel-core-i7-4930k', 'Intel', 'Core i7-4930K', 6, 'Ivy Bridge-E'),
  cpu('intel-core-i7-4960x', 'Intel', 'Core i7-4960X', 6, 'Ivy Bridge-E'),
  cpu('intel-core-i7-5820k', 'Intel', 'Core i7-5820K', 6, 'Haswell-E'),
  cpu('intel-core-i7-5930k', 'Intel', 'Core i7-5930K', 6, 'Haswell-E'),
  cpu('intel-core-i7-5960x', 'Intel', 'Core i7-5960X', 8, 'Haswell-E'),
  cpu('intel-core-i7-6800k', 'Intel', 'Core i7-6800K', 6, 'Broadwell-E'),
  cpu('intel-core-i7-6900k', 'Intel', 'Core i7-6900K', 8, 'Broadwell-E'),
  cpu('intel-core-i7-6950x', 'Intel', 'Core i7-6950X', 10, 'Broadwell-E'),
  cpu('intel-core-i7-7800x', 'Intel', 'Core i7-7800X', 6, 'Skylake-X'),
  cpu('intel-core-i7-7820x', 'Intel', 'Core i7-7820X', 8, 'Skylake-X'),
  cpu('intel-core-i9-7900x', 'Intel', 'Core i9-7900X', 10, 'Skylake-X'),
  cpu('intel-core-i9-7920x', 'Intel', 'Core i9-7920X', 12, 'Skylake-X'),
  cpu('intel-core-i9-7940x', 'Intel', 'Core i9-7940X', 14, 'Skylake-X'),
  cpu('intel-core-i9-7960x', 'Intel', 'Core i9-7960X', 16, 'Skylake-X'),
  cpu('intel-core-i9-7980xe', 'Intel', 'Core i9-7980XE', 18, 'Skylake-X'),
  cpu('intel-core-i7-9800x', 'Intel', 'Core i7-9800X', 8, 'Skylake-X'),
  cpu('intel-core-i9-9900x', 'Intel', 'Core i9-9900X', 10, 'Skylake-X'),
  cpu('intel-core-i9-9920x', 'Intel', 'Core i9-9920X', 12, 'Skylake-X'),
  cpu('intel-core-i9-9940x', 'Intel', 'Core i9-9940X', 14, 'Skylake-X'),
  cpu('intel-core-i9-9960x', 'Intel', 'Core i9-9960X', 16, 'Skylake-X'),
  cpu('intel-core-i9-9980xe', 'Intel', 'Core i9-9980XE', 18, 'Skylake-X'),
  cpu('intel-core-i9-10900x', 'Intel', 'Core i9-10900X', 10, 'Cascade Lake-X'),
  cpu('intel-core-i9-10920x', 'Intel', 'Core i9-10920X', 12, 'Cascade Lake-X'),
  cpu('intel-core-i9-10940x', 'Intel', 'Core i9-10940X', 14, 'Cascade Lake-X'),
  cpu('intel-core-i9-10980xe', 'Intel', 'Core i9-10980XE', 18, 'Cascade Lake-X'),

  // --- AMD Opteron (late window, ~2011–2013) ---
  cpu('amd-opteron-6276', 'AMD', 'Opteron 6276', 16, 'Interlagos'),
  cpu('amd-opteron-6282se', 'AMD', 'Opteron 6282 SE', 16, 'Interlagos'),
  cpu('amd-opteron-6376', 'AMD', 'Opteron 6376', 16, 'Abu Dhabi'),
  cpu('amd-opteron-6380', 'AMD', 'Opteron 6380', 16, 'Abu Dhabi'),
  cpu('amd-opteron-6386se', 'AMD', 'Opteron 6386 SE', 16, 'Abu Dhabi'),

  // --- AMD EPYC Naples (1st gen, 2017) ---
  cpu('amd-epyc-7251', 'AMD', 'EPYC 7251', 8, 'Naples'),
  cpu('amd-epyc-7301', 'AMD', 'EPYC 7301', 16, 'Naples'),
  cpu('amd-epyc-7351', 'AMD', 'EPYC 7351', 16, 'Naples'),
  cpu('amd-epyc-7401', 'AMD', 'EPYC 7401', 24, 'Naples'),
  cpu('amd-epyc-7451', 'AMD', 'EPYC 7451', 24, 'Naples'),
  cpu('amd-epyc-7501', 'AMD', 'EPYC 7501', 32, 'Naples'),
  cpu('amd-epyc-7551', 'AMD', 'EPYC 7551', 32, 'Naples'),
  cpu('amd-epyc-7601', 'AMD', 'EPYC 7601', 32, 'Naples'),

  // --- AMD EPYC Rome (2nd gen, 2019) ---
  cpu('amd-epyc-7232p', 'AMD', 'EPYC 7232P', 8, 'Rome'),
  cpu('amd-epyc-7302', 'AMD', 'EPYC 7302', 16, 'Rome'),
  cpu('amd-epyc-7402', 'AMD', 'EPYC 7402', 24, 'Rome'),
  cpu('amd-epyc-7452', 'AMD', 'EPYC 7452', 32, 'Rome'),
  cpu('amd-epyc-7502', 'AMD', 'EPYC 7502', 32, 'Rome'),
  cpu('amd-epyc-7542', 'AMD', 'EPYC 7542', 32, 'Rome'),
  cpu('amd-epyc-7702', 'AMD', 'EPYC 7702', 64, 'Rome'),
  cpu('amd-epyc-7742', 'AMD', 'EPYC 7742', 64, 'Rome'),
  cpu('amd-epyc-7f32', 'AMD', 'EPYC 7F32', 8, 'Rome'),
  cpu('amd-epyc-7f52', 'AMD', 'EPYC 7F52', 16, 'Rome'),

  // --- AMD EPYC Milan (3rd gen, 2021) ---
  cpu('amd-epyc-7313', 'AMD', 'EPYC 7313', 16, 'Milan'),
  cpu('amd-epyc-7343', 'AMD', 'EPYC 7343', 16, 'Milan'),
  cpu('amd-epyc-7443', 'AMD', 'EPYC 7443', 24, 'Milan'),
  cpu('amd-epyc-7453', 'AMD', 'EPYC 7453', 28, 'Milan'),
  cpu('amd-epyc-7513', 'AMD', 'EPYC 7513', 32, 'Milan'),
  cpu('amd-epyc-7543', 'AMD', 'EPYC 7543', 32, 'Milan'),
  cpu('amd-epyc-7663', 'AMD', 'EPYC 7663', 56, 'Milan'),
  cpu('amd-epyc-7713', 'AMD', 'EPYC 7713', 64, 'Milan'),
  cpu('amd-epyc-7763', 'AMD', 'EPYC 7763', 64, 'Milan'),
  cpu('amd-epyc-75f3', 'AMD', 'EPYC 75F3', 32, 'Milan'),
  cpu('amd-epyc-7h12', 'AMD', 'EPYC 7H12', 64, 'Rome'),

  // --- AMD EPYC Genoa / Bergamo (4th gen, 2022–2023) ---
  cpu('amd-epyc-9124', 'AMD', 'EPYC 9124', 16, 'Genoa'),
  cpu('amd-epyc-9174f', 'AMD', 'EPYC 9174F', 16, 'Genoa'),
  cpu('amd-epyc-9224', 'AMD', 'EPYC 9224', 24, 'Genoa'),
  cpu('amd-epyc-9254', 'AMD', 'EPYC 9254', 24, 'Genoa'),
  cpu('amd-epyc-9334', 'AMD', 'EPYC 9334', 32, 'Genoa'),
  cpu('amd-epyc-9354', 'AMD', 'EPYC 9354', 32, 'Genoa'),
  cpu('amd-epyc-9454', 'AMD', 'EPYC 9454', 48, 'Genoa'),
  cpu('amd-epyc-9534', 'AMD', 'EPYC 9534', 64, 'Genoa'),
  cpu('amd-epyc-9554', 'AMD', 'EPYC 9554', 64, 'Genoa'),
  cpu('amd-epyc-9634', 'AMD', 'EPYC 9634', 84, 'Genoa'),
  cpu('amd-epyc-9654', 'AMD', 'EPYC 9654', 96, 'Genoa'),
  cpu('amd-epyc-9754', 'AMD', 'EPYC 9754', 128, 'Bergamo'),
  cpu('amd-epyc-9684x', 'AMD', 'EPYC 9684X', 96, 'Genoa-X'),

  // --- AMD EPYC Turin (5th gen, 2024–2025) ---
  cpu('amd-epyc-9115', 'AMD', 'EPYC 9115', 16, 'Turin'),
  cpu('amd-epyc-9135', 'AMD', 'EPYC 9135', 16, 'Turin'),
  cpu('amd-epyc-9275f', 'AMD', 'EPYC 9275F', 24, 'Turin'),
  cpu('amd-epyc-9335', 'AMD', 'EPYC 9335', 32, 'Turin'),
  cpu('amd-epyc-9355', 'AMD', 'EPYC 9355', 32, 'Turin'),
  cpu('amd-epyc-9455', 'AMD', 'EPYC 9455', 48, 'Turin'),
  cpu('amd-epyc-9535', 'AMD', 'EPYC 9535', 64, 'Turin'),
  cpu('amd-epyc-9575f', 'AMD', 'EPYC 9575F', 64, 'Turin'),
  cpu('amd-epyc-9655', 'AMD', 'EPYC 9655', 96, 'Turin'),
  cpu('amd-epyc-9755', 'AMD', 'EPYC 9755', 128, 'Turin'),
  cpu('amd-epyc-9965', 'AMD', 'EPYC 9965', 192, 'Turin Dense'),

  // --- AMD Ryzen desktop 1000–3000 (2017–2019) ---
  cpu('amd-ryzen-5-1600', 'AMD', 'Ryzen 5 1600', 6, 'Zen'),
  cpu('amd-ryzen-7-1700', 'AMD', 'Ryzen 7 1700', 8, 'Zen'),
  cpu('amd-ryzen-7-1800x', 'AMD', 'Ryzen 7 1800X', 8, 'Zen'),
  cpu('amd-ryzen-5-2600', 'AMD', 'Ryzen 5 2600', 6, 'Zen+'),
  cpu('amd-ryzen-7-2700x', 'AMD', 'Ryzen 7 2700X', 8, 'Zen+'),
  cpu('amd-ryzen-3-3100', 'AMD', 'Ryzen 3 3100', 4, 'Zen 2'),
  cpu('amd-ryzen-5-3600', 'AMD', 'Ryzen 5 3600', 6, 'Zen 2'),
  cpu('amd-ryzen-5-3600x', 'AMD', 'Ryzen 5 3600X', 6, 'Zen 2'),
  cpu('amd-ryzen-7-3700x', 'AMD', 'Ryzen 7 3700X', 8, 'Zen 2'),
  cpu('amd-ryzen-7-3800x', 'AMD', 'Ryzen 7 3800X', 8, 'Zen 2'),
  cpu('amd-ryzen-9-3900x', 'AMD', 'Ryzen 9 3900X', 12, 'Zen 2'),
  cpu('amd-ryzen-9-3950x', 'AMD', 'Ryzen 9 3950X', 16, 'Zen 2'),

  // --- AMD Ryzen desktop 5000–9000 (2020–2024) ---
  cpu('amd-ryzen-5-5600x', 'AMD', 'Ryzen 5 5600X', 6, 'Zen 3'),
  cpu('amd-ryzen-7-5800x', 'AMD', 'Ryzen 7 5800X', 8, 'Zen 3'),
  cpu('amd-ryzen-9-5900x', 'AMD', 'Ryzen 9 5900X', 12, 'Zen 3'),
  cpu('amd-ryzen-9-5950x', 'AMD', 'Ryzen 9 5950X', 16, 'Zen 3'),
  cpu('amd-ryzen-5-7600x', 'AMD', 'Ryzen 5 7600X', 6, 'Zen 4'),
  cpu('amd-ryzen-7-7700x', 'AMD', 'Ryzen 7 7700X', 8, 'Zen 4'),
  cpu('amd-ryzen-9-7900x', 'AMD', 'Ryzen 9 7900X', 12, 'Zen 4'),
  cpu('amd-ryzen-9-7950x', 'AMD', 'Ryzen 9 7950X', 16, 'Zen 4'),
  cpu('amd-ryzen-5-9600x', 'AMD', 'Ryzen 5 9600X', 6, 'Zen 5'),
  cpu('amd-ryzen-7-9700x', 'AMD', 'Ryzen 7 9700X', 8, 'Zen 5'),
  cpu('amd-ryzen-9-9900x', 'AMD', 'Ryzen 9 9900X', 12, 'Zen 5'),
  cpu('amd-ryzen-9-9950x', 'AMD', 'Ryzen 9 9950X', 16, 'Zen 5'),

  // --- AMD Threadripper / PRO (2017–2024) ---
  cpu('amd-tr-1950x', 'AMD', 'Ryzen Threadripper 1950X', 16, 'Zen'),
  cpu('amd-tr-2990wx', 'AMD', 'Ryzen Threadripper 2990WX', 32, 'Zen+'),
  cpu('amd-tr-3960x', 'AMD', 'Ryzen Threadripper 3960X', 24, 'Zen 2'),
  cpu('amd-tr-3970x', 'AMD', 'Ryzen Threadripper 3970X', 32, 'Zen 2'),
  cpu('amd-tr-3990x', 'AMD', 'Ryzen Threadripper 3990X', 64, 'Zen 2'),
  cpu('amd-tr-5945wx', 'AMD', 'Ryzen Threadripper PRO 5945WX', 12, 'Zen 3'),
  cpu('amd-tr-5955wx', 'AMD', 'Ryzen Threadripper PRO 5955WX', 16, 'Zen 3'),
  cpu('amd-tr-5965wx', 'AMD', 'Ryzen Threadripper PRO 5965WX', 24, 'Zen 3'),
  cpu('amd-tr-5975wx', 'AMD', 'Ryzen Threadripper PRO 5975WX', 32, 'Zen 3'),
  cpu('amd-tr-5995wx', 'AMD', 'Ryzen Threadripper PRO 5995WX', 64, 'Zen 3'),
  cpu('amd-tr-7960x', 'AMD', 'Ryzen Threadripper 7960X', 24, 'Zen 4'),
  cpu('amd-tr-7970x', 'AMD', 'Ryzen Threadripper 7970X', 32, 'Zen 4'),
  cpu('amd-tr-7980x', 'AMD', 'Ryzen Threadripper 7980X', 64, 'Zen 4'),
  cpu('amd-tr-7945wx', 'AMD', 'Ryzen Threadripper PRO 7945WX', 12, 'Zen 4'),
  cpu('amd-tr-7955wx', 'AMD', 'Ryzen Threadripper PRO 7955WX', 16, 'Zen 4'),
  cpu('amd-tr-7975wx', 'AMD', 'Ryzen Threadripper PRO 7975WX', 32, 'Zen 4'),
  cpu('amd-tr-7985wx', 'AMD', 'Ryzen Threadripper PRO 7985WX', 64, 'Zen 4'),
  cpu('amd-tr-7995wx', 'AMD', 'Ryzen Threadripper PRO 7995WX', 96, 'Zen 4'),

];

export function findCpu(id: string): CpuModel | undefined {
  if (!id) return undefined;
  return CPU_CATALOG.find((c) => c.id === id);
}

function normalize(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

/** Fuzzy search: case-insensitive substrings + all-token match across vendor/name/id/codeName. */
export function searchCpus(query: string, limit = 50): CpuModel[] {
  const q = query.trim();
  if (!q) return CPU_CATALOG.slice(0, limit);

  const qNorm = normalize(q);
  const tokens = qNorm.split(/\s+/).filter(Boolean);

  const scored: Array<{ cpu: CpuModel; score: number }> = [];
  for (const c of CPU_CATALOG) {
    const hay = normalize([c.vendor, c.name, c.id, c.codeName ?? ''].join(' '));
    const hayCompact = hay.replace(/\s+/g, '');
    const qCompact = qNorm.replace(/\s+/g, '');

    let score = 0;
    if (hay.includes(qNorm)) score += 100;
    if (hayCompact.includes(qCompact)) score += 80;
    if (tokens.length > 1 && tokens.every((t) => hay.includes(t))) score += 60;
    else if (tokens.some((t) => hay.includes(t))) score += tokens.filter((t) => hay.includes(t)).length * 15;

    if (score > 0) scored.push({ cpu: c, score });
  }

  scored.sort((a, b) => b.score - a.score || a.cpu.name.localeCompare(b.cpu.name));
  return scored.slice(0, limit).map((s) => s.cpu);
}
