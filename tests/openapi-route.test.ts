import { describe, expect, it } from "vitest";
import { GET } from "@/app/openapi.json/route";

const HTTP_METHODS = ["get", "put", "post", "delete", "patch", "options", "head", "trace"] as const;

describe("GET /openapi.json", () => {
  it("exposes only the five public AI weather operations", async () => {
    const response = await GET();
    const schema = await response.json();
    const operations = Object.entries(schema.paths).flatMap(([path, pathItem]) =>
      HTTP_METHODS.flatMap((method) => {
        const operation = (pathItem as Record<string, { operationId?: string }>)[method];
        return operation ? [{ path, method, operationId: operation.operationId }] : [];
      }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(schema.openapi).toMatch(/^3\./);
    expect(schema.servers).toContainEqual(expect.objectContaining({ url: "https://wtr.zvcloud.net" }));
    expect(operations).toEqual([
      { path: "/api/locations/search", method: "get", operationId: "search_location" },
      { path: "/api/locations/reverse", method: "get", operationId: "reverse_location" },
      { path: "/api/current-weather", method: "get", operationId: "get_current_weather" },
      { path: "/api/forecast", method: "get", operationId: "get_forecast" },
      { path: "/api/warnings/point", method: "get", operationId: "get_point_warnings" },
    ]);
    expect(JSON.stringify(schema.paths)).not.toMatch(/cron|notification/i);
  });
});
