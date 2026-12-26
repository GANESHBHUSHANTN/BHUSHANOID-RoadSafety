import { and, desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import { actionTickets, hazardReports, users } from './schema.ts';

export async function getOrCreateUser(uid: string, email: string, displayName?: string) {
  try {
    const safeEmail = email || 'unknown@operator.local';
    const safeName = displayName?.trim().slice(0, 100) || safeEmail.split('@')[0] || 'Operator';
    const result = await db
      .insert(users)
      .values({ uid, email: safeEmail, displayName: safeName })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email: safeEmail, displayName: safeName },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function listHazardReportsForUid(uid: string) {
  try {
    return await db
      .select({
        id: hazardReports.id,
        hazardCode: hazardReports.hazardCode,
        locationName: hazardReports.locationName,
        corridorSector: hazardReports.corridorSector,
        lat: hazardReports.lat,
        lng: hazardReports.lng,
        hazardType: hazardReports.hazardType,
        severity: hazardReports.severity,
        vruExposure: hazardReports.vruExposure,
        lightingCondition: hazardReports.lightingCondition,
        monsoonActive: hazardReports.monsoonActive,
        status: hazardReports.status,
        source: hazardReports.source,
        notes: hazardReports.notes,
        riskScore: hazardReports.riskScore,
        createdAt: hazardReports.createdAt,
      })
      .from(hazardReports)
      .innerJoin(users, eq(hazardReports.userId, users.id))
      .where(eq(users.uid, uid))
      .orderBy(desc(hazardReports.createdAt))
      .limit(100);
  } catch (error) {
    console.error('Database hazardReports list failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function createHazardReportForUser(
  userId: number,
  input: {
    hazardCode: string;
    locationName: string;
    corridorSector: string;
    lat: number;
    lng: number;
    hazardType: string;
    severity: number;
    vruExposure: number;
    lightingCondition: string;
    monsoonActive: boolean;
    status: string;
    source: string;
    notes: string;
    riskScore: number;
  }
) {
  try {
    const [row] = await db
      .insert(hazardReports)
      .values({
        userId,
        hazardCode: input.hazardCode,
        locationName: input.locationName,
        corridorSector: input.corridorSector,
        lat: input.lat,
        lng: input.lng,
        hazardType: input.hazardType,
        severity: input.severity,
        vruExposure: input.vruExposure,
        lightingCondition: input.lightingCondition,
        monsoonActive: input.monsoonActive,
        status: input.status,
        source: input.source,
        notes: input.notes,
        riskScore: input.riskScore,
      })
      .returning();
    return row;
  } catch (error) {
    console.error('Database hazardReport insert failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function deleteHazardReportForUser(userId: number, id: number) {
  try {
    const deleted = await db
      .delete(hazardReports)
      .where(and(eq(hazardReports.id, id), eq(hazardReports.userId, userId)))
      .returning({ id: hazardReports.id });
    return deleted.length > 0;
  } catch (error) {
    console.error('Database hazardReport delete failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function listActionTicketsForUid(uid: string) {
  try {
    return await db
      .select({
        id: actionTickets.id,
        ticketId: actionTickets.ticketId,
        hazardCode: actionTickets.hazardCode,
        locationName: actionTickets.locationName,
        assignedAgency: actionTickets.assignedAgency,
        riskScore: actionTickets.riskScore,
        status: actionTickets.status,
        summary: actionTickets.summary,
        createdAt: actionTickets.createdAt,
      })
      .from(actionTickets)
      .innerJoin(users, eq(actionTickets.userId, users.id))
      .where(eq(users.uid, uid))
      .orderBy(desc(actionTickets.createdAt))
      .limit(100);
  } catch (error) {
    console.error('Database actionTickets list failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function createActionTicketForUser(
  userId: number,
  input: {
    ticketId: string;
    hazardCode: string;
    locationName: string;
    assignedAgency: string;
    riskScore: number;
    status: string;
    summary: string;
  }
) {
  try {
    const [row] = await db
      .insert(actionTickets)
      .values({
        userId,
        ticketId: input.ticketId,
        hazardCode: input.hazardCode,
        locationName: input.locationName,
        assignedAgency: input.assignedAgency,
        riskScore: input.riskScore,
        status: input.status,
        summary: input.summary,
      })
      .returning();
    return row;
  } catch (error) {
    console.error('Database actionTicket insert failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}
