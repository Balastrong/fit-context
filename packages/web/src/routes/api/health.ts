import { createFileRoute } from "@tanstack/react-router";

import {
  apiResponse,
  healthData,
} from "../../services/garmin-api.server.ts";

export const Route = createFileRoute("/api/health")({
  server: {
    handlers: {
      GET: ({ request }) => apiResponse(request, () => healthData(request)),
    },
  },
});
