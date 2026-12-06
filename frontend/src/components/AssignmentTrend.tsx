import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Card } from './ui/Card';
import { EmptyState } from './ui/Feedback';
import type { MonthlyTrend } from '@/types/api';

export default function AssignmentTrend({ rows }: { rows: MonthlyTrend[] }) {
  if (!rows.length) return <EmptyState title="No assignments yet" description="Monthly counts will appear here as equipment is assigned." />;
  return <Card className="p-3 sm:p-4">
    <div role="img" aria-label={`Monthly assignments. ${rows.map(row => `${row.month}, ${row.count}`).join(' · ')}`}>
      <ResponsiveContainer width="100%" height={230}>
        <LineChart data={rows} margin={{ left: 4, right: 12, top: 8, bottom: 4 }}>
          <CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeDasharray="4 4" />
          <XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} />
          <YAxis width={26} allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} />
          <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--card))', color: 'hsl(var(--foreground))', borderColor: 'hsl(var(--border))', borderRadius: '8px' }} />
          <Line type="linear" dataKey="count" name="Assignments" stroke="hsl(var(--primary))" strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  </Card>;
}
