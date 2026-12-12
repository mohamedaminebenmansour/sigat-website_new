import { CompanyStat } from '../models/company-stat.model';

/**
 * Real figures, summed from the six CRDA drinking-water projects in
 * MockDataService (owner's content brief, Dec 2026):
 *  - HDPE laid: 99 + 105 + 112 + 62 + 104.5 km (Ouled Khalfallah not counted) = 482.5 km
 *  - house connections: 800 + 550 + 1 050 + 560 + 504 = 3 464
 *  - storage structures built or rehabilitated (tanks, water towers, break-pressure
 *    and pumping tanks excluded): 1 + 2 + 4 + 2 + 4 + 2 = 15
 * Update them when a project is added.
 */
export const COMPANY_STATS: CompanyStat[] = [
  { labelKey: 'home_stat_projects', value: 6, suffix: '', icon: 'fa-solid fa-diagram-project' },
  { labelKey: 'home_stat_pipelines', value: 480, suffix: 'km+', icon: 'fa-solid fa-water' },
  { labelKey: 'home_stat_connections', value: 3400, suffix: '+', icon: 'fa-solid fa-house-chimney' },
  { labelKey: 'home_stat_reservoirs', value: 15, suffix: '', icon: 'fa-solid fa-database' }
];
