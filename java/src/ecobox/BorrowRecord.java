package ecobox;

/**
 * One borrow-return lifecycle for a container. Timestamps are epoch seconds
 * so the record stays easy to parse from records.txt.
 */
public class BorrowRecord {
    public static final String STATUS_BORROWING = "BORROWING";
    public static final String STATUS_RETURNED = "RETURNED";
    public static final String STATUS_OVERDUE_RESOLVED = "OVERDUE_RESOLVED";
    public static final String STATUS_LEGACY_ARCHIVED = "LEGACY_ARCHIVED";

    private String recordId;
    private String userId;
    private String containerId;
    private String borrowLocId;
    private String returnLocId;
    private long borrowTime;
    private long dueTime;
    private long returnTime;
    private String photoHash;
    private String status;

    public BorrowRecord(String recordId, String userId, String containerId,
                        String borrowLocId, String returnLocId, long borrowTime,
                        long dueTime, long returnTime, String photoHash, String status) {
        this.recordId = recordId;
        this.userId = userId;
        this.containerId = containerId;
        this.borrowLocId = borrowLocId;
        this.returnLocId = returnLocId;
        this.borrowTime = borrowTime;
        this.dueTime = dueTime;
        this.returnTime = returnTime;
        this.photoHash = photoHash;
        this.status = status;
    }

    public String getRecordId() {
        return recordId;
    }

    public String getUserId() {
        return userId;
    }

    public String getContainerId() {
        return containerId;
    }

    public String getBorrowLocId() {
        return borrowLocId;
    }

    public String getReturnLocId() {
        return returnLocId;
    }

    public long getBorrowTime() {
        return borrowTime;
    }

    public long getDueTime() {
        return dueTime;
    }

    public long getReturnTime() {
        return returnTime;
    }

    public String getPhotoHash() {
        return photoHash;
    }

    public String getStatus() {
        return status;
    }

    public boolean isOpen() {
        return STATUS_BORROWING.equals(status);
    }

    public boolean isArchived() { return STATUS_LEGACY_ARCHIVED.equals(status); }

    /** A physical return counts even when the committee resolved an overdue loan. */
    public boolean isCompletedReturn() {
        return returnTime > 0 && (STATUS_RETURNED.equals(status) || STATUS_OVERDUE_RESOLVED.equals(status));
    }

    void migrateReferences(String box, String borrowedAt, String returnedAt) {
        containerId = box; borrowLocId = borrowedAt; returnLocId = returnedAt;
    }

    void archiveLegacy() { status = STATUS_LEGACY_ARCHIVED; }

    /** True when the box came back through a self-return before the due time. */
    public boolean isOnTimeReturn() {
        return STATUS_RETURNED.equals(status) && returnTime > 0 && returnTime <= dueTime;
    }

    /** True when the day-10 limit has passed and the account should block. */
    public boolean isBlockingOverdue(long now) {
        return isOpen() && now - borrowTime >= EcoBoxManager.BLOCK_AFTER_HOURS * 3600L;
    }

    public void markReturned(long time, String returnLocId, String photoHash) {
        this.returnTime = time;
        this.returnLocId = returnLocId;
        this.photoHash = photoHash;
        this.status = STATUS_RETURNED;
    }

    public void markOverdueResolved(long time, String handledBy) {
        this.returnTime = time;
        this.returnLocId = handledBy;
        this.status = STATUS_OVERDUE_RESOLVED;
    }

    /** One pipe-delimited line written to records.txt. */
    public String toFileLine() {
        return recordId + "|" + userId + "|" + containerId + "|" + borrowLocId + "|"
                + returnLocId + "|" + borrowTime + "|" + dueTime + "|" + returnTime + "|"
                + photoHash + "|" + status;
    }
}
