import { Injectable } from '@angular/core';
import { Project } from '../models/project.model';
import { Expertise } from '../models/expertise.model';
import type { ProjectMapEntry } from '../../shared/components/project-map/project-map.types';

@Injectable({
  providedIn: 'root'
})
export class MockDataService {
  /**
   * SIGAT's real projects (owner's content brief, Dec 2026). All six are rural
   * drinking-water schemes (AEP) for the regional agricultural development
   * boards (CRDA). Coordinates are approximate (delegation level).
   * Ouled Khalfallah has no contractual time in the brief (durationDays 0 = hidden).
   * Period of Guattar and Msalsel: inferred from site photo dates. TODO(SIGAT): confirm.
   */
  private projects: Project[] = [
    {
      id: 1,
      title: 'Ouled Khalfallah',
      work: 'supply',
      category: 'hydraulic',
      status: 'ongoing',
      location: 'Haffouz, Kairouan',
      governorate: 'Kairouan',
      year: '2026',
      startDate: '2025',
      endDate: '2026',
      description: 'project_1_overview',
      client: 'CRDA Kairouan',
      fundingKey: 'fund_state_afdb',
      jv: 'SIGAT / NGNET',
      durationDays: 0,
      scope: '',
      imageUrl: 'assets/media/projects/aep-ouled-khalfallah/cover.webp',
      galleryUrls: [],
      media: {
        cover: 'assets/media/projects/aep-ouled-khalfallah/cover.webp',
        gallery: [
          'assets/media/projects/aep-ouled-khalfallah/1.webp',
          'assets/media/projects/aep-ouled-khalfallah/2.webp',
          'assets/media/projects/aep-ouled-khalfallah/3.webp',
          'assets/media/projects/aep-ouled-khalfallah/4.webp',
          'assets/media/projects/aep-ouled-khalfallah/5.webp',
          'assets/media/projects/aep-ouled-khalfallah/6.webp',
          'assets/media/projects/aep-ouled-khalfallah/7.webp',
          'assets/media/projects/aep-ouled-khalfallah/8.webp',
          'assets/media/projects/aep-ouled-khalfallah/9.webp',
          'assets/media/projects/aep-ouled-khalfallah/10.webp',
          'assets/media/projects/aep-ouled-khalfallah/11.webp'
        ]
      },
      content: {
        overviewKey: 'project_1_overview',
        challengeKey: 'project_1_challenge',
        executionScopeKeys: ['project_1_c1', 'project_1_c2', 'project_1_c3', 'project_1_c4']
      },
      metrics: [
        { labelKey: 'pm_reservoir', value: '500', unit: 'm³' },
        { labelKey: 'pm_connections', value: '800' },
        { labelKey: 'pm_diameters', value: '110–315', unit: 'mm' },
        { labelKey: 'pm_period', value: '2025–2026' }
      ],
      locationGeo: { name: 'Haffouz, Kairouan', city: 'Ouled Khalfallah', region: 'Kairouan', latitude: 35.598, longitude: 9.612 }
    },
    {
      id: 2,
      title: 'Zaghdoud',
      work: 'supply',
      category: 'hydraulic',
      status: 'ongoing',
      location: 'Oueslatia, Kairouan',
      governorate: 'Kairouan',
      year: '2026',
      startDate: '2025',
      endDate: '2026',
      description: 'project_2_overview',
      client: 'CRDA Kairouan',
      fundingKey: 'fund_afdb',
      jv: 'SIGAT / EHB',
      durationDays: 420,
      scope: '',
      imageUrl: 'assets/media/projects/aep-zaghdoud/cover.webp',
      galleryUrls: [],
      media: {
        cover: 'assets/media/projects/aep-zaghdoud/cover.webp',
        gallery: [
          'assets/media/projects/aep-zaghdoud/1.webp',
          'assets/media/projects/aep-zaghdoud/2.webp',
          'assets/media/projects/aep-zaghdoud/3.webp',
          'assets/media/projects/aep-zaghdoud/4.webp',
          'assets/media/projects/aep-zaghdoud/5.webp',
          'assets/media/projects/aep-zaghdoud/6.webp',
          'assets/media/projects/aep-zaghdoud/7.webp',
          'assets/media/projects/aep-zaghdoud/8.webp',
          'assets/media/projects/aep-zaghdoud/9.webp',
          'assets/media/projects/aep-zaghdoud/10.webp',
          'assets/media/projects/aep-zaghdoud/11.webp'
        ]
      },
      content: {
        overviewKey: 'project_2_overview',
        challengeKey: 'project_2_challenge',
        executionScopeKeys: ['project_2_c1', 'project_2_c2', 'project_2_c3', 'project_2_c4', 'project_2_c5']
      },
      metrics: [
        { labelKey: 'pm_pipes', value: '99', unit: 'km' },
        { labelKey: 'pm_connections', value: '550' },
        { labelKey: 'pm_storage', value: '150', unit: 'm³' },
        { labelKey: 'pm_delay', value: '420', unitKey: 'pm_days' }
      ],
      locationGeo: { name: 'Oueslatia, Kairouan', city: 'Zaghdoud', region: 'Kairouan', latitude: 35.902, longitude: 9.64 }
    },
    {
      id: 3,
      title: 'Hajeb El Ayoun',
      work: 'supply',
      category: 'hydraulic',
      status: 'ongoing',
      location: 'Hajeb El Ayoun, Kairouan',
      governorate: 'Kairouan',
      year: '2026',
      startDate: '2025',
      endDate: '2026',
      description: 'project_3_overview',
      client: 'CRDA Kairouan',
      fundingKey: 'fund_afdb',
      jv: 'SIGAT / NGNET',
      durationDays: 400,
      scope: '',
      imageUrl: 'assets/media/projects/aep-hajeb-el-ayoun/cover.webp',
      galleryUrls: [],
      media: {
        cover: 'assets/media/projects/aep-hajeb-el-ayoun/cover.webp',
        gallery: [
          'assets/media/projects/aep-hajeb-el-ayoun/1.webp',
          'assets/media/projects/aep-hajeb-el-ayoun/2.webp',
          'assets/media/projects/aep-hajeb-el-ayoun/3.webp',
          'assets/media/projects/aep-hajeb-el-ayoun/4.webp',
          'assets/media/projects/aep-hajeb-el-ayoun/5.webp',
          'assets/media/projects/aep-hajeb-el-ayoun/6.webp',
          'assets/media/projects/aep-hajeb-el-ayoun/7.webp',
          'assets/media/projects/aep-hajeb-el-ayoun/8.webp',
          'assets/media/projects/aep-hajeb-el-ayoun/9.webp',
          'assets/media/projects/aep-hajeb-el-ayoun/10.webp',
          'assets/media/projects/aep-hajeb-el-ayoun/11.webp'
        ]
      },
      content: {
        overviewKey: 'project_3_overview',
        challengeKey: 'project_3_challenge',
        executionScopeKeys: ['project_3_c1', 'project_3_c2', 'project_3_c3', 'project_3_c4', 'project_3_c5']
      },
      metrics: [
        { labelKey: 'pm_pipes', value: '105', unit: 'km' },
        { labelKey: 'pm_connections', value: '1 050' },
        { labelKey: 'pm_storage', value: '450', unit: 'm³' },
        { labelKey: 'pm_delay', value: '400', unitKey: 'pm_days' }
      ],
      locationGeo: { name: 'Hajeb El Ayoun, Kairouan', city: 'Hajeb El Ayoun', region: 'Kairouan', latitude: 35.393, longitude: 9.541 }
    },
    {
      id: 4,
      title: 'Sidi Rebah – Ettabia',
      work: 'supply',
      category: 'hydraulic',
      status: 'ongoing',
      location: 'Sakiet Sidi Youssef, Le Kef',
      governorate: 'Le Kef',
      year: '2026',
      startDate: '2025',
      endDate: '2026',
      description: 'project_4_overview',
      client: 'CRDA Le Kef',
      fundingKey: 'fund_afdb',
      jv: 'SIGAT / NGNET',
      durationDays: 300,
      scope: '',
      imageUrl: 'assets/media/projects/aep-sidi-rebah/cover.webp',
      galleryUrls: [],
      media: {
        cover: 'assets/media/projects/aep-sidi-rebah/cover.webp',
        gallery: [
          'assets/media/projects/aep-sidi-rebah/1.webp',
          'assets/media/projects/aep-sidi-rebah/2.webp',
          'assets/media/projects/aep-sidi-rebah/3.webp',
          'assets/media/projects/aep-sidi-rebah/4.webp',
          'assets/media/projects/aep-sidi-rebah/5.webp',
          'assets/media/projects/aep-sidi-rebah/6.webp',
          'assets/media/projects/aep-sidi-rebah/7.webp',
          'assets/media/projects/aep-sidi-rebah/8.webp',
          'assets/media/projects/aep-sidi-rebah/9.webp'
        ]
      },
      content: {
        overviewKey: 'project_4_overview',
        challengeKey: 'project_4_challenge',
        executionScopeKeys: ['project_4_c1', 'project_4_c2', 'project_4_c3', 'project_4_c4', 'project_4_c5', 'project_4_c6']
      },
      metrics: [
        { labelKey: 'pm_pipes', value: '112', unit: 'km' },
        { labelKey: 'pm_connections', value: '560' },
        { labelKey: 'pm_semi', value: '150', unit: 'm³' },
        { labelKey: 'pm_delay', value: '300', unitKey: 'pm_days' }
      ],
      locationGeo: { name: 'Sakiet Sidi Youssef, Le Kef', city: 'Sidi Rebah – Ettabia', region: 'Le Kef', latitude: 36.196, longitude: 8.392 }
    },
    {
      id: 5,
      title: 'Msalsel',
      work: 'supply',
      category: 'hydraulic',
      status: 'ongoing',
      location: 'Haffouz, Kairouan',
      governorate: 'Kairouan',
      year: '2025',
      startDate: '2023',
      endDate: '2025',
      description: 'project_5_overview',
      client: 'CRDA Kairouan',
      fundingKey: 'fund_ifad',
      jv: 'SIGAT / NGNET',
      durationDays: 360,
      scope: '',
      imageUrl: 'assets/media/projects/aep-msalsel/cover.webp',
      galleryUrls: [],
      media: {
        cover: 'assets/media/projects/aep-msalsel/cover.webp',
        gallery: [
          'assets/media/projects/aep-msalsel/1.webp',
          'assets/media/projects/aep-msalsel/2.webp',
          'assets/media/projects/aep-msalsel/3.webp',
          'assets/media/projects/aep-msalsel/4.webp',
          'assets/media/projects/aep-msalsel/5.webp',
          'assets/media/projects/aep-msalsel/6.webp',
          'assets/media/projects/aep-msalsel/7.webp',
          'assets/media/projects/aep-msalsel/8.webp',
          'assets/media/projects/aep-msalsel/9.webp',
          'assets/media/projects/aep-msalsel/10.webp',
          'assets/media/projects/aep-msalsel/11.webp'
        ]
      },
      content: {
        overviewKey: 'project_5_overview',
        challengeKey: 'project_5_challenge',
        executionScopeKeys: ['project_5_c1', 'project_5_c2', 'project_5_c3', 'project_5_c4', 'project_5_c5', 'project_5_c6']
      },
      metrics: [
        { labelKey: 'pm_pipes', value: '62', unit: 'km' },
        { labelKey: 'pm_connections', value: '504' },
        { labelKey: 'pm_new_storage', value: '250', unit: 'm³' },
        { labelKey: 'pm_delay', value: '360', unitKey: 'pm_days' }
      ],
      locationGeo: { name: 'Haffouz, Kairouan', city: 'Msalsel', region: 'Kairouan', latitude: 35.672, longitude: 9.735 }
    },
    {
      id: 6,
      title: 'Guattar',
      work: 'supply',
      category: 'hydraulic',
      status: 'done',
      location: 'Kairouan',
      governorate: 'Kairouan',
      year: '2025',
      startDate: '2024',
      endDate: '2025',
      description: 'project_6_overview',
      client: 'CRDA Kairouan',
      fundingKey: 'fund_state',
      jv: '',
      durationDays: 180,
      scope: '',
      imageUrl: 'assets/media/projects/aep-guattar/cover.webp',
      galleryUrls: [],
      media: {
        cover: 'assets/media/projects/aep-guattar/cover.webp',
        gallery: [
          'assets/media/projects/aep-guattar/1.webp',
          'assets/media/projects/aep-guattar/2.webp',
          'assets/media/projects/aep-guattar/3.webp',
          'assets/media/projects/aep-guattar/4.webp',
          'assets/media/projects/aep-guattar/5.webp',
          'assets/media/projects/aep-guattar/6.webp',
          'assets/media/projects/aep-guattar/7.webp'
        ]
      },
      content: {
        overviewKey: 'project_6_overview',
        challengeKey: 'project_6_challenge',
        executionScopeKeys: ['project_6_c1', 'project_6_c2', 'project_6_c3', 'project_6_c4']
      },
      metrics: [
        { labelKey: 'pm_pipes', value: '104,5', unit: 'km' },
        { labelKey: 'pm_reservoir', value: '250', unit: 'm³' },
        { labelKey: 'pm_rehab', value: '100', unit: 'm³' },
        { labelKey: 'pm_delay', value: '180', unitKey: 'pm_days' }
      ],
      locationGeo: { name: 'Kairouan', city: 'Guattar', region: 'Kairouan', latitude: 35.56, longitude: 9.93 }
    },
    {
      id: 7,
      title: 'SIGAT – Siège',
      category: 'construction',
      location: 'Le Bardo, Tunis',
      year: '2018',
      description: '',
      client: '',
      scope: '',
      imageUrl: 'assets/media/team/site-office.webp',
      galleryUrls: [],
      locationGeo: { name: '33 bis, rue Hammamet, Le Bardo', city: 'Le Bardo', latitude: 36.8092, longitude: 10.1400 },
      isOffice: true
    }
  ];

  /**
   * SIGAT's three fields (owner's content brief, Dec 2026). Legacy English
   * `title/description/details` are kept for older consumers only.
   */
  private expertiseList: Expertise[] = [
    {
      id: 1,
      slug: 'hydraulic',
      titleKey: 'exp_hydraulic_title',
      descriptionKey: 'exp_hydraulic_desc',
      detailKeys: ['exp_hydraulic_d1', 'exp_hydraulic_d2', 'exp_hydraulic_d3', 'exp_hydraulic_d4', 'exp_hydraulic_d5'],
      image: 'assets/media/projects/aep-zaghdoud/cover',
      title: 'Hydraulics',
      description: 'Water storage, transfer and distribution: drinking-water supply, hydraulic structures and desalination infrastructure.',
      iconClass: 'fa-solid fa-faucet-drip',
      details: ['Hydraulic structures', 'Drinking-water supply', 'Desalination infrastructure']
    },
    {
      id: 2,
      slug: 'irrigation',
      titleKey: 'exp_irrigation_title',
      descriptionKey: 'exp_irrigation_desc',
      detailKeys: ['exp_irrigation_d1', 'exp_irrigation_d2', 'exp_irrigation_d3', 'exp_irrigation_d4', 'exp_irrigation_d5'],
      image: 'assets/media/projects/aep-hajeb-el-ayoun/10',
      title: 'Water & agricultural development',
      description: 'Irrigation networks, irrigated perimeters and farm access tracks.',
      iconClass: 'fa-solid fa-seedling',
      details: ['Agricultural irrigation', 'Irrigated perimeters', 'Farm access tracks']
    },
    {
      id: 3,
      slug: 'civil',
      titleKey: 'exp_civil_title',
      descriptionKey: 'exp_civil_desc',
      detailKeys: ['exp_civil_d1', 'exp_civil_d2', 'exp_civil_d3', 'exp_civil_d4', 'exp_civil_d5'],
      image: 'assets/media/projects/aep-ouled-khalfallah/3',
      title: 'Civil engineering',
      description: 'Technical buildings, reinforced-concrete structures and earthworks for hydraulic projects.',
      iconClass: 'fa-solid fa-helmet-safety',
      details: ['Technical buildings', 'Reinforced concrete', 'Earthworks']
    }
  ];

  getProjects(): Project[] {
    return [...this.projects];
  }

  getProjectById(id: number): Project | undefined {
    return this.projects.find(p => p.id === id);
  }

  /**
   * Previous / next project around `id` (wrap-around), derived from the data
   * array order so it stays correct as projects are added or removed.
   */
  getAdjacentProjects(
    id: number
  ): { prev?: Project; next?: Project; index: number; total: number } {
    const index = this.projects.findIndex(p => p.id === id);
    const total = this.projects.length;
    if (index === -1) {
      return { index: -1, total };
    }
    const prev = this.projects[(index - 1 + total) % total];
    const next = this.projects[(index + 1) % total];
    return { prev, next, index, total };
  }

  /**
   * Projects with valid coordinates, shaped for the interactive Leaflet map.
   * Projects lacking `locationGeo` coordinates are excluded so the map never
   * renders an invalid LatLng.
   */
  getProjectMapEntries(): ProjectMapEntry[] {
    const entries: ProjectMapEntry[] = [];
    for (const p of this.projects) {
      if (p.isOffice) continue;
      const g = p.locationGeo;
      if (!g || g.latitude === undefined || g.longitude === undefined) {
        continue;
      }
      entries.push({
        id: p.id,
        title: p.title,
        location: g.city ?? g.name,
        category: p.category,
        latitude: g.latitude,
        longitude: g.longitude,
        previewImage: p.media?.cover ?? p.imageUrl,
      });
    }
    return entries;
  }

  getOfficeLocation(): Project | undefined {
    return this.projects.find(p => p.isOffice);
  }

  getProjectsByCategory(category: Project['category']): Project[] {
    return this.projects.filter(p => p.category === category);
  }

  getExpertise(): Expertise[] {
    return [...this.expertiseList];
  }

  getExpertiseById(id: number): Expertise | undefined {
    return this.expertiseList.find(e => e.id === id);
  }
}
