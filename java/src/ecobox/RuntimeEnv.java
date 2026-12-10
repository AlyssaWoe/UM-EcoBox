package ecobox;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;

/** Backend-only environment settings. The process environment overrides ignored .env files. */
public final class RuntimeEnv {
    private RuntimeEnv() { }

    public static String get(String key) {
        String value = System.getenv(key);
        if (value != null) return value.trim();
        String[] files = {".env", "../.env"};
        for (int i = 0; i < files.length; i++) {
            File file = new File(files[i]);
            if (!file.isFile()) continue;
            try (BufferedReader reader = new BufferedReader(new InputStreamReader(new FileInputStream(file), StandardCharsets.UTF_8))) {
                String line;
                while ((line = reader.readLine()) != null) {
                    line = line.trim();
                    if (line.startsWith("export ")) line = line.substring(7).trim();
                    int eq = line.indexOf('=');
                    if (line.startsWith("#") || eq < 1 || !line.substring(0, eq).trim().equals(key)) continue;
                    value = line.substring(eq + 1).trim();
                    if (value.length() >= 2 && ((value.startsWith("\"") && value.endsWith("\"")) || (value.startsWith("'") && value.endsWith("'")))) {
                        value = value.substring(1, value.length() - 1);
                    }
                    return value;
                }
            } catch (Exception e) {
                System.out.println("[config] Could not read local environment file.");
            }
        }
        return "";
    }

    public static String value(String key, String fallback) {
        String value = get(key);
        return value.isEmpty() ? fallback : value;
    }

    public static boolean mock() {
        String mode = FileStorageManager.readConfigValue("EXTERNAL_SERVICES_MODE");
        if (mode.isEmpty()) mode = "mock";
        if (!"live".equalsIgnoreCase(mode) && !"mock".equalsIgnoreCase(mode)) throw new IllegalStateException("EXTERNAL_SERVICES_MODE must be mock or live.");
        return "mock".equalsIgnoreCase(mode);
    }
}
