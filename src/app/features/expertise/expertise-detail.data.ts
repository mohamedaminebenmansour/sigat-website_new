import { ProjectWork } from '../../core/models/project.model';

/**
 * Per-field content of /expertise/:slug (all copy is i18n: xd_<key>_*).
 *  - `key`    i18n prefix
 *  - `steps`  number of method steps (xd_<key>_s<n>_t / _d)
 *  - `icons`  one icon per scope line (Expertise.detailKeys)
 *  - `works`  which projects (Project.work) belong to this field
 *  - `specs`  the field's specialties (owner's brief): xd_sp_<k>_t / _d and n bullet lines _l1…_ln
 *  - `materials` pipe materials block: xd_mat_<m>_t / _d / _u
 */
export interface TradeInfo {
  key: string;
  steps: number;
  icons: string[];
  works: ProjectWork[];
  specs: { k: string; icon: string; n: number }[];
  materials?: { k: string; icon: string }[];
}

export const TRADES: Record<string, TradeInfo> = {
  hydraulic: {
    key: 'hydraulic', steps: 7, works: ['supply', 'desal'],
    icons: ['fa-database', 'fa-grip-lines', 'fa-gauge', 'fa-house-flag', 'fa-water'],
    specs: [
      { k: 'works', icon: 'fa-database', n: 4 },
      { k: 'aep', icon: 'fa-faucet-drip', n: 6 },
      { k: 'desal', icon: 'fa-water', n: 4 },
    ],
    materials: [{ k: 'pe', icon: 'fa-bezier-curve' }, { k: 'di', icon: 'fa-circle-half-stroke' }, { k: 'steel', icon: 'fa-industry' }],
  },
  irrigation: {
    key: 'irrigation', steps: 6, works: [],
    icons: ['fa-seedling', 'fa-grip-lines', 'fa-faucet', 'fa-ruler-combined', 'fa-road'],
    specs: [
      { k: 'irrig', icon: 'fa-seedling', n: 5 },
      { k: 'perim', icon: 'fa-vector-square', n: 5 },
      { k: 'tracks', icon: 'fa-road', n: 5 },
    ],
  },
  civil: {
    key: 'civil', steps: 6, works: ['supply'],
    icons: ['fa-building', 'fa-cubes', 'fa-person-digging', 'fa-door-closed', 'fa-shield-halved'],
    specs: [
      { k: 'build', icon: 'fa-building', n: 4 },
      { k: 'rc', icon: 'fa-cubes', n: 5 },
      { k: 'earth', icon: 'fa-person-digging', n: 5 },
    ],
  },
};
