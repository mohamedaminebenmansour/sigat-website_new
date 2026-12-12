import { Routes } from '@angular/router';
import { MainLayoutComponent } from './layout/main-layout.component';
import { hxFlowGate } from './shared/hydro/hx-flow-transition.component';

export const routes: Routes = [
  {
    path: '',
    component: MainLayoutComponent,
    canActivateChild: [hxFlowGate],
    children: [
      {
        path: '',
        redirectTo: '/home',
        pathMatch: 'full'
      },
      {
        path: 'home',
        loadComponent: () => import('./features/home/home.component').then(m => m.HomeComponent)
      },
      {
        path: 'about',
        loadComponent: () => import('./features/about/about.component').then(m => m.AboutComponent)
      },
      {
        path: 'expertise',
        children: [
          {
            path: '',
            loadComponent: () => import('./features/expertise/expertise.component').then(m => m.ExpertiseComponent)
          },
          // the four former trades were merged into three fields (Dec 2026)
          { path: 'pipeline', redirectTo: 'hydraulic', pathMatch: 'full' },
          { path: 'general-construction', redirectTo: 'civil', pathMatch: 'full' },
          {
            path: ':slug',
            loadComponent: () => import('./features/expertise/expertise-detail.component').then(m => m.ExpertiseDetailComponent)
          }
        ]
      },
      {
        path: 'projects',
        children: [
          {
            path: '',
            loadComponent: () => import('./features/projects/projects.component').then(m => m.ProjectsComponent)
          },
          {
            path: ':id',
            loadComponent: () => import('./features/projects/project-detail.component').then(m => m.ProjectDetailComponent)
          }
        ]
      },
      {
        // the old equipment page was dropped (owner, Dec 2026): its machine list was invented
        path: 'capabilities',
        redirectTo: '/expertise',
        pathMatch: 'full'
      },
      {
        path: 'hse',
        loadComponent: () => import('./features/hse/hse.component').then(m => m.HseComponent)
      },
      {
        path: 'partnerships',
        loadComponent: () => import('./features/partnerships/partnerships.component').then(m => m.PartnershipsComponent)
      },
      {
        path: 'media',
        loadComponent: () => import('./features/media/media.component').then(m => m.MediaComponent)
      },
      {
        path: 'careers',
        loadComponent: () => import('./features/careers/careers.component').then(m => m.CareersComponent)
      },
      {
        path: 'legal',
        loadComponent: () => import('./features/legal/legal.component').then(m => m.LegalComponent)
      },
      {
        path: 'contact',
        loadComponent: () => import('./features/contact/contact.component').then(m => m.ContactComponent)
      },
      {
        path: '**',
        redirectTo: '/home'
      }
    ]
  }
];
