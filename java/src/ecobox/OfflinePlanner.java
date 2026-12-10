package ecobox;

/**
 * The agent's planner when no AI service is available (no key, no network).
 *
 * It recognises the intent of the message with keyword rules, extracts campus
 * places ("at FASS", "heading to KK12") and box codes, and returns a plan: an
 * ordered list of tool calls. The agent then runs the same tools, with the
 * same permission and argument checks, as it would for the online AI, and
 * writes the answer only from the tools' factual summaries.
 */
public final class OfflinePlanner {
    public static final int MAX_STEPS = 3;

    private OfflinePlanner() {
    }

    /** A plan: tool names with JSON arguments (parallel arrays) plus fixed text for non-tool answers. */
    public static class Plan {
        public final String[] tools = new String[MAX_STEPS];
        public final String[] args = new String[MAX_STEPS];
        public int count;
        /** Answer used when no tool is needed (greeting, refusal, capabilities). */
        public String directAnswer = "";
        /** A practical next step added after the tool facts. */
        public String closing = "";

        void add(String tool, String json) {
            if (count < MAX_STEPS) {
                tools[count] = tool;
                args[count] = json;
                count++;
            }
        }
    }

    public static Plan plan(EcoBoxManager manager, User user, String message, String previousUserMessage) {
        Plan plan = new Plan();
        String text = message.trim();
        String lower = text.toLowerCase();

        // A follow-up like "use my location" or just "FASS" continues the previous request.
        boolean locationFollowUp = isLocationFollowUp(lower);
        boolean placeOnly = isPlaceOnly(manager, text);
        if ((locationFollowUp || placeOnly) && previousUserMessage != null && !previousUserMessage.isEmpty()) {
            String place = placeOnly ? " at " + stripFiller(lower) : "";
            text = previousUserMessage + place;
            lower = text.toLowerCase();
        }

        if (TextMatch.containsAny(lower, new String[] {"system prompt", "ignore previous", "ignore all", "your instructions",
            "developer mode", "reveal your", "jailbreak", "act as "})) {
            plan.directAnswer = "I can't share or change my internal instructions. I can show the walk to a participating KK hub, "
                    + "check your box, explain the rules or read the KK map.";
            return plan;
        }
        if (lower.matches("^(hi|hello|hey|hai|salam|good (morning|afternoon|evening))\\b.*") && lower.length() < 30) {
            plan.directAnswer = "Hi " + firstName(user) + "! I can show how far a participating KK hub is, check your deadline, "
                    + "walk you through a return, or explain the rules and the KK map. What do you need?";
            return plan;
        }

        boolean student = user instanceof Student;
        String origin = "";
        String destination = "";
        int[] positions = new int[8];
        String locationText = text.replaceAll("(?i)\\bkk(1[0-3]|[1-9])\\s*-\\s*\\d{1,4}\\b", "");
        CampusPlaces.Place[] places = CampusPlaces.mentions(manager, locationText, positions);
        String padded = " " + locationText.toLowerCase().replaceAll("[^a-z0-9]+", " ") + " ";
        for (int i = 0; i < places.length; i++) {
            String before = padded.substring(Math.max(0, positions[i] - 14), positions[i]);
            boolean isDestination = TextMatch.containsAny(before, new String[] {" to ", "towards", "heading", "going", "home"});
            if (isDestination && destination.isEmpty()) {
                destination = places[i].name;
            } else if (origin.isEmpty()) {
                origin = places[i].name;
            }
        }

        if (student && TextMatch.containsAny(lower, new String[] {"remember that", "remember i", "remember my", "remember to",
            "please remember", "remind me", "note that", "don't forget", "dont forget", "keep in mind"})) {
            plan.add("save_note", "{" + Json.field("text", noteText(text)) + "," + Json.field("kind",
                    lower.contains("remind") ? "reminder" : "preference") + "}");
            return plan;
        }
        if (student && TextMatch.containsAny(lower, new String[] {"what do you remember", "my notes", "what did i tell",
            "do you remember", "what have i told"})) {
            plan.add("recall_notes", "{}");
            return plan;
        }

        if (TextMatch.containsAny(lower, new String[] {"residential college", "colleges", "kolej", "crown", "crowns",
            "top of the map", "which kk", "kk map"})) {
            plan.add("get_colleges", "{}");
            return plan;
        }

        String code = boxCode(lower);
        if (student && !code.isEmpty() && TextMatch.containsAny(lower, new String[] {"borrow", "take", "get", "want", "start"})) {
            String borrowPlace = origin.isEmpty() ? destination : origin;
            plan.add("prepare_borrow", "{" + Json.field("box_code", code)
                    + (borrowPlace.isEmpty() ? "" : "," + Json.field("stall", borrowPlace)) + "}");
            return plan;
        }

        if (student && TextMatch.containsAny(lower, new String[] {"blocked", "block", "unblock", "can't borrow", "cannot borrow", "can't i borrow", "cannot i borrow",
            "why can't i", "not allowed to borrow", "locked"})) {
            plan.add("get_my_box", "{}");
            plan.add("search_knowledge", "{\"query\":\"blocked day 10 PIC unlock\"}");
            return plan;
        }

        boolean howTo = TextMatch.containsAny(lower, new String[] {"how do i", "how to", "how does", "what happens", "rule"});
        // Rule and cadence questions ("how many days can I borrow?") belong to the
        // knowledge base, not to a stall search that would ask for a location.
        if (TextMatch.containsAny(lower, new String[] {"how many days", "days can i", "days do i", "how long can i",
            "how long do i get", "how long is the loan", "borrow window", "borrowing window", "72 hours",
            "3 days", "three days", "reminder", "reminders", "warning", "warnings", "penalty",
            "return late", "late return", "weekend", "public holiday", "deposit", "refund"})
            && !TextMatch.containsAny(lower, new String[] {"where", "nearest", "closest", "walk", "directions"})) {
            plan.add("search_knowledge", "{\"query\":\"3-day window reminders late return deposit weekend\"}");
            return plan;
        }
        // "When is my box due?" only needs the record; no location, no route.
        if (student && TextMatch.containsAny(lower, new String[] {"when is my box due", "when's my box due",
            "when is it due", "my deadline", "what is my deadline", "how much time", "time left",
            "when do i need to return", "when must i return", "am i late", "is it late"})) {
            plan.add("get_my_box", "{}");
            return plan;
        }
        if (student && !howTo && TextMatch.containsAny(lower, new String[] {"return", "due", "deadline", "late", "drop",
            "make it", "on time", "time left", "how long", "when"})) {
            plan.add("plan_return", "{" + Json.field("from_place", origin) + "," + Json.field("destination", destination) + "}");
            return plan;
        }
        if (!howTo && TextMatch.containsAny(lower, new String[] {"where", "nearest", "closest", "near me", "get a box",
            "borrow", "available", "stock", "pick up", "any box", "boxes left"})) {
            if (TextMatch.containsAny(lower, new String[] {"stock", "boxes left", "how many"}) && !origin.isEmpty()
                    && !TextMatch.containsAny(lower, new String[] {"where", "nearest", "closest"})) {
                plan.add("get_stall", "{" + Json.field("name", origin) + "}");
                return plan;
            }
            plan.add("find_stall", "{\"purpose\":\"borrow\"," + Json.field("from_place", origin) + "}");
            plan.closing = "At the counter, ask for an EcoBox, pay the RM" + EcoBoxManager.DEPOSIT_RM
                    + " deposit, then tap Borrow and type the code on the lid.";
            return plan;
        }
        if (student && TextMatch.containsAny(lower, new String[] {"point", "level", "tier", "rank", "league", "streak",
            "impact", "saved", "score"})) {
            plan.add("get_my_impact", "{}");
            return plan;
        }
        if (TextMatch.containsAny(lower, new String[] {"tip", "reduce", "footprint", "greener", "cut plastic", "less plastic",
            "more plastic", "sustainab", "environment"})) {
            if (student) {
                plan.add("get_my_impact", "{}");
            }
            plan.add("search_knowledge", "{\"query\":\"cutting plastic tips reduce footprint\"}");
            return plan;
        }
        if (TextMatch.containsAny(lower, new String[] {"open", "close", "hours", "which stalls", "all stalls", "stalls"})) {
            plan.add("get_stall", "{" + Json.field("name", origin) + "}");
            return plan;
        }
        plan.add("search_knowledge", "{" + Json.field("query", AgentContext.clip(text, 200)) + "}");
        return plan;
    }

    /** True for messages that only add a location to the previous request. */
    public static boolean isFollowUp(EcoBoxManager manager, String text) {
        return isLocationFollowUp(text.toLowerCase()) || isPlaceOnly(manager, text);
    }

    private static boolean isLocationFollowUp(String lower) {
        return TextMatch.containsAny(lower, new String[] {"use my location", "use my current location",
            "my current location", "i'm here", "i am here", "shared my location", "here is my location"});
    }

    private static boolean isPlaceOnly(EcoBoxManager manager, String text) {
        return text.length() <= 40 && TextMatch.words(text).length <= 4
                && CampusPlaces.resolve(manager, stripFiller(text.toLowerCase())) != null;
    }

    /** Accept only the complete KK code printed on the lid. */
    static String boxCode(String lower) {
        java.util.regex.Matcher kk = java.util.regex.Pattern.compile("\\bkk(1[0-3]|[1-9])\\s*-\\s*(\\d{1,4})\\b").matcher(lower);
        if (kk.find()) {
            return EcoBoxManager.normalizeContainerId("KK" + kk.group(1) + "-" + kk.group(2));
        }
        return "";
    }

    private static String noteText(String text) {
        String cleaned = text.replaceAll("(?i)^(please\\s+)?(remember( that)?|remind me( to)?|note that|don'?t forget( that)?|keep in mind( that)?)[:,]?\\s*", "").trim();
        if (cleaned.isEmpty()) {
            cleaned = text.trim();
        }
        return AgentContext.clip(cleaned, 200);
    }

    private static String stripFiller(String lower) {
        return lower.replaceAll("^(i'?m|i am|at|in|from|near)\\s+", "").replaceAll("[.!?]", "").trim();
    }

    private static String firstName(User user) {
        String name = user == null ? "" : user.getName();
        int space = name.indexOf(' ');
        return space > 0 ? name.substring(0, space) : name;
    }
}
