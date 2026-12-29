import type { Request, Response } from "express";
import type { AuthRepository } from "../../db/auth-repository.js";
import type { CatalogRepository } from "../../db/catalog-repository.js";
import { AppError } from "../../errors.js";
import {
  createOwnerService,
  deactivateOwnerService,
  listOwnerServices,
  updateOwnerBusiness,
  updateOwnerService,
} from "./service-service.js";

function requireOwnerUserId(req: Request) {
  if (!req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Sign in to continue.");
  }
  return req.auth.user.id;
}

export function createOwnerCatalogController(
  authRepository: AuthRepository,
  catalogRepository: CatalogRepository,
) {
  return {
    async updateBusiness(req: Request, res: Response) {
      const business = await updateOwnerBusiness(
        authRepository,
        catalogRepository,
        requireOwnerUserId(req),
        req.body,
      );
      res.json({ business });
    },

    async listServices(req: Request, res: Response) {
      const services = await listOwnerServices(
        authRepository,
        catalogRepository,
        requireOwnerUserId(req),
      );
      res.json({ services });
    },

    async createService(req: Request, res: Response) {
      const service = await createOwnerService(
        authRepository,
        catalogRepository,
        requireOwnerUserId(req),
        req.body,
      );
      res.status(201).json({ service });
    },

    async updateService(req: Request, res: Response) {
      const service = await updateOwnerService(
        authRepository,
        catalogRepository,
        requireOwnerUserId(req),
        String(req.params.serviceId),
        req.body,
      );
      res.json({ service });
    },

    async deactivateService(req: Request, res: Response) {
      const service = await deactivateOwnerService(
        authRepository,
        catalogRepository,
        requireOwnerUserId(req),
        String(req.params.serviceId),
      );
      res.json({ service });
    },
  };
}
