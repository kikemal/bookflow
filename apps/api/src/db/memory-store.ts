import type {
  OwnerBusinessUpdateInput,
  ServiceCreateInput,
  ServiceUpdateInput,
} from "@bookflow/shared";
import { AppError } from "../errors.js";
import type { CatalogRepository, ServiceRecord } from "./catalog-repository.js";
import type {
  BookingRecord,
  BookingRepository,
  CreateBookingRecordInput,
  GuestAccessRecord,
} from "./booking-repository.js";
import { MemoryAuthRepository } from "./memory-auth-repository.js";

export class MemoryStore
  extends MemoryAuthRepository
  implements CatalogRepository, BookingRepository
{
  services: ServiceRecord[] = [];
  bookings: BookingRecord[] = [];
  guestAccess: GuestAccessRecord[] = [];

  async listActiveBusinesses() {
    return this.businesses.filter((business) => business.isActive);
  }

  async findActiveBusinessBySlug(slug: string) {
    return (
      this.businesses.find((business) => business.slug === slug && business.isActive) ??
      null
    );
  }

  async updateBusinessForOwner(ownerUserId: string, input: OwnerBusinessUpdateInput) {
    const business = await this.findBusinessByOwnerUserId(ownerUserId);
    if (!business) {
      return null;
    }

    if (input.slug && input.slug !== business.slug) {
      const existing = await this.findBusinessBySlug(input.slug);
      if (existing) {
        throw new AppError(409, "SLUG_TAKEN", "That business slug is already in use.");
      }
    }

    Object.assign(business, {
      name: input.name ?? business.name,
      slug: input.slug ?? business.slug,
      phone: input.phone ?? business.phone,
      email: input.email === undefined ? business.email : input.email,
      description:
        input.description === undefined ? business.description : input.description,
      address: input.address === undefined ? business.address : input.address,
      timezone: input.timezone ?? business.timezone,
      currency: input.currency ?? business.currency,
    });

    return business;
  }

  async listServicesByBusinessId(businessId: string, activeOnly = false) {
    return this.services.filter(
      (service) =>
        service.businessId === businessId && (!activeOnly || service.isActive),
    );
  }

  async findServiceById(serviceId: string) {
    return this.services.find((service) => service.id === serviceId) ?? null;
  }

  async createService(businessId: string, currency: string, input: ServiceCreateInput) {
    const service: ServiceRecord = {
      id: crypto.randomUUID(),
      businessId,
      name: input.name,
      description: input.description ?? null,
      priceMinor: input.priceMinor,
      currency,
      durationMinutes: input.durationMinutes,
      isActive: true,
    };
    this.services.push(service);
    return service;
  }

  async updateServiceForBusiness(
    businessId: string,
    serviceId: string,
    input: ServiceUpdateInput,
  ) {
    const service = this.services.find(
      (item) => item.id === serviceId && item.businessId === businessId,
    );
    if (!service) {
      return null;
    }

    Object.assign(service, {
      name: input.name ?? service.name,
      description:
        input.description === undefined ? service.description : input.description,
      priceMinor: input.priceMinor ?? service.priceMinor,
      durationMinutes: input.durationMinutes ?? service.durationMinutes,
    });
    return service;
  }

  async deactivateServiceForBusiness(businessId: string, serviceId: string) {
    const service = this.services.find(
      (item) => item.id === serviceId && item.businessId === businessId,
    );
    if (!service) {
      return null;
    }
    service.isActive = false;
    return service;
  }

  async createBooking(input: CreateBookingRecordInput) {
    const business = this.businesses.find((item) => item.id === input.businessId);
    if (!business) {
      throw new Error("Unknown business");
    }

    let customer = input.authUserId
      ? this.customers.find((item) => item.authUserId === input.authUserId)
      : undefined;
    if (!customer) {
      customer = { id: crypto.randomUUID(), authUserId: input.authUserId };
      this.customers.push(customer);
    }

    const booking: BookingRecord = {
      id: crypto.randomUUID(),
      businessId: input.businessId,
      businessName: business.name,
      businessTimezone: business.timezone,
      serviceId: input.serviceId,
      customerId: customer.id,
      status: "pending",
      requestedStartAt: input.requestedStartAt,
      serviceNameSnapshot: input.serviceNameSnapshot,
      priceMinorSnapshot: input.priceMinorSnapshot,
      currencySnapshot: input.currencySnapshot,
      durationMinutesSnapshot: input.durationMinutesSnapshot,
      addressSnapshot: input.addressSnapshot,
      instructions: input.instructions,
      customerNameSnapshot: input.customerNameSnapshot,
      customerPhoneSnapshot: input.customerPhoneSnapshot,
      customerEmailSnapshot: input.customerEmailSnapshot,
      createdAt: new Date().toISOString(),
    };
    this.bookings.push(booking);
    if (input.guestAccess) {
      this.guestAccess.push({
        bookingId: booking.id,
        ...input.guestAccess,
        revokedAt: null,
      });
    }
    return booking;
  }

  async findGuestAccessByHash(tokenHash: string) {
    return this.guestAccess.find((item) => item.tokenHash === tokenHash) ?? null;
  }

  async findBookingById(bookingId: string) {
    return this.bookings.find((booking) => booking.id === bookingId) ?? null;
  }

  async findBookingForCustomer(bookingId: string, customerId: string) {
    return (
      this.bookings.find(
        (booking) => booking.id === bookingId && booking.customerId === customerId,
      ) ?? null
    );
  }

  async listBookingsByCustomerId(customerId: string) {
    return this.bookings
      .filter((booking) => booking.customerId === customerId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async cancelPendingBooking(input: {
    bookingId: string;
    customerId: string;
    changedByUserId: string | null;
    changedByRole: string;
  }) {
    const booking = this.bookings.find(
      (item) => item.id === input.bookingId && item.customerId === input.customerId,
    );
    if (!booking || booking.status !== "pending") {
      return null;
    }
    booking.status = "cancelled";
    return booking;
  }
}
