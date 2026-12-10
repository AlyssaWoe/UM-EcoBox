package ecobox;

import java.time.LocalTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;

/**
 * Everything a tool may use for one request. The user always comes from the
 * login session and the GPS position only from the browser (after the student
 * allowed it), never from the AI model's arguments, so a manipulated prompt
 * cannot make a tool act for someone else or invent a location.
 */
public class AgentContext {
    public static final ZoneId CAMPUS_ZONE = ZoneId.of("Asia/Kuala_Lumpur");
    private static final DateTimeFormatter HHMM = DateTimeFormatter.ofPattern("HH:mm");

    public final EcoBoxManager manager;
    public final ChatMemoryStore memory;
    public final KnowledgeBase knowledge;
    public final RouteService routes;
    public final User user;
    public final ChatSession session;
    public final boolean hasGps;
    public final double gpsLat;
    public final double gpsLng;

    public AgentContext(EcoBoxManager manager, ChatMemoryStore memory, KnowledgeBase knowledge, RouteService routes,
                        User user, ChatSession session, boolean hasGps, double gpsLat, double gpsLng) {
        this.manager = manager;
        this.memory = memory;
        this.knowledge = knowledge;
        this.routes = routes;
        this.user = user;
        this.session = session;
        this.hasGps = hasGps;
        this.gpsLat = gpsLat;
        this.gpsLng = gpsLng;
    }

    public Student student() {
        return user instanceof Student ? (Student) user : null;
    }

    /** Where a route starts. When unresolved, code/message say why. */
    public static class Origin {
        public final boolean found;
        public final double lat;
        public final double lng;
        public final String label;
        /** "gps" or "place". */
        public final String source;
        public final String code;
        public final String message;

        Origin(double lat, double lng, String label, String source) {
            this.found = true;
            this.lat = lat;
            this.lng = lng;
            this.label = label;
            this.source = source;
            this.code = "OK";
            this.message = "";
        }

        Origin(String code, String message) {
            this.found = false;
            this.lat = 0;
            this.lng = 0;
            this.label = "";
            this.source = "";
            this.code = code;
            this.message = message;
        }
    }

    /**
     * The start point: a named campus place if the student gave one, else
     * the shared GPS position if it is on campus.
     */
    public Origin origin(String fromPlace) {
        if (fromPlace != null && !fromPlace.trim().isEmpty()) {
            CampusPlaces.Place p;
            synchronized (manager) {
                p = CampusPlaces.resolve(manager, fromPlace);
            }
            if (p == null) {
                String known;
                synchronized (manager) {
                    known = CampusPlaces.knownNames(manager);
                }
                return new Origin("PLACE_UNKNOWN", "I don't know a campus place called \"" + clip(fromPlace, 40)
                        + "\". Places I know: " + known + ".");
            }
            return new Origin(p.lat, p.lng, p.name, "place");
        }
        if (hasGps) {
            if (!CampusPlaces.isOnCampus(gpsLat, gpsLng)) {
                double km = EcoBoxManager.distanceMeters(gpsLat, gpsLng, CampusPlaces.CENTRE_LAT, CampusPlaces.CENTRE_LNG) / 1000.0;
                return new Origin("OFF_CAMPUS", "Your location is about " + String.format("%.1f", km)
                        + " km from UM, so walking times would not be meaningful. Tell me where on campus you are (e.g. \"I'm at FASS\").");
            }
            return new Origin(gpsLat, gpsLng, "Your location", "gps");
        }
        return new Origin("NEED_LOCATION", "I need your location to find the closest stall. Tap Share location below, or tell me where you are on campus (e.g. \"I'm at FASS\").");
    }

    /** Card asking the student for a location, with tappable campus places. */
    public String locationRequestCard(String reason) {
        StringBuilder sb = new StringBuilder("{\"kind\":\"location_request\",");
        sb.append(Json.field("reason", reason)).append(",\"places\":[");
        synchronized (manager) {
            for (int i = 0; i < manager.getLocationCount(); i++) {
                sb.append(i > 0 ? "," : "").append(Json.quote(manager.getLocation(i).getZone()));
            }
        }
        return sb.append("]}").toString();
    }

    // ------------------------------------------------------------ time helpers

    public static LocalTime nowLocal() {
        return LocalTime.now(CAMPUS_ZONE);
    }

    public static String clock(LocalTime time) {
        return time.format(HHMM);
    }

    /** Clock time in N minutes, e.g. "12:41". */
    public static String clockIn(int minutes) {
        return clock(nowLocal().plusMinutes(minutes));
    }

    /** Clock time of an epoch-seconds instant on campus. */
    public static String clockAt(long epochSeconds) {
        return java.time.Instant.ofEpochSecond(epochSeconds).atZone(CAMPUS_ZONE).format(HHMM);
    }

    /** True when the stall's "HH:mm-HH:mm" hours include the given time. */
    public static boolean isOpenAt(LocationNode stall, LocalTime time) {
        String[] parts = stall.getOpenHours().split("-");
        if (parts.length != 2) {
            return true;
        }
        try {
            LocalTime open = LocalTime.parse(parts[0].trim());
            LocalTime close = LocalTime.parse(parts[1].trim());
            return !time.isBefore(open) && time.isBefore(close);
        } catch (RuntimeException e) {
            return true;
        }
    }

    public static String closingTime(LocationNode stall) {
        String[] parts = stall.getOpenHours().split("-");
        return parts.length == 2 ? parts[1].trim() : stall.getOpenHours();
    }

    public static String clip(String text, int max) {
        if (text == null) {
            return "";
        }
        return text.length() <= max ? text : text.substring(0, max);
    }

    /** JSON for a stall, with optional walking numbers (meters < 0 = unknown). */
    public static String stallJson(LocationNode l, int meters, int minutes) {
        StringBuilder sb = new StringBuilder("{");
        sb.append(Json.field("locId", l.getLocId())).append(',')
                .append(Json.field("name", l.getName())).append(',')
                .append(Json.field("zone", l.getZone())).append(',')
                .append(Json.field("lat", l.getLatitude())).append(',')
                .append(Json.field("lng", l.getLongitude())).append(',')
                .append(Json.field("stock", l.getAvailableStock())).append(',')
                .append(Json.field("openHours", l.getOpenHours())).append(',')
                .append(Json.field("openNow", isOpenAt(l, nowLocal())));
        if (meters >= 0) {
            sb.append(',').append(Json.field("meters", meters)).append(',').append(Json.field("minutes", minutes));
        }
        return sb.append('}').toString();
    }
}
