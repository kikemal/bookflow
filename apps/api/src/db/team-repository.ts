import type {
  CleanerCreateInput,
  CleanerUpdateInput,
  DayHours,
} from "@bookflow/shared";
import type { CleanerRecord } from "./auth-repository.js";

export type UnavailabilityRecord = {
  id: string;
  cleanerId: string;
  startsAt: string;
  endsAt: string;
  reason: string | null;
};

/**
 * Every method is scoped by a business id resolved on the server.
 * Null means the record does not exist in that business.
 */
export type TeamRepository = {
  listCleaners(businessId: string): Promise<CleanerRecord[]>;
  findCleaner(businessId: string, cleanerId: string): Promise<CleanerRecord | null>;
  createCleaner(businessId: string, input: CleanerCreateInput): Promise<CleanerRecord>;
  /** Changing the email also unlinks the previous sign-in account. */
  updateCleaner(
    businessId: string,
    cleanerId: string,
    input: CleanerUpdateInput,
  ): Promise<CleanerRecord | null>;
  /** Also unlinks the sign-in account, so access ends immediately. */
  deactivateCleaner(
    businessId: string,
    cleanerId: string,
  ): Promise<CleanerRecord | null>;

  /** Only configured days are returned. A missing day is closed. */
  getBusinessHours(businessId: string): Promise<DayHours[]>;
  setBusinessHours(businessId: string, hours: DayHours[]): Promise<void>;
  getCleanerHours(businessId: string, cleanerId: string): Promise<DayHours[]>;
  setCleanerHours(
    businessId: string,
    cleanerId: string,
    hours: DayHours[],
  ): Promise<void>;

  /** Current and future periods only. */
  listUnavailability(
    businessId: string,
    cleanerId: string,
  ): Promise<UnavailabilityRecord[]>;
  addUnavailability(
    businessId: string,
    cleanerId: string,
    input: { startsAt: string; endsAt: string; reason: string | null },
  ): Promise<UnavailabilityRecord>;
  removeUnavailability(
    businessId: string,
    cleanerId: string,
    unavailabilityId: string,
  ): Promise<boolean>;
};
