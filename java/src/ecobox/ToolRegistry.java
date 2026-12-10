package ecobox;

/** The fixed set of tools the agent may use, kept in one array. */
public class ToolRegistry {
    private final AgentTool[] tools = {
        new FindStallTool(),
        new PlanReturnTool(),
        new MyBoxTool(),
        new StallInfoTool(),
        new KnowledgeTool(),
        new ImpactTool(),
        new CollegesTool(),
        new PrepareBorrowTool(),
        new SaveNoteTool(),
        new RecallNotesTool()
    };

    public AgentTool find(String name) {
        for (int i = 0; i < tools.length; i++) {
            if (tools[i].getName().equals(name)) {
                return tools[i];
            }
        }
        return null;
    }

    /** OpenAI "tools" array containing only what this user is allowed to call. */
    public String toolsJsonFor(User user) {
        StringBuilder sb = new StringBuilder("[");
        boolean first = true;
        for (int i = 0; i < tools.length; i++) {
            if (tools[i].isAllowedFor(user)) {
                sb.append(first ? "" : ",").append(tools[i].toToolJson());
                first = false;
            }
        }
        return sb.append(']').toString();
    }
}
