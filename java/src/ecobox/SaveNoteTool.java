package ecobox;

/** Long-term memory: stores a preference, plan or reminder the student explicitly asked to keep. */
public class SaveNoteTool extends AgentTool {
    @Override
    public String getName() {
        return "save_note";
    }

    @Override
    public String getDescription() {
        return "Save a short note to the student's long-term memory, ONLY when they explicitly ask you to remember "
                + "something (e.g. 'remember I usually eat at FSKTM'). Never store passwords, card numbers or IC numbers.";
    }

    @Override
    public String getParametersSchema() {
        return "{\"type\":\"object\",\"properties\":{"
                + "\"text\":{\"type\":\"string\",\"description\":\"The fact to remember, in the student's words, max 200 characters.\"},"
                + "\"kind\":{\"type\":\"string\",\"enum\":[\"preference\",\"plan\",\"reminder\"]}},"
                + "\"required\":[\"text\"]}";
    }

    @Override
    public String getRunningLabel() {
        return "Saving to your memory";
    }

    @Override
    public ToolResult run(AgentContext ctx, JsonValue args) throws ToolException {
        String text = requiredText(args, "text", 200);
        String kind = choice(args, "kind", new String[] {"preference", "plan", "reminder"}, "preference");
        if (looksSensitive(text)) {
            return ToolResult.fail("SENSITIVE", "I won't store passwords, card numbers, IC numbers or similar secrets.", null);
        }
        MemoryNote note = ctx.memory.addNote(ctx.user.getUserId(), kind, text);
        String card = "{\"kind\":\"note\"," + Json.field("noteId", note.getNoteId()) + ","
                + Json.field("noteKind", kind) + "," + Json.field("text", text) + "}";
        return ToolResult.ok("Saved to your memory: \"" + text + "\".", card, card);
    }

    /** Rejects secrets: password-like phrases, long digit runs (card / IC / phone-like numbers). */
    static boolean looksSensitive(String text) {
        String lower = text.toLowerCase();
        if (TextMatch.containsAny(lower, new String[] {"password", "passcode", "pin number", "cvv", "otp", "kata laluan"})) {
            return true;
        }
        int run = 0;
        for (int i = 0; i < text.length(); i++) {
            char c = text.charAt(i);
            if (Character.isDigit(c)) {
                run++;
                if (run >= 9) {
                    return true;
                }
            } else if (c != ' ' && c != '-') {
                run = 0;
            }
        }
        return false;
    }
}
