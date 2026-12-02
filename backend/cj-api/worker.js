
const ALLOWED_ORIGINS = [
  "https://sacchiflyier.in",
  "https://www.sacchiflyier.in"
];

const CJ_API = "https://developers.cjdropshipping.com";

const ENDPOINTS = {
  "/available-logistics":
    "/api2.0/v1/logistic/getAvailableLogistics",
  "/reachable-countries":
    "/api2.0/v1/logistic/getReachableCountry",
  "/shipping-price":
    "/api2.0/v1/logistic/freightCalculateTip"
};

function corsHeaders(origin) {
  return {
    "Access-Control-Allow-Origin": ALLOWED_ORIGINS.includes(origin)
      ? origin
      : "https://sacchiflyier.in",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  };
}

function json(data, status, headers) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...headers,
      "Content-Type": "application/json"
    }
  });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const cors = corsHeaders(origin);

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: cors
      });
    }

    if (origin && !ALLOWED_ORIGINS.includes(origin)) {
      return json({ error: "Origin not allowed" }, 403, cors);
    }

    const url = new URL(request.url);

    if (url.pathname === "/") {
      return json({
        status: "online",
        service: "Sacchi Flyier CJ API",
        endpoints: Object.keys(ENDPOINTS)
      }, 200, cors);
    }

    const endpoint = ENDPOINTS[url.pathname];

    if (!endpoint) {
      return json({ error: "Endpoint not found" }, 404, cors);
    }

    if (request.method !== "POST") {
      return json({ error: "POST method required" }, 405, cors);
    }

    if (!env.CJ_ACCESS_TOKEN) {
      return json({
        error: "CJ access token is not configured in Cloudflare"
      }, 500, cors);
    }

    try {
      const body = await request.json();

      const response = await fetch(`${CJ_API}${endpoint}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "CJ-Access-Token": env.CJ_ACCESS_TOKEN
        },
        body: JSON.stringify(body)
      });

      const result = await response.text();

      return new Response(result, {
        status: response.status,
        headers: {
          ...cors,
          "Content-Type":
            response.headers.get("Content-Type") || "application/json"
        }
      });
    } catch (error) {
      return json({
        error: "CJ API request failed",
        message: error.message
      }, 502, cors);
    }
  }
};
