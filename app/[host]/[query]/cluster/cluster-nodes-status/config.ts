import { ColumnFormat } from '@/types/column-format'
import { type QueryConfig } from '@/types/query-config'

export type Row = {
  host_name: string
  shard_num: number
  replica_num: number
  is_local: number
  errors_count: number
  memory_used: number
  memory_total: number
  memory_usage_percent: number
  readable_memory_used: string
  readable_memory_total: string
  disk_used: number
  disk_total: number
  disk_usage_percent: number
  readable_disk_used: string
  readable_disk_total: string
  cpu_load_1min: number
  cpu_load_5min: number
  cpu_load_15min: number
  uptime_seconds: number
  readable_uptime: string
  tcp_connections: number
  http_connections: number
  interserver_connections: number
}

export const clusterNodesStatusConfig: QueryConfig = {
  name: 'cluster-nodes-status',
  description: 'Detailed status of all cluster nodes including resource usage',
  sql: `
    WITH chosen_cluster AS (
      SELECT if(countIf(cluster = {cluster:String}) > 0, {cluster:String}, any(cluster)) AS cluster FROM system.clusters
    ),
    nodes AS (
      SELECT
        c.host_name,
        c.host_address,
        any(c.shard_num) AS shard_num,
        any(c.replica_num) AS replica_num,
        max(c.errors_count) AS errors_count,
        arrayElement(splitByChar('.', c.host_name), 1) AS host_short
      FROM system.clusters AS c
      WHERE c.cluster = (SELECT cluster FROM chosen_cluster)
      GROUP BY c.host_name, c.host_address
    ),
    am AS (
      SELECT
        arrayElement(splitByChar('.', hostName()), 1) AS host_short,
        metric,
        value
      FROM clusterAllReplicas((SELECT cluster FROM chosen_cluster), system.asynchronous_metrics)
      WHERE metric IN ('MemoryResident','CGroupMemoryUsed','OSMemoryTotal','CGroupMemoryLimit','LoadAverage1')
    ),
    am_agg AS (
      SELECT
        host_short,
        coalesce(maxIf(value, metric = 'MemoryResident'), maxIf(value, metric = 'CGroupMemoryUsed'), 0) AS memory_used,
        coalesce(maxIf(value, metric = 'OSMemoryTotal'), maxIf(value, metric = 'CGroupMemoryLimit'), 1) AS memory_total,
        maxIf(value, metric = 'LoadAverage1') AS cpu_usage
      FROM am
      GROUP BY host_short
    ),
    sm AS (
      SELECT
        arrayElement(splitByChar('.', hostName()), 1) AS host_short,
        metric,
        value
      FROM clusterAllReplicas((SELECT cluster FROM chosen_cluster), system.metrics)
      WHERE metric IN ('MemoryTracking')
    ),
    sm_agg AS (
      SELECT host_short, maxIf(value, metric = 'MemoryTracking') AS memory_used_sm
      FROM sm
      GROUP BY host_short
    ),
    dk AS (
      SELECT
        arrayElement(splitByChar('.', hostName()), 1) AS host_short,
        sum(total_space - free_space) AS disk_used,
        sum(total_space) AS disk_total
      FROM clusterAllReplicas((SELECT cluster FROM chosen_cluster), system.disks)
      GROUP BY host_short
    )
    SELECT
      n.host_name,
      n.host_address,
      n.shard_num,
      n.replica_num,
      (n.host_short = arrayElement(splitByChar('.', FQDN()), 1)) AS is_local,
      n.errors_count,
      coalesce(a.memory_used, s.memory_used_sm, 0) AS memory_used,
      nullIf(a.memory_total, 0) AS memory_total,
      if(memory_total > 0, round(100.0 * memory_used / memory_total, 1), 0) AS memory_usage_percent,
      formatReadableSize(memory_used) AS readable_memory_used,
      ifNull(formatReadableSize(memory_total), 'N/A') AS readable_memory_total,
      coalesce(d.disk_used, 0) AS disk_used,
      coalesce(d.disk_total, 1) AS disk_total,
      round(100.0 * d.disk_used / d.disk_total, 1) AS disk_usage_percent,
      formatReadableSize(coalesce(d.disk_used, 0)) AS readable_disk_used,
      formatReadableSize(coalesce(d.disk_total, 0)) AS readable_disk_total,
      a.cpu_usage AS cpu_load_1min,
      a.cpu_usage AS cpu_load_5min,
      a.cpu_usage AS cpu_load_15min,
      0 AS uptime_seconds,
      '' AS readable_uptime,
      0 AS tcp_connections,
      0 AS http_connections,
      0 AS interserver_connections
    FROM nodes n
    LEFT JOIN am_agg a USING host_short
    LEFT JOIN sm_agg s USING host_short
    LEFT JOIN dk d USING host_short
    ORDER BY n.shard_num, n.replica_num, n.host_name
  `,
  columns: [
    'host_name',
    'host_address',
    'shard_num',
    'replica_num',
    'is_local',
    'errors_count',
    'readable_memory_used',
    'readable_memory_total',
    'memory_usage_percent',
    'readable_disk_used',
    'readable_disk_total',
    'disk_usage_percent',
    'cpu_load_1min',
    'cpu_load_5min',
    'cpu_load_15min',
    'readable_uptime',
    'tcp_connections',
    'http_connections',
    'interserver_connections',
  ],
  columnFormats: {
    host_name: ColumnFormat.ColoredBadge,
    host_address: ColumnFormat.Code,
    shard_num: ColumnFormat.Number,
    replica_num: ColumnFormat.Number,
    is_local: ColumnFormat.Boolean,
    errors_count: ColumnFormat.Number,
    memory_usage_percent: ColumnFormat.Number,
    disk_usage_percent: ColumnFormat.Number,
    cpu_load_1min: ColumnFormat.Number,
    cpu_load_5min: ColumnFormat.Number,
    cpu_load_15min: ColumnFormat.Number,
    tcp_connections: ColumnFormat.Number,
    http_connections: ColumnFormat.Number,
    interserver_connections: ColumnFormat.Number,
  },
  relatedCharts: [
    'memory-usage',
    'cpu-usage',
    'disk-size',
    'disks-usage',
  ],
}
