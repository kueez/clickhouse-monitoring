import { CodeIcon, HardDrive } from 'lucide-react'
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

interface ClusterDiskData {
  total_used_space: number
  total_space: number
  usage_percent: number
  readable_used_space: string
  readable_total_space: string
  node_count: number
}

export async function ClusterDiskUsage({ className }: { className?: string }) {
  const query = `
    WITH disk_stats AS (
      SELECT
        hostName() AS host_name,
        sum(total_space - free_space) AS used_space,
        sum(total_space) AS total_space_per_host
      FROM clusterAllReplicas('cluster', 'system', 'disks')
      GROUP BY hostName()
    )
    SELECT
      sum(used_space) AS total_used_space,
      sum(total_space_per_host) AS total_space_sum,
      if(sum(total_space_per_host) > 0, round(100.0 * sum(used_space) / sum(total_space_per_host), 1), 0) AS usage_percent,
      formatReadableSize(sum(used_space)) AS readable_used_space,
      formatReadableSize(sum(total_space_per_host)) AS readable_total_space,
      count() AS node_count
    FROM disk_stats
  `
  
  try {
    const { data } = await fetchData<ClusterDiskData[]>({ query })

    if (!data || !data.length) {
      return (
        <Card className={cn('', className)}>
          <CardHeader className="pb-0">
            <CardTitle className="text-sm">Cluster Storage</CardTitle>
            <CardDescription className="text-xs">No data available</CardDescription>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="text-sm text-muted-foreground">
              Unable to fetch disk usage
            </div>
          </CardContent>
        </Card>
      )
    }

    const stats = data[0]
    const getUsageColor = () => {
      if (stats.usage_percent >= 90) return 'text-red-600'
      if (stats.usage_percent >= 80) return 'text-yellow-600'
      return 'text-green-600'
    }

    const getProgressColor = () => {
      if (stats.usage_percent >= 90) return 'bg-red-100 [&>div]:bg-red-500'
      if (stats.usage_percent >= 80) return 'bg-yellow-100 [&>div]:bg-yellow-500'
      return 'bg-green-100 [&>div]:bg-green-500'
    }

    return (
      <Card className={cn('', className)}>
        <CardHeader className="pb-0">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-sm flex items-center gap-2">
                <HardDrive className="h-4 w-4" />
                Cluster Storage
              </CardTitle>
              <CardDescription className="text-xs">
                {stats.readable_total_space} across {stats.node_count} nodes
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
        <CardContent className="pt-2">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-2xl font-bold">
                {stats.readable_used_space}
              </div>
              <div className={cn("text-lg font-semibold", getUsageColor())}>
                {stats.usage_percent}%
              </div>
            </div>
            
            <Progress 
              value={stats.usage_percent} 
              className={cn("h-2", getProgressColor())}
            />
            
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Used of {stats.readable_total_space}</span>
              <Link
                className="hover:text-foreground"
                href={await getScopedLink('/disks')}
              >
                View details →
              </Link>
            </div>
          </div>
        </CardContent>
      </Card>
    )
  } catch (error) {
    return (
      <Card className={cn('', className)}>
        <CardHeader className="pb-0">
          <CardTitle className="text-sm">Cluster Storage</CardTitle>
          <CardDescription className="text-xs">Error loading data</CardDescription>
        </CardHeader>
        <CardContent className="pt-0">
          <div className="text-sm text-muted-foreground">
            {error instanceof Error ? error.message : 'Unknown error'}
          </div>
        </CardContent>
      </Card>
    )
  }
}
