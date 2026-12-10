package ecobox;

/**
 * Abstract parent of every Ask EcoBox tool (polymorphism: the agent only
 * knows AgentTool and calls run() on whichever tool the AI picked).
 *
 * Each subclass declares its name, a description and a JSON schema for the
 * AI model, who may use it (isAllowedFor), and validates its own arguments.
 * Tools read live data; the only tool that relates to a state change
 * (PrepareBorrowTool) just prepares it, and the student must tap Confirm.
 */
public abstract class AgentTool {
    public abstract String getName();

    public abstract String getDescription();

    /** JSON schema of the arguments, in OpenAI tool format. */
    public abstract String getParametersSchema();

    /** Status text shown while the tool runs, e.g. "Finding the nearest stall". */
    public abstract String getRunningLabel();

    /** Permission check, done by the backend before every call. Default: students only. */
    public boolean isAllowedFor(User user) {
        return user instanceof Student;
    }

    public abstract ToolResult run(AgentContext ctx, JsonValue args) throws ToolException;

    /** This tool in OpenAI "tools" format. */
    public String toToolJson() {
        return "{\"type\":\"function\",\"function\":{" + Json.field("name", getName()) + ","
                + Json.field("description", getDescription()) + ",\"parameters\":" + getParametersSchema() + "}}";
    }

    // --------------------------------------------------- argument validation

    /** Optional text argument, trimmed, control characters removed, at most maxLength. */
    protected static String optionalText(JsonValue args, String key, int maxLength) throws ToolException {
        JsonValue v = args.get(key);
        if (v.isNull()) {
            return "";
        }
        if (v.getType() != JsonValue.STRING) {
            throw new ToolException("TOOL_BAD_ARGS", "Argument '" + key + "' must be text.");
        }
        String text = v.asString("").replaceAll("[\\p{Cntrl}]", " ").trim();
        if (text.length() > maxLength) {
            throw new ToolException("TOOL_BAD_ARGS", "Argument '" + key + "' is too long (max " + maxLength + ").");
        }
        return text;
    }

    protected static String requiredText(JsonValue args, String key, int maxLength) throws ToolException {
        String text = optionalText(args, key, maxLength);
        if (text.isEmpty()) {
            throw new ToolException("TOOL_BAD_ARGS", "Argument '" + key + "' is required.");
        }
        return text;
    }

    /** Text argument that must be one of the allowed values. */
    protected static String choice(JsonValue args, String key, String[] allowed, String fallback) throws ToolException {
        String text = optionalText(args, key, 40).toLowerCase();
        if (text.isEmpty()) {
            return fallback;
        }
        for (int i = 0; i < allowed.length; i++) {
            if (allowed[i].equals(text)) {
                return text;
            }
        }
        throw new ToolException("TOOL_BAD_ARGS", "Argument '" + key + "' must be one of the allowed values.");
    }
}
