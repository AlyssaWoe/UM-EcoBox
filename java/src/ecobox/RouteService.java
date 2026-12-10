package ecobox;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URI;
import java.nio.charset.StandardCharsets;

/**
 * Walking routes between two points, trying providers in order:
 *  1. Google Maps Routes API (computeRoutes, travelMode WALK) when
 *     MAPS_SERVER_KEY is set in config.txt
 *  2. OpenStreetMap walking router (OSRM "foot" profile on the FOSSGIS
 *     server, no key needed) unless OSM_ROUTING=off
 *  3. an estimate (straight line x 1.25 detour, 80 m per minute)
 * Every result says which one answered ("google", "osm" or "estimate"), so
 * an estimate is never shown as a real route.
 */
public class RouteService {
    private static final String ROUTES_URL = "https://routes.googleapis.com/directions/v2:computeRoutes";
    private static final String OSM_URL = "https://routing.openstreetmap.de/routed-foot/route/v1/foot/";
    private static final String USER_AGENT = "UM-EcoBox/2.0 (Universiti Malaya student project)";

    private static final int CACHE_SIZE = 64;
    private static final long CACHE_SECONDS = 15 * 60;

    private final String serverKey;
    private final boolean osmEnabled;
    /** Small cache of recent routes (parallel arrays, oldest slot reused). */
    private final String[] cacheKeys = new String[CACHE_SIZE];
    private final Route[] cacheRoutes = new Route[CACHE_SIZE];
    private final long[] cacheTimes = new long[CACHE_SIZE];
    private int cacheNext;

    /** One route result. */
    public static class Route {
        public final int meters;
        public final int minutes;
        /** Encoded polyline (Google format, precision 5), or "" for an estimate. */
        public final String polyline;
        /** "google", "osm" or "estimate". */
        public final String source;

        Route(int meters, int minutes, String polyline, String source) {
            this.meters = meters;
            this.minutes = minutes;
            this.polyline = polyline;
            this.source = source;
        }
    }

    public RouteService() {
        String key = FileStorageManager.readConfigValue("MAPS_SERVER_KEY");
        this.serverKey = key == null ? "" : key.trim();
        this.osmEnabled = !"off".equalsIgnoreCase(FileStorageManager.readConfigValue("OSM_ROUTING").trim());
        if (osmEnabled && !hasGoogle()) {
            // Warm up DNS and TLS in the background so the first student request is fast.
            Thread warm = new Thread(() -> openStreetMap(CampusPlaces.CENTRE_LAT, CampusPlaces.CENTRE_LNG,
                    3.1242, 101.6566), "ecobox-route-warmup");
            warm.setDaemon(true);
            warm.start();
        }
    }

    public boolean hasGoogle() {
        return !serverKey.isEmpty();
    }

    /** "google", "osm" or "estimate": the best provider that is configured. */
    public String primaryProvider() {
        return hasGoogle() ? "google" : osmEnabled ? "osm" : "estimate";
    }

    public static Route estimate(double fromLat, double fromLng, double toLat, double toLng) {
        int meters = EcoBoxManager.walkingMeters(EcoBoxManager.distanceMeters(fromLat, fromLng, toLat, toLng));
        return new Route(meters, EcoBoxManager.walkingMinutes(meters), "", "estimate");
    }

    /** Google, then OpenStreetMap, then the labelled estimate. Real routes are cached for 15 minutes. */
    public Route walking(double fromLat, double fromLng, double toLat, double toLng) {
        String key = coord(fromLat) + "," + coord(fromLng) + ">" + coord(toLat) + "," + coord(toLng);
        Route cached = cached(key);
        if (cached != null) {
            return cached;
        }
        Route route = null;
        if (hasGoogle()) {
            route = google(fromLat, fromLng, toLat, toLng);
        }
        if (route == null && osmEnabled) {
            route = openStreetMap(fromLat, fromLng, toLat, toLng);
        }
        if (route == null) {
            return estimate(fromLat, fromLng, toLat, toLng);
        }
        remember(key, route);
        return route;
    }

    private synchronized Route cached(String key) {
        long now = EcoBoxManager.nowSeconds();
        for (int i = 0; i < CACHE_SIZE; i++) {
            if (key.equals(cacheKeys[i]) && now - cacheTimes[i] < CACHE_SECONDS) {
                return cacheRoutes[i];
            }
        }
        return null;
    }

    private synchronized void remember(String key, Route route) {
        cacheKeys[cacheNext] = key;
        cacheRoutes[cacheNext] = route;
        cacheTimes[cacheNext] = EcoBoxManager.nowSeconds();
        cacheNext = (cacheNext + 1) % CACHE_SIZE;
    }

    private Route google(double fromLat, double fromLng, double toLat, double toLng) {
        HttpURLConnection connection = null;
        try {
            connection = (HttpURLConnection) URI.create(ROUTES_URL).toURL().openConnection();
            connection.setRequestMethod("POST");
            connection.setConnectTimeout(3000);
            connection.setReadTimeout(4000);
            connection.setDoOutput(true);
            connection.setRequestProperty("Content-Type", "application/json; charset=UTF-8");
            connection.setRequestProperty("X-Goog-Api-Key", serverKey);
            connection.setRequestProperty("X-Goog-FieldMask",
                    "routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline");
            String body = "{\"origin\":{\"location\":{\"latLng\":{\"latitude\":" + fromLat + ",\"longitude\":" + fromLng
                    + "}}},\"destination\":{\"location\":{\"latLng\":{\"latitude\":" + toLat + ",\"longitude\":" + toLng
                    + "}}},\"travelMode\":\"WALK\"}";
            try (OutputStream out = connection.getOutputStream()) {
                out.write(body.getBytes(StandardCharsets.UTF_8));
            }
            if (connection.getResponseCode() != 200) {
                System.out.println("[routes] Google Routes returned HTTP " + connection.getResponseCode() + "; trying OpenStreetMap.");
                return null;
            }
            JsonValue route = JsonValue.parse(readAll(connection.getInputStream())).get("routes").at(0);
            int meters = (int) route.get("distanceMeters").asDouble(-1);
            String duration = route.getString("duration", ""); // e.g. "412s"
            int seconds = -1;
            if (duration.endsWith("s")) {
                try {
                    seconds = (int) Math.round(Double.parseDouble(duration.substring(0, duration.length() - 1)));
                } catch (NumberFormatException e) {
                    seconds = -1;
                }
            }
            if (meters < 0 || seconds < 0) {
                return null;
            }
            String polyline = route.get("polyline").getString("encodedPolyline", "");
            return new Route(meters, Math.max(1, (int) Math.ceil(seconds / 60.0)), polyline, "google");
        } catch (IOException | RuntimeException e) {
            System.out.println("[routes] Google Routes unavailable (" + e.getMessage() + "); trying OpenStreetMap.");
            return null;
        } finally {
            if (connection != null) {
                connection.disconnect();
            }
        }
    }

    /** OSRM foot routing on OpenStreetMap data. Coordinates are lng,lat in the URL. */
    private Route openStreetMap(double fromLat, double fromLng, double toLat, double toLng) {
        HttpURLConnection connection = null;
        try {
            String url = OSM_URL + coord(fromLng) + "," + coord(fromLat) + ";" + coord(toLng) + "," + coord(toLat)
                    + "?overview=full&geometries=polyline&steps=false";
            connection = (HttpURLConnection) URI.create(url).toURL().openConnection();
            connection.setRequestMethod("GET");
            connection.setConnectTimeout(5000);
            connection.setReadTimeout(5000);
            connection.setRequestProperty("User-Agent", USER_AGENT);
            connection.setRequestProperty("Accept", "application/json");
            if (connection.getResponseCode() != 200) {
                System.out.println("[routes] OpenStreetMap router returned HTTP " + connection.getResponseCode() + "; using estimate.");
                return null;
            }
            JsonValue reply = JsonValue.parse(readAll(connection.getInputStream()));
            if (!"Ok".equals(reply.getString("code", ""))) {
                return null;
            }
            JsonValue route = reply.get("routes").at(0);
            int meters = (int) Math.round(route.get("distance").asDouble(-1));
            double seconds = route.get("duration").asDouble(-1);
            String polyline = route.getString("geometry", "");
            if (meters < 0 || seconds < 0) {
                return null;
            }
            return new Route(meters, Math.max(1, (int) Math.ceil(seconds / 60.0)), polyline, "osm");
        } catch (IOException | RuntimeException e) {
            System.out.println("[routes] OpenStreetMap router unavailable (" + e.getMessage() + "); using estimate.");
            return null;
        } finally {
            if (connection != null) {
                connection.disconnect();
            }
        }
    }

    private static String coord(double value) {
        // Locale-independent "3.126700" style text (no java.util needed).
        return String.valueOf(Math.round(value * 1_000_000) / 1_000_000.0);
    }

    private static String readAll(InputStream input) throws IOException {
        ByteArrayOutputStream buffer = new ByteArrayOutputStream();
        byte[] chunk = new byte[4096];
        int read;
        while ((read = input.read(chunk)) != -1 && buffer.size() < 1_000_000) {
            buffer.write(chunk, 0, read);
        }
        return new String(buffer.toByteArray(), StandardCharsets.UTF_8);
    }

    /** Human label used in answers. */
    public static String label(String source) {
        return "google".equals(source) ? "Google Maps" : "osm".equals(source) ? "OpenStreetMap" : "estimated";
    }
}
