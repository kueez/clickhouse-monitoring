import { ClickHouseInfo } from '@/components/overview-charts/clickhouse-info'
import { ClusterDiskUsage } from '@/components/overview-charts/cluster-disk-usage'
import { ClusterNodesStatus } from '@/components/overview-charts/cluster-nodes-status'
import { DatabaseTableCount } from '@/components/overview-charts/database-table-count'
import { RunningQueries } from '@/components/overview-charts/running-queries'
import { cn } from '@/lib/utils'

export async function OverviewCharts({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'grid grid-cols-1 gap-4',
        'md:grid-cols-2 lg:grid-cols-4',
        className
      )}
    >
      <RunningQueries />
      <DatabaseTableCount />
      <ClickHouseInfo hostName version uptime />
      <ClusterDiskUsage />
      <div className="md:col-span-2 lg:col-span-4">
        <ClusterNodesStatus />
      </div>
    </div>
  )
}
