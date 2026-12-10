package ecobox;

/**
 * Reads the colleges on the campus map, with borrowed/returned counts
 * grouped from the records by each student's kkCode and crown ranks for the
 * three most active. Lets the agent answer map questions from real data.
 */
public class CollegesTool extends AgentTool {
    @Override
    public String getName() {
        return "get_colleges";
    }

    @Override
    public String getDescription() {
        return "Show the colleges on the campus map with each kkCode's borrowed and returned counts and the gold, "
                + "silver and bronze crown ranks. Use it for questions about colleges, KK activity, crowns, "
                + "the top of the map or where a KK sits.";
    }

    @Override
    public String getParametersSchema() {
        return "{\"type\":\"object\",\"properties\":{}}";
    }

    @Override
    public String getRunningLabel() {
        return "Reading the KK map";
    }

    @Override
    public ToolResult run(AgentContext ctx, JsonValue args) {
        synchronized (ctx.manager) {
            int n = CampusPlaces.collegeCount();
            int[] borrowed = new int[n];
            int[] returned = new int[n];
            int[] members = new int[n];
            ctx.manager.buildKkActivity(borrowed, returned, members);
            int[] ranks = ctx.manager.kkRanks(borrowed, returned);
            String[] medal = {"gold", "silver", "bronze"};
            String[] top = new String[4];
            StringBuilder items = new StringBuilder("[");
            int listed = 0;
            for (int i = 0; i < n; i++) {
                if (listed > 0) {
                    items.append(',');
                }
                listed++;
                items.append('{')
                        .append(Json.field("code", CampusPlaces.collegeShort(i))).append(',')
                        .append(Json.field("short", CampusPlaces.collegeShort(i))).append(',')
                        .append(Json.field("name", CampusPlaces.collegeName(i))).append(',')
                        .append(Json.field("lat", CampusPlaces.collegeLat(i))).append(',')
                        .append(Json.field("lng", CampusPlaces.collegeLng(i))).append(',')
                        .append(Json.field("borrowed", borrowed[i])).append(',')
                        .append(Json.field("returned", returned[i])).append(',')
                        .append(Json.field("members", members[i])).append(',')
                        .append(Json.field("rank", ranks[i]))
                        .append('}');
                if (ranks[i] >= 1 && ranks[i] <= 3) {
                    top[ranks[i]] = medal[ranks[i] - 1] + " crown " + CampusPlaces.collegeShort(i)
                            + " (" + borrowed[i] + " borrowed, " + returned[i] + " returned)";
                }
            }
            items.append(']');
            if (listed == 0) {
                return ToolResult.fail("NO_COLLEGES", "No KK activity has been recorded yet.", null);
            }
            StringBuilder crowns = new StringBuilder();
            for (int r = 1; r <= 3; r++) {
                if (top[r] == null) {
                    continue;
                }
                if (crowns.length() > 0) {
                    crowns.append("; ");
                }
                crowns.append(top[r]);
            }
            String summary = "Top colleges by activity: " + crowns + ". Counts come from the EcoBox records, grouped "
                    + "by each student's kkCode. Tap a KK on the map to see its borrowed and returned counts.";
            String card = "{\"kind\":\"colleges\",\"items\":" + items + "}";
            return ToolResult.ok(summary, card, card);
        }
    }
}
