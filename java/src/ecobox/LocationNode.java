package ecobox;

/**
 * A partner canteen stall or return point on campus. Coordinates feed the
 * campus map, and the assistant uses availableStock and the distance from
 * the student to recommend where to borrow or return.
 */
public class LocationNode {
    public static final String DEFAULT_HOURS = "08:00-20:00";

    private String locId;
    private String name;
    private String zone;
    private double latitude;
    private double longitude;
    private int availableStock;
    private String openHours;

    public LocationNode(String locId, String name, String zone,
                        double latitude, double longitude, int availableStock,
                        String openHours) {
        this.locId = locId;
        this.name = name;
        this.zone = zone;
        this.latitude = latitude;
        this.longitude = longitude;
        this.availableStock = availableStock;
        this.openHours = (openHours == null || openHours.trim().isEmpty()) ? DEFAULT_HOURS : openHours.trim();
    }

    public String getLocId() {
        return locId;
    }

    public String getName() {
        return name;
    }

    public String getZone() {
        return zone;
    }

    public double getLatitude() {
        return latitude;
    }

    public double getLongitude() {
        return longitude;
    }

    public int getAvailableStock() {
        return availableStock;
    }

    public String getOpenHours() {
        return openHours;
    }

    /** Only participating residential colleges can act as borrowing/return hubs. */
    public boolean isParticipating() {
        return zone.matches("KK(?:[1-8]|10|11|12)") && locId.equals("LOC-" + zone);
    }
    public void setAvailableStock(int stock) { availableStock = Math.max(0, stock); }

    public void adjustStock(int delta) {
        availableStock += delta;
        if (availableStock < 0) {
            availableStock = 0;
        }
    }

    /** One pipe-delimited line written to locations.txt. */
    public String toFileLine() {
        return locId + "|" + name + "|" + zone + "|" + latitude + "|" + longitude + "|"
                + availableStock + "|" + openHours;
    }
}
