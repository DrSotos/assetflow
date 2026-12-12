import { formatDate } from '@/lib/utils';
import { allOptions } from '../forms/lookups';
import { link, type PageLoader, type Section } from '../ui-model';

export const planningPage: PageLoader = async (workspace, _, params) => {
  const departmentId = params.get('departmentId') || undefined;
  const from = params.get('from') || undefined;
  const to = params.get('to') || undefined;
  const [plan, departments] = await Promise.all([
    workspace.api.planningService.get({ departmentId, from, to }),
    workspace.session.has('DEPARTMENT_READ') ? allOptions(workspace.lookups.department) : [],
  ]);
  const apply = (queryParams: Record<string, string | null>) => {
    void workspace.router.navigate(['/resource-planning'], { queryParams, queryParamsHandling: 'merge' });
  };
  const allDepartments = () => apply({ departmentId: null });
  const sections: Section[] = [];
  const workforce = plan.workforce;
  if (workforce) sections.push({
    title: 'Workforce today', wide: true,
    details: [['Current workforce', workforce.current], ['Active', workforce.active], ['On leave', workforce.onLeave],
      ['Inactive / History', workforce.inactive], ...(workforce.openOffboardings == null ? [] :
        [['Offboarding in progress', workforce.openOffboardings] as [string, number]])],
  });
  if (plan.scheduledDepartures) sections.push({
    title: 'Scheduled departures', wide: true, empty: 'No scheduled departures in this range',
    list: plan.scheduledDepartures.map(row => ({
      id: row.id, title: link(row.employeeName, '/employees/' + row.employeeId), detail: formatDate(row.date),
    })),
  });
  if (plan.resources) {
    const { sharedAvailability, expectedReleases, demand } = plan.resources;
    const equipment = expectedReleases.filter(item => item.type === 'EQUIPMENT');
    const software = expectedReleases.filter(item => item.type === 'SOFTWARE');
    sections.push({
      title: 'Available now',
      details: sharedAvailability ? [
        ['Shared inventory', 'All departments · current stock only'],
        ['Unassigned equipment', workspace.session.has('ASSET_READ')
          ? link(String(sharedAvailability.equipment), '/assets?status=AVAILABLE', undefined,
            'View available equipment (' + sharedAvailability.equipment + ')') : sharedAvailability.equipment],
        ['Unallocated software seats', sharedAvailability.softwareSeats],
      ]
        : [['Shared inventory', 'The shared stock pool is shown under all departments.']],
      actions: sharedAvailability
        ? (workspace.session.has('LICENSE_READ') ? [{ label: 'View licenses with available seats', to: '/licenses?available=true' }] : [])
        : [{ label: 'Show all departments', run: allDepartments }],
    }, {
      title: 'Requested but unfulfilled',
      details: [['Equipment pending', demand.pendingEquipment], ['Equipment approved', demand.approvedEquipment],
        ['Software pending', demand.pendingSoftware], ['Software approved', demand.approvedSoftware]],
      actions: [{ label: 'View IT requests', to: '/requests' }],
    }, ...[
      { title: 'Equipment expected to free up', rows: equipment },
      { title: 'Software seats expected to free up', rows: software },
    ].map(({ title, rows }) => ({
      title, empty: 'No expected releases in this range',
      list: rows.map(row => ({ id: row.id, title: row.label,
        detail: `${formatDate(row.date)} · ${row.source === 'EXPECTED_RETURN' ? 'Expected return'
          : row.type === 'SOFTWARE' && row.date <= plan.asOf ? 'Pending license revocation · departure date'
          : 'Scheduled departure'}` })),
    })));
  }
  return {
    title: 'Resource planning', layout: 'planning', sectionGrid: true,
    description: `Current snapshot as of ${formatDate(plan.asOf)}. Forecasts are based on recorded dates.`,
    controls: departments.length ? [{ label: 'Departments', value: departmentId ?? '', items: departments, allowEmpty: true,
      change: value => apply({ departmentId: value || null }) }] : undefined,
    dateRange: { from: plan.from, to: plan.to, apply: (start, end) => apply({ from: start, to: end }) },
    controlHelp: 'Date filters apply to expected releases and scheduled departures. Expected releases do not change current stock. Future leave dates are unavailable.',
    sections,
  };
};
