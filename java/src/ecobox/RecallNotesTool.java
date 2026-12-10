package ecobox;

/** Reads back what the student asked EcoBox to remember. */
public class RecallNotesTool extends AgentTool {
    @Override
    public String getName() {
        return "recall_notes";
    }

    @Override
    public String getDescription() {
        return "Look up notes the student previously asked you to remember (preferences, plans, reminders). "
                + "Give a query to find related notes, or leave it empty for the latest ones.";
    }

    @Override
    public String getParametersSchema() {
        return "{\"type\":\"object\",\"properties\":{\"query\":{\"type\":\"string\"}}}";
    }

    @Override
    public String getRunningLabel() {
        return "Looking through your memory";
    }

    @Override
    public ToolResult run(AgentContext ctx, JsonValue args) throws ToolException {
        String query = optionalText(args, "query", 200);
        MemoryNote[] found = query.isEmpty() ? ctx.memory.notesFor(ctx.user.getUserId())
                : ctx.memory.searchNotes(ctx.user.getUserId(), query, 5);
        if (found.length == 0 && !query.isEmpty()) {
            found = ctx.memory.notesFor(ctx.user.getUserId());
        }
        if (found.length == 0) {
            return ToolResult.ok("You haven't asked me to remember anything yet.", "{\"notes\":[]}",
                    "{\"kind\":\"notes\",\"items\":[]}");
        }
        StringBuilder items = new StringBuilder();
        StringBuilder summary = new StringBuilder("You asked me to remember: ");
        int n = Math.min(found.length, 5);
        for (int i = 0; i < n; i++) {
            items.append(i > 0 ? "," : "").append('{')
                    .append(Json.field("noteId", found[i].getNoteId())).append(',')
                    .append(Json.field("noteKind", found[i].getKind())).append(',')
                    .append(Json.field("text", found[i].getText())).append(',')
                    .append(Json.field("time", found[i].getTime())).append('}');
            summary.append(i > 0 ? "; " : "").append('"').append(found[i].getText()).append('"');
        }
        summary.append('.');
        return ToolResult.ok(summary.toString(), "{\"notes\":[" + items + "]}", "{\"kind\":\"notes\",\"items\":[" + items + "]}");
    }
}
