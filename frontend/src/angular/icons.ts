import { Component, computed, input } from '@angular/core';

const icons: Record<string, string> = {
  support: 'M4 5h16v5a2 2 0 0 0 0 4v5H4v-5a2 2 0 0 0 0-4z M14 5v2m0 4v2m0 4v2',
  departure: 'M14 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M12 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0z M15 12h7l-3-3m3 3-3 3',
  calendar: 'M4 5h16v16H4z M4 10h16 M8 3v4 M16 3v4 M8 14h2 M14 14h2 M8 17h2',
  filter: 'M3 6h5m4 0h9M3 18h10m4 0h4M8 4h4v4H8zM13 16h4v4h-4z',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  plus: 'M12 5v14 M5 12h14',
  monitor: 'M3 4h18v13H3z M9 21h6m-3-4v4',
  boxes: 'M12 2 3 7v10l9 5 9-5V7z M3 7l9 5 9-5 M12 12v10 M7.5 4.5l9 5',
  dashboard: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  users: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0z M22 21v-2a4 4 0 0 0-3-4',
  clipboard: 'M9 3H5v18h14V3h-4 M9 2h6v4H9z M8 11h8 M8 15h8',
  repair: 'M14 7l3 3 4-4a6 6 0 0 1-7 8l-7 7-4-4 7-7a6 6 0 0 1 8-7z',
  key: 'M15 14a6 6 0 1 0-5-5L2 17v4h4v-3h3v-3l1-1z M16 8h.01',
  building: 'M3 21h18 M5 21V7l7-4 7 4v14 M9 11h6 M9 15h6 M11 21v-3h2v3',
  pin: 'M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0z M15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
  chart: 'M4 3v17h17 M8 16v-4 M13 16V8 M18 16V5',
  history: 'M3 10a9 9 0 1 1 2 8 M3 4v6h6 M12 7v5l3 2',
  settings: 'M12 3v3 M12 18v3 M3 12h3 M18 12h3 M5.6 5.6l2 2 M16.4 16.4l2 2 M18.4 5.6l-2 2 M7.6 16.4l-2 2 M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0z',
  search: 'M16 16l5 5 M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0z',
  bell: 'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9 M10 21h4',
  menu: 'M4 6h16 M4 12h16 M4 18h16',
  moon: 'M21 13a9 9 0 0 1-10-10 9 9 0 1 0 10 10z',
  sun: 'M12 2v2 M12 20v2 M2 12h2 M20 12h2 M5 5l2 2 M17 17l2 2 M19 5l-2 2 M7 17l-2 2 M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0z',
  login: 'M10 17l5-5-5-5 M15 12H3 M13 3h8v18h-8',
  logout: 'M10 17l5-5-5-5 M15 12H3 M13 3h8v18h-8',
};
@Component({
  selector: 'af-icon',
  host: { class: 'inline-flex shrink-0', 'aria-hidden': 'true' },
  template: `<svg [attr.width]="size()" [attr.height]="size()" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path [attr.d]="path()"/></svg>`,
})
export class IconComponent {
  readonly name = input.required<string>();
  readonly size = input(18);
  readonly path = computed(() => icons[this.name()] || icons.boxes);
}
