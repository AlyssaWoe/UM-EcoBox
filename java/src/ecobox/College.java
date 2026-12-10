package ecobox;

/**
 * One residential college on the campus map (KK1-KK13) plus the Kompleks
 * Perdanasiswa (KPS) that hosts the a participating KK hub counter.
 *
 * Every college keeps two pilot counters: how many boxes were borrowed for it
 * and how many have come back. The hub is flagged so the map can draw it in a
 * different colour and the leaderboard can skip it. All values are persisted
 * to colleges.txt (pipe separated, no collections anywhere).
 */
public class College {
    private String code;
    private String name;
    private double latitude;
    private double longitude;
    private int borrowed;
    private int returned;
    private boolean hub;

    public College(String code, String name, double latitude, double longitude,
                   int borrowed, int returned, boolean hub) {
        this.code = code;
        this.name = name;
        this.latitude = latitude;
        this.longitude = longitude;
        this.borrowed = Math.max(0, borrowed);
        this.returned = Math.max(0, returned);
        this.hub = hub;
    }

    public String getCode() {
        return code;
    }

    public String getName() {
        return name;
    }

    public double getLatitude() {
        return latitude;
    }

    public double getLongitude() {
        return longitude;
    }

    public int getBorrowed() {
        return borrowed;
    }

    public int getReturned() {
        return returned;
    }

    public boolean isHub() {
        return code.matches("KK(?:[1-8]|10|11|12)");
    }

    /** Leaderboard score: everything borrowed plus everything returned. */
    public int score() {
        return borrowed + returned;
    }

    public void recordBorrow() {
        borrowed++;
    }

    public void recordReturn() {
        returned++;
    }

    /** One pipe-delimited line in colleges.txt. */
    public String toFileLine() {
        return code + "|" + name + "|" + latitude + "|" + longitude + "|"
                + borrowed + "|" + returned + "|" + (hub ? "1" : "0");
    }
}
