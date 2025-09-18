import { type ChartProps } from '@/components/charts/chart-props'
import { AreaChart } from '@/components/generic-charts/area'
import { ChartCard } from '@/components/generic-charts/chart-card'
import { fetchData } from '@/lib/clickhouse'

type Row = {
  ts: string
  host: string
  value: number
}

export async function ChartCPUUsageByNode({
  title = 'CPU Load by node (last 60m)',
  className,
  chartClassName,
  lastMinutes = 60,
}: ChartProps & { lastMinutes?: number }) {
  const query = `
    SELECT
      toStartOfMinute(event_time) AS ts,
      hostName() AS host,
      avg(ProfileEvent_OSCPUVirtualTimeMicroseconds) / 1000000 AS value
    FROM clusterAllReplicas('cluster', 'system', 'metric_log')
    WHERE event_time >= now() - INTERVAL ${lastMinutes} MINUTE
    GROUP BY ts, host
    ORDER BY ts ASC, host ASC
  `

  const { data } = await fetchData<Row[]>({ query })

  const hosts = Array.from(new Set((data || []).map((d) => d.host))).sort()

  const grouped = new Map<string, Record<string, number | string>>()
  for (const row of data || []) {
    const key = row.ts
    if (!grouped.has(key)) grouped.set(key, { ts: row.ts })
    grouped.get(key)![row.host] = row.value
  }

  const series = Array.from(grouped.values())

  return (
    <ChartCard title={title} sql={query} className={className} data={series}>
      <AreaChart
        data={series}
        index="ts"
        categories={hosts}
        stack
        className={chartClassName}
      />
    </ChartCard>
  )
}

export default ChartCPUUsageByNode


