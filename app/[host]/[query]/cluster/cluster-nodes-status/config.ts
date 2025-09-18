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
    WITH cluster_nodes AS (
      SELECT DISTINCT
        host_name,
        host_address,
        shard_num,
        replica_num,
        is_local,
        errors_count
      FROM system.clusters
    ),
    node_metrics AS (
      SELECT
        hostName() as current_host,
        -- Memory metrics
        COALESCE(
          (SELECT value FROM system.asynchronous_metrics WHERE metric = 'MemoryResident'), 
          (SELECT value FROM system.asynchronous_metrics WHERE metric = 'CGroupMemoryUsed'),
          0
        ) as memory_used,
        COALESCE(
          (SELECT value FROM system.asynchronous_metrics WHERE metric = 'OSMemoryTotal'),
          (SELECT value FROM system.asynchronous_metrics WHERE metric = 'CGroupMemoryLimit'),
          1
        ) as memory_total,
        -- Disk metrics from default disk
        COALESCE(
          (SELECT total_space - free_space FROM system.disks WHERE name = 'default' LIMIT 1),
          0
        ) as disk_used,
        COALESCE(
          (SELECT total_space FROM system.disks WHERE name = 'default' LIMIT 1),
          1
        ) as disk_total,
        -- CPU load averages
        COALESCE(
          (SELECT value FROM system.asynchronous_metrics WHERE metric = 'LoadAverage1'),
          0
        ) as cpu_load_1min,
        COALESCE(
          (SELECT value FROM system.asynchronous_metrics WHERE metric = 'LoadAverage5'),
          0
        ) as cpu_load_5min,
        COALESCE(
          (SELECT value FROM system.asynchronous_metrics WHERE metric = 'LoadAverage15'),
          0
        ) as cpu_load_15min,
        -- System uptime
        COALESCE(
          (SELECT value FROM system.asynchronous_metrics WHERE metric = 'Uptime'),
          0
        ) as uptime_seconds,
        -- Connection counts
        COALESCE(
          (SELECT value FROM system.metrics WHERE metric = 'TCPConnection'),
          0
        ) as tcp_connections,
        COALESCE(
          (SELECT value FROM system.metrics WHERE metric = 'HTTPConnection'),
          0
        ) as http_connections,
        COALESCE(
          (SELECT value FROM system.metrics WHERE metric = 'InterserverConnection'),
          0
        ) as interserver_connections
    )
    SELECT 
      cn.host_name,
      cn.host_address,
      cn.shard_num,
      cn.replica_num,
      cn.is_local,
      cn.errors_count,
      -- For local node, get actual metrics; for remote nodes, show as unavailable
      CASE WHEN cn.is_local = 1 THEN nm.memory_used ELSE 0 END as memory_used,
      CASE WHEN cn.is_local = 1 THEN nm.memory_total ELSE 1 END as memory_total,
      CASE WHEN cn.is_local = 1 THEN round(100.0 * nm.memory_used / nm.memory_total, 1) ELSE 0 END as memory_usage_percent,
      CASE WHEN cn.is_local = 1 THEN formatReadableSize(nm.memory_used) ELSE 'N/A' END as readable_memory_used,
      CASE WHEN cn.is_local = 1 THEN formatReadableSize(nm.memory_total) ELSE 'N/A' END as readable_memory_total,
      CASE WHEN cn.is_local = 1 THEN nm.disk_used ELSE 0 END as disk_used,
      CASE WHEN cn.is_local = 1 THEN nm.disk_total ELSE 1 END as disk_total,
      CASE WHEN cn.is_local = 1 THEN round(100.0 * nm.disk_used / nm.disk_total, 1) ELSE 0 END as disk_usage_percent,
      CASE WHEN cn.is_local = 1 THEN formatReadableSize(nm.disk_used) ELSE 'N/A' END as readable_disk_used,
      CASE WHEN cn.is_local = 1 THEN formatReadableSize(nm.disk_total) ELSE 'N/A' END as readable_disk_total,
      CASE WHEN cn.is_local = 1 THEN nm.cpu_load_1min ELSE 0 END as cpu_load_1min,
      CASE WHEN cn.is_local = 1 THEN nm.cpu_load_5min ELSE 0 END as cpu_load_5min,
      CASE WHEN cn.is_local = 1 THEN nm.cpu_load_15min ELSE 0 END as cpu_load_15min,
      CASE WHEN cn.is_local = 1 THEN nm.uptime_seconds ELSE 0 END as uptime_seconds,
      CASE WHEN cn.is_local = 1 THEN formatReadableTimeDelta(nm.uptime_seconds) ELSE 'N/A' END as readable_uptime,
      CASE WHEN cn.is_local = 1 THEN nm.tcp_connections ELSE 0 END as tcp_connections,
      CASE WHEN cn.is_local = 1 THEN nm.http_connections ELSE 0 END as http_connections,
      CASE WHEN cn.is_local = 1 THEN nm.interserver_connections ELSE 0 END as interserver_connections
    FROM cluster_nodes cn
    CROSS JOIN node_metrics nm
    ORDER BY cn.shard_num, cn.replica_num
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
    is_local: [ColumnFormat.Boolean, { trueText: 'Local', falseText: 'Remote' }],
    errors_count: [ColumnFormat.Number, { color: 'red' }],
    memory_usage_percent: [ColumnFormat.BackgroundBar, { suffix: '%' }],
    disk_usage_percent: [ColumnFormat.BackgroundBar, { suffix: '%' }],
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
