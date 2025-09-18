import { ClusterNodesStatus } from './cluster-nodes-status'

describe('ClusterNodesStatus', () => {
  it('renders cluster nodes status component', () => {
    cy.mount(<ClusterNodesStatus />)
    cy.contains('Cluster Nodes')
  })

  it('shows no cluster message when no data', () => {
    // Mock empty data response
    cy.intercept('POST', '**/api/**', {
      statusCode: 200,
      body: { data: [] },
    })
    
    cy.mount(<ClusterNodesStatus />)
    cy.contains('No cluster found')
  })
})
