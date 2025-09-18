# Cluster Nodes Status Feature

This document describes the new Cluster Nodes Status feature that displays the current status of cluster nodes including disk space, RAM, and CPU usage.

## Overview

The Cluster Nodes Status feature provides real-time monitoring of ClickHouse cluster nodes, showing:
- Node identification (hostname, shard, replica)
- Memory usage (RAM)
- Disk usage 
- CPU load averages
- Connection counts
- Error status

## Components

### 1. ClusterNodesStatus Component
**Location**: `components/overview-charts/cluster-nodes-status.tsx`

A dashboard card component that displays a summary of cluster nodes with key metrics. Features:
- Shows up to 3 nodes in the overview card
- Progress bars for memory and disk usage
- CPU load average display
- Error indicators for problematic nodes
- Link to detailed view

### 2. Detailed Query Configuration
**Location**: `app/[host]/[query]/cluster/cluster-nodes-status/config.ts`

A comprehensive query configuration for detailed cluster node monitoring that includes:
- Complete resource metrics (memory, disk, CPU)
- Connection statistics
- Uptime information
- Formatted readable values

### 3. Progress Component
**Location**: `components/ui/progress.tsx`

A reusable progress bar component created to display resource usage percentages.

## ClickHouse System Tables Used

The feature leverages several ClickHouse system tables:

- **`system.clusters`**: Provides cluster topology information (nodes, shards, replicas)
- **`system.asynchronous_metrics`**: Contains periodically calculated metrics like:
  - `MemoryResident` / `CGroupMemoryUsed`: Current memory usage
  - `OSMemoryTotal` / `CGroupMemoryLimit`: Total available memory
  - `LoadAverage1/5/15`: CPU load averages
  - `Uptime`: System uptime
- **`system.disks`**: Disk space information for storage devices
- **`system.metrics`**: Real-time metrics including connection counts

## SQL Query Logic

The main query uses a CTE (Common Table Expression) structure:

1. **cluster_nodes**: Extracts unique nodes from `system.clusters`
2. **node_metrics**: Gathers current metrics from various system tables
3. **Main SELECT**: Joins cluster topology with metrics, handling local vs remote nodes

### Key Features:
- **Local vs Remote**: Only shows actual metrics for local nodes (is_local = 1)
- **Fallback Values**: Uses COALESCE for missing metrics
- **Readable Formatting**: Applies ClickHouse formatting functions for human-readable sizes
- **Error Handling**: Tracks node error counts from cluster configuration

## Integration

### Dashboard Integration
The component is integrated into the main dashboard overview:
```typescript
// app/[host]/overview/overview-charts.tsx
<div className="md:col-span-2 lg:col-span-4">
  <ClusterNodesStatus />
</div>
```

### Menu Integration
Added to the navigation menu under "Clusters" section:
```typescript
// menu.ts
{
  title: 'Cluster Nodes Status',
  href: '/cluster-nodes-status',
  description: 'Detailed status of all cluster nodes including CPU, memory, and disk usage',
  icon: ServerIcon,
  countSql: `SELECT COUNT() FROM system.clusters`,
}
```

## Usage

### Dashboard View
1. Navigate to the Overview page (`/[host]/overview`)
2. The Cluster Nodes Status card appears in the top section
3. Shows summary of up to 3 nodes with key metrics
4. Click "View all →" to see detailed information

### Detailed View
1. Navigate to Clusters → Cluster Nodes Status in the menu
2. View comprehensive table with all cluster nodes
3. See detailed metrics including:
   - Memory usage with percentages
   - Disk usage with percentages  
   - CPU load averages (1, 5, 15 minutes)
   - Connection counts (TCP, HTTP, Interserver)
   - System uptime
   - Error status

## Limitations

- **Remote Node Metrics**: Only local nodes show actual metrics; remote nodes display "N/A"
- **Single Cluster**: Designed for standard cluster configurations
- **Disk Metrics**: Uses 'default' disk only
- **Real-time Data**: Metrics are current but not historical

## Future Enhancements

Potential improvements could include:
1. Historical trending charts for resource usage
2. Alert thresholds for high resource usage
3. Remote node metric collection via distributed queries
4. Multiple disk monitoring
5. Network usage metrics
6. Process-level monitoring

## Testing

A Cypress component test is included:
```typescript
// components/overview-charts/cluster-nodes-status.cy.tsx
```

The test covers:
- Component rendering
- Empty state handling
- Basic UI interactions
