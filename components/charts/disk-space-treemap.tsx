'use client'

import { useSearchParams } from 'next/navigation'
import { useEffect, useState } from 'react'

import { type ChartProps } from '@/components/charts/chart-props'
import { ChartCard } from '@/components/generic-charts/chart-card'
import { Treemap, type TreemapData } from '@/components/generic-charts/treemap'
import { fetchData } from '@/lib/clickhouse'
import { ChartSkeleton } from '@/components/skeleton'

interface DiskSpaceRow {
  database: string
  table: string
  table_size: number | string
  readable_table_size: string
  database_size: number | string
  readable_database_size: string
  database_rank: number
  table_rank: number
}

export function DiskSpaceTreemap({
  title = 'Database Disk Usage',
  className,
  chartClassName,
  ...props
}: ChartProps) {
  const searchParams = useSearchParams()
  const zoomedDatabase = searchParams.get('database')
  
  const [rawData, setRawData] = useState<DiskSpaceRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const fetchChartData = async () => {
      try {
        setLoading(true)
        const query = `
          WITH
            database_totals AS (
              SELECT
                database,
                sum(bytes_on_disk) AS database_size,
                formatReadableSize(sum(bytes_on_disk)) AS readable_database_size,
                row_number() OVER (ORDER BY sum(bytes_on_disk) DESC) AS database_rank
              FROM system.parts
              WHERE active = 1
              GROUP BY database
            ),
            table_totals AS (
              SELECT
                database,
                table,
                sum(bytes_on_disk) AS table_size,
                formatReadableSize(sum(bytes_on_disk)) AS readable_table_size,
                row_number() OVER (
                  PARTITION BY database 
                  ORDER BY sum(bytes_on_disk) DESC
                ) AS table_rank
              FROM system.parts
              WHERE active = 1
              GROUP BY database, table
            )
          SELECT
            t.database,
            t.table,
            t.table_size,
            t.readable_table_size,
            d.database_size,
            d.readable_database_size,
            d.database_rank,
            t.table_rank
          FROM table_totals AS t
          INNER JOIN database_totals AS d ON t.database = d.database
          WHERE d.database_rank <= 8
            AND t.table_rank <= 10
          ORDER BY d.database_rank, t.table_rank
        `

        const { data } = await fetchData<DiskSpaceRow[]>({
          query,
          clickhouse_settings: {
            max_execution_time: 300,
          },
        })

        setRawData(data || [])
        setError(null)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to fetch data')
        setRawData([])
      } finally {
        setLoading(false)
      }
    }

    fetchChartData()
  }, [zoomedDatabase]) // Refetch when zoom state changes

  // Transform data into flat treemap format (no nested children)
  const treemapData: TreemapData[] = []

  if (rawData?.length) {
    if (zoomedDatabase) {
      // Show tables for the zoomed database (flat structure)
      const filteredData = rawData.filter(row => row.database === zoomedDatabase)
      treemapData.push(...filteredData.map(row => ({
        name: row.table,
        size: typeof row.table_size === 'string' ? parseInt(row.table_size, 10) : row.table_size,
        readable_size: row.readable_table_size,
        level: 1,
        parent: row.database,
        path: `table:${row.database}.${row.table}`,
        database: row.database,
        table: row.table,
      })))
    } else {
      // Show databases (flat structure, no children)
      const databaseMap = new Map<string, TreemapData>()
      
      for (const row of rawData) {
        if (!databaseMap.has(row.database)) {
          const databaseNode: TreemapData = {
            name: row.database,
            size: typeof row.database_size === 'string' ? parseInt(row.database_size, 10) : row.database_size,
            readable_size: row.readable_database_size,
            level: 0,
            path: `database:${row.database}`,
            database: row.database,
            // No children - keep it flat
          }
          databaseMap.set(row.database, databaseNode)
          treemapData.push(databaseNode)
        }
      }
    }
  }

  const displayTitle = zoomedDatabase 
    ? `${title} - ${zoomedDatabase} Tables`
    : title

  if (loading) {
    return <ChartSkeleton />
  }

  if (error) {
    return (
      <ChartCard title={displayTitle} className={className}>
        <div className="flex items-center justify-center h-64 text-red-500">
          Error loading data: {error}
        </div>
      </ChartCard>
    )
  }

  return (
    <ChartCard
      title={displayTitle}
      className={className}
      data={rawData}
    >
      {zoomedDatabase && (
        <div className="mb-4">
          <button 
            onClick={() => window.location.href = window.location.pathname}
            className="px-3 py-1 text-sm bg-blue-500 text-white rounded hover:bg-blue-600 transition-colors"
          >
            ← Back to Databases
          </button>
        </div>
      )}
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
        onClickHref={zoomedDatabase ? undefined : "?database=[database]"}
      />
    </ChartCard>
  )
}

export default DiskSpaceTreemap
