import { NextRequest, NextResponse } from 'next/server'
import { fetchData } from '@/lib/clickhouse'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const hostId = parseInt(searchParams.get('hostId') || '0', 10)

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
            AND database NOT IN ('system', 'information_schema', 'INFORMATION_SCHEMA')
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
            AND database NOT IN ('system', 'information_schema', 'INFORMATION_SCHEMA')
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

    const { data, metadata, error } = await fetchData({
      query,
      clickhouse_settings: {
        max_execution_time: 300,
      },
      hostId,
    })

    if (error) {
      return NextResponse.json(
        { error: error.message, type: error.type },
        { status: 500 }
      )
    }

    return NextResponse.json({
      data,
      metadata,
    })
  } catch (err) {
    console.error('Disk usage API error:', err)
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Internal server error' },
      { status: 500 }
    )
  }
}
