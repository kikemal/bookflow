import { APP_NAME } from "@bookflow/shared";
import cors from "cors";
import express from "express";
import {
  createSupabaseTokenVerifier,
  type TokenVerifier,
} from "./auth/token-verifier.js";
import { getTrustProxyHops } from "./config.js";
import type { AuthRepository } from "./db/auth-repository.js";
import type { BookingRepository } from "./db/booking-repository.js";
import type { CatalogRepository } from "./db/catalog-repository.js";
import { PostgresAuthRepository } from "./db/postgres-auth-repository.js";
import { PostgresBookingRepository } from "./db/postgres-booking-repository.js";
import { PostgresCatalogRepository } from "./db/postgres-catalog-repository.js";
import { PostgresTeamRepository } from "./db/postgres-team-repository.js";
import type { TeamRepository } from "./db/team-repository.js";
import { authenticate } from "./middleware/authenticate.js";
import { authorize } from "./middleware/authorize.js";
import { errorHandler } from "./middleware/error-handler.js";
import { optionalAuthenticate } from "./middleware/optional-authenticate.js";
import { rateLimit } from "./middleware/rate-limit.js";
import { requestId } from "./middleware/request-id.js";
import { securityHeaders } from "./middleware/security-headers.js";
import { getMe } from "./modules/auth/auth-controller.js";
import { createBookingController } from "./modules/bookings/booking-controller.js";
import { createOwnerBookingController } from "./modules/bookings/owner-booking-controller.js";
import { createOwnerBusinessController } from "./modules/businesses/owner-business-controller.js";
import { createPublicBusinessController } from "./modules/businesses/public-business-controller.js";
import { createCleanerJobRouter } from "./modules/cleaner/job-routes.js";
import { createOwnerCatalogController } from "./modules/services/owner-service-controller.js";
import { createTeamRouter } from "./modules/team/team-routes.js";
import { asyncHandler } from "./utils/async-handler.js";

export type AppDeps = {
  tokenVerifier?: TokenVerifier;
  authRepository?: AuthRepository;
  catalogRepository?: CatalogRepository;
  bookingRepository?: BookingRepository;
  teamRepository?: TeamRepository;
};

export function createApp(deps: AppDeps = {}) {
  const app = express();
  const corsOrigin = process.env.CORS_ORIGIN ?? "http://localhost:3000";
  const tokenVerifier = deps.tokenVerifier ?? createSupabaseTokenVerifier();
  const authRepository = deps.authRepository ?? new PostgresAuthRepository();
  const catalogRepository = deps.catalogRepository ?? new PostgresCatalogRepository();
  const bookingRepository = deps.bookingRepository ?? new PostgresBookingRepository();
  const teamRepository = deps.teamRepository ?? new PostgresTeamRepository();
  const ownerBookings = createOwnerBookingController(bookingRepository);
  const ownerBusiness = createOwnerBusinessController(authRepository);
  const publicBusiness = createPublicBusinessController(catalogRepository);
  const ownerCatalog = createOwnerCatalogController(authRepository, catalogRepository);
  const bookingController = createBookingController(
    catalogRepository,
    bookingRepository,
  );
  const requireAuth = authenticate(tokenVerifier, authRepository);
  const maybeAuth = optionalAuthenticate(tokenVerifier, authRepository);
  const createBookingLimit = rateLimit(20, 15 * 60 * 1000);
  const guestAccessLimit = rateLimit(30, 15 * 60 * 1000);

  app.disable("x-powered-by");
  app.set("trust proxy", getTrustProxyHops());
  app.use(requestId);
  app.use(securityHeaders);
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
  app.post(
    "/api/v1/bookings",
    createBookingLimit,
    maybeAuth,
    asyncHandler(bookingController.create),
  );
  app.post(
    "/api/v1/guest-bookings/access",
    guestAccessLimit,
    asyncHandler(bookingController.accessGuest),
  );
  app.post(
    "/api/v1/guest-bookings/cancel",
    guestAccessLimit,
    asyncHandler(bookingController.cancelGuest),
  );
  app.post(
    "/api/v1/guest-bookings/cancellation-requests",
    guestAccessLimit,
    asyncHandler(bookingController.requestGuestCancellation),
  );
  app.get(
    "/api/v1/customer/bookings",
    requireAuth,
    asyncHandler(bookingController.listMine),
  );
  app.get(
    "/api/v1/customer/bookings/:bookingId",
    requireAuth,
    asyncHandler(bookingController.getMine),
  );
  app.post(
    "/api/v1/customer/bookings/:bookingId/cancel",
    requireAuth,
    asyncHandler(bookingController.cancelMine),
  );
  app.post(
    "/api/v1/customer/bookings/:bookingId/cancellation-requests",
    requireAuth,
    asyncHandler(bookingController.requestMyCancellation),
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

  app.get(
    "/api/v1/owner/bookings",
    requireAuth,
    authorize("owner"),
    asyncHandler(ownerBookings.list),
  );
  app.get(
    "/api/v1/owner/bookings/:bookingId",
    requireAuth,
    authorize("owner"),
    asyncHandler(ownerBookings.get),
  );
  for (const [path, handler] of [
    ["approve", ownerBookings.approve],
    ["reject", ownerBookings.reject],
    ["cancel", ownerBookings.cancel],
    ["cancellation-decision", ownerBookings.decideCancellation],
    ["payment", ownerBookings.payment],
  ] as const) {
    app.post(
      `/api/v1/owner/bookings/:bookingId/${path}`,
      requireAuth,
      authorize("owner"),
      asyncHandler(handler),
    );
  }
  app.get(
    "/api/v1/owner/summary",
    requireAuth,
    authorize("owner"),
    asyncHandler(ownerBookings.summary),
  );
  app.use(
    "/api/v1/cleaner",
    requireAuth,
    authorize("cleaner"),
    createCleanerJobRouter(bookingRepository),
  );
  app.use(
    "/api/v1/owner",
    requireAuth,
    authorize("owner"),
    createTeamRouter(teamRepository),
  );

  app.use(errorHandler);
  return app;
}
