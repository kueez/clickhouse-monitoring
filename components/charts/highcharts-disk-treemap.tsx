'use client'

import { useParams } from 'next/navigation'
import { useEffect, useState } from 'react'
import Highcharts from 'highcharts'
import HighchartsReact from 'highcharts-react-official'

import { type ChartProps } from '@/components/charts/chart-props'
import { ChartCard } from '@/components/generic-charts/chart-card'
import { ChartSkeleton } from '@/components/skeleton'

interface DiskSpaceRow {
  database: string
  table: string
  table_size: number | string
  readable_table_size: string
  database_size: number | string
  readable_database_size: string
  database_rank: number
  table_rank: number
}

interface TreemapDataPoint {
  id: string
  name: string
  parent?: string
  value: number
  readable_size: string
  database?: string
  table?: string
  color?: string
}

export function HighchartsDiskTreemap({
  title = 'Database Disk Usage - Interactive Treemap',
  className,
  chartClassName,
  ...props
}: ChartProps) {
  const [rawData, setRawData] = useState<DiskSpaceRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [treemapLoaded, setTreemapLoaded] = useState(false)

  // Load treemap modules
  useEffect(() => {
    const loadModules = async () => {
      try {
        console.log('Loading Highcharts modules...')
        console.log('Highcharts object keys:', Object.keys(Highcharts))
        
        // Import modules dynamically
        const [treemapModule, heatmapModule] = await Promise.all([
          import('highcharts/modules/treemap'),
          import('highcharts/modules/heatmap')
        ])
        
        console.log('Modules imported successfully')
        console.log('Treemap module:', treemapModule)
        console.log('Heatmap module:', heatmapModule)
        
        // Initialize modules - try different approaches
        try {
          if (typeof treemapModule.default === 'function') {
            // @ts-ignore - TypeScript doesn't understand dynamic module loading
            treemapModule.default(Highcharts)
            console.log('Treemap module initialized with .default')
          } else if (typeof treemapModule === 'function') {
            // @ts-ignore - TypeScript doesn't understand dynamic module loading
            treemapModule(Highcharts)
            console.log('Treemap module initialized directly')
          } else {
            console.log('Treemap module structure:', treemapModule)
          }
        } catch (err) {
          console.log('Treemap initialization error:', err)
        }
        
        try {
          if (typeof heatmapModule.default === 'function') {
            // @ts-ignore - TypeScript doesn't understand dynamic module loading
            heatmapModule.default(Highcharts)
            console.log('Heatmap module initialized with .default')
          } else if (typeof heatmapModule === 'function') {
            // @ts-ignore - TypeScript doesn't understand dynamic module loading
            heatmapModule(Highcharts)
            console.log('Heatmap module initialized directly')
          } else {
            console.log('Heatmap module structure:', heatmapModule)
          }
        } catch (err) {
          console.log('Heatmap initialization error:', err)
        }
        
        console.log('Highcharts object keys after init:', Object.keys(Highcharts))
        console.log('Checking for treemap series type...')
        
        setTreemapLoaded(true)
      } catch (err) {
        console.error('Failed to load Highcharts modules:', err)
        setError('Failed to load chart modules')
      }
    }
    
    loadModules()
  }, [])

  useEffect(() => {
    if (!treemapLoaded) return
    
    const fetchChartData = async () => {
      try {
        setLoading(true)
        
        console.log('Fetching real ClickHouse data via API...')
        const response = await fetch(`/api/disk-usage?hostId=0`)
        
        if (!response.ok) {
          const errorData = await response.json()
          throw new Error(errorData.error || `HTTP ${response.status}`)
        }
        
        const result = await response.json()
        const data = result.data as DiskSpaceRow[]
        
        console.log('Real ClickHouse data received:', data)
        console.log('Number of rows:', data?.length || 0)
        if (data && data.length > 0) {
          console.log('Sample row:', data[0])
        }
        setRawData(data || [])
        setError(null)
      } catch (err) {
        console.error('ClickHouse data fetch failed:', err)
        setError(err instanceof Error ? err.message : 'Failed to fetch data from ClickHouse')
        setRawData([])
      } finally {
        setLoading(false)
      }
    }

    fetchChartData()
  }, [treemapLoaded]) // Refetch when modules load

  // Transform data into hierarchical treemap format (like the Norwegian example)
  const transformData = (data: DiskSpaceRow[]): TreemapDataPoint[] => {
    console.log('Transforming data for hierarchical treemap:', data)
    
    const treemapData: TreemapDataPoint[] = []
    const databaseMap = new Map<string, TreemapDataPoint>()
    
    // First pass: Create database parent nodes (without values, like regions)
    data.forEach(row => {
      if (!databaseMap.has(row.database)) {
        const databaseNode: TreemapDataPoint = {
          id: row.database,
          name: row.database,
          color: getDatabaseColor(row.database_rank - 1),
          // No value here - parent nodes get their size from children
        }
        databaseMap.set(row.database, databaseNode)
        treemapData.push(databaseNode)
      }
    })
    
    // Second pass: Create table child nodes (with values, like counties)
    data.forEach(row => {
      const tableSize = typeof row.table_size === 'string' ? parseInt(row.table_size, 10) : row.table_size
      
      const tableNode: TreemapDataPoint = {
        name: row.table,
        parent: row.database,
        value: tableSize,
        readable_size: row.readable_table_size,
        database: row.database,
        table: row.table,
      }
      treemapData.push(tableNode)
    })
    
    console.log('Hierarchical treemap data:', treemapData)
    return treemapData
  }

  const getDatabaseColor = (index: number): string => {
    const colors = ['#7cb5ec', '#434348', '#90ed7d', '#f7a35c', '#8085e9', '#f15c80', '#e4d354', '#2b908f', '#f45b5b', '#91e8e1']
    return colors[index % colors.length]
  }

  const getTableColor = (dbIndex: number, tableIndex: number): string => {
    const baseColor = getDatabaseColor(dbIndex)
    // Create variations of the database color for tables
    const variations = [
      baseColor,
      adjustColorBrightness(baseColor, 0.3),
      adjustColorBrightness(baseColor, -0.2),
      adjustColorBrightness(baseColor, 0.15),
      adjustColorBrightness(baseColor, -0.1),
    ]
    return variations[tableIndex % variations.length]
  }

  const adjustColorBrightness = (color: string, percent: number): string => {
    // Simple brightness adjustment for hex colors
    const num = parseInt(color.replace("#", ""), 16)
    const amt = Math.round(2.55 * percent * 100)
    const R = (num >> 16) + amt
    const G = (num >> 8 & 0x00FF) + amt
    const B = (num & 0x0000FF) + amt
    return "#" + (0x1000000 + (R < 255 ? R < 1 ? 0 : R : 255) * 0x10000 +
      (G < 255 ? G < 1 ? 0 : G : 255) * 0x100 +
      (B < 255 ? B < 1 ? 0 : B : 255)).toString(16).slice(1)
  }

  const displayTitle = title

  if (loading || !treemapLoaded) {
    return <ChartSkeleton />
  }

  if (error) {
    return (
      <ChartCard title={displayTitle} className={className}>
        <div className="flex items-center justify-center h-64 text-red-500">
          Error loading data: {error}
        </div>
      </ChartCard>
    )
  }

  const treemapData = transformData(rawData)

  const chartOptions: Highcharts.Options = {
    chart: {
      type: 'treemap',
      height: chartClassName === 'h-64' ? 256 : 500,
      backgroundColor: 'transparent',
      margin: [10, 10, 10, 10],
      animation: false,
    },
    title: {
      text: '',
    },
    credits: {
      enabled: false,
    },
    series: [{
      type: 'treemap',
      name: 'Disk Usage',
      allowTraversingTree: true,
      alternateStartingDirection: true,
      animation: false,
      dataLabels: {
        format: '{point.name}',
        style: {
          textOutline: 'none',
          color: 'white',
          fontWeight: 'bold',
        }
      },
      borderColor: '#ffffff',
      borderRadius: 3,
      levels: [{
        level: 1, // Database level
        layoutAlgorithm: 'sliceAndDice',
        groupPadding: 4,
        dataLabels: {
          enabled: true,
          style: {
            fontSize: '14px',
            fontWeight: 'bold',
            textTransform: 'uppercase',
            color: 'white',
            textOutline: '1px black',
          },
          formatter: function() {
            const point = (this as any).point
            return `${point.name}<br/>${point.readable_size || ''}`
          },
        },
        borderColor: '#333',
        borderRadius: 3,
        borderWidth: 2,
        colorByPoint: true,
      }, {
        level: 2, // Table level
        layoutAlgorithm: 'squarified',
        dataLabels: {
          enabled: true,
          style: {
            fontSize: '12px',
            fontWeight: 'normal',
            color: 'white',
            textOutline: '1px black',
          },
          formatter: function() {
            const point = (this as any).point
            return `${point.name}<br/>${point.readable_size || ''}`
          },
        },
        borderColor: '#ffffff',
        borderWidth: 1,
      }],
      data: treemapData,
    }],
    tooltip: {
      useHTML: true,
      formatter: function() {
        const point = (this as any).point
        return `
          <div style="padding: 8px;">
            <b>${point.name}</b><br/>
            <span style="color: #666;">Size: ${point.readable_size}</span><br/>
            ${point.database ? `<span style="color: #666;">Database: ${point.database}</span><br/>` : ''}
            ${point.table ? `<span style="color: #666;">Table: ${point.table}</span>` : ''}
          </div>
        `
      },
    }
  }

  return (
    <ChartCard
      title={displayTitle}
      className={`${className} mb-6`}
      data={rawData}
    >
      <div className={chartClassName} style={{ minHeight: '520px' }}>
        <HighchartsReact
          highcharts={Highcharts}
          options={chartOptions}
        />
      </div>
    </ChartCard>
  )
}

export default HighchartsDiskTreemap
