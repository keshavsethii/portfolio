## From browsing to ordering

A shopper might save a product to a cart, ask a question or place an order. Each action needs a different response from the store.

## Organizing the API

The Express application separates products, carts, orders and inquiries into route groups. It uses Mongoose to work with MongoDB and runs an image deletion worker alongside the API.

## Background work

Moving image cleanup to a worker keeps that task out of the main request flow. The operational cost is an extra queue to monitor. A successful product update alone cannot confirm that cleanup has finished.
