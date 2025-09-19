import { Suspense } from 'react'

import HighchartsDiskTreemap from '@/components/charts/highcharts-disk-treemap'
import { ChartSkeleton } from '@/components/skeleton'

export const dynamic = 'force-dynamic'
export const revalidate = 300

export default function DiskTreemapPage() {
  return (
    <div className="container mx-auto p-6">
      <div className="mb-6">
        <h1 className="text-3xl font-bold">Disk Space Treemap</h1>
        <p className="text-muted-foreground mt-2">
          Interactive visualization of disk space usage across databases and tables. 
          Click on databases to drill down into their tables.
        </p>
      </div>

      <Suspense fallback={<ChartSkeleton />}>
        <HighchartsDiskTreemap 
          className="w-full"
          chartClassName="h-[600px]"
        />
      </Suspense>
    </div>
  )
}
