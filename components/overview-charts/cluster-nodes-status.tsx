import { CodeIcon, ServerIcon } from 'lucide-react'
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
  
  // Calculate cluster-wide averages
  const avgMemoryUsage = data.reduce((sum, node) => sum + node.memory_usage_percent, 0) / totalNodes
  const avgDiskUsage = data.reduce((sum, node) => sum + node.disk_usage_percent, 0) / totalNodes
  const avgCpuLoad = data.reduce((sum, node) => sum + node.cpu_usage, 0) / totalNodes
  const totalMemoryGB = data.reduce((sum, node) => sum + node.memory_total, 0) / (1024 * 1024 * 1024)
  const totalDiskTB = data.reduce((sum, node) => sum + node.disk_total, 0) / (1024 * 1024 * 1024 * 1024)

  return (
    <Card className={cn('', className)}>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-sm">Cluster Nodes</CardTitle>
            <CardDescription className="text-xs">
              {totalNodes} nodes • {totalMemoryGB.toFixed(0)}GB RAM • {totalDiskTB.toFixed(1)}TB storage
              {errorNodes > 0 && ` • ${errorNodes} with errors`}
            </CardDescription>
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
            <div className="text-lg font-semibold">{avgMemoryUsage.toFixed(1)}%</div>
            <div className="text-xs text-muted-foreground">Avg Memory</div>
          </div>
          <div className="text-center">
            <div className="text-lg font-semibold">{avgDiskUsage.toFixed(1)}%</div>
            <div className="text-xs text-muted-foreground">Avg Disk</div>
          </div>
          <div className="text-center">
            <div className="text-lg font-semibold">{avgCpuLoad.toFixed(2)}</div>
            <div className="text-xs text-muted-foreground">Avg Load</div>
          </div>
        </div>

        <div className="space-y-3">
          {data.map((node, index) => (
            <NodeStatusItem key={`${node.host_name}-${index}`} node={node} />
          ))}
          <div className="flex items-center justify-end pt-2 border-t">
            <Link
              className="text-muted-foreground hover:text-foreground text-sm"
              href={await getScopedLink('/cluster-nodes-status')}
            >
              View all →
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

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ServerIcon className={cn(
            "size-3",
            hasErrors ? "text-destructive" : isLocal ? "text-green-500" : "text-muted-foreground"
          )} />
          <span className="text-sm font-medium truncate" title={displayName}>
            {displayName}
          </span>
          <span className="text-xs text-muted-foreground">
            S{node.shard_num}R{node.replica_num}
          </span>
        </div>
        {hasErrors && (
          <span className="text-xs text-destructive bg-destructive/10 px-2 py-1 rounded">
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
