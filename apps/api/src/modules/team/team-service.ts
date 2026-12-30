import {
  cleanerCreateSchema,
  cleanerIdSchema,
  cleanerUpdateSchema,
  unavailabilityCreateSchema,
  unavailabilityIdSchema,
  weeklyHoursSchema,
  type DayHours,
} from "@bookflow/shared";
import type { CleanerRecord } from "../../db/auth-repository.js";
import type { TeamRepository } from "../../db/team-repository.js";
import { AppError } from "../../errors.js";
import { parse } from "../../utils/validate.js";

function toOwnerCleaner(cleaner: CleanerRecord) {
  return {
    id: cleaner.id,
    fullName: cleaner.fullName,
    phone: cleaner.phone,
    email: cleaner.email,
    isActive: cleaner.isActive,
    hasLogin: cleaner.userId !== null,
  };
}

function cleanerNotFound() {
  return new AppError(404, "CLEANER_NOT_FOUND", "Cleaner not found.");
}

/** Always seven days, Sunday first. Unconfigured days are closed. */
function fullWeek(configured: DayHours[]): DayHours[] {
  return Array.from({ length: 7 }, (_, weekday) => {
    const day = configured.find((item) => item.weekday === weekday);
    return day?.isOpen ? day : { weekday, isOpen: false, start: null, end: null };
  });
}

async function requireCleaner(
  team: TeamRepository,
  businessId: string,
  rawCleanerId: string,
) {
  const cleanerId = parse(cleanerIdSchema, rawCleanerId, 400);
  const cleaner = await team.findCleaner(businessId, cleanerId);
  if (!cleaner) {
    throw cleanerNotFound();
  }
  return cleaner;
}

async function requireActiveCleaner(
  team: TeamRepository,
  businessId: string,
  rawCleanerId: string,
) {
  const cleaner = await requireCleaner(team, businessId, rawCleanerId);
  if (!cleaner.isActive) {
    throw new AppError(409, "CLEANER_INACTIVE", "This cleaner is deactivated.");
  }
  return cleaner;
}

export async function listCleaners(team: TeamRepository, businessId: string) {
  return { cleaners: (await team.listCleaners(businessId)).map(toOwnerCleaner) };
}

export async function getCleaner(
  team: TeamRepository,
  businessId: string,
  cleanerId: string,
) {
  return { cleaner: toOwnerCleaner(await requireCleaner(team, businessId, cleanerId)) };
}

export async function createCleaner(
  team: TeamRepository,
  businessId: string,
  body: unknown,
) {
  const input = parse(cleanerCreateSchema, body);
  return { cleaner: toOwnerCleaner(await team.createCleaner(businessId, input)) };
}

export async function updateCleaner(
  team: TeamRepository,
  businessId: string,
  cleanerId: string,
  body: unknown,
) {
  const input = parse(cleanerUpdateSchema, body);
  const cleaner = await requireActiveCleaner(team, businessId, cleanerId);
  const updated = await team.updateCleaner(businessId, cleaner.id, input);
  if (!updated) {
    throw cleanerNotFound();
  }
  return { cleaner: toOwnerCleaner(updated) };
}

export async function deactivateCleaner(
  team: TeamRepository,
  businessId: string,
  rawCleanerId: string,
) {
  const cleanerId = parse(cleanerIdSchema, rawCleanerId, 400);
  const updated = await team.deactivateCleaner(businessId, cleanerId);
  if (!updated) {
    throw cleanerNotFound();
  }
  return { cleaner: toOwnerCleaner(updated) };
}

export async function getBusinessHours(team: TeamRepository, businessId: string) {
  return { hours: fullWeek(await team.getBusinessHours(businessId)) };
}

export async function setBusinessHours(
  team: TeamRepository,
  businessId: string,
  body: unknown,
) {
  const { hours } = parse(weeklyHoursSchema, body);
  await team.setBusinessHours(businessId, hours);
  return { hours: fullWeek(hours) };
}

export async function getCleanerHours(
  team: TeamRepository,
  businessId: string,
  cleanerId: string,
) {
  const cleaner = await requireCleaner(team, businessId, cleanerId);
  return { hours: fullWeek(await team.getCleanerHours(businessId, cleaner.id)) };
}

export async function setCleanerHours(
  team: TeamRepository,
  businessId: string,
  cleanerId: string,
  body: unknown,
) {
  const { hours } = parse(weeklyHoursSchema, body);
  const cleaner = await requireActiveCleaner(team, businessId, cleanerId);
  await team.setCleanerHours(businessId, cleaner.id, hours);
  return { hours: fullWeek(hours) };
}

export async function listUnavailability(
  team: TeamRepository,
  businessId: string,
  cleanerId: string,
) {
  const cleaner = await requireCleaner(team, businessId, cleanerId);
  return { unavailability: await team.listUnavailability(businessId, cleaner.id) };
}

export async function addUnavailability(
  team: TeamRepository,
  businessId: string,
  cleanerId: string,
  body: unknown,
) {
  const input = parse(unavailabilityCreateSchema, body);
  const cleaner = await requireActiveCleaner(team, businessId, cleanerId);
  return {
    unavailability: await team.addUnavailability(businessId, cleaner.id, {
      startsAt: new Date(input.startsAt).toISOString(),
      endsAt: new Date(input.endsAt).toISOString(),
      reason: input.reason || null,
    }),
  };
}

export async function removeUnavailability(
  team: TeamRepository,
  businessId: string,
  cleanerId: string,
  rawUnavailabilityId: string,
) {
  const unavailabilityId = parse(unavailabilityIdSchema, rawUnavailabilityId, 400);
  const cleaner = await requireCleaner(team, businessId, cleanerId);
  if (!(await team.removeUnavailability(businessId, cleaner.id, unavailabilityId))) {
    throw new AppError(
      404,
      "UNAVAILABILITY_NOT_FOUND",
      "Unavailable period not found.",
    );
  }
}
