package ecobox;

import java.time.LocalTime;

/**
 * Plans returning the student's current box: reads the real deadline, picks a
 * stall that will be open on arrival (on the way to a destination if one is
 * given) and checks whether the student makes it before the deadline.
 */
public class PlanReturnTool extends AgentTool {
    @Override
    public String getName() {
        return "plan_return";
    }

    @Override
    public String getDescription() {
        return "Plan returning the student's current EcoBox. Reads the deadline from the database, picks a stall that is "
                + "open when they arrive (on the way to a destination if given) and says whether they will make it on time. "
                + "Use for questions like 'when is my box due', 'where should I drop it on my way to KK12', 'will I make it'.";
    }

    @Override
    public String getParametersSchema() {
        return "{\"type\":\"object\",\"properties\":{"
                + "\"from_place\":{\"type\":\"string\",\"description\":\"Campus place the student is at now. Empty = shared GPS.\"},"
                + "\"destination\":{\"type\":\"string\",\"description\":\"Campus place the student is heading to, if they said so.\"}}}";
    }

    @Override
    public String getRunningLabel() {
        return "Checking your deadline and route";
    }

    @Override
    public ToolResult run(AgentContext ctx, JsonValue args) throws ToolException {
        Student s = ctx.student();
        String fromPlace = optionalText(args, "from_place", 60);
        String destination = optionalText(args, "destination", 60);
        BorrowRecord open;
        String boxCard;
        long now = EcoBoxManager.nowSeconds();
        synchronized (ctx.manager) {
            open = ctx.manager.findOpenRecordForUser(s.getUserId());
            boxCard = MyBoxTool.boxCard(ctx, s, open);
        }
        if (open == null) {
            return ToolResult.ok("You aren't holding a box right now. When you borrow, return it to a participating KK counter at "
                    + "a participating KK hub and take the live photo in the Return screen.",
                    "{\"holding\":false}", boxCard);
        }
        long left = open.getDueTime() - now;
        String deadline = left > 0 ? open.getContainerId() + " is due at " + AgentContext.clockAt(open.getDueTime())
                + " (in " + EcoBoxManager.formatDuration(left) + ")."
                : open.getContainerId() + " was due at " + AgentContext.clockAt(open.getDueTime())
                + " and is " + EcoBoxManager.formatDuration(-left) + " late; returning it now still avoids the day-10 block.";

        CampusPlaces.Place dest = null;
        if (!destination.isEmpty()) {
            synchronized (ctx.manager) {
                dest = CampusPlaces.resolve(ctx.manager, destination);
            }
            if (dest == null) {
                return ToolResult.fail("PLACE_UNKNOWN", deadline + " I don't know a campus place called \""
                        + AgentContext.clip(destination, 40) + "\".", boxCard);
            }
        }
        AgentContext.Origin origin = ctx.origin(fromPlace);
        if (!origin.found && dest == null) {
            String card = "PLACE_UNKNOWN".equals(origin.code) ? boxCard : ctx.locationRequestCard(origin.message);
            return ToolResult.fail(origin.code, deadline + " " + origin.message, card);
        }
        double fromLat = origin.found ? origin.lat : dest.lat;
        double fromLng = origin.found ? origin.lng : dest.lng;
        String fromLabel = origin.found ? origin.label : "Near " + dest.name;
        String fromSource = origin.found ? origin.source : "place";

        // Pick the open stall with the smallest detour: walk to it, plus on to the destination.
        LocationNode best = null;
        double bestScore = Double.MAX_VALUE;
        synchronized (ctx.manager) {
            for (int i = 0; i < ctx.manager.getLocationCount(); i++) {
                LocationNode l = ctx.manager.getLocation(i);
                double toStall = EcoBoxManager.distanceMeters(fromLat, fromLng, l.getLatitude(), l.getLongitude());
                int minutes = EcoBoxManager.walkingMinutes(EcoBoxManager.walkingMeters(toStall));
                if (!AgentContext.isOpenAt(l, AgentContext.nowLocal().plusMinutes(minutes))) {
                    continue;
                }
                double score = toStall + (dest == null ? 0
                        : EcoBoxManager.distanceMeters(l.getLatitude(), l.getLongitude(), dest.lat, dest.lng));
                if (score < bestScore) {
                    bestScore = score;
                    best = l;
                }
            }
        }
        if (best == null) {
            return ToolResult.fail("NO_STALL", deadline + " No participating KK hub is open right now ("
                    + AgentContext.clock(AgentContext.nowLocal()) + ").", boxCard);
        }
        RouteService.Route route = ctx.routes.walking(fromLat, fromLng, best.getLatitude(), best.getLongitude());
        long arrival = now + route.minutes * 60L;
        boolean makesIt = arrival <= open.getDueTime();
        String eta = AgentContext.clockIn(route.minutes);

        String deadlineJson = "{" + Json.field("containerId", open.getContainerId()) + ","
                + Json.field("dueAt", AgentContext.clockAt(open.getDueTime())) + ","
                + Json.field("dueTime", open.getDueTime()) + ","
                + Json.field("secondsLeft", left) + ","
                + Json.field("makesIt", makesIt) + ","
                + Json.field("blockAt", AgentContext.clockAt(open.getBorrowTime() + EcoBoxManager.BLOCK_AFTER_HOURS * 3600L)) + "}";
        String fromJson = "{" + Json.field("lat", fromLat) + "," + Json.field("lng", fromLng) + ","
                + Json.field("label", fromLabel) + "," + Json.field("source", fromSource) + "}";
        String toJson = AgentContext.stallJson(best, route.meters, route.minutes);
        String card = "{\"kind\":\"route\",\"purpose\":\"return\",\"from\":" + fromJson + ",\"to\":" + toJson + ","
                + Json.field("meters", route.meters) + "," + Json.field("minutes", route.minutes) + ","
                + Json.field("eta", eta) + "," + Json.field("routeSource", route.source) + ","
                + Json.field("polyline", route.polyline) + ",\"alternatives\":[],\"deadline\":" + deadlineJson
                + (dest == null ? "" : "," + Json.field("destination", dest.name)) + "}";
        String summary = deadline + " Return it at " + best.getName()
                + (dest == null ? "" : " on your way to " + dest.name) + ": about " + route.minutes + " min walk ("
                + route.meters + " m, " + RouteService.label(route.source)
                + "), open until " + AgentContext.closingTime(best) + ". Arriving around " + eta
                + (left <= 0 ? "." : makesIt ? ", before the deadline." : ", which is after the deadline: no points, but still return it.");
        String data = "{\"deadline\":" + deadlineJson + ",\"stall\":" + toJson + "," + Json.field("eta", eta)
                + "," + Json.field("routeSource", route.source) + "}";
        return ToolResult.ok(summary, data, card);
    }
}
