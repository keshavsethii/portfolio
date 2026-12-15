## Who can update a shipment?

Customers need to see a product’s history. A distributor needs to record a handoff, while an inspector may need to recall the product before it reaches a retailer.

## Roles and product history

The RoleManager contract assigns permissions. The SupplyChain contract tracks the product from creation through shipping, receipt and sale. An inspector can recall it at any stage. The web app reads the history through an Express API and uses MetaMask for wallet interactions.

## What a public record can prove

The contract can check whether a wallet has permission to report a delivery. It cannot see a package arrive. The physical handoff still depends on the people recording it.
