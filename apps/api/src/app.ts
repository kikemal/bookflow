import { APP_NAME } from "@bookflow/shared";
import cors from "cors";
import express from "express";
import {
  createSupabaseTokenVerifier,
  type TokenVerifier,
} from "./auth/token-verifier.js";
import type { AuthRepository } from "./db/auth-repository.js";
import type { CatalogRepository } from "./db/catalog-repository.js";
import { PostgresAuthRepository } from "./db/postgres-auth-repository.js";
import { PostgresCatalogRepository } from "./db/postgres-catalog-repository.js";
import { authenticate } from "./middleware/authenticate.js";
import { authorize } from "./middleware/authorize.js";
import { errorHandler } from "./middleware/error-handler.js";
import { requestId } from "./middleware/request-id.js";
import { getMe } from "./modules/auth/auth-controller.js";
import { createOwnerBusinessController } from "./modules/businesses/owner-business-controller.js";
import { createPublicBusinessController } from "./modules/businesses/public-business-controller.js";
import { createOwnerCatalogController } from "./modules/services/owner-service-controller.js";
import { asyncHandler } from "./utils/async-handler.js";

export type AppDeps = {
  tokenVerifier?: TokenVerifier;
  authRepository?: AuthRepository;
  catalogRepository?: CatalogRepository;
};

export function createApp(deps: AppDeps = {}) {
  const app = express();
  const corsOrigin = process.env.CORS_ORIGIN ?? "http://localhost:3000";
  const tokenVerifier = deps.tokenVerifier ?? createSupabaseTokenVerifier();
  const authRepository = deps.authRepository ?? new PostgresAuthRepository();
  const catalogRepository = deps.catalogRepository ?? new PostgresCatalogRepository();
  const ownerBusiness = createOwnerBusinessController(authRepository);
  const publicBusiness = createPublicBusinessController(catalogRepository);
  const ownerCatalog = createOwnerCatalogController(authRepository, catalogRepository);
  const requireAuth = authenticate(tokenVerifier, authRepository);

  app.disable("x-powered-by");
  app.use(requestId);
  app.use(cors({ origin: corsOrigin }));
  app.use(express.json({ limit: "100kb" }));

  app.get("/health", (_req, res) => {
    res.json({
      status: "ok",
      service: "api",
      name: APP_NAME,
    });
  });

  app.get("/api/v1/businesses", asyncHandler(publicBusiness.list));
  app.get("/api/v1/businesses/:slug", asyncHandler(publicBusiness.getBySlug));
  app.get(
    "/api/v1/businesses/:slug/services",
    asyncHandler(publicBusiness.listServices),
  );

  app.get("/api/v1/me", requireAuth, getMe);
  app.get(
    "/api/v1/owner/business",
    requireAuth,
    authorize("owner"),
    asyncHandler(ownerBusiness.getBusiness),
  );
  app.post(
    "/api/v1/owner/onboarding",
    requireAuth,
    asyncHandler(ownerBusiness.onboard),
  );
  app.patch(
    "/api/v1/owner/business",
    requireAuth,
    authorize("owner"),
    asyncHandler(ownerCatalog.updateBusiness),
  );
  app.get(
    "/api/v1/owner/services",
    requireAuth,
    authorize("owner"),
    asyncHandler(ownerCatalog.listServices),
  );
  app.post(
    "/api/v1/owner/services",
    requireAuth,
    authorize("owner"),
    asyncHandler(ownerCatalog.createService),
  );
  app.patch(
    "/api/v1/owner/services/:serviceId",
    requireAuth,
    authorize("owner"),
    asyncHandler(ownerCatalog.updateService),
  );
  app.post(
    "/api/v1/owner/services/:serviceId/deactivate",
    requireAuth,
    authorize("owner"),
    asyncHandler(ownerCatalog.deactivateService),
  );

  app.use(errorHandler);
  return app;
}
