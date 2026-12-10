package ecobox;

/** The student's account and current box: what they hold, when it is due, and whether they are blocked. */
public class MyBoxTool extends AgentTool {
    @Override
    public String getName() {
        return "get_my_box";
    }

    @Override
    public String getDescription() {
        return "Get the student's account status and the box they are holding: box code, where it was borrowed, "
                + "due time, time left and whether the account is blocked.";
    }

    @Override
    public String getParametersSchema() {
        return "{\"type\":\"object\",\"properties\":{}}";
    }

    @Override
    public String getRunningLabel() {
        return "Checking your box";
    }

    @Override
    public ToolResult run(AgentContext ctx, JsonValue args) {
        Student s = ctx.student();
        synchronized (ctx.manager) {
            BorrowRecord open = ctx.manager.findOpenRecordForUser(s.getUserId());
            String card = boxCard(ctx, s, open);
            boolean blocked = Student.STATUS_BLOCKED.equals(s.getStatus());
            String summary;
            if (open == null) {
                summary = blocked ? "Your account is blocked. Contact the PIC (" + ctx.manager.getPicContact() + ")."
                        : "You aren't holding a container. You can borrow one at the " + EcoBoxManager.HUB_LOCATION_NAME + " hub.";
            } else {
                long left = open.getDueTime() - EcoBoxManager.nowSeconds();
                LocationNode from = ctx.manager.findLocationById(open.getBorrowLocId());
                summary = "You're holding " + open.getContainerId() + " from "
                        + (from == null ? open.getBorrowLocId() : from.getName()) + ". "
                        + (left > 0 ? "It's due at " + AgentContext.clockAt(open.getDueTime()) + " (in "
                        + EcoBoxManager.formatDuration(left) + ")."
                        : "It was due at " + AgentContext.clockAt(open.getDueTime()) + " and is "
                        + EcoBoxManager.formatDuration(-left) + " late.")
                        + (blocked ? " Your account is blocked: bring the box to the PIC (" + ctx.manager.getPicContact() + ")." : "");
            }
            return ToolResult.ok(summary, card, card);
        }
    }

    /** Card describing the box; caller holds the manager lock. */
    static String boxCard(AgentContext ctx, Student s, BorrowRecord open) {
        StringBuilder sb = new StringBuilder("{\"kind\":\"box\",");
        sb.append(Json.field("accountStatus", s.getStatus())).append(',');
        sb.append(Json.field("holding", open != null));
        if (open != null) {
            long now = EcoBoxManager.nowSeconds();
            LocationNode from = ctx.manager.findLocationById(open.getBorrowLocId());
            long blockTime = open.getBorrowTime() + EcoBoxManager.BLOCK_AFTER_HOURS * 3600L;
            String state = Student.STATUS_BLOCKED.equals(s.getStatus()) ? "BLOCKED"
                    : now > open.getDueTime() ? "LATE" : "ON_TIME";
            sb.append(',').append(Json.field("containerId", open.getContainerId()))
                    .append(',').append(Json.field("borrowedAt", from == null ? open.getBorrowLocId() : from.getName()))
                    .append(',').append(Json.field("borrowTime", open.getBorrowTime()))
                    .append(',').append(Json.field("dueTime", open.getDueTime()))
                    .append(',').append(Json.field("blockTime", blockTime))
                    .append(',').append(Json.field("state", state));
        }
        sb.append(',').append(Json.field("picPhone", ctx.manager.getPicContact()));
        return sb.append('}').toString();
    }
}
