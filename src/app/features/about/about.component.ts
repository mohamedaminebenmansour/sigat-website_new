import { Component } from '@angular/core';
import { CompanyStoryComponent } from './components/company-story.component';
import { MissionVisionComponent } from './components/mission-vision.component';
import { ValuesImpellerComponent } from './components/values-impeller.component';
import { LeadershipComponent } from './components/leadership.component';
import { GeographicPresenceComponent } from './components/geographic-presence.component';
import { PageHeroComponent } from '../../shared/components/page-hero.component';

@Component({
  selector: 'app-about',
  standalone: true,
  imports: [
    PageHeroComponent,
    CompanyStoryComponent,
    MissionVisionComponent,
    ValuesImpellerComponent,
    LeadershipComponent,
    GeographicPresenceComponent
  ],
  template: `
    <app-page-hero photo="assets/media/team/site-office" crumb="about_page_breadcrumb" kicker="ww_about_eyebrow"
      title="about_page_title" sub="about_hero_sub" fillBelow="#ffffff" [phase]="0.4" />

    <!-- Company Story -->
    <app-company-story />

    <!-- Mission & Vision -->
    <app-mission-vision />

    <!-- Core Values — five values on the tips of a 5-blade impeller (Home keeps the pump) -->
    <app-values-impeller />

    <!-- The team (SIGAT's own photos) -->
    <app-leadership />

    <!-- Geographic Presence -->
    <app-geographic-presence />

  `
})
export class AboutComponent {}
