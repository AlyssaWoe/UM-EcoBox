package ecobox;

import java.time.LocalTime;

/**
 * Finds the best stall to borrow from (open and in stock) or return to (open),
 * ranked by walking distance from the student's GPS or a named campus place,
 * and draws a walking route to the best one.
 */
public class FindStallTool extends AgentTool {
    @Override
    public String getName() {
        return "find_stall";
    }

    @Override
    public String getDescription() {
        return "Find participating KK hubs to borrow or return an EcoBox, ranked by walking time from the student's "
                + "shared GPS location or from a campus place they name. Returns live stock, opening hours and a walking "
                + "route with distance and arrival time. Use it whenever the student asks where to get, borrow or return a box.";
    }

    @Override
    public String getParametersSchema() {
        return "{\"type\":\"object\",\"properties\":{"
                + "\"purpose\":{\"type\":\"string\",\"enum\":[\"borrow\",\"return\"]},"
                + "\"from_place\":{\"type\":\"string\",\"description\":\"Residential college the student says they are at, e.g. KK9 or KK12. "
                + "Leave empty to use their shared GPS location.\"}},"
                + "\"required\":[\"purpose\"]}";
    }

    @Override
    public String getRunningLabel() {
        return "Finding participating KK hubs";
    }

    @Override
    public boolean isAllowedFor(User user) {
        return user != null;
    }

    @Override
    public ToolResult run(final AgentContext ctx, JsonValue args) throws ToolException {
        String purpose = choice(args, "purpose", new String[] {"borrow", "return"}, "borrow");
        boolean borrow = "borrow".equals(purpose);
        final AgentContext.Origin origin = ctx.origin(optionalText(args, "from_place", 60));
        if (!origin.found) {
            String card = "PLACE_UNKNOWN".equals(origin.code) ? null : ctx.locationRequestCard(origin.message);
            return ToolResult.fail(origin.code, origin.message, card);
        }

        LocationNode[] picked = new LocationNode[3];
        int[] meters = new int[3];
        int pickedCount = 0;
        boolean anyOpen = false;
        LocalTime now = AgentContext.nowLocal();
        synchronized (ctx.manager) {
            LocationNode[] sorted = ctx.manager.getLocationsByDistance(origin.lat, origin.lng);
            for (int i = 0; i < sorted.length && pickedCount < 3; i++) {
                LocationNode l = sorted[i];
                boolean open = AgentContext.isOpenAt(l, now);
                anyOpen = anyOpen || open;
                if (open && (!borrow || l.getAvailableStock() > 0)) {
                    picked[pickedCount] = l;
                    meters[pickedCount] = EcoBoxManager.walkingMeters(EcoBoxManager.distanceMeters(
                            origin.lat, origin.lng, l.getLatitude(), l.getLongitude()));
                    pickedCount++;
                }
            }
        }
        if (pickedCount == 0) {
            String why = !anyOpen ? "No participating KK hub is open right now (" + AgentContext.clock(now) + ")."
                    : "Every open stall is out of boxes right now; returns refill them during the day.";
            return ToolResult.fail("NO_STALL", why, null);
        }

        // Real walking routes for the (up to three) closest candidates, then sort by the real
        // walking time with insertion sort: a straight line can hide a long detour.
        int[] minutes = new int[3];
        final RouteService.Route[] routes = new RouteService.Route[3];
        // One thread per candidate, so three lookups take about as long as one.
        Thread[] workers = new Thread[pickedCount];
        for (int i = 0; i < pickedCount; i++) {
            final int k = i;
            final LocationNode stall = picked[i];
            workers[i] = new Thread(() -> routes[k] = ctx.routes.walking(origin.lat, origin.lng,
                    stall.getLatitude(), stall.getLongitude()), "ecobox-route");
            workers[i].setDaemon(true);
            workers[i].start();
        }
        for (int i = 0; i < pickedCount; i++) {
            try {
                workers[i].join(8000);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
            if (routes[i] == null) {
                routes[i] = RouteService.estimate(origin.lat, origin.lng, picked[i].getLatitude(), picked[i].getLongitude());
            }
            meters[i] = routes[i].meters;
            minutes[i] = routes[i].minutes;
        }
        for (int i = 1; i < pickedCount; i++) {
            LocationNode keyStall = picked[i];
            RouteService.Route keyRoute = routes[i];
            int keyMeters = meters[i];
            int keyMinutes = minutes[i];
            int j = i - 1;
            while (j >= 0 && (minutes[j] > keyMinutes || (minutes[j] == keyMinutes && meters[j] > keyMeters))) {
                picked[j + 1] = picked[j];
                routes[j + 1] = routes[j];
                meters[j + 1] = meters[j];
                minutes[j + 1] = minutes[j];
                j--;
            }
            picked[j + 1] = keyStall;
            routes[j + 1] = keyRoute;
            meters[j + 1] = keyMeters;
            minutes[j + 1] = keyMinutes;
        }
        LocationNode best = picked[0];
        RouteService.Route route = routes[0];
        String eta = AgentContext.clockIn(route.minutes);

        StringBuilder alternatives = new StringBuilder("[");
        for (int i = 1; i < pickedCount; i++) {
            String alt = AgentContext.stallJson(picked[i], meters[i], minutes[i]);
            alternatives.append(i > 1 ? "," : "").append(alt, 0, alt.length() - 1)
                    .append(',').append(Json.field("routeSource", routes[i].source)).append('}');
        }
        alternatives.append(']');

        String bestJson = AgentContext.stallJson(best, route.meters, route.minutes);
        String fromJson = "{" + Json.field("lat", origin.lat) + "," + Json.field("lng", origin.lng) + ","
                + Json.field("label", origin.label) + "," + Json.field("source", origin.source) + "}";
        String card = "{\"kind\":\"route\"," + Json.field("purpose", purpose) + ",\"from\":" + fromJson
                + ",\"to\":" + bestJson + "," + Json.field("meters", route.meters) + ","
                + Json.field("minutes", route.minutes) + "," + Json.field("eta", eta) + ","
                + Json.field("routeSource", route.source) + "," + Json.field("polyline", route.polyline)
                + ",\"alternatives\":" + alternatives + "}";

        String from = "gps".equals(origin.source) ? "from you" : "from " + origin.label;
        String summary;
        if (route.meters < 60) {
            summary = best.getName() + " is right " + ("gps".equals(origin.source) ? "where you are" : "at " + origin.label) + ": "
                    + (borrow ? best.getAvailableStock() + " boxes, " : "") + "open until " + AgentContext.closingTime(best) + ".";
        } else {
            summary = best.getName() + " is the closest " + (borrow ? "stall with boxes " : "open stall ") + from
                    + ": about " + route.minutes + " min walk (" + route.meters + " m"
                    + ", " + RouteService.label(route.source) + "), "
                    + (borrow ? best.getAvailableStock() + " boxes, " : "")
                    + "open until " + AgentContext.closingTime(best) + ". You'd arrive around " + eta + ".";
        }
        if (pickedCount > 1) {
            summary += " Next option: " + picked[1].getName() + " (" + minutes[1] + " min).";
        }
        String data = "{" + Json.field("purpose", purpose) + ",\"from\":" + fromJson + ",\"best\":" + bestJson + ","
                + Json.field("eta", eta) + "," + Json.field("routeSource", route.source)
                + ",\"alternatives\":" + alternatives + "}";
        return ToolResult.ok(summary, data, card);
    }
}
