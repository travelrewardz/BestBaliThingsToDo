import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

/**
 * Each serverless instance creates its own Prisma client, and Prisma's default
 * pool (2 × CPUs + 1 connections) per warm instance quickly exhausts the
 * database role's connection allowance. When that happens the database answers
 * "FATAL: too many connections for role ..." and every page renders a 500.
 *
 * Cap the pool per instance so queries queue instead of failing; a
 * DATABASE_URL that already sets connection_limit (e.g. a pooled URL) wins.
 */
function datasourceUrl(): string | undefined {
  const url = process.env.DATABASE_URL;
  if (!url) return undefined;
  try {
    const parsed = new URL(url);
    if (!parsed.searchParams.has("connection_limit")) {
      parsed.searchParams.set("connection_limit", "1");
    }
    if (!parsed.searchParams.has("pool_timeout")) {
      parsed.searchParams.set("pool_timeout", "20");
    }
    return parsed.toString();
  } catch {
    return url;
  }
}

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    datasourceUrl: datasourceUrl(),
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
