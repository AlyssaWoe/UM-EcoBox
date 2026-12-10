package ecobox;

/**
 * Checks that a borrow would succeed and prepares a confirmation card. It
 * never changes data: the borrow only happens when the student taps Confirm,
 * which calls the normal /api/borrow route with all of its checks. This keeps
 * a manipulated prompt from ever borrowing a box on its own.
 */
public class PrepareBorrowTool extends AgentTool {
    @Override
    public String getName() {
        return "prepare_borrow";
    }

    @Override
    public String getDescription() {
        return "Prepare borrowing a specific box (code on the lid) at a stall. Checks the account, the box and the stall, "
                + "then shows a Confirm button. It does NOT borrow by itself; tell the student to pay the RM5 deposit at the "
                + "counter and tap Confirm.";
    }

    @Override
    public String getParametersSchema() {
        return "{\"type\":\"object\",\"properties\":{"
                + "\"box_code\":{\"type\":\"string\",\"description\":\"Full code on the lid, e.g. KK2-01.\"},"
                + "\"stall\":{\"type\":\"string\",\"description\":\"Stall name or zone the student is at. Empty = nearest to their GPS.\"}},"
                + "\"required\":[\"box_code\"]}";
    }

    @Override
    public String getRunningLabel() {
        return "Checking the box and stall";
    }

    @Override
    public ToolResult run(AgentContext ctx, JsonValue args) throws ToolException {
        Student s = ctx.student();
        String rawCode = requiredText(args, "box_code", 20);
        String stallName = optionalText(args, "stall", 60);
        synchronized (ctx.manager) {
            if ("UNASSIGNED".equals(s.getKkCode())) {
                return ToolResult.fail("KK_REQUIRED", "Select your residential college in Profile before borrowing.", null);
            }
            if (!s.canBorrow()) {
                return ToolResult.fail("ACCOUNT_BLOCKED", "Your account is blocked, so you can't borrow until the PIC ("
                        + ctx.manager.getPicContact() + ") confirms your overdue box is back.", null);
            }
            BorrowRecord open = ctx.manager.findOpenRecordForUser(s.getUserId());
            if (open != null) {
                return ToolResult.fail("BORROW_LIMIT", "You're already holding " + open.getContainerId()
                        + ". Return it first; it's one box per student.", MyBoxTool.boxCard(ctx, s, open));
            }
            String boxId = EcoBoxManager.normalizeContainerId(rawCode);
            Container box = boxId.isEmpty() ? null : ctx.manager.findContainerById(boxId);
            if (box == null) {
                return ToolResult.fail("CONTAINER_UNKNOWN", "\"" + AgentContext.clip(rawCode, 20)
                        + "\" is not an EcoBox code. Check the code printed on the lid.", null);
            }
            if (!box.isAvailable()) {
                return ToolResult.fail("CONTAINER_UNAVAILABLE", boxId + " is already checked out. Ask the stall for another box.", null);
            }
            LocationNode stall = null;
            if (!stallName.isEmpty()) {
                CampusPlaces.Place p = CampusPlaces.resolve(ctx.manager, stallName);
                stall = p == null ? null : p.stall;
                if (stall == null) {
                    return ToolResult.fail("NOT_FOUND", "There is no EcoBox stall called \"" + AgentContext.clip(stallName, 40) + "\".", null);
                }
            } else if (ctx.hasGps && CampusPlaces.isOnCampus(ctx.gpsLat, ctx.gpsLng)) {
                stall = ctx.manager.findNearestLocation(ctx.gpsLat, ctx.gpsLng, false);
            }
            if (stall == null) {
                return ToolResult.fail("NEED_STALL", boxId + " is available. Which stall are you at?",
                        ctx.locationRequestCard("Which stall are you borrowing " + boxId + " from?"));
            }
            if (!stall.getLocId().equals(box.getHubLocId()) || stall.getAvailableStock() <= 0) {
                return ToolResult.fail("WRONG_HUB", "That container is not available at the selected KK hub. Check the code and choose the hub shown on the map.", null);
            }
            long due = EcoBoxManager.nowSeconds() + EcoBoxManager.BORROW_HOURS * 3600L;
            String card = "{\"kind\":\"confirm_borrow\"," + Json.field("containerId", boxId) + ","
                    + Json.field("locId", stall.getLocId()) + "," + Json.field("stallName", stall.getName()) + ","
                    + Json.field("stock", stall.getAvailableStock()) + "," + Json.field("depositRm", EcoBoxManager.DEPOSIT_RM) + ","
                    + Json.field("dueAt", AgentContext.clockAt(due)) + "}";
            String summary = boxId + " is available at " + stall.getName() + ". Pay the RM" + EcoBoxManager.DEPOSIT_RM
                    + " deposit at the counter, then tap Confirm to start your 3-day window (due " + AgentContext.clockAt(due)
                    + "). Nothing is borrowed until you confirm.";
            return ToolResult.ok(summary, card, card);
        }
    }
}
