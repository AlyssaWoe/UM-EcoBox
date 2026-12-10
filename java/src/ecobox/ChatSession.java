package ecobox;

/** One Ask EcoBox conversation, owned by exactly one user. */
public class ChatSession {
    private final String sessionId;
    private final String userId;
    private String title;
    private final long createdAt;
    private long updatedAt;
    /** Compressed memory of the older part of the conversation. */
    private String summary;
    /** How many of the oldest live messages are already folded into the summary. */
    private int summarizedCount;

    public ChatSession(String sessionId, String userId, String title, long createdAt, long updatedAt,
                       String summary, int summarizedCount) {
        this.sessionId = sessionId;
        this.userId = userId;
        this.title = title;
        this.createdAt = createdAt;
        this.updatedAt = updatedAt;
        this.summary = summary == null ? "" : summary;
        this.summarizedCount = summarizedCount;
    }

    public String getSessionId() {
        return sessionId;
    }

    public String getUserId() {
        return userId;
    }

    public String getTitle() {
        return title;
    }

    public void setTitle(String title) {
        this.title = title;
    }

    public long getCreatedAt() {
        return createdAt;
    }

    public long getUpdatedAt() {
        return updatedAt;
    }

    public void touch(long time) {
        this.updatedAt = time;
    }

    public String getSummary() {
        return summary;
    }

    public int getSummarizedCount() {
        return summarizedCount;
    }

    public void setSummary(String summary, int summarizedCount) {
        this.summary = summary == null ? "" : summary;
        this.summarizedCount = summarizedCount;
    }

    public String toFileLine() {
        return TxtCodec.join(new String[] {sessionId, userId, title, String.valueOf(createdAt),
                String.valueOf(updatedAt), summary, String.valueOf(summarizedCount)});
    }

    public static ChatSession fromFileLine(String line) {
        String[] f = TxtCodec.split(line);
        if (f.length < 7) {
            return null;
        }
        return new ChatSession(f[0], f[1], f[2], TxtCodec.toLong(f[3]), TxtCodec.toLong(f[4]), f[5],
                (int) TxtCodec.toLong(f[6]));
    }
}
