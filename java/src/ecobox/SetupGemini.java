package ecobox;

import java.io.Console;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.Arrays;

/** Local setup only: read the key without echoing it and keep it in the ignored .env. */
public class SetupGemini {
    public static void main(String[] args) throws Exception {
        if (args.length > 0 && "--help".equals(args[0])) {
            System.out.println("From your UM-EcoBox folder, run: java java/src/ecobox/SetupGemini.java");
            System.out.println("The key is entered privately and saved only to the local .env file.");
            return;
        }
        Console console = System.console();
        if (console == null) {
            System.out.println("Open a terminal in your UM-EcoBox folder and run: java java/src/ecobox/SetupGemini.java");
            return;
        }
        System.out.println("RePACK Gemini setup - this saves settings locally; it does not contact Google.");
        System.out.println("Paste only the Gemini API key. Your input will stay hidden. Close this window to cancel.");
        char[] entered = console.readPassword("Gemini API key: ");
        if (entered == null) return;
        try {
            String key = new String(entered).trim();
            if (!key.matches("[A-Za-z0-9._-]{20,300}") || key.toLowerCase().startsWith("your_") || key.toLowerCase().startsWith("paste_")) {
                System.out.println("No settings changed. Run this helper again and paste the key without surrounding text.");
                return;
            }
            Path environment = Path.of(".env");
            Path example = Path.of(".env.example");
            String settings = Files.exists(environment) ? Files.readString(environment, StandardCharsets.UTF_8)
                    : Files.exists(example) ? Files.readString(example, StandardCharsets.UTF_8) : "";
            settings = put(settings, "GEMINI_API_KEY", key);
            settings = put(settings, "EXTERNAL_SERVICES_MODE", "live");
            if (!settings.contains("GEMINI_MODEL=")) settings = put(settings, "GEMINI_MODEL", "gemini-3.5-flash-lite");
            Path temporary = Path.of(".env.setup-tmp");
            try {
                Files.writeString(temporary, settings, StandardCharsets.UTF_8);
                Files.move(temporary, environment, StandardCopyOption.REPLACE_EXISTING);
            } finally {
                Files.deleteIfExists(temporary);
            }
            System.out.println("Saved your Gemini key and live mode to the local .env file.");
            System.out.println("The key was not displayed or sent anywhere. Return to the chat and say: saved");
        } finally {
            Arrays.fill(entered, '\0');
        }
    }

    private static String put(String text, String name, String value) {
        String[] lines = text.replace("\r", "").split("\n");
        StringBuilder result = new StringBuilder();
        boolean found = false;
        for (int i = 0; i < lines.length; i++) {
            if (lines[i].trim().startsWith(name + "=")) {
                if (!found) result.append(name).append('=').append(value).append('\n');
                found = true;
            } else result.append(lines[i]).append('\n');
        }
        if (!found) result.append(name).append('=').append(value).append('\n');
        return result.toString();
    }
}
