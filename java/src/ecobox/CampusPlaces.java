package ecobox;

/**
 * Named campus places the assistant may route from or to. Partner stalls come
 * live from EcoBoxManager; colleges are a fixed table of centres taken from
 * OpenStreetMap.
 * The agent can only use a place listed here, so it can never invent a
 * location: an unknown name is reported back as "not found".
 */
public final class CampusPlaces {
    /** Parallel arrays: display name, extra aliases (comma separated), latitude, longitude. */
    private static final String[] NAMES = {"Kolej Kediaman Pertama (KK1)", "Kolej Kediaman Tuanku Bahiyah (KK2)", "Kolej Kediaman Tuanku Kurshiah (KK3)", "Kolej Kediaman Bestari (KK4)", "Kolej Kediaman Dayasari (KK5)", "Kolej Kediaman Ibnu Sina (KK6)", "Kolej Kediaman Za'ba (KK7)", "Kolej Kediaman Kinabalu (KK8)", "Kolej Kediaman Tun Syed Zahiruddin (KK9)", "Kolej Kediaman Tun Ahmad Zaidi (KK10)", "Kolej Kediaman Raja Ungku Aziz (KK11)", "Kolej Kediaman Raja Dr. Nazrin Shah (KK12)", "Kolej Kediaman Ke-13 (KK13)"};
    private static final String[] SHORTS = {"KK1", "KK2", "KK3", "KK4", "KK5", "KK6", "KK7", "KK8", "KK9", "KK10", "KK11", "KK12", "KK13"};
    private static final String[] ALIASES = {"kk1,kolej 1", "kk2,kolej 2", "kk3,kolej 3", "kk4,kolej 4", "kk5,kolej 5", "kk6,kolej 6", "kk7,kolej 7", "kk8,kolej 8", "kk9,kolej 9", "kk10,kolej 10", "kk11,kolej 11", "kk12,kolej 12", "kk13,kolej 13"};
    private static final double[] LATS = {3.1174119, 3.1176356, 3.1240943, 3.1250431, 3.1275159, 3.1150023, 3.1262029, 3.1298951, 3.1211905, 3.1311017, 3.1295165, 3.1254031, 3.1203465};
    private static final double[] LNGS = {101.6593829, 101.6572283, 101.6504647, 101.6493967, 101.6585124, 101.6550284, 101.6506193, 101.649322, 101.6454484, 101.6503828, 101.6608715, 101.6606876, 101.6402973};

    /** UM main campus centre and the radius we treat as "on campus". */
    public static final double CENTRE_LAT = 3.1215;
    public static final double CENTRE_LNG = 101.6555;
    public static final double CAMPUS_RADIUS_M = 2500;

    private CampusPlaces() {
    }

    /** A resolved place. */
    public static class Place {
        public final String name;
        public final double lat;
        public final double lng;
        /** Set when the place is a partner stall. */
        public final LocationNode stall;

        Place(String name, double lat, double lng, LocationNode stall) {
            this.name = name;
            this.lat = lat;
            this.lng = lng;
            this.stall = stall;
        }
    }

    public static boolean isOnCampus(double lat, double lng) {
        return EcoBoxManager.distanceMeters(lat, lng, CENTRE_LAT, CENTRE_LNG) <= CAMPUS_RADIUS_M;
    }

    // ------------------------------------------------------- residential college table

    /** How many residential colleges are in the fixed table. */
    public static int collegeCount() {
        return NAMES.length;
    }

    /** Full name of the residential college at this index. */
    public static String collegeName(int index) {
        return NAMES[index];
    }

    /** Short name used on map pins (e.g. "KK1", "KK2"). */
    public static String collegeShort(int index) {
        return SHORTS[index];
    }

    public static double collegeLat(int index) {
        return LATS[index];
    }

    public static double collegeLng(int index) {
        return LNGS[index];
    }

    /**
     * Matches a student's KK code or residential college name to the table, returning the
     * index or -1. Used to group the borrow/return records by kkCode.
     */
    public static int matchCollege(String text) {
        String q = normalise(text);
        if (q.isEmpty()) {
            return -1;
        }
        String bare = q;
        for (int i = 0; i < NAMES.length; i++) {
            if (q.equals(normalise(NAMES[i])) || bare.equals(normalise(NAMES[i]))
                    || q.equals(normalise(SHORTS[i])) || bare.equals(normalise(SHORTS[i]))) {
                return i;
            }
        }
        for (int i = 0; i < NAMES.length; i++) {
            String[] aliases = ALIASES[i].split(",");
            for (int a = 0; a < aliases.length; a++) {
                String alias = normalise(aliases[a]);
                if (!alias.isEmpty() && (q.equals(alias) || bare.equals(alias))) {
                    return i;
                }
            }
        }
        for (int i = 0; i < NAMES.length; i++) {
            String[] aliases = ALIASES[i].split(",");
            for (int a = 0; a < aliases.length; a++) {
                String alias = normalise(aliases[a]);
                if (alias.length() >= 4 && (containsWord(q, alias) || containsWord(bare, alias))) {
                    return i;
                }
            }
        }
        return -1;
    }

    /**
     * Finds a place by name: stalls first (name, zone or id), then colleges
     * and their aliases. Returns null when nothing matches.
     */
    public static Place resolve(EcoBoxManager manager, String query) {
        String q = normalise(query);
        if (q.length() < 2) {
            return null;
        }
        for (int i = 0; i < manager.getLocationCount(); i++) {
            LocationNode l = manager.getLocation(i);
            if (q.equals(normalise(l.getLocId())) || q.equals(normalise(l.getName()))
                    || q.equals(normalise(l.getZone()))) {
                return new Place(l.getName(), l.getLatitude(), l.getLongitude(), l);
            }
        }
        for (int i = 0; i < NAMES.length; i++) {
            if (q.equals(normalise(NAMES[i]))) {
                return new Place(NAMES[i], LATS[i], LNGS[i], null);
            }
            String[] aliases = ALIASES[i].split(",");
            for (int a = 0; a < aliases.length; a++) {
                if (q.equals(normalise(aliases[a]))) {
                    return new Place(NAMES[i], LATS[i], LNGS[i], null);
                }
            }
        }
        // Looser: the query contains a stall zone/name or a kkCode alias ("my room in KK12").
        for (int i = 0; i < manager.getLocationCount(); i++) {
            LocationNode l = manager.getLocation(i);
            String zone = normalise(l.getZone());
            if (zone.length() >= 3 && containsWord(q, zone)) {
                return new Place(l.getName(), l.getLatitude(), l.getLongitude(), l);
            }
        }
        for (int i = 0; i < NAMES.length; i++) {
            String[] aliases = ALIASES[i].split(",");
            for (int a = 0; a < aliases.length; a++) {
                String alias = normalise(aliases[a]);
                if (alias.length() >= 3 && containsWord(q, alias)) {
                    return new Place(NAMES[i], LATS[i], LNGS[i], null);
                }
            }
        }
        return null;
    }

    /**
     * Every place mentioned in a sentence, in order of appearance, as
     * {index, nameLength} pairs resolved to places. Used by the offline planner.
     */
    public static Place[] mentions(EcoBoxManager manager, String sentence, int[] positionsOut) {
        String text = " " + normalise(sentence) + " ";
        Place[] found = new Place[8];
        int count = 0;
        for (int i = 0; i < manager.getLocationCount() && count < found.length; i++) {
            LocationNode l = manager.getLocation(i);
            int at = indexOfWord(text, normalise(l.getZone()));
            if (at < 0) {
                at = indexOfWord(text, normalise(l.getName()));
            }
            if (at >= 0) {
                positionsOut[count] = at;
                found[count++] = new Place(l.getName(), l.getLatitude(), l.getLongitude(), l);
            }
        }
        for (int i = 0; i < NAMES.length && count < found.length; i++) {
            String[] aliases = ALIASES[i].split(",");
            int at = -1;
            for (int a = 0; a < aliases.length && at < 0; a++) {
                String alias = normalise(aliases[a]);
                if (alias.length() >= 3) {
                    at = indexOfWord(text, alias);
                }
            }
            if (at >= 0 && !alreadyHas(found, count, NAMES[i], LATS[i], LNGS[i])) {
                positionsOut[count] = at;
                found[count++] = new Place(NAMES[i], LATS[i], LNGS[i], null);
            }
        }
        Place[] out = new Place[count];
        for (int i = 0; i < count; i++) {
            out[i] = found[i];
        }
        return out;
    }

    /** Names the student can use, for "place not found" replies. */
    public static String knownNames(EcoBoxManager manager) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < manager.getLocationCount(); i++) {
            sb.append(i > 0 ? ", " : "").append(manager.getLocation(i).getZone());
        }
        sb.append(", KK9 residence (no hub), KK13 residence (no hub)");
        return sb.toString();
    }

    private static boolean alreadyHas(Place[] found, int count, String name, double lat, double lng) {
        for (int i = 0; i < count; i++) {
            if (EcoBoxManager.distanceMeters(found[i].lat, found[i].lng, lat, lng) < 60) {
                return true;
            }
        }
        return false;
    }

    private static String normalise(String text) {
        if (text == null) {
            return "";
        }
        return text.toLowerCase().replace("&", " and ").replaceAll("[^a-z0-9]+", " ").trim();
    }

    private static boolean containsWord(String haystack, String word) {
        return indexOfWord(" " + haystack + " ", word) >= 0;
    }

    private static int indexOfWord(String paddedHaystack, String word) {
        if (word.isEmpty()) {
            return -1;
        }
        return paddedHaystack.indexOf(" " + word + " ");
    }
}
