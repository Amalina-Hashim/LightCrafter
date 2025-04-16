import type { Express } from "express";
import { createServer, type Server } from "http";

export async function registerRoutes(app: Express): Promise<Server> {
  // Since this app doesn't need any backend functionality,
  // we're just creating the HTTP server with no additional routes
  
  const httpServer = createServer(app);
  return httpServer;
}
