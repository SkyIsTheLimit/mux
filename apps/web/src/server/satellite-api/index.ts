import { Hono } from 'hono'
import { pairingRoutes } from './pairing-routes.ts'
import { webSearchRoute } from './web-search-route.ts'
import { runStatusRoutes } from './run-status-routes.ts'

export const satelliteApi = new Hono()
  .route('/', pairingRoutes)
  .route('/', runStatusRoutes)
  .route('/', webSearchRoute)
