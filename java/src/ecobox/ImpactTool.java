package ecobox;

/** Points, level, plastic saved, streak and the kkCode's league position. */
public class ImpactTool extends AgentTool {
    @Override
    public String getName() {
        return "get_my_impact";
    }

    @Override
    public String getDescription() {
        return "Get the student's points, level, points to the next level, on-time streak, plastic saved and their "
                + "kkCode's position in the College Green League.";
    }

    @Override
    public String getParametersSchema() {
        return "{\"type\":\"object\",\"properties\":{}}";
    }

    @Override
    public String getRunningLabel() {
        return "Adding up your impact";
    }

    @Override
    public ToolResult run(AgentContext ctx, JsonValue args) {
        Student s = ctx.student();
        synchronized (ctx.manager) {
            int rank = ctx.manager.getKkRank(s);
            int streak = ctx.manager.countOnTimeStreak(s.getUserId());
            String[] names = new String[EcoBoxManager.MAX_USERS];
            int[] returns = new int[EcoBoxManager.MAX_USERS];
            int[] members = new int[EcoBoxManager.MAX_USERS];
            int count = ctx.manager.buildKkLeague(names, returns, members);
            String leader = count > 0 ? names[0] : "";
            String card = "{\"kind\":\"impact\"," + Json.field("points", s.getRewardPoints()) + ","
                    + Json.field("tier", s.getTierName()) + "," + Json.field("toNext", s.getPointsToNextTier()) + ","
                    + Json.field("plasticG", s.getPlasticSavedG()) + "," + Json.field("cycles", s.getTotalCycles()) + ","
                    + Json.field("streak", streak) + "," + Json.field("kkCode", s.getKkCode()) + ","
                    + Json.field("rank", rank) + "," + Json.field("leagueSize", count) + ","
                    + Json.field("leader", leader) + "}";
            String summary = "You have " + s.getRewardPoints() + " points (" + s.getTierName()
                    + (s.getPointsToNextTier() > 0 ? ", " + s.getPointsToNextTier() + " to the next level" : "")
                    + "), " + s.getTotalCycles() + " on-time returns and " + s.getPlasticSavedG()
                    + " g of plastic kept out of the bin. On-time streak: " + streak + "."
                    + (rank > 0 ? " " + s.getKkCode() + " is #" + rank + " of " + count + " in the Green League." : "");
            return ToolResult.ok(summary, card, card);
        }
    }
}
