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
        -- CPU usage (approximate from recent metrics)
        COALESCE(
          (SELECT value FROM system.asynchronous_metrics WHERE metric = 'LoadAverage1'),
          0
        ) as cpu_usage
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
      CASE WHEN cn.is_local = 1 THEN nm.cpu_usage ELSE 0 END as cpu_usage
    FROM cluster_nodes cn
    CROSS JOIN node_metrics nm
    ORDER BY cn.shard_num, cn.replica_num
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

  return (
    <Card className={cn('', className)}>
      <CardHeader className="pb-0">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-sm">Cluster Nodes</CardTitle>
            <CardDescription className="text-xs">
              {totalNodes} nodes ({localNodes} local)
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
        <div className="space-y-3">
          {data.slice(0, 3).map((node, index) => (
            <NodeStatusItem key={`${node.host_name}-${index}`} node={node} />
          ))}
          {data.length > 3 && (
            <div className="flex items-center justify-between pt-2 border-t">
              <span className="text-xs text-muted-foreground">
                +{data.length - 3} more nodes
              </span>
              <Link
                className="text-muted-foreground hover:text-foreground text-sm"
                href={await getScopedLink('/clusters')}
              >
                View all →
              </Link>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  )
}

function NodeStatusItem({ node }: { node: NodeStatusData }) {
  const isLocal = node.is_local === 1
  const hasErrors = node.errors_count > 0
  const displayName =
    node.host_name === 'localhost' || node.host_name === '127.0.0.1'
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
      
      {isLocal ? (
        <div className="grid grid-cols-3 gap-2 text-xs">
          <div className="space-y-1">
            <div className="flex justify-between">
              <span className="text-muted-foreground">RAM</span>
              <span>{node.memory_usage_percent}%</span>
            </div>
            <Progress value={node.memory_usage_percent} className="h-1" />
            <div className="text-xs text-muted-foreground">
              {node.readable_memory_used} / {node.readable_memory_total}
            </div>
          </div>
          
          <div className="space-y-1">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Disk</span>
              <span>{node.disk_usage_percent}%</span>
            </div>
            <Progress value={node.disk_usage_percent} className="h-1" />
            <div className="text-xs text-muted-foreground">
              {node.readable_disk_used} / {node.readable_disk_total}
            </div>
          </div>
          
          <div className="space-y-1">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Load</span>
              <span>{node.cpu_usage.toFixed(2)}</span>
            </div>
            <Progress value={Math.min(node.cpu_usage * 25, 100)} className="h-1" />
            <div className="text-xs text-muted-foreground">
              Load Average
            </div>
          </div>
        </div>
      ) : (
        <div className="text-xs text-muted-foreground">
          Remote node - metrics not available
        </div>
      )}
    </div>
  )
}
