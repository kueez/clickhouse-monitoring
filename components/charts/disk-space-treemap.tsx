import { type ChartProps } from '@/components/charts/chart-props'
import { ChartCard } from '@/components/generic-charts/chart-card'
import { Treemap, type TreemapData } from '@/components/generic-charts/treemap'
import { fetchData } from '@/lib/clickhouse'
import { getScopedLink } from '@/lib/scoped-link'

interface DiskSpaceRow {
  name: string
  size: number | string
  readable_size: string
}

export async function DiskSpaceTreemap({
  title = 'Database Disk Usage',
  className,
  chartClassName,
  ...props
}: ChartProps) {
  const query = `
    SELECT 
      database as name,
      sum(bytes_on_disk) as size,
      formatReadableSize(sum(bytes_on_disk)) as readable_size
    FROM system.parts
    WHERE active = 1
    GROUP BY database
    ORDER BY size DESC
    LIMIT 10
  `

  const { data: rawData } = await fetchData<DiskSpaceRow[]>({
    query,
    clickhouse_settings: {
      max_execution_time: 300,
    },
  })

  // Transform flat data into simple treemap format
  const treemapData: TreemapData[] = (rawData || []).map((row, index) => ({
    name: row.name,
    size: typeof row.size === 'string' ? parseInt(row.size, 10) : row.size,
    readable_size: row.readable_size,
    level: 0,
    path: `database:${row.name}`,
  }))

  return (
    <ChartCard
      title={title}
      className={className}
      sql={query}
      data={rawData || []}
    >
      <Treemap
        className={chartClassName}
        data={treemapData}
        colors={[
          'var(--chart-1)',
          'var(--chart-2)',
          'var(--chart-3)',
          'var(--chart-4)',
          'var(--chart-5)',
        ]}
      />
    </ChartCard>
  )
}

export default DiskSpaceTreemap
