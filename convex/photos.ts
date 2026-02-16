import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

/**
 * Constant-time string comparison to prevent timing attacks.
 */
function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) {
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

export const generateUploadUrl = mutation({
  args: {
    sessionId: v.id("sessions"),
  },
  handler: async (ctx, args) => {
    // Validate session exists before allowing upload
    const session = await ctx.db.get(args.sessionId);
    if (!session) {
      throw new Error("Session not found");
    }
    return await ctx.storage.generateUploadUrl();
  },
});

export const savePhotoSet = mutation({
  args: {
    sessionId: v.id("sessions"),
    storageIds: v.array(v.id("_storage")),
  },
  handler: async (ctx, args) => {
    // Validate session exists
    const session = await ctx.db.get(args.sessionId);
    if (!session) {
      throw new Error("Session not found");
    }
    if (args.storageIds.length !== 3) {
      throw new Error("Exactly 3 photos are required");
    }

    const photoSetId = await ctx.db.insert("photoSets", {
      sessionId: args.sessionId,
      storageIds: args.storageIds,
      createdAt: Date.now(),
    });

    return photoSetId;
  },
});

export const get = query({
  args: {
    photoSetId: v.id("photoSets"),
  },
  handler: async (ctx, args) => {
    const photoSet = await ctx.db.get(args.photoSetId);
    if (!photoSet) {
      return null;
    }

    // Get session info for branding
    const session = await ctx.db.get(photoSet.sessionId);

    // Resolve storage URLs for each photo
    const urls = await Promise.all(
      photoSet.storageIds.map((storageId) => ctx.storage.getUrl(storageId))
    );

    return {
      _id: photoSet._id,
      sessionId: photoSet.sessionId,
      sessionName: session?.name,
      urls: urls.filter((url): url is string => url !== null),
      createdAt: photoSet.createdAt,
    };
  },
});

/**
 * List all photo sets for a session.
 * Requires PIN verification server-side for security.
 */
export const listBySession = query({
  args: {
    sessionId: v.id("sessions"),
    pin: v.string(),
  },
  handler: async (ctx, args) => {
    // Verify PIN server-side before returning any data
    const session = await ctx.db.get(args.sessionId);
    if (!session) {
      throw new Error("Session not found");
    }
    if (!constantTimeEqual(session.pin, args.pin)) {
      throw new Error("Invalid PIN");
    }

    const photoSets = await ctx.db
      .query("photoSets")
      .withIndex("by_session", (q) => q.eq("sessionId", args.sessionId))
      .order("desc")
      .collect();

    // Resolve URLs for each photo set
    const results = await Promise.all(
      photoSets.map(async (photoSet) => {
        const urls = await Promise.all(
          photoSet.storageIds.map((storageId) => ctx.storage.getUrl(storageId))
        );
        return {
          _id: photoSet._id,
          urls: urls.filter((url): url is string => url !== null),
          createdAt: photoSet.createdAt,
        };
      })
    );

    return results;
  },
});
