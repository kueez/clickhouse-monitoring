import { type ChartProps } from '@/components/charts/chart-props'
import { AreaChart } from '@/components/generic-charts/area'
import { ChartCard } from '@/components/generic-charts/chart-card'
import { fetchData } from '@/lib/clickhouse'
import { cn } from '@/lib/utils'

export async function ChartDisksUsage({
  title = 'Disk usage growth by node (last 24 hours)',
  interval = 'toStartOfHour',
  className,
  chartClassName,
  lastHours = 24,
  ...props
}: ChartProps) {
  const query = `
    SELECT
      toStartOfHour(event_time) AS event_time,
      hostName() AS host,
      sum(size_in_bytes) AS DiskUsed
    FROM clusterAllReplicas('cluster', 'system', 'part_log')
    WHERE event_time >= (now() - toIntervalHour(${lastHours}))
      AND event_type = 'NewPart'
    GROUP BY event_time, host
    ORDER BY event_time ASC
  `

  try {
    const { data } = await fetchData<
      { event_time: string; host: string; DiskUsed: number | string }[]
    >({ query })

    // Simplify host names for better display and ensure DiskUsed is a number
    const processedData = (data || []).map(row => ({
      ...row,
      host: row.host.replace('chi-clickhouse-cluster-0-', 'node-').replace('-0', ''),
      DiskUsed: typeof row.DiskUsed === 'string' ? parseInt(row.DiskUsed, 10) : row.DiskUsed
    }))

    const hosts = Array.from(new Set(processedData.map((d) => d.host))).sort()
    const grouped = new Map<string, Record<string, number | string>>()
    for (const row of processedData) {
      const key = row.event_time
      if (!grouped.has(key)) grouped.set(key, { event_time: row.event_time })
      grouped.get(key)![row.host] = row.DiskUsed
    }
    const series = Array.from(grouped.values())

    return (
      <ChartCard title={title} className={className} sql={query} data={data || []}>
        <AreaChart
          className={cn('h-52', chartClassName)}
          data={series}
          index="event_time"
          categories={hosts}
          stack
          valueFormatter={undefined}
          {...props}
        />
      </ChartCard>
    )
  } catch (error) {
    console.error('ChartDisksUsage error:', error)
    return (
      <ChartCard title={title} className={className} sql={query} data={[]}>
        <div className="flex items-center justify-center h-52 text-muted-foreground">
          Error loading disk usage data: {error instanceof Error ? error.message : 'Unknown error'}
        </div>
      </ChartCard>
    )
  }
}

export default ChartDisksUsage
