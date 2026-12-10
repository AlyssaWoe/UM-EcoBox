package ecobox;

/** Searches knowledge.txt so rules and answers can be cited by entry id. */
public class KnowledgeTool extends AgentTool {
    @Override
    public String getName() {
        return "search_knowledge";
    }

    @Override
    public String getDescription() {
        return "Search the EcoBox knowledge base (programme rules, deposit, photos, blocking, points, hygiene, "
                + "lost boxes, privacy, plastic-reduction tips). Cite the returned ids like [K03]. If nothing is "
                + "found, say you don't know instead of guessing.";
    }

    @Override
    public String getParametersSchema() {
        return "{\"type\":\"object\",\"properties\":{\"query\":{\"type\":\"string\",\"description\":"
                + "\"What to look up, in a few words.\"}},\"required\":[\"query\"]}";
    }

    @Override
    public String getRunningLabel() {
        return "Searching the EcoBox knowledge base";
    }

    @Override
    public boolean isAllowedFor(User user) {
        return user != null;
    }

    @Override
    public ToolResult run(AgentContext ctx, JsonValue args) throws ToolException {
        String query = requiredText(args, "query", 200);
        int[] hits = ctx.knowledge.search(query, 3);
        if (hits.length == 0) {
            return ToolResult.fail("NOT_FOUND", "The EcoBox knowledge base has nothing on that.", null);
        }
        StringBuilder items = new StringBuilder();
        StringBuilder summary = new StringBuilder();
        for (int i = 0; i < hits.length; i++) {
            int k = hits[i];
            items.append(i > 0 ? "," : "").append('{')
                    .append(Json.field("id", ctx.knowledge.getId(k))).append(',')
                    .append(Json.field("title", ctx.knowledge.getTitle(k))).append(',')
                    .append(Json.field("text", ctx.knowledge.getText(k))).append('}');
            if (i == 0) {
                summary.append(ctx.knowledge.getText(k)).append(" [").append(ctx.knowledge.getId(k)).append(']');
            }
        }
        String list = "[" + items + "]";
        return ToolResult.ok(summary.toString(), "{\"results\":" + list + "}", "{\"kind\":\"sources\",\"items\":" + list + "}");
    }
}
