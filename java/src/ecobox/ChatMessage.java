package ecobox;

/** One message in a conversation. Assistant messages also keep the tool cards shown with them. */
public class ChatMessage {
    public static final String ROLE_USER = "user";
    public static final String ROLE_ASSISTANT = "assistant";

    public static final String STATUS_OK = "OK";
    public static final String STATUS_STREAMING = "STREAMING";
    public static final String STATUS_STOPPED = "STOPPED";
    public static final String STATUS_ERROR = "ERROR";
    /** Replaced by "Regenerate"; kept in the file for the audit trail but never shown or sent to the AI. */
    public static final String STATUS_REPLACED = "REPLACED";

    private final String messageId;
    private final String sessionId;
    private final String userId;
    private final String role;
    private String status;
    private final long time;
    private String content;
    /** JSON array of the tool result cards (route, stall list, ...), for re-showing history. */
    private String cardsJson;
    /** Short plain-text trace of tool calls, used as memory for later turns. */
    private String toolTrace;

    public ChatMessage(String messageId, String sessionId, String userId, String role, String status,
                       long time, String content, String cardsJson, String toolTrace) {
        this.messageId = messageId;
        this.sessionId = sessionId;
        this.userId = userId;
        this.role = role;
        this.status = status;
        this.time = time;
        this.content = content == null ? "" : content;
        this.cardsJson = cardsJson == null || cardsJson.isEmpty() ? "[]" : cardsJson;
        this.toolTrace = toolTrace == null ? "" : toolTrace;
    }

    public String getMessageId() {
        return messageId;
    }

    public String getSessionId() {
        return sessionId;
    }

    public String getUserId() {
        return userId;
    }

    public String getRole() {
        return role;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public long getTime() {
        return time;
    }

    public String getContent() {
        return content;
    }

    public void setContent(String content) {
        this.content = content == null ? "" : content;
    }

    public String getCardsJson() {
        return cardsJson;
    }

    public void setCardsJson(String cardsJson) {
        this.cardsJson = cardsJson == null || cardsJson.isEmpty() ? "[]" : cardsJson;
    }

    public String getToolTrace() {
        return toolTrace;
    }

    public void setToolTrace(String toolTrace) {
        this.toolTrace = toolTrace == null ? "" : toolTrace;
    }

    public boolean isUser() {
        return ROLE_USER.equals(role);
    }

    /** Visible in the chat and usable as context (not replaced). */
    public boolean isLive() {
        return !STATUS_REPLACED.equals(status);
    }

    public String toFileLine() {
        return TxtCodec.join(new String[] {messageId, sessionId, userId, role, status, String.valueOf(time),
                content, cardsJson, toolTrace});
    }

    public static ChatMessage fromFileLine(String line) {
        String[] f = TxtCodec.split(line);
        if (f.length < 9) {
            return null;
        }
        return new ChatMessage(f[0], f[1], f[2], f[3], f[4], TxtCodec.toLong(f[5]), f[6], f[7], f[8]);
    }
}
