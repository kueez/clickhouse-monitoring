import { ColumnFormat } from '@/types/column-format'
import { type QueryConfig } from '@/types/query-config'

export type Row = {
  host_name: string
  host_address: string
  fqdn: string
  shard_num: number
  replica_num: number
  is_local: number
  errors_count: number
  memory_used: number
  memory_total: number
  memory_usage_percent: number
  pct_memory_used: number
  readable_memory_used: string
  readable_memory_total: string
  disk_used: number
  disk_total: number
  disk_usage_percent: number
  pct_disk_used: number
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
  description: 'Comprehensive cluster nodes monitoring with resource usage, performance metrics, and health status',
  defaultParams: {
    cluster: 'cluster',
  },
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
        hostName() AS host_name,
        any(host_name) AS fqdn,
        any(host_address) AS host_address,
        any(shard_num) AS shard_num,
        any(replica_num) AS replica_num,
        any(errors_count) AS errors_count
      FROM clusterAllReplicas({cluster:String}, 'system', 'clusters')
      WHERE cluster = {cluster:String}
      GROUP BY hostName()
    )
    SELECT
      m.host_name AS host_name,
      coalesce(c.host_address, '') AS host_address,
      coalesce(c.fqdn, m.host_name) AS fqdn,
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
    ORDER BY shard_num, replica_num, host_name
  `,
  columns: [
    // Node Identity
    'host_name',
    'shard_num',
    'replica_num',
    'is_local',
    'errors_count',
    // Memory Metrics
    'pct_memory_used',
    'readable_memory_used',
    'readable_memory_total',
    // Disk Metrics
    'pct_disk_used', 
    'readable_disk_used',
    'readable_disk_total',
    // CPU Load Metrics
    'cpu_load_1min',
    'cpu_load_5min',
    'cpu_load_15min',
    // System Info
    'readable_uptime',
    // Connection Metrics
    'tcp_connections',
    'http_connections',
    'interserver_connections',
  ],
  columnFormats: {
    // Node Identity
    host_name: ColumnFormat.ColoredBadge,
    shard_num: ColumnFormat.Number,
    replica_num: ColumnFormat.Number,
    is_local: ColumnFormat.Boolean,
    errors_count: ColumnFormat.Number,
    
    // Memory Metrics
    pct_memory_used: ColumnFormat.BackgroundBar,
    readable_memory_used: ColumnFormat.Text,
    readable_memory_total: ColumnFormat.Text,
    
    // Disk Metrics
    pct_disk_used: ColumnFormat.BackgroundBar,
    readable_disk_used: ColumnFormat.Text,
    readable_disk_total: ColumnFormat.Text,
    
    // CPU Load Metrics
    cpu_load_1min: ColumnFormat.Number,
    cpu_load_5min: ColumnFormat.Number,
    cpu_load_15min: ColumnFormat.Number,
    
    // System Info
    readable_uptime: ColumnFormat.Text,
    
    // Connection Metrics
    tcp_connections: ColumnFormat.Number,
    http_connections: ColumnFormat.Number,
    interserver_connections: ColumnFormat.Number,
  },
  relatedCharts: [
    'memory-usage-by-node',
    'cpu-usage-by-node',
    'disks-usage',
  ],
  docs: `
## Cluster Nodes Status

This table provides comprehensive monitoring of all nodes in your ClickHouse cluster.

### Key Metrics:

**🧠 Memory Usage**: Shows current RAM utilization with color-coded warnings:
- 🟢 Green: < 80% (healthy)
- 🟡 Yellow: 80-90% (warning)  
- 🔴 Red: > 90% (critical)

**💾 Disk Usage**: Displays storage utilization with the same color coding as memory.

**⚡ CPU Load**: Shows 1, 5, and 15-minute load averages:
- 🟢 Green: < 2.0 (normal)
- 🟡 Yellow: 2.0-4.0 (busy)
- 🔴 Red: > 4.0 (overloaded)

**🔌 Connections**: Active TCP, HTTP, and inter-server connections.

**⏱️ Uptime**: How long each node has been running.

### Health Indicators:

- **📍 Location**: Shows if the node is local or remote
- **⚠️ Errors**: Connection errors (should be 0 for healthy nodes)
- **🔢 Shard/📋 Replica**: Cluster topology information

Use the sorting and filtering features to identify problematic nodes quickly.
  `,
}
