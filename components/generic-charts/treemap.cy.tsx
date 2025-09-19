import { Treemap, type TreemapData } from './treemap'

const mockData: TreemapData[] = [
  {
    name: 'Server',
    size: 1000000000,
    readable_size: '1.0 GB',
    children: [
      {
        name: 'Database A',
        size: 600000000,
        readable_size: '600 MB',
        children: [
          {
            name: 'Table 1',
            size: 400000000,
            readable_size: '400 MB',
          },
          {
            name: 'Table 2',
            size: 200000000,
            readable_size: '200 MB',
          },
        ],
      },
      {
        name: 'Database B',
        size: 400000000,
        readable_size: '400 MB',
        children: [
          {
            name: 'Table 3',
            size: 300000000,
            readable_size: '300 MB',
          },
          {
            name: 'Table 4',
            size: 100000000,
            readable_size: '100 MB',
          },
        ],
      },
    ],
  },
]

describe('Treemap Component', () => {
  it('renders treemap with data', () => {
    cy.mount(
      <div className="h-96 w-full">
        <Treemap data={mockData} />
      </div>
    )

    // Should render the treemap container
    cy.get('[data-testid="chart-container"]').should('exist')
    
    // Should display the server level
    cy.contains('Server').should('be.visible')
  })

  it('shows tooltip on hover', () => {
    cy.mount(
      <div className="h-96 w-full">
        <Treemap data={mockData} showTooltip={true} />
      </div>
    )

    // Hover over a treemap cell to show tooltip
    cy.get('rect').first().trigger('mouseover')
    
    // Should show tooltip with readable size
    cy.contains('1.0 GB').should('be.visible')
  })

  it('handles empty data gracefully', () => {
    cy.mount(
      <div className="h-96 w-full">
        <Treemap data={[]} />
      </div>
    )

    // Should still render container without errors
    cy.get('[data-testid="chart-container"]').should('exist')
  })

  it('applies custom colors', () => {
    const customColors = ['#ff0000', '#00ff00', '#0000ff']
    
    cy.mount(
      <div className="h-96 w-full">
        <Treemap data={mockData} colors={customColors} />
      </div>
    )

    // Should render without errors with custom colors
    cy.get('[data-testid="chart-container"]').should('exist')
  })
})
