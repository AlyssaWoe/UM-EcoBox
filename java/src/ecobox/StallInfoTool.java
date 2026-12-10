package ecobox;

/** Live stock and hours for one stall, or every stall when no name is given. */
public class StallInfoTool extends AgentTool {
    @Override
    public String getName() {
        return "get_stall";
    }

    @Override
    public String getDescription() {
        return "Get live stock, opening hours and whether it is open now, for one partner stall (by name, zone or id) "
                + "or for every stall when name is empty. Only stalls in the EcoBox database exist.";
    }

    @Override
    public String getParametersSchema() {
        return "{\"type\":\"object\",\"properties\":{\"name\":{\"type\":\"string\",\"description\":"
                + "\"Stall name, zone or id, e.g. 'KK2' or 'KK2 EcoBox hub'. Empty = all stalls.\"}}}";
    }

    @Override
    public String getRunningLabel() {
        return "Checking live stall stock";
    }

    @Override
    public boolean isAllowedFor(User user) {
        return user != null;
    }

    @Override
    public ToolResult run(AgentContext ctx, JsonValue args) throws ToolException {
        String name = optionalText(args, "name", 60);
        synchronized (ctx.manager) {
            if (!name.isEmpty() && !"all".equalsIgnoreCase(name)) {
                CampusPlaces.Place p = CampusPlaces.resolve(ctx.manager, name);
                if (p == null || p.stall == null) {
                    StringBuilder names = new StringBuilder();
                    for (int i = 0; i < ctx.manager.getLocationCount(); i++) {
                        names.append(i > 0 ? ", " : "").append(ctx.manager.getLocation(i).getName());
                    }
                    return ToolResult.fail("NOT_FOUND", "There is no EcoBox stall called \"" + AgentContext.clip(name, 40)
                            + "\". Partner stalls: " + names + ".", null);
                }
                LocationNode l = p.stall;
                String json = AgentContext.stallJson(l, -1, 0);
                boolean openNow = AgentContext.isOpenAt(l, AgentContext.nowLocal());
                String summary = l.getName() + " has " + l.getAvailableStock() + " boxes and is "
                        + (openNow ? "open until " + AgentContext.closingTime(l) : "closed now (hours " + l.getOpenHours() + ")") + ".";
                return ToolResult.ok(summary, json, "{\"kind\":\"stalls\",\"items\":[" + json + "]}");
            }
            StringBuilder items = new StringBuilder();
            StringBuilder summary = new StringBuilder("Live stock: ");
            for (int i = 0; i < ctx.manager.getLocationCount(); i++) {
                LocationNode l = ctx.manager.getLocation(i);
                items.append(i > 0 ? "," : "").append(AgentContext.stallJson(l, -1, 0));
                summary.append(i > 0 ? "; " : "").append(l.getName()).append(' ').append(l.getAvailableStock())
                        .append(AgentContext.isOpenAt(l, AgentContext.nowLocal()) ? " (open)" : " (closed)");
            }
            summary.append('.');
            return ToolResult.ok(summary.toString(), "{\"stalls\":[" + items + "]}",
                    "{\"kind\":\"stalls\",\"items\":[" + items + "]}");
        }
    }
}
