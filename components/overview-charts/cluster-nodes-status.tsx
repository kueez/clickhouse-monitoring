import { AlertTriangle, CheckCircle, CodeIcon, ServerIcon, TrendingUp } from 'lucide-react'
import Link from 'next/link'

import { DialogSQL } from '@/components/dialog-sql'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { fetchData } from '@/lib/clickhouse'
import { getScopedLink } from '@/lib/scoped-link'
import { cn } from '@/lib/utils'

interface NodeStatusData {
  host_name: string
  host_address: string
  fqdn: string
  shard_num: number
  replica_num: number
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
  cpu_usage: number
  is_local: number
  errors_count: number
}

export async function ClusterNodesStatus({ className }: { className?: string }) {
  const query = `
    WITH metrics AS (
      SELECT
        hostName() AS host_name,
        maxIf(value, metric = 'MemoryResident') AS memory_used,
        maxIf(value, metric = 'OSMemoryTotal') AS memory_total,
        maxIf(value, metric = 'LoadAverage1') AS cpu_usage
      FROM clusterAllReplicas('cluster', 'system', 'asynchronous_metrics')
      WHERE metric IN ('MemoryResident', 'OSMemoryTotal', 'LoadAverage1')
      GROUP BY hostName()
    ),
    disk_metrics AS (
      SELECT
        hostName() AS host_name,
        sum(total_space - free_space) AS disk_used,
        sum(total_space) AS disk_total
      FROM clusterAllReplicas('cluster', 'system', 'disks')
      GROUP BY hostName()
    )
    SELECT
      m.host_name,
      '' AS host_address,
      m.host_name AS fqdn,
      0 AS shard_num,
      0 AS replica_num,
      1 AS is_local,
      0 AS errors_count,
      m.memory_used,
      m.memory_total,
      if(m.memory_total > 0, round(100.0 * m.memory_used / m.memory_total, 1), 0) AS memory_usage_percent,
      formatReadableSize(m.memory_used) AS readable_memory_used,
      formatReadableSize(m.memory_total) AS readable_memory_total,
      coalesce(d.disk_used, 0) AS disk_used,
      coalesce(d.disk_total, 1) AS disk_total,
      if(d.disk_total > 0, round(100.0 * d.disk_used / d.disk_total, 1), 0) AS disk_usage_percent,
      formatReadableSize(coalesce(d.disk_used, 0)) AS readable_disk_used,
      formatReadableSize(coalesce(d.disk_total, 1)) AS readable_disk_total,
      m.cpu_usage
    FROM metrics m
    LEFT JOIN disk_metrics d USING (host_name)
    ORDER BY m.host_name
  `

  const { data } = await fetchData<NodeStatusData[]>({ query })

  if (!data || !data.length) {
    return (
      <Card className={cn('', className)}>
        <CardHeader className="pb-0">
          <CardTitle className="text-sm">Cluster Nodes</CardTitle>
          <CardDescription className="text-xs">No cluster found</CardDescription>
        </CardHeader>
        <CardContent className="pt-0">
          <div className="text-sm text-muted-foreground">
            No cluster configuration detected
          </div>
        </CardContent>
      </Card>
    )
  }

  const totalNodes = data.length
  const errorNodes = data.filter(node => node.errors_count > 0).length
  const localNodes = data.filter(node => node.is_local === 1).length
  
  // Calculate cluster-wide averages and health
  const avgMemoryUsage = data.reduce((sum, node) => sum + node.memory_usage_percent, 0) / totalNodes
  const avgDiskUsage = data.reduce((sum, node) => sum + node.disk_usage_percent, 0) / totalNodes
  const avgCpuLoad = data.reduce((sum, node) => sum + node.cpu_usage, 0) / totalNodes
  const totalMemoryGB = data.reduce((sum, node) => sum + node.memory_total, 0) / (1024 * 1024 * 1024)
  const totalDiskTB = data.reduce((sum, node) => sum + node.disk_total, 0) / (1024 * 1024 * 1024 * 1024)
  
  // Health indicators
  const highMemoryNodes = data.filter(node => node.memory_usage_percent >= 80).length
  const highDiskNodes = data.filter(node => node.disk_usage_percent >= 80).length
  const highCpuNodes = data.filter(node => node.cpu_usage >= 2).length
  
  const getClusterHealthStatus = () => {
    if (errorNodes > 0) return { icon: AlertTriangle, color: 'text-red-600', status: 'Critical' }
    if (highMemoryNodes > 0 || highDiskNodes > 0 || highCpuNodes > 0) return { icon: AlertTriangle, color: 'text-yellow-600', status: 'Warning' }
    return { icon: CheckCircle, color: 'text-green-600', status: 'Healthy' }
  }
  
  const healthStatus = getClusterHealthStatus()

  return (
    <Card className={cn('', className)}>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <div className="flex-1">
            <div className="flex items-center gap-2">
              <CardTitle className="text-sm">Cluster Nodes</CardTitle>
              <div className="flex items-center gap-1">
                <healthStatus.icon className={cn("h-4 w-4", healthStatus.color)} />
                <span className={cn("text-xs font-medium", healthStatus.color)}>
                  {healthStatus.status}
                </span>
              </div>
            </div>
            <CardDescription className="text-xs mt-1">
              {totalNodes} nodes • {totalMemoryGB.toFixed(0)}GB RAM • {totalDiskTB.toFixed(1)}TB storage
            </CardDescription>
            {(errorNodes > 0 || highMemoryNodes > 0 || highDiskNodes > 0 || highCpuNodes > 0) && (
              <div className="text-xs text-muted-foreground mt-1 space-y-0.5">
                {errorNodes > 0 && (
                  <div className="text-red-600">⚠ {errorNodes} nodes with errors</div>
                )}
                {highMemoryNodes > 0 && (
                  <div className="text-yellow-600">⚠ {highMemoryNodes} nodes high memory (≥80%)</div>
                )}
                {highDiskNodes > 0 && (
                  <div className="text-yellow-600">⚠ {highDiskNodes} nodes high disk (≥80%)</div>
                )}
                {highCpuNodes > 0 && (
                  <div className="text-yellow-600">⚠ {highCpuNodes} nodes high CPU (≥2.0)</div>
                )}
              </div>
            )}
          </div>
          <DialogSQL
            sql={query}
            button={
              <Button
                variant="ghost"
                size="sm"
                className="h-8 w-8 p-0"
                aria-label="Show SQL"
                title="SQL of this"
              >
                <CodeIcon className="size-4" />
              </Button>
            }
          />
        </div>
      </CardHeader>
      <CardContent className="pt-0">
        {/* Cluster Summary KPIs */}
        <div className="grid grid-cols-3 gap-4 mb-4 p-3 bg-muted/30 rounded-lg">
          <div className="text-center">
            <div className="flex items-center justify-center gap-1">
              <span className={cn(
                "text-lg font-semibold",
                avgMemoryUsage >= 90 ? "text-red-600" : 
                avgMemoryUsage >= 80 ? "text-yellow-600" : 
                "text-green-600"
              )}>
                {avgMemoryUsage.toFixed(1)}%
              </span>
              {highMemoryNodes > 0 && <TrendingUp className="h-3 w-3 text-yellow-600" />}
            </div>
            <div className="text-xs text-muted-foreground">Avg Memory</div>
            {highMemoryNodes > 0 && (
              <div className="text-[10px] text-yellow-600">{highMemoryNodes} high</div>
            )}
          </div>
          <div className="text-center">
            <div className="flex items-center justify-center gap-1">
              <span className={cn(
                "text-lg font-semibold",
                avgDiskUsage >= 90 ? "text-red-600" : 
                avgDiskUsage >= 80 ? "text-yellow-600" : 
                "text-green-600"
              )}>
                {avgDiskUsage.toFixed(1)}%
              </span>
              {highDiskNodes > 0 && <TrendingUp className="h-3 w-3 text-yellow-600" />}
            </div>
            <div className="text-xs text-muted-foreground">Avg Disk</div>
            {highDiskNodes > 0 && (
              <div className="text-[10px] text-yellow-600">{highDiskNodes} high</div>
            )}
          </div>
          <div className="text-center">
            <div className="flex items-center justify-center gap-1">
              <span className={cn(
                "text-lg font-semibold",
                avgCpuLoad >= 4 ? "text-red-600" : 
                avgCpuLoad >= 2 ? "text-yellow-600" : 
                "text-green-600"
              )}>
                {avgCpuLoad.toFixed(2)}
              </span>
              {highCpuNodes > 0 && <TrendingUp className="h-3 w-3 text-yellow-600" />}
            </div>
            <div className="text-xs text-muted-foreground">Avg Load</div>
            {highCpuNodes > 0 && (
              <div className="text-[10px] text-yellow-600">{highCpuNodes} high</div>
            )}
          </div>
        </div>

        <div className="space-y-2">
          {data.map((node, index) => (
            <NodeStatusItem key={`${node.host_name}-${index}`} node={node} />
          ))}
          <div className="flex items-center justify-between pt-3 border-t">
            <div className="text-xs text-muted-foreground">
              {data.length} nodes displayed
            </div>
            <Link
              className="text-muted-foreground hover:text-foreground text-sm flex items-center gap-1"
              href={await getScopedLink('/cluster-nodes-status')}
            >
              View detailed table →
            </Link>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

function NodeStatusItem({ node }: { node: NodeStatusData }) {
  const isLocal = node.is_local === 1
  const hasErrors = node.errors_count > 0
  const displayName = isLocal
    ? node.fqdn || node.host_address || node.host_name
    : node.host_name === 'localhost' || node.host_name === '127.0.0.1'
      ? node.host_address
      : node.host_name

  // Determine node health status
  const getNodeHealthColor = () => {
    if (hasErrors) return "border-red-200 bg-red-50/50"
    if (node.memory_usage_percent >= 80 || node.disk_usage_percent >= 80 || node.cpu_usage >= 2) {
      return "border-yellow-200 bg-yellow-50/50"
    }
    return "border-green-200 bg-green-50/50"
  }

  return (
    <div className={cn("p-3 rounded-lg border", getNodeHealthColor())}>
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <ServerIcon className={cn(
            "size-4",
            hasErrors ? "text-red-600" : 
            isLocal ? "text-green-600" : 
            "text-blue-600"
          )} />
          <span className="text-sm font-medium truncate" title={displayName}>
            {displayName}
          </span>
          <span className="text-xs px-2 py-0.5 rounded bg-muted text-muted-foreground">
            S{node.shard_num}R{node.replica_num}
          </span>
          {isLocal && (
            <span className="text-xs px-2 py-0.5 rounded bg-green-100 text-green-700">
              Local
            </span>
          )}
        </div>
        {hasErrors && (
          <span className="text-xs text-red-600 bg-red-100 px-2 py-1 rounded">
            {node.errors_count} errors
          </span>
        )}
      </div>
      
      <div className="grid grid-cols-3 gap-3 text-xs">
        <div className="space-y-1">
          <div className="flex justify-between items-center">
            <span className="text-muted-foreground">Memory</span>
            <span className={cn(
              "font-medium",
              node.memory_usage_percent >= 90 ? "text-red-600" : 
              node.memory_usage_percent >= 80 ? "text-yellow-600" : 
              "text-green-600"
            )}>
              {node.memory_usage_percent}%
            </span>
          </div>
          <Progress 
            value={node.memory_usage_percent} 
            className={cn(
              "h-2",
              node.memory_usage_percent >= 90 ? "bg-red-100 [&>div]:bg-red-500" : 
              node.memory_usage_percent >= 80 ? "bg-yellow-100 [&>div]:bg-yellow-500" : 
              "bg-green-100 [&>div]:bg-green-500"
            )} 
          />
          <div className="text-[10px] text-muted-foreground">
            {node.readable_memory_used} / {node.readable_memory_total}
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex justify-between items-center">
            <span className="text-muted-foreground">Disk</span>
            <span className={cn(
              "font-medium",
              node.disk_usage_percent >= 90 ? "text-red-600" : 
              node.disk_usage_percent >= 80 ? "text-yellow-600" : 
              "text-green-600"
            )}>
              {node.disk_usage_percent}%
            </span>
          </div>
          <Progress 
            value={node.disk_usage_percent} 
            className={cn(
              "h-2",
              node.disk_usage_percent >= 90 ? "bg-red-100 [&>div]:bg-red-500" : 
              node.disk_usage_percent >= 80 ? "bg-yellow-100 [&>div]:bg-yellow-500" : 
              "bg-green-100 [&>div]:bg-green-500"
            )} 
          />
          <div className="text-[10px] text-muted-foreground">
            {node.readable_disk_used} / {node.readable_disk_total}
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex justify-between items-center">
            <span className="text-muted-foreground">Load 1m</span>
            <span className={cn(
              "font-medium",
              node.cpu_usage >= 4 ? "text-red-600" : 
              node.cpu_usage >= 2 ? "text-yellow-600" : 
              "text-green-600"
            )}>
              {node.cpu_usage.toFixed(2)}
            </span>
          </div>
          <Progress 
            value={Math.min(node.cpu_usage * 20, 100)} 
            className={cn(
              "h-2",
              node.cpu_usage >= 4 ? "bg-red-100 [&>div]:bg-red-500" : 
              node.cpu_usage >= 2 ? "bg-yellow-100 [&>div]:bg-yellow-500" : 
              "bg-green-100 [&>div]:bg-green-500"
            )} 
          />
          <div className="text-[10px] text-muted-foreground">
            CPU Load Average
          </div>
        </div>
      </div>
    </div>
  )
}
