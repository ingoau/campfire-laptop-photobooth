import { type RouteConfig, index, route } from "@react-router/dev/routes";

export default [
  index("routes/index.tsx"),
  route("session/new", "routes/session-new.tsx"),
  route("session/:id", "routes/session.tsx"),
  route("photo/:id", "routes/photo.tsx"),
] satisfies RouteConfig;
