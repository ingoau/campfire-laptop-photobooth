import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  sessions: defineTable({
    name: v.string(),
    pin: v.string(),
    createdAt: v.number(),
  }),
  photoSets: defineTable({
    sessionId: v.id("sessions"),
    storageIds: v.array(v.id("_storage")),
    createdAt: v.number(),
  }).index("by_session", ["sessionId"]),
});
