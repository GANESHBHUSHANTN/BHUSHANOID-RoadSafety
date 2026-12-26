import { relations } from 'drizzle-orm';
import { boolean, doublePrecision, integer, pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default('Operator'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const hazardReports = pgTable('hazard_reports', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  hazardCode: text('hazard_code').notNull(),
  locationName: text('location_name').notNull(),
  corridorSector: text('corridor_sector').notNull(),
  lat: doublePrecision('lat').notNull(),
  lng: doublePrecision('lng').notNull(),
  hazardType: text('hazard_type').notNull(),
  severity: integer('severity').notNull(),
  vruExposure: doublePrecision('vru_exposure').notNull(),
  lightingCondition: text('lighting_condition').notNull(),
  monsoonActive: boolean('monsoon_active').notNull().default(false),
  status: text('status').notNull().default('Open'),
  source: text('source').notNull().default('Manual Ingestion'),
  notes: text('notes').notNull().default(''),
  riskScore: integer('risk_score').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const actionTickets = pgTable('action_tickets', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  ticketId: text('ticket_id').notNull(),
  hazardCode: text('hazard_code').notNull(),
  locationName: text('location_name').notNull(),
  assignedAgency: text('assigned_agency').notNull(),
  riskScore: integer('risk_score').notNull(),
  status: text('status').notNull().default('Dispatched'),
  summary: text('summary').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  hazardReports: many(hazardReports),
  actionTickets: many(actionTickets),
}));

export const hazardReportsRelations = relations(hazardReports, ({ one }) => ({
  author: one(users, {
    fields: [hazardReports.userId],
    references: [users.id],
  }),
}));

export const actionTicketsRelations = relations(actionTickets, ({ one }) => ({
  author: one(users, {
    fields: [actionTickets.userId],
    references: [users.id],
  }),
}));
