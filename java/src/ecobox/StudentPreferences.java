package ecobox;

import java.io.BufferedReader;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;

/** Backend reminder preferences: UTF-8 userId|emailUpdates rows, stored in plain arrays. */
public final class StudentPreferences {
    private static final Path FILE = Path.of("student_preferences.txt");
    private final String[] userIds = new String[EcoBoxManager.MAX_USERS];
    private final boolean[] emailUpdates = new boolean[EcoBoxManager.MAX_USERS];
    private int count;

    public StudentPreferences() {
        if (!Files.isRegularFile(FILE)) return;
        try (BufferedReader reader = Files.newBufferedReader(FILE, StandardCharsets.UTF_8)) {
            String line;
            while ((line = reader.readLine()) != null && count < userIds.length) {
                String[] fields = TxtCodec.split(line);
                if (fields.length != 2 || !("true".equals(fields[1]) || "false".equals(fields[1]))) continue;
                int index = find(fields[0]);
                if (index < 0) { index = count++; userIds[index] = fields[0]; }
                emailUpdates[index] = Boolean.parseBoolean(fields[1]);
            }
        } catch (IOException e) { throw new IllegalStateException("Cannot read student notification preferences.", e); }
    }

    private int find(String userId) {
        for (int i = 0; i < count; i++) if (userIds[i].equals(userId)) return i;
        return -1;
    }

    /** Daily reminders default to enabled; borrowing confirmations are always sent separately. */
    public boolean remindersEnabled(String userId) {
        int index = find(userId);
        return index < 0 || emailUpdates[index];
    }

    /** Save before publishing the change, so an unsuccessful write never changes delivery in memory. */
    public void setReminders(String userId, boolean enabled) throws InvalidInputException {
        int index = find(userId);
        if (index < 0) index = count;
        if (index >= userIds.length) throw new InvalidInputException("Notification preference capacity reached.");
        StringBuilder text = new StringBuilder();
        for (int i = 0; i < count; i++) text.append(TxtCodec.join(new String[]{userIds[i], String.valueOf(i == index ? enabled : emailUpdates[i])})).append('\n');
        if (index == count) text.append(TxtCodec.join(new String[]{userId, String.valueOf(enabled)})).append('\n');
        try {
            Path temp = Path.of(FILE + ".tmp");
            Files.writeString(temp, text, StandardCharsets.UTF_8);
            Files.move(temp, FILE, StandardCopyOption.REPLACE_EXISTING);
        } catch (IOException e) { throw new InvalidInputException("Could not save notification preferences. Please retry."); }
        if (index == count) userIds[count++] = userId;
        emailUpdates[index] = enabled;
    }
}
