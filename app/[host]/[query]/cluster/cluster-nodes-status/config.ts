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
  defaultParams: {
    cluster: 'cluster',
  },
  defaultSort: [{ id: 'pct_memory_used', desc: true }],
  sql: `
    WITH metrics AS (
      SELECT
        hostName() AS host_name,
        maxIf(value, metric = 'MemoryResident') AS memory_used,
        maxIf(value, metric = 'OSMemoryTotal') AS memory_total,
        maxIf(value, metric = 'LoadAverage1') AS cpu_load_1min,
        maxIf(value, metric = 'LoadAverage5') AS cpu_load_5min,
        maxIf(value, metric = 'LoadAverage15') AS cpu_load_15min,
        maxIf(value, metric = 'Uptime') AS uptime_seconds
      FROM clusterAllReplicas({cluster:String}, 'system', 'asynchronous_metrics')
      WHERE metric IN ('MemoryResident', 'OSMemoryTotal', 'LoadAverage1', 'LoadAverage5', 'LoadAverage15', 'Uptime')
      GROUP BY hostName()
    ),
    disk_metrics AS (
      SELECT
        hostName() AS host_name,
        sum(total_space - free_space) AS disk_used,
        sum(total_space) AS disk_total
      FROM clusterAllReplicas({cluster:String}, 'system', 'disks')
      GROUP BY hostName()
    ),
    connection_metrics AS (
      SELECT
        hostName() AS host_name,
        maxIf(value, metric = 'TCPConnection') AS tcp_connections,
        maxIf(value, metric = 'HTTPConnection') AS http_connections,
        maxIf(value, metric = 'InterserverConnection') AS interserver_connections
      FROM clusterAllReplicas({cluster:String}, 'system', 'metrics')
      WHERE metric IN ('TCPConnection', 'HTTPConnection', 'InterserverConnection')
      GROUP BY hostName()
    ),
    cluster_info AS (
      SELECT
        host_name,
        host_address,
        shard_num,
        replica_num,
        errors_count
      FROM system.clusters
      WHERE cluster = {cluster:String}
    )
    SELECT
      coalesce(c.host_name, m.host_name) AS host_name,
      coalesce(c.host_address, '') AS host_address,
      coalesce(c.shard_num, 0) AS shard_num,
      coalesce(c.replica_num, 0) AS replica_num,
      (m.host_name = hostName()) AS is_local,
      coalesce(c.errors_count, 0) AS errors_count,
      m.memory_used,
      m.memory_total,
      if(m.memory_total > 0, round(100.0 * m.memory_used / m.memory_total, 1), 0) AS memory_usage_percent,
      if(m.memory_total > 0, round(100.0 * m.memory_used / m.memory_total, 1), 0) AS pct_memory_used,
      formatReadableSize(m.memory_used) AS readable_memory_used,
      formatReadableSize(m.memory_total) AS readable_memory_total,
      coalesce(d.disk_used, 0) AS disk_used,
      coalesce(d.disk_total, 1) AS disk_total,
      if(d.disk_total > 0, round(100.0 * d.disk_used / d.disk_total, 1), 0) AS disk_usage_percent,
      if(d.disk_total > 0, round(100.0 * d.disk_used / d.disk_total, 1), 0) AS pct_disk_used,
      formatReadableSize(coalesce(d.disk_used, 0)) AS readable_disk_used,
      formatReadableSize(coalesce(d.disk_total, 1)) AS readable_disk_total,
      coalesce(m.cpu_load_1min, 0) AS cpu_load_1min,
      coalesce(m.cpu_load_5min, 0) AS cpu_load_5min,
      coalesce(m.cpu_load_15min, 0) AS cpu_load_15min,
      coalesce(m.uptime_seconds, 0) AS uptime_seconds,
      if(m.uptime_seconds > 0, formatReadableTimeDelta(m.uptime_seconds), 'N/A') AS readable_uptime,
      coalesce(cn.tcp_connections, 0) AS tcp_connections,
      coalesce(cn.http_connections, 0) AS http_connections,
      coalesce(cn.interserver_connections, 0) AS interserver_connections
    FROM metrics m
    LEFT JOIN disk_metrics d USING (host_name)
    LEFT JOIN connection_metrics cn USING (host_name)
    LEFT JOIN cluster_info c USING (host_name)
    ORDER BY coalesce(c.shard_num, 0), coalesce(c.replica_num, 0), m.host_name
  `,
  columns: [
    'host_name',
    'shard_num',
    'replica_num',
    'is_local',
    'errors_count',
    'pct_memory_used',
    'readable_memory_used',
    'readable_memory_total',
    'pct_disk_used', 
    'readable_disk_used',
    'readable_disk_total',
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
    shard_num: ColumnFormat.Number,
    replica_num: ColumnFormat.Number,
    is_local: [ColumnFormat.Boolean, { trueText: 'Local', falseText: 'Remote' }],
    errors_count: [ColumnFormat.Number, { color: 'red' }],
    pct_memory_used: [ColumnFormat.BackgroundBar, { 
      suffix: '%',
      thresholds: { warn: 80, danger: 90 }
    }],
    readable_memory_used: ColumnFormat.Text,
    readable_memory_total: ColumnFormat.Text,
    pct_disk_used: [ColumnFormat.BackgroundBar, { 
      suffix: '%',
      thresholds: { warn: 80, danger: 90 }
    }],
    readable_disk_used: ColumnFormat.Text,
    readable_disk_total: ColumnFormat.Text,
    cpu_load_1min: [ColumnFormat.Number, { precision: 2, thresholds: { warn: 2, danger: 4 } }],
    cpu_load_5min: [ColumnFormat.Number, { precision: 2, thresholds: { warn: 2, danger: 4 } }],
    cpu_load_15min: [ColumnFormat.Number, { precision: 2, thresholds: { warn: 2, danger: 4 } }],
    readable_uptime: ColumnFormat.Text,
    tcp_connections: ColumnFormat.Number,
    http_connections: ColumnFormat.Number,
    interserver_connections: ColumnFormat.Number,
  },
  columnHeaders: {
    host_name: 'Host',
    shard_num: 'Shard',
    replica_num: 'Replica',
    is_local: 'Local',
    errors_count: 'Errors',
    pct_memory_used: 'Memory %',
    readable_memory_used: 'Used',
    readable_memory_total: 'Total',
    pct_disk_used: 'Disk %',
    readable_disk_used: 'Used',
    readable_disk_total: 'Total',
    cpu_load_1min: 'Load 1m',
    cpu_load_5min: 'Load 5m', 
    cpu_load_15min: 'Load 15m',
    readable_uptime: 'Uptime',
    tcp_connections: 'TCP',
    http_connections: 'HTTP',
    interserver_connections: 'Inter-server',
  },
  relatedCharts: [
    'memory-usage-by-node',
    'cpu-usage-by-node',
    'disk-size',
    'disks-usage',
  ],
}
