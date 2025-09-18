import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { fetchData } from '@/lib/clickhouse'
import { AlertTriangle, CheckCircle, Clock } from 'lucide-react'

interface ReplicationQueueData {
  host_name: string
  total_queue: number
  failed_queue: number
  oldest_entry_hours: number
  max_log_delay_hours: number
}

export async function ReplicationQueueStatus() {
  const query = `
    WITH queue_stats AS (
      SELECT
        hostName() AS host_name,
        count() AS total_queue,
        countIf(last_exception != '') AS failed_queue,
        if(count() > 0, round((now() - min(create_time)) / 3600, 1), 0) AS oldest_entry_hours
      FROM clusterAllReplicas('cluster', 'system', 'replication_queue')
      GROUP BY hostName()
    ),
    replica_stats AS (
      SELECT
        hostName() AS host_name,
        maxIf(log_max_index - log_pointer, is_leader = 0) AS max_log_delay
      FROM clusterAllReplicas('cluster', 'system', 'replicas')
      GROUP BY hostName()
    )
    SELECT
      coalesce(q.host_name, r.host_name) AS host_name,
      coalesce(q.total_queue, 0) AS total_queue,
      coalesce(q.failed_queue, 0) AS failed_queue,
      coalesce(q.oldest_entry_hours, 0) AS oldest_entry_hours,
      coalesce(r.max_log_delay / 3600.0, 0) AS max_log_delay_hours
    FROM queue_stats q
    FULL OUTER JOIN replica_stats r USING (host_name)
    ORDER BY host_name
  `

  try {
    const { data } = await fetchData<ReplicationQueueData[]>({ query })

    const totalQueue = (data || []).reduce((sum, node) => sum + node.total_queue, 0)
    const totalFailed = (data || []).reduce((sum, node) => sum + node.failed_queue, 0)
    const maxDelay = Math.max(...(data || []).map(node => node.oldest_entry_hours))

    const getStatusColor = () => {
      if (totalFailed > 0) return 'text-red-600'
      if (totalQueue > 10 || maxDelay > 2) return 'text-yellow-600'
      return 'text-green-600'
    }

    const getStatusIcon = () => {
      if (totalFailed > 0) return <AlertTriangle className="h-4 w-4 text-red-600" />
      if (totalQueue > 10 || maxDelay > 2) return <Clock className="h-4 w-4 text-yellow-600" />
      return <CheckCircle className="h-4 w-4 text-green-600" />
    }

    return (
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Replication Status</CardTitle>
          {getStatusIcon()}
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            <div>
              <div className="flex items-center justify-between text-sm">
                <span className={getStatusColor()}>
                  {totalQueue === 0 ? 'All caught up' : `${totalQueue} queued`}
                </span>
                {totalFailed > 0 && (
                  <span className="text-red-600 text-xs">{totalFailed} failed</span>
                )}
              </div>
              {totalQueue > 0 && (
                <div className="mt-1">
                  <Progress 
                    value={totalFailed > 0 ? 100 : Math.min((totalQueue / 50) * 100, 100)} 
                    className="h-2"
                  />
                </div>
              )}
            </div>

            {maxDelay > 0 && (
              <div className="text-xs text-muted-foreground">
                Oldest: {maxDelay.toFixed(1)}h ago
              </div>
            )}

            {(data || []).length > 0 && (
              <div className="space-y-1">
                {(data || []).map((node) => (
                  <div key={node.host_name} className="flex justify-between text-xs">
                    <span className="text-muted-foreground truncate">
                      {node.host_name.replace('chi-clickhouse-cluster-0-', 'node-').replace('-0', '')}
                    </span>
                    <span className={node.failed_queue > 0 ? 'text-red-600' : node.total_queue > 0 ? 'text-yellow-600' : 'text-green-600'}>
                      {node.total_queue === 0 ? '✓' : node.total_queue}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    )
  } catch (error) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-sm font-medium">Replication Status</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center h-20 text-muted-foreground text-sm">
            Error loading replication data
          </div>
        </CardContent>
      </Card>
    )
  }
}
