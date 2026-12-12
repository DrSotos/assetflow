import { Component, computed, input } from '@angular/core';
import { IconComponent } from './icons';
import { ContentComponent } from './ui-content';
import type { Overview } from './ui-model';

@Component({
  selector: 'af-overview',
  imports: [ContentComponent, IconComponent],
  templateUrl: './overview.html',
  styleUrl: './overview.css',
})
export class OverviewComponent {
  readonly data = input.required<Overview>();
  readonly maximum = computed(() => Math.max(1, ...this.data().trend.map(item => item.count)));
  readonly ring = computed(() => {
    const rows = this.data().stock.filter(row => row.count > 0);
    const total = rows.reduce((sum, row) => sum + row.count, 0);
    let offset = 0;
    return rows.map(row => {
      const length = row.count / total * 100;
      const segment = { color: row.color, length, offset };
      offset += length;
      return segment;
    });
  });
}
