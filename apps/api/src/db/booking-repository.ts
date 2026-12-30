import type { BookingStatus } from "@bookflow/shared";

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
  /** Soonest requested start first. */
  listBookingsForBusiness(
    businessId: string,
    status?: BookingStatus,
  ): Promise<BookingRecord[]>;
  findBookingForBusiness(
    bookingId: string,
    businessId: string,
  ): Promise<BookingRecord | null>;
  cancelPendingBooking(input: {
    bookingId: string;
    customerId: string;
    changedByUserId: string | null;
    changedByRole: string;
  }): Promise<BookingRecord | null>;
};
