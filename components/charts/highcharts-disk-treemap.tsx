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
  total_free_space?: number | string
  readable_free_space?: string
}

interface TreemapDataPoint {
  id?: string
  name: string
  parent?: string
  value?: number
  readable_size?: string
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
            console.log('All row keys:', Object.keys(data[0]))
            
            // Validate data structure
            const invalidRows = data.filter(row => !row.database || !row.table)
            if (invalidRows.length > 0) {
              console.warn('Found rows with missing database/table:', invalidRows)
            }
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
      // Handle both 'database' and 't.database' column names
      const database = row.database || (row as any)['t.database']
      if (!database) {
        console.warn('Row missing database property:', row)
        return
      }
      
      if (!databaseMap.has(database)) {
        const rank = typeof row.database_rank === 'string' ? parseInt(row.database_rank, 10) : row.database_rank
        const color = getDatabaseColor(database, rank - 1)
        console.log(`Database: ${database}, rank: ${rank}, color: ${color}`)
        
        const databaseNode: TreemapDataPoint = {
          id: database,
          name: database.toUpperCase(), // Make database names uppercase like Norwegian example
          color: color,
          // No value here - parent nodes get their size from children
        }
        databaseMap.set(database, databaseNode)
        treemapData.push(databaseNode)
      }
    })
    
    // Second pass: Create table child nodes (with values, like counties)
    data.forEach(row => {
      // Handle both 'database' and 't.database' column names
      const database = row.database || (row as any)['t.database']
      const table = row.table
      
      if (!database || !table) {
        console.warn('Row missing database or table property:', row)
        return
      }
      
      const tableSize = typeof row.table_size === 'string' ? parseInt(row.table_size, 10) : row.table_size
      
      const tableNode: TreemapDataPoint = {
        id: `${database}-${table}`,
        name: table,
        parent: database,
        value: tableSize,
        readable_size: row.readable_table_size,
        database: database,
        table: table,
      }
      treemapData.push(tableNode)
    })
    
    console.log('Hierarchical treemap data with colors:', treemapData)
    console.log('Database nodes:', treemapData.filter(d => !d.parent))
    console.log('Table nodes:', treemapData.filter(d => d.parent))
    return treemapData
  }

  const getDatabaseColor = (database: string, index: number): string => {
    // Special color for freespace - light gray
    if (database === 'freespace') {
      return '#94a3b8' // Light gray for freespace
    }
    
    // Darker, more saturated colors for better contrast with white text
    const colors = [
      '#2563eb', // Blue
      '#dc2626', // Red  
      '#16a34a', // Green
      '#ea580c', // Orange
      '#9333ea', // Purple
      '#0891b2', // Cyan
      '#ca8a04', // Yellow
      '#be123c', // Rose
      '#059669', // Emerald
      '#7c3aed'  // Violet
    ]
    return colors[index % colors.length]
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
  console.log('Final treemap data being passed to chart:', treemapData)

  const chartOptions: Highcharts.Options = {
    chart: {
      type: 'treemap',
      height: chartClassName === 'h-64' ? 256 : 700,
      backgroundColor: 'transparent',
      margin: [30, 20, 20, 20],
      animation: true,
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
      animation: true,
      colorByPoint: true,
      dataLabels: {
        format: '{point.name}',
        style: {
          textOutline: 'none'
        }
      },
      levels: [{
        level: 1, // Database level
        layoutAlgorithm: 'sliceAndDice',
        dataLabels: {
          headers: true,
          enabled: true,
          style: {
            fontSize: '18px',
            fontWeight: 'bold',
            textTransform: 'uppercase',
            color: 'white',
            textOutline: '2px rgba(0,0,0,0.8)'
          },
          padding: 8,
          verticalAlign: 'top',
          y: 10
        },
        borderColor: '#333',
        borderWidth: 2,
        levelSize: {
          unit: 'percentage',
          value: 25
        }
      }, {
        level: 2, // Table level
        dataLabels: {
          enabled: true,
          borderWidth: 1,
          inside: true,
          style: {
            fontSize: '12px',
            fontWeight: '500',
            color: 'rgba(255,255,255,0.9)',
            textOutline: '1px rgba(0,0,0,0.7)'
          }
        },
        colorVariation: {
          key: 'brightness',
          to: 0.3
        }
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
      <div className={chartClassName} style={{ minHeight: '740px' }}>
        <HighchartsReact
          highcharts={Highcharts}
          options={chartOptions}
        />
      </div>
    </ChartCard>
  )
}

export default HighchartsDiskTreemap
