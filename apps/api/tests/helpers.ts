import type { TokenVerifier } from "../src/auth/token-verifier.js";
import { MemoryStore } from "../src/db/memory-store.js";
import { AppError } from "../src/errors.js";

export function createFakeVerifier(
  tokens: Record<string, { id: string; email?: string; emailVerified?: boolean }>,
): TokenVerifier {
  return {
    async verifyAccessToken(token: string) {
      const user = tokens[token];
      if (!user) {
        throw new AppError(401, "UNAUTHENTICATED", "Sign in to continue.");
      }
      return user;
    },
  };
}

export function createSeededRepository() {
  const repository = new MemoryStore();

  repository.businesses.push(
    {
      id: "11111111-1111-1111-1111-111111111111",
      ownerUserId: "owner-a",
      name: "Sparkle Clean",
      slug: "sparkle-clean",
      description: null,
      phone: "+251911000001",
      email: null,
      address: null,
      timezone: "Africa/Addis_Ababa",
      currency: "ETB",
      isActive: true,
    },
    {
      id: "22222222-2222-2222-2222-222222222222",
      ownerUserId: "owner-b",
      name: "Harbor Clean",
      slug: "harbor-clean",
      description: null,
      phone: "+251911000002",
      email: null,
      address: null,
      timezone: "Africa/Addis_Ababa",
      currency: "ETB",
      isActive: true,
    },
  );

  repository.cleaners.push({
    id: "33333333-3333-3333-3333-333333333333",
    businessId: "11111111-1111-1111-1111-111111111111",
    userId: "cleaner-a",
    fullName: "Cleaner A",
    phone: "+251911000003",
    email: "cleaner-a@example.com",
    isActive: true,
  });

  repository.customers.push({
    id: "44444444-4444-4444-4444-444444444444",
    authUserId: "customer-a",
  });

  repository.services.push(
    {
      id: "55555555-5555-5555-5555-555555555555",
      businessId: "11111111-1111-1111-1111-111111111111",
      name: "Home cleaning",
      description: "Standard home clean",
      priceMinor: 120000,
      currency: "ETB",
      durationMinutes: 120,
      isActive: true,
    },
    {
      id: "66666666-6666-6666-6666-666666666666",
      businessId: "11111111-1111-1111-1111-111111111111",
      name: "Retired deep clean",
      description: null,
      priceMinor: 200000,
      currency: "ETB",
      durationMinutes: 180,
      isActive: false,
    },
    {
      id: "77777777-7777-7777-7777-777777777777",
      businessId: "22222222-2222-2222-2222-222222222222",
      name: "Office cleaning",
      description: null,
      priceMinor: 150000,
      currency: "ETB",
      durationMinutes: 90,
      isActive: true,
    },
  );

  return repository;
}
