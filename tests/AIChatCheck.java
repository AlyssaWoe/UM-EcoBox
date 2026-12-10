package ecobox;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;

/** Runs the real agent with synthetic accounts in the test process's isolated directory. */
public class AIChatCheck {
    public static void main(String[] args) {
        EcoBoxManager manager = new EcoBoxManager();
        manager.load();
        manager.seedIfEmpty();
        Student user = new Student("CHAT-TEST", "Local Chat Test", "chat-test@siswa.um.edu.my", "KK9", 0, 0, 0, Student.STATUS_ACTIVE, null);
        manager.addUser(user);
        ByteArrayOutputStream output = new ByteArrayOutputStream();
        new EcoBoxAgent(manager).chat(user, "", "How long can I borrow an EcoBox, and how do I return it?", false, false, 0, 0, new AgentSink(output));
        String events = output.toString(StandardCharsets.UTF_8);
        String source = "";
        String status = "";
        int tools = 0;
        int characters = 0;
        boolean error = false;
        String errorMessage = "";
        for (String line : events.split("\n")) {
            JsonValue event = JsonValue.parse(line);
            String type = event.getString("type", "");
            if ("done".equals(type)) { source = event.getString("source", ""); status = event.getString("status", ""); }
            if ("tool".equals(type)) tools++;
            if ("delta".equals(type)) characters += event.getString("text", "").length();
            if ("error".equals(type)) { error = true; errorMessage = event.getString("message", ""); }
        }
        String expected = args.length == 0 ? "ai" : args[0];
        boolean success = "error".equals(expected) ? error && "ERROR".equals(status)
                : !error && expected.equals(source) && "OK".equals(status) && characters > 0;
        if (events.contains("fixture_signature")) throw new AssertionError("Provider metadata leaked to frontend events");
        System.out.println("{" + Json.field("passed", success) + "," + Json.field("source", source) + ","
                + Json.field("status", status) + "," + Json.field("error", errorMessage) + ",\"toolEvents\":" + tools + ",\"textCharacters\":" + characters + "}");
        if (!success) throw new AssertionError("Agent did not complete the expected workflow");
    }
}
