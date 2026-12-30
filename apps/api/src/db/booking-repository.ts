import type {
  BookingHistoryEntry,
  BookingPayment,
  BookingStatus,
  CancellationRequest,
  DayHours,
  OwnerBookingsQuery,
  OwnerSummary,
  PaymentMethod,
} from "@bookflow/shared";
import type { CleanerRecord } from "./auth-repository.js";

export type { BookingStatus };

export type BookingRecord = {
  id: string;
  businessId: string;
  businessName: string;
  businessTimezone: string;
  serviceId: string | null;
  customerId: string;
  status: BookingStatus;
  requestedStartAt: string;
  serviceNameSnapshot: string;
  priceMinorSnapshot: number;
  currencySnapshot: string;
  durationMinutesSnapshot: number;
  addressSnapshot: string;
  instructions: string | null;
  customerNameSnapshot: string;
  customerPhoneSnapshot: string;
  customerEmailSnapshot: string | null;
  createdAt: string;
  assignedCleaner: { id: string; fullName: string } | null;
  scheduledStartAt: string | null;
  scheduledEndAt: string | null;
  rejectionReason: string | null;
  cancellationReason: string | null;
  /** The open request, or else the most recent one. */
  cancellationRequest: CancellationRequest | null;
  payment: BookingPayment | null;
};

/** Both ids are required, so a job is only found inside the cleaner's own business. */
export type CleanerJobScope = { businessId: string; cleanerId: string };

/** Facts for an approval, read after the booking and cleaner are locked. */
export type ApprovalContext = {
  booking: BookingRecord;
  /** Null when the cleaner does not exist in this business. */
  cleaner: CleanerRecord | null;
  businessHours: DayHours[];
  cleanerHours: DayHours[];
  unavailability: { startsAt: string; endsAt: string }[];
  /** The cleaner's other confirmed and in-progress jobs. */
  activeJobs: { startsAt: string; endsAt: string }[];
};

export type CreateBookingRecordInput = {
  businessId: string;
  serviceId: string;
  /** Verified auth user, or null for a guest booking. */
  authUserId: string | null;
  requestedStartAt: string;
  serviceNameSnapshot: string;
  priceMinorSnapshot: number;
  currencySnapshot: string;
  durationMinutesSnapshot: number;
  addressSnapshot: string;
  instructions: string | null;
  customerNameSnapshot: string;
  customerPhoneSnapshot: string;
  customerEmailSnapshot: string | null;
  changedByRole: string;
  guestAccess: { tokenHash: string; expiresAt: string } | null;
};

export type GuestAccessRecord = {
  bookingId: string;
  tokenHash: string;
  expiresAt: string;
  revokedAt: string | null;
};

export type BookingRepository = {
  findCustomerByAuthUserId(authUserId: string): Promise<{ id: string } | null>;
  /** Creates the customer (if needed), booking, history, and guest access atomically. */
  createBooking(input: CreateBookingRecordInput): Promise<BookingRecord>;
  findGuestAccessByHash(tokenHash: string): Promise<GuestAccessRecord | null>;
  /** Only for lookups already authorized by a guest token. */
  findBookingById(bookingId: string): Promise<BookingRecord | null>;
  findBookingForCustomer(
    bookingId: string,
    customerId: string,
  ): Promise<BookingRecord | null>;
  listBookingsByCustomerId(customerId: string): Promise<BookingRecord[]>;
  /** Soonest appointment first, using the requested start until one is scheduled. */
  listBookingsForBusiness(
    businessId: string,
    filter: OwnerBookingsQuery,
  ): Promise<BookingRecord[]>;
  countBookings(businessId: string): Promise<OwnerSummary["bookings"]>;
  findBookingForBusiness(
    bookingId: string,
    businessId: string,
  ): Promise<BookingRecord | null>;
  /** Every booking assigned to the cleaner, soonest first. */
  listBookingsForCleaner(scope: CleanerJobScope): Promise<BookingRecord[]>;
  findBookingForCleaner(
    bookingId: string,
    scope: CleanerJobScope,
  ): Promise<BookingRecord | null>;
  /** `check` sees the locked booking and may throw. Null means it is not their job. */
  progressBookingForCleaner(
    input: CleanerJobScope & {
      bookingId: string;
      userId: string;
      to: "in_progress" | "completed";
    },
    check: (booking: BookingRecord) => void,
  ): Promise<BookingRecord | null>;
  /** Saves the booking's single payment. Amount and currency come from its snapshot. */
  recordPayment(
    input: {
      businessId: string;
      bookingId: string;
      status: "paid" | "unpaid";
      method: PaymentMethod | null;
      paidAt: string | null;
      recordedByUserId: string;
    },
    check: (booking: BookingRecord) => void,
  ): Promise<BookingRecord | null>;
  sumPaidPayments(businessId: string): Promise<OwnerSummary["paid"]>;
  cancelPendingBooking(input: {
    bookingId: string;
    customerId: string;
    changedByUserId: string | null;
    changedByRole: string;
  }): Promise<BookingRecord | null>;
  /** Oldest change first. */
  listStatusHistory(
    bookingId: string,
    businessId: string,
  ): Promise<BookingHistoryEntry[]>;
  /**
   * Locks the booking and cleaner, runs `plan`, then confirms the booking. A guest's
   * access is extended to `guestAccessExpiresAt` but never shortened. An error
   * from `plan` aborts the approval. Null means the booking is not in this business.
   */
  approveBooking(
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
  ): Promise<BookingRecord | null>;
  /**
   * Rejects or cancels for the owner. `check` sees the locked booking and may throw.
   * Cancelling also approves an open cancellation request.
   */
  closeBookingForBusiness(
    input: {
      businessId: string;
      bookingId: string;
      to: "rejected" | "cancelled";
      reason: string | null;
      changedByUserId: string;
    },
    check: (booking: BookingRecord) => void,
  ): Promise<BookingRecord | null>;
  createCancellationRequest(
    input: { bookingId: string; customerId: string; reason: string | null },
    check: (booking: BookingRecord) => void,
  ): Promise<BookingRecord | null>;
  /** Closes the open request and leaves the booking confirmed. */
  rejectCancellationRequest(
    input: {
      businessId: string;
      bookingId: string;
      reason: string | null;
      decidedByUserId: string;
    },
    check: (booking: BookingRecord) => void,
  ): Promise<BookingRecord | null>;
};
