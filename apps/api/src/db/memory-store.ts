import type {
  BookingHistoryEntry,
  CleanerCreateInput,
  CleanerUpdateInput,
  DayHours,
  OwnerBookingsQuery,
  OwnerBusinessUpdateInput,
  OwnerSummary,
  PaymentMethod,
  ServiceCreateInput,
  ServiceUpdateInput,
} from "@bookflow/shared";
import { AppError } from "../errors.js";
import type { CatalogRepository, ServiceRecord } from "./catalog-repository.js";
import type {
  ApprovalContext,
  BookingRecord,
  BookingRepository,
  BookingStatus,
  CleanerJobScope,
  CreateBookingRecordInput,
  GuestAccessRecord,
} from "./booking-repository.js";
import type { CleanerRecord } from "./auth-repository.js";
import { MemoryAuthRepository } from "./memory-auth-repository.js";
import type { TeamRepository, UnavailabilityRecord } from "./team-repository.js";

/** The calendar date of a booking in its business timezone, as `YYYY-MM-DD`. */
function localDate(booking: BookingRecord) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: booking.businessTimezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(booking.scheduledStartAt ?? booking.requestedStartAt));
}

export class MemoryStore
  extends MemoryAuthRepository
  implements CatalogRepository, BookingRepository, TeamRepository
{
  services: ServiceRecord[] = [];
  bookings: BookingRecord[] = [];
  guestAccess: GuestAccessRecord[] = [];
  history: (BookingHistoryEntry & { bookingId: string })[] = [];
  businessHours = new Map<string, DayHours[]>();
  cleanerHours = new Map<string, DayHours[]>();
  unavailability: (UnavailabilityRecord & { businessId: string })[] = [];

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
      assignedCleaner: null,
      scheduledStartAt: null,
      scheduledEndAt: null,
      rejectionReason: null,
      cancellationReason: null,
      cancellationRequest: null,
      payment: null,
    };
    this.bookings.push(booking);
    this.addHistory(booking, null, input.changedByRole, null);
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

  async countBookings(businessId: string) {
    const own = this.bookings.filter((booking) => booking.businessId === businessId);
    const count = (status: BookingStatus) =>
      own.filter((booking) => booking.status === status).length;
    return {
      pending: count("pending"),
      confirmed: count("confirmed"),
      inProgress: count("in_progress"),
      completed: count("completed"),
      cancellationRequests: own.filter(
        (booking) =>
          booking.status === "confirmed" &&
          booking.cancellationRequest?.status === "pending",
      ).length,
    };
  }

  async listBookingsForBusiness(businessId: string, filter: OwnerBookingsQuery) {
    const { status, from, to } = filter;
    return this.bookings
      .filter(
        (booking) =>
          booking.businessId === businessId &&
          (!status || booking.status === status) &&
          (!from || localDate(booking) >= from) &&
          (!to || localDate(booking) <= to),
      )
      .sort((a, b) =>
        (a.scheduledStartAt ?? a.requestedStartAt).localeCompare(
          b.scheduledStartAt ?? b.requestedStartAt,
        ),
      );
  }

  async findBookingForBusiness(bookingId: string, businessId: string) {
    return (
      this.bookings.find(
        (booking) => booking.id === bookingId && booking.businessId === businessId,
      ) ?? null
    );
  }

  private assertCleanerEmailFree(businessId: string, email: string, exceptId?: string) {
    const taken = this.cleaners.some(
      (item) =>
        item.businessId === businessId &&
        item.isActive &&
        item.id !== exceptId &&
        item.email?.toLowerCase() === email.toLowerCase(),
    );
    if (taken) {
      throw new AppError(
        409,
        "CLEANER_EMAIL_TAKEN",
        "An active cleaner already uses that email.",
      );
    }
  }

  async listCleaners(businessId: string) {
    return this.cleaners.filter((cleaner) => cleaner.businessId === businessId);
  }

  async findCleaner(businessId: string, cleanerId: string) {
    return (
      this.cleaners.find(
        (cleaner) => cleaner.id === cleanerId && cleaner.businessId === businessId,
      ) ?? null
    );
  }

  async createCleaner(businessId: string, input: CleanerCreateInput) {
    if (input.email) {
      this.assertCleanerEmailFree(businessId, input.email);
    }
    const cleaner: CleanerRecord = {
      id: crypto.randomUUID(),
      businessId,
      userId: null,
      fullName: input.fullName,
      phone: input.phone,
      email: input.email ?? null,
      isActive: true,
    };
    this.cleaners.push(cleaner);
    return cleaner;
  }

  async updateCleaner(
    businessId: string,
    cleanerId: string,
    input: CleanerUpdateInput,
  ) {
    const cleaner = await this.findCleaner(businessId, cleanerId);
    if (!cleaner?.isActive) {
      return null;
    }
    if (input.email) {
      this.assertCleanerEmailFree(businessId, input.email, cleanerId);
    }
    if (input.email !== undefined && input.email !== cleaner.email) {
      cleaner.email = input.email;
      cleaner.userId = null;
    }
    cleaner.fullName = input.fullName ?? cleaner.fullName;
    cleaner.phone = input.phone ?? cleaner.phone;
    return cleaner;
  }

  async deactivateCleaner(businessId: string, cleanerId: string) {
    const cleaner = await this.findCleaner(businessId, cleanerId);
    if (cleaner) {
      cleaner.isActive = false;
      cleaner.userId = null;
    }
    return cleaner;
  }

  async getBusinessHours(businessId: string) {
    return this.businessHours.get(businessId) ?? [];
  }

  async setBusinessHours(businessId: string, hours: DayHours[]) {
    this.businessHours.set(businessId, hours);
  }

  async getCleanerHours(businessId: string, cleanerId: string) {
    const cleaner = await this.findCleaner(businessId, cleanerId);
    return cleaner ? (this.cleanerHours.get(cleanerId) ?? []) : [];
  }

  async setCleanerHours(businessId: string, cleanerId: string, hours: DayHours[]) {
    if (await this.findCleaner(businessId, cleanerId)) {
      this.cleanerHours.set(cleanerId, hours);
    }
  }

  async listUnavailability(businessId: string, cleanerId: string) {
    return this.unavailability
      .filter(
        (item) =>
          item.businessId === businessId &&
          item.cleanerId === cleanerId &&
          Date.parse(item.endsAt) > Date.now(),
      )
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
      .map(({ id, startsAt, endsAt, reason }) => ({
        id,
        cleanerId,
        startsAt,
        endsAt,
        reason,
      }));
  }

  async addUnavailability(
    businessId: string,
    cleanerId: string,
    input: { startsAt: string; endsAt: string; reason: string | null },
  ) {
    const record = { id: crypto.randomUUID(), cleanerId, ...input };
    this.unavailability.push({ ...record, businessId });
    return record;
  }

  async removeUnavailability(
    businessId: string,
    cleanerId: string,
    unavailabilityId: string,
  ) {
    const index = this.unavailability.findIndex(
      (item) =>
        item.id === unavailabilityId &&
        item.cleanerId === cleanerId &&
        item.businessId === businessId,
    );
    if (index < 0) {
      return false;
    }
    this.unavailability.splice(index, 1);
    return true;
  }

  async listBookingsForCleaner(scope: CleanerJobScope) {
    return this.bookings
      .filter(
        (booking) =>
          booking.businessId === scope.businessId &&
          booking.assignedCleaner?.id === scope.cleanerId,
      )
      .sort((a, b) =>
        (a.scheduledStartAt ?? "").localeCompare(b.scheduledStartAt ?? ""),
      );
  }

  async findBookingForCleaner(bookingId: string, scope: CleanerJobScope) {
    const jobs = await this.listBookingsForCleaner(scope);
    return jobs.find((booking) => booking.id === bookingId) ?? null;
  }

  async progressBookingForCleaner(
    input: CleanerJobScope & {
      bookingId: string;
      userId: string;
      to: "in_progress" | "completed";
    },
    check: (booking: BookingRecord) => void,
  ) {
    const booking = await this.findBookingForCleaner(input.bookingId, input);
    if (!booking) {
      return null;
    }
    check(booking);
    const from = booking.status;
    booking.status = input.to;
    this.addHistory(booking, from, "cleaner", null);
    return booking;
  }

  async recordPayment(
    input: {
      businessId: string;
      bookingId: string;
      status: "paid" | "unpaid";
      method: PaymentMethod | null;
      paidAt: string | null;
      recordedByUserId: string;
    },
    check: (booking: BookingRecord) => void,
  ) {
    const booking = await this.findBookingForBusiness(
      input.bookingId,
      input.businessId,
    );
    if (!booking) {
      return null;
    }
    check(booking);
    booking.payment = {
      status: input.status,
      amountMinor: booking.priceMinorSnapshot,
      currency: booking.currencySnapshot,
      method: input.method,
      paidAt: input.paidAt,
    };
    return booking;
  }

  async sumPaidPayments(businessId: string) {
    const totals = new Map<string, OwnerSummary["paid"][number]>();
    for (const { businessId: owner, payment } of this.bookings) {
      if (owner !== businessId || payment?.status !== "paid") continue;
      const total = totals.get(payment.currency) ?? {
        currency: payment.currency,
        amountMinor: 0,
        count: 0,
      };
      total.amountMinor += payment.amountMinor;
      total.count += 1;
      totals.set(payment.currency, total);
    }
    return [...totals.values()].sort((a, b) => a.currency.localeCompare(b.currency));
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
    this.addHistory(booking, "pending", input.changedByRole, null);
    return booking;
  }

  private addHistory(
    booking: BookingRecord,
    fromStatus: BookingStatus | null,
    changedByRole: string,
    note: string | null,
  ) {
    this.history.push({
      bookingId: booking.id,
      fromStatus,
      toStatus: booking.status,
      changedByRole,
      note,
      createdAt: new Date().toISOString(),
    });
  }

  async listStatusHistory(bookingId: string, businessId: string) {
    const booking = await this.findBookingForBusiness(bookingId, businessId);
    return this.history
      .filter((item) => item.bookingId === booking?.id)
      .map(({ fromStatus, toStatus, changedByRole, note, createdAt }) => ({
        fromStatus,
        toStatus,
        changedByRole,
        note,
        createdAt,
      }));
  }

  async approveBooking(
    input: {
      businessId: string;
      bookingId: string;
      cleanerId: string;
      changedByUserId: string;
    },
    plan: (context: ApprovalContext) => {
      scheduledStartAt: string;
      scheduledEndAt: string;
      guestAccessExpiresAt: string;
    },
  ) {
    const booking = await this.findBookingForBusiness(
      input.bookingId,
      input.businessId,
    );
    if (!booking) {
      return null;
    }
    // Nothing below awaits, so the check and the change cannot be interleaved.
    const cleaner =
      this.cleaners.find(
        (item) => item.id === input.cleanerId && item.businessId === input.businessId,
      ) ?? null;
    const { guestAccessExpiresAt, ...schedule } = plan({
      booking,
      cleaner,
      businessHours: this.businessHours.get(input.businessId) ?? [],
      cleanerHours: this.cleanerHours.get(input.cleanerId) ?? [],
      unavailability: this.unavailability.filter(
        (item) => item.cleanerId === input.cleanerId,
      ),
      activeJobs: this.bookings.flatMap((item) =>
        item.id !== booking.id &&
        item.assignedCleaner?.id === input.cleanerId &&
        (item.status === "confirmed" || item.status === "in_progress") &&
        item.scheduledStartAt &&
        item.scheduledEndAt
          ? [{ startsAt: item.scheduledStartAt, endsAt: item.scheduledEndAt }]
          : [],
      ),
    });
    const from = booking.status;
    Object.assign(booking, schedule, {
      status: "confirmed",
      assignedCleaner: cleaner && { id: cleaner.id, fullName: cleaner.fullName },
    });
    for (const access of this.guestAccess) {
      if (access.bookingId === booking.id && access.expiresAt < guestAccessExpiresAt) {
        access.expiresAt = guestAccessExpiresAt;
      }
    }
    this.addHistory(booking, from, "owner", null);
    return booking;
  }

  async closeBookingForBusiness(
    input: {
      businessId: string;
      bookingId: string;
      to: "rejected" | "cancelled";
      reason: string | null;
      changedByUserId: string;
    },
    check: (booking: BookingRecord) => void,
  ) {
    const booking = await this.findBookingForBusiness(
      input.bookingId,
      input.businessId,
    );
    if (!booking) {
      return null;
    }
    check(booking);
    const from = booking.status;
    booking.status = input.to;
    if (input.to === "rejected") {
      booking.rejectionReason = input.reason;
    } else {
      booking.cancellationReason = input.reason;
      this.decideRequest(booking, "approved", input.reason);
    }
    this.addHistory(booking, from, "owner", input.reason);
    return booking;
  }

  private decideRequest(
    booking: BookingRecord,
    status: "approved" | "rejected",
    decisionReason: string | null,
  ) {
    if (booking.cancellationRequest?.status === "pending") {
      booking.cancellationRequest = {
        ...booking.cancellationRequest,
        status,
        decisionReason,
        decidedAt: new Date().toISOString(),
      };
    }
  }

  async createCancellationRequest(
    input: { bookingId: string; customerId: string; reason: string | null },
    check: (booking: BookingRecord) => void,
  ) {
    const booking = await this.findBookingForCustomer(
      input.bookingId,
      input.customerId,
    );
    if (!booking) {
      return null;
    }
    check(booking);
    booking.cancellationRequest = {
      status: "pending",
      reason: input.reason,
      decisionReason: null,
      requestedAt: new Date().toISOString(),
      decidedAt: null,
    };
    return booking;
  }

  async rejectCancellationRequest(
    input: {
      businessId: string;
      bookingId: string;
      reason: string | null;
      decidedByUserId: string;
    },
    check: (booking: BookingRecord) => void,
  ) {
    const booking = await this.findBookingForBusiness(
      input.bookingId,
      input.businessId,
    );
    if (!booking) {
      return null;
    }
    check(booking);
    this.decideRequest(booking, "rejected", input.reason);
    return booking;
  }
}
