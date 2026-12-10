package ecobox;

/**
 * One reminder or overdue-warning email for an open borrow. A Reminder is
 * built fresh from the live record each time the queue is asked for it, so the
 * due date, days left and overdue count are always current.
 */
public class Reminder {
    public static final String KIND_REMINDER = "REMINDER";
    public static final String KIND_WARNING = "WARNING";
    public static final String KIND_FINAL_WARNING = "FINAL_WARNING";

    private final String recordId;
    private final String userId;
    private final String studentName;
    private final String email;
    private final String containerId;
    /** Day of the loan: 1-3 reminders, then a warning every day from day 4 (day 10 is the last). */
    private final int loanDay;
    private final String kind;
    private final String subject;
    private final String body;
    private final long scheduledAt;
    private final int overdueDays;

    public Reminder(String recordId, String userId, String studentName, String email,
                    String containerId, int loanDay, String kind, String subject,
                    String body, long scheduledAt, int overdueDays) {
        this.recordId = recordId;
        this.userId = userId;
        this.studentName = studentName;
        this.email = email;
        this.containerId = containerId;
        this.loanDay = loanDay;
        this.kind = kind;
        this.subject = subject;
        this.body = body;
        this.scheduledAt = scheduledAt;
        this.overdueDays = overdueDays;
    }

    public String getRecordId() {
        return recordId;
    }

    public String getUserId() {
        return userId;
    }

    public String getStudentName() {
        return studentName;
    }

    public String getEmail() {
        return email;
    }

    public String getContainerId() {
        return containerId;
    }

    public int getLoanDay() {
        return loanDay;
    }

    public String getKind() {
        return kind;
    }

    public String getSubject() {
        return subject;
    }

    public String getBody() {
        return body;
    }

    public long getScheduledAt() {
        return scheduledAt;
    }

    public int getOverdueDays() {
        return overdueDays;
    }

    public boolean isWarning() {
        return KIND_WARNING.equals(kind) || KIND_FINAL_WARNING.equals(kind);
    }
}