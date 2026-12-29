import type { Request, Response } from "express";
import type { CatalogRepository } from "../../db/catalog-repository.js";
import {
  getPublicBusiness,
  listPublicBusinesses,
  listPublicServices,
} from "./public-business-service.js";

export function createPublicBusinessController(repository: CatalogRepository) {
  return {
    async list(req: Request, res: Response) {
      const businesses = await listPublicBusinesses(repository);
      res.json({ businesses });
    },

    async getBySlug(req: Request, res: Response) {
      const business = await getPublicBusiness(repository, String(req.params.slug));
      res.json({ business });
    },

    async listServices(req: Request, res: Response) {
      const services = await listPublicServices(repository, String(req.params.slug));
      res.json({ services });
    },
  };
}
