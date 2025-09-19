'use client'

import {
  Cell,
  Treemap as RechartsTreemap,
  type TreemapProps as RechartsTreemapProps,
} from 'recharts'

import {
  ChartConfig,
  ChartContainer,
  ChartTooltip,
} from '@/components/ui/chart'
import { formatReadableSize } from '@/lib/format-readable'
import { binding, cn } from '@/lib/utils'
import { useState } from 'react'

export interface TreemapData {
  name: string
  size: number
  readable_size?: string
  children?: TreemapData[]
  fill?: string
  level?: number
  parent?: string
  path?: string
  database?: string
  table?: string
}

export interface TreemapProps extends Omit<RechartsTreemapProps, 'data'> {
  data: TreemapData[]
  className?: string
  colors?: string[]
  showTooltip?: boolean
  onClickHref?: string
}

const DEFAULT_COLORS = [
  'var(--chart-1)',
  'var(--chart-2)', 
  'var(--chart-3)',
  'var(--chart-4)',
  'var(--chart-5)',
]

export function Treemap({
  data,
  className,
  colors = DEFAULT_COLORS,
  showTooltip = true,
  onClickHref,
  ...props
}: TreemapProps) {
  // Simple color assignment for flat data
  const processedData = data.map((item, index) => ({
    ...item,
    fill: item.fill || colors[index % colors.length],
  }))

  const chartConfig: ChartConfig = processedData.reduce((acc, item, index) => {
    acc[item.name] = {
      label: item.name,
      color: item.fill || colors[index % colors.length],
    }
    return acc
  }, {} as ChartConfig)

  const CustomTooltip = ({ active, payload }: any) => {
    if (!active || !payload || !payload.length || !payload[0]?.payload) return null

    const data = payload[0].payload
    
    return (
      <div className="rounded-lg border bg-background p-2 shadow-md">
        <div className="grid gap-2">
          <div className="flex flex-col">
            <span className="text-sm font-medium">{data.name}</span>
            {data.parent && (
              <span className="text-xs text-muted-foreground">
                {data.parent}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <div
              className="h-3 w-3 rounded"
              style={{ backgroundColor: data.fill }}
            />
            <span className="text-sm font-mono">
              {data.readable_size || formatReadableSize(data.size)}
            </span>
          </div>
          {data.path && (
            <div className="text-xs text-muted-foreground">
              {data.path}
            </div>
          )}
        </div>
      </div>
    )
  }

  const renderCustomizedContent = ({
    depth,
    x,
    y,
    width,
    height,
    index,
    payload,
    name,
  }: any) => {
    // Always render something, even if small
    if (width < 5 || height < 5) {
      return (
        <rect
          x={x}
          y={y}
          width={width}
          height={height}
          fill={colors[index % colors.length]}
          stroke="#fff"
          strokeWidth={1}
        />
      )
    }

    const fontSize = Math.max(Math.min(width / 10, height / 10, 14), 22)
    const textColor = '#fff'
    const fillColor = payload?.fill || colors[index % colors.length] || colors[0]
    const displayName = name || payload?.name || 'Unknown'
    const readableSize = payload?.readable_size
    
    return (
      <g>
        <rect
          x={x}
          y={y}
          width={width}
          height={height}
          fill={fillColor}
          stroke="#fff"
          strokeWidth={2}
          className="transition-opacity hover:opacity-80 cursor-pointer"
        />
        {width > 50 && height > 30 && (
          <text
            x={x + width / 2}
            y={y + height / 2}
            textAnchor="middle"
            fill={textColor}
            fontSize={fontSize}
            fontWeight="bold"
            dominantBaseline="middle"
          >
            <tspan x={x + width / 2} dy={readableSize && height > 60 ? -fontSize/2 : 0}>
              {displayName}
            </tspan>
            {readableSize && height > 60 && (
              <tspan x={x + width / 2} dy={fontSize + 2} fontSize={fontSize * 0.8}>
                {readableSize}
              </tspan>
            )}
          </text>
        )}
      </g>
    )
  }

  return (
    <ChartContainer
      config={chartConfig}
      className={cn('min-h-[400px] w-full', className)}
      data-testid="chart-container"
    >
      <RechartsTreemap
        data={processedData}
        dataKey="size"
        stroke="#fff"
        content={renderCustomizedContent as any}
        {...props}
      >
        {showTooltip && <ChartTooltip content={<CustomTooltip />} />}
      </RechartsTreemap>
    </ChartContainer>
  )
}
