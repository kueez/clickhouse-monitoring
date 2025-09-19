import { ColumnFormat } from '@/types/column-format'
import { type QueryConfig } from '@/types/query-config'

export type Row = {
  database: string
  name: string
  node_1: number
  node_2: number
  node_3: number
  missing: number
  min_rows: number | null
  max_rows: number | null
  separator: string
  node_1_rows: number | null
  node_2_rows: number | null
  node_3_rows: number | null
}

export const clusterTableStatusConfig: QueryConfig = {
  name: 'cluster-table-status',
  description:
    'Presence and row-count consistency of tables across replicas in the cluster',
  docs:
    'Uses clusterAllReplicas(system.tables) to check presence and min/max rows per table',
  sql: `
    SELECT
      database,
      name,
      max(multiIf(_shard_num = 1, 1, 0)) AS node_1,
      max(multiIf(_shard_num = 2, 1, 0)) AS node_2,
      max(multiIf(_shard_num = 3, 1, 0)) AS node_3,
      least(
        max(multiIf(_shard_num = 1, 1, 0)),
        max(multiIf(_shard_num = 2, 1, 0)),
        max(multiIf(_shard_num = 3, 1, 0))
      ) AS Valid_for_all_replicas,
      min(total_rows) AS min_rows,
      max(total_rows) AS max_rows,
      '' AS separator,
      max(multiIf(_shard_num = 1, total_rows, 0)) AS node_1_rows,
      max(multiIf(_shard_num = 2, total_rows, 0)) AS node_2_rows,
      max(multiIf(_shard_num = 3, total_rows, 0)) AS node_3_rows
    FROM clusterAllReplicas({cluster:String}, system.tables)
    GROUP BY database, name
    ORDER BY database ASC, name ASC
  `,
  defaultParams: {
    cluster: 'cluster',
  },
  columns: [
    'database',
    'name',
    'node_1',
    'node_2',
    'node_3',
    'Valid_for_all_replicas',
    'min_rows',
    'max_rows',
    'separator',
    'node_1_rows',
    'node_2_rows',
    'node_3_rows',
  ],
  columnFormats: {
    database: [ColumnFormat.Link, { href: '/database/[database]' }],
    name: ColumnFormat.Code,
    node_1: ColumnFormat.Boolean,
    node_2: ColumnFormat.Boolean,
    node_3: ColumnFormat.Boolean,
    Valid_for_all_replicas: [ColumnFormat.Boolean, { trueText: 'OK', falseText: 'Missing' }],
    min_rows: ColumnFormat.Number,
    max_rows: ColumnFormat.Number,
    node_1_rows: ColumnFormat.Number,
    node_2_rows: ColumnFormat.Number,
    node_3_rows: ColumnFormat.Number,
  },
}


