package ecobox;

/**
 * One physical reusable container. The id is printed on the lid (KK1-07).
 * Containers are either AVAILABLE or IN_USE, and count their finished cycles.
 */
public class Container {
    public static final String STATUS_AVAILABLE = "AVAILABLE";
    public static final String STATUS_IN_USE = "IN_USE";

    private String containerId;
    private String status;
    private int totalCycles;
    private String hubLocId = "";
    public static final String STATUS_WITHDRAWN = "WITHDRAWN";

    public Container(String containerId, String status, int totalCycles) {
        this.containerId = containerId;
        this.status = status;
        this.totalCycles = totalCycles;
    }

    public Container(String id, String status, int cycles, String hubLocId) {
        this(id, status, cycles);
        this.hubLocId = hubLocId;
    }
    public String getHubLocId() { return hubLocId; }
    public void setHubLocId(String id) { hubLocId = id; }

    public String getContainerId() {
        return containerId;
    }
    void rename(String id) { containerId = id; }
    void reconcileCycles(int cycles) { totalCycles = Math.max(0, cycles); }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public int getTotalCycles() {
        return totalCycles;
    }

    public void incrementCycles() {
        totalCycles++;
    }

    public boolean isAvailable() {
        return STATUS_AVAILABLE.equals(status);
    }

    /** One pipe-delimited line written to containers.txt. */
    public String toFileLine() {
        return containerId + "|" + status + "|" + totalCycles + "|" + hubLocId;
    }
}
