import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

export const create = mutation({
  args: {
    name: v.string(),
    pin: v.string(),
  },
  handler: async (ctx, args) => {
    const name = args.name.trim();
    if (name.length === 0) {
      throw new Error("Session name is required");
    }
    const pin = args.pin.trim();
    if (pin.length < 4) {
      throw new Error("PIN must be at least 4 characters");
    }

    const sessionId = await ctx.db.insert("sessions", {
      name,
      pin,
      createdAt: Date.now(),
    });

    return sessionId;
  },
});

/**
 * Constant-time string comparison to prevent timing attacks on PIN verification.
 */
function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) {
    // Still do a dummy comparison to avoid leaking length info via timing
    let result = 1;
    for (let i = 0; i < a.length; i++) {
      result |= a.charCodeAt(i) ^ b.charCodeAt(i % b.length);
    }
    return false;
  }
  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return result === 0;
}

export const verifyPin = mutation({
  args: {
    sessionId: v.id("sessions"),
    pin: v.string(),
  },
  handler: async (ctx, args) => {
    const session = await ctx.db.get(args.sessionId);
    if (!session) {
      throw new Error("Session not found");
    }
    return constantTimeEqual(session.pin, args.pin);
  },
});

export const get = query({
  args: {
    sessionId: v.id("sessions"),
  },
  handler: async (ctx, args) => {
    const session = await ctx.db.get(args.sessionId);
    if (!session) {
      return null;
    }
    // Return session without the PIN
    return {
      _id: session._id,
      name: session.name,
      createdAt: session.createdAt,
    };
  },
});
