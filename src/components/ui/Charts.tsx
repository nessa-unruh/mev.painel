import { useMemo } from 'react'
import {
  ResponsiveContainer, LineChart as RLineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip as RTooltip,
  AreaChart, Area, PieChart, Pie, Cell, Legend, Label,
} from 'recharts'
import { fmtCurrency } from '@/lib/format'

const CHART_COLORS = ['#455B54', '#5E6D66', '#C0BDB1', '#8A9A92', '#6B6F6B', '#A8A69B']

export function RevenueLineChart({ data }: { data: { label: string; value: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={240}>
      <RLineChart data={data} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#EAE6DF" />
        <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#6B6F6B' }} />
        <YAxis tick={{ fontSize: 11, fill: '#6B6F6B' }} tickFormatter={(v) => `R$${(v / 100).toFixed(0)}`} />
        <RTooltip formatter={(v: number) => fmtCurrency(v)} />
        <Line type="monotone" dataKey="value" stroke="#455B54" strokeWidth={2} dot={{ r: 3 }} />
      </RLineChart>
    </ResponsiveContainer>
  )
}

export function RevenueAreaChart({ data, color = '#455B54' }: { data: { label: string; value: number }[]; color?: string }) {
  const id = useMemo(() => 'grad' + Math.random().toString(36).slice(2), [])
  return (
    <ResponsiveContainer width="100%" height={260}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor={color} stopOpacity={0.3} />
            <stop offset="95%" stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="#EAE6DF" />
        <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#6B6F6B' }} />
        <YAxis tick={{ fontSize: 11, fill: '#6B6F6B' }} tickFormatter={(v) => `R$${(v / 1000).toFixed(0)}k`} />
        <RTooltip formatter={(v: number) => fmtCurrency(v)} />
        <Area type="monotone" dataKey="value" stroke={color} strokeWidth={2} fill={`url(#${id})`} dot={{ r: 3, fill: color }} />
      </AreaChart>
    </ResponsiveContainer>
  )
}

export function PlanDonutChart({ data }: { data: { name: string; value: number }[] }) {
  const total = data.reduce((s, d) => s + d.value, 0)
  return (
    <div className="h-[200px] flex items-center justify-center gap-6">
      <div className="relative h-[150px] w-[150px]">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="name" innerRadius={58} outerRadius={74} paddingAngle={2} stroke="none">
              {data.map((_, i) => (
                <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
              ))}
            </Pie>
            <RTooltip />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-3xl font-display leading-none text-text-primary">{total}</span>
          <span className="text-[11px] text-text-secondary mt-1">Assinaturas ativas</span>
        </div>
      </div>
      <div className="flex min-w-[100px] flex-col gap-2">
        {data.map((d, i) => {
          const percent = total ? `${((d.value / total) * 100).toFixed(0)}%` : '0%'
          const color = CHART_COLORS[i % CHART_COLORS.length]
          return (
            <div key={d.name} className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />
                <span className="text-small text-text-primary">{d.name}</span>
              </div>
              <span className="text-small font-medium text-text-primary">{percent}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export function PerformanceChart({ data }: {
  data: { label: string; users: number; subscriptions: number; revenue: number }[]
}) {
  return (
    <ResponsiveContainer width="100%" height={240}>
      <RLineChart data={data} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#EAE6DF" />
        <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#6B6F6B' }} />
        <YAxis yAxisId="left" tick={{ fontSize: 11, fill: '#6B6F6B' }} />
        <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11, fill: '#6B6F6B' }} tickFormatter={(v) => `R$${(v / 1000).toFixed(0)}k`} />
        <RTooltip />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Line yAxisId="left" type="monotone" dataKey="users" name="Usuários" stroke="#3B82F6" strokeWidth={2} dot={{ r: 2 }} />
        <Line yAxisId="left" type="monotone" dataKey="subscriptions" name="Assinaturas" stroke="#455B54" strokeWidth={2} dot={{ r: 2 }} />
        <Line yAxisId="right" type="monotone" dataKey="revenue" name="Receita" stroke="#8B5CF6" strokeWidth={2} dot={{ r: 2 }} />
      </RLineChart>
    </ResponsiveContainer>
  )
}
