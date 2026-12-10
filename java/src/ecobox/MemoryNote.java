package ecobox;

/** Something the student asked EcoBox to remember (a preference, a plan or a reminder). */
public class MemoryNote {
    private final String noteId;
    private final String userId;
    private final long time;
    private final String kind;
    private final String text;

    public MemoryNote(String noteId, String userId, long time, String kind, String text) {
        this.noteId = noteId;
        this.userId = userId;
        this.time = time;
        this.kind = kind;
        this.text = text;
    }

    public String getNoteId() {
        return noteId;
    }

    public String getUserId() {
        return userId;
    }

    public long getTime() {
        return time;
    }

    public String getKind() {
        return kind;
    }

    public String getText() {
        return text;
    }

    public String toFileLine() {
        return TxtCodec.join(new String[] {noteId, userId, String.valueOf(time), kind, text});
    }

    public static MemoryNote fromFileLine(String line) {
        String[] f = TxtCodec.split(line);
        if (f.length < 5) {
            return null;
        }
        return new MemoryNote(f[0], f[1], TxtCodec.toLong(f[2]), f[3], f[4]);
    }
}
