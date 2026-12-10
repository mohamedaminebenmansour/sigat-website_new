import { ProjectWork } from '../../core/models/project.model';

/**
 * Per-trade content of /expertise/:slug (all copy is i18n: xd_<key>_*).
 *  - `key`    i18n prefix (general-construction → general)
 *  - `steps`  number of method steps (xd_<key>_s<n>_t / _d)
 *  - `icons`  one icon per scope line (Expertise.detailKeys)
 *  - `works`  which projects (Project.work) belong to this trade
 *  - `materials` pipe materials block (pipeline only): xd_mat_<m>_t / _d
 */
export interface TradeInfo {
  key: string;
  steps: number;
  icons: string[];
  works: ProjectWork[];
  materials?: { k: string; icon: string }[];
}

export const TRADES: Record<string, TradeInfo> = {
  hydraulic: {
    key: 'hydraulic', steps: 6, works: ['desal'],
    icons: ['fa-database', 'fa-gauge-high', 'fa-filter', 'fa-gears', 'fa-ruler-vertical'],
  },
  pipeline: {
    key: 'pipeline', steps: 7, works: ['supply'],
    icons: ['fa-grip-lines', 'fa-person-digging', 'fa-fire', 'fa-faucet', 'fa-gauge'],
    materials: [{ k: 'di', icon: 'fa-circle-half-stroke' }, { k: 'pe', icon: 'fa-bezier-curve' }, { k: 'steel', icon: 'fa-industry' }],
  },
  civil: {
    key: 'civil', steps: 6, works: ['sewer', 'bridge'],
    icons: ['fa-water', 'fa-arrow-up-from-water-pump', 'fa-mountain', 'fa-road', 'fa-cubes'],
  },
  'general-construction': {
    key: 'general', steps: 5, works: ['vrd'],
    icons: ['fa-building', 'fa-layer-group', 'fa-tree', 'fa-screwdriver-wrench', 'fa-clipboard-list'],
  },
};
