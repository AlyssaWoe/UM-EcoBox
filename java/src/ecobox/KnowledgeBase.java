package ecobox;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;

/**
 * The programme's knowledge base, read from knowledge.txt (id|title|tags|text).
 * search() ranks entries by keyword overlap with the question; the agent cites
 * the entry ids so every rule it states can be traced back to the file.
 */
public class KnowledgeBase {
    public static final String FILE = "knowledge.txt";
    public static final int MAX_ENTRIES = 200;

    private final String[] ids = new String[MAX_ENTRIES];
    private final String[] titles = new String[MAX_ENTRIES];
    private final String[] tags = new String[MAX_ENTRIES];
    private final String[] texts = new String[MAX_ENTRIES];
    private int count;

    public synchronized void load() {
        count = 0;
        File file = new File(FILE);
        if (!file.exists()) {
            System.out.println("[knowledge] " + FILE + " not found; knowledge search will return nothing.");
            return;
        }
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(
                new FileInputStream(file), StandardCharsets.UTF_8))) {
            String line;
            while ((line = reader.readLine()) != null && count < MAX_ENTRIES) {
                line = line.trim();
                if (line.isEmpty() || line.startsWith("#")) {
                    continue;
                }
                String[] f = line.split("\\|", 4);
                if (f.length < 4) {
                    continue;
                }
                ids[count] = f[0].trim();
                titles[count] = f[1].trim();
                tags[count] = f[2].trim();
                texts[count] = f[3].trim();
                count++;
            }
        } catch (IOException e) {
            System.out.println("[knowledge] Could not read " + FILE + ": " + e.getMessage());
        }
    }

    public int getCount() {
        return count;
    }

    /**
     * Indexes of the best-matching entries, best first. Title and tag matches
     * count double because they describe what the entry is about.
     */
    public synchronized int[] search(String query, int limit) {
        String[] words = TextMatch.words(query);
        int[] order = new int[count];
        int[] scores = new int[count];
        for (int i = 0; i < count; i++) {
            order[i] = i;
            scores[i] = 2 * TextMatch.score(words, titles[i] + " " + tags[i]) + TextMatch.score(words, texts[i]);
        }
        for (int i = 1; i < count; i++) {
            int keyOrder = order[i];
            int keyScore = scores[i];
            int j = i - 1;
            while (j >= 0 && scores[j] < keyScore) {
                order[j + 1] = order[j];
                scores[j + 1] = scores[j];
                j--;
            }
            order[j + 1] = keyOrder;
            scores[j + 1] = keyScore;
        }
        int n = 0;
        while (n < count && n < limit && scores[n] >= 2) {
            n++;
        }
        int[] out = new int[n];
        for (int i = 0; i < n; i++) {
            out[i] = order[i];
        }
        return out;
    }

    public String getId(int index) {
        return ids[index];
    }

    public String getTitle(int index) {
        return titles[index];
    }

    public String getText(int index) {
        return texts[index];
    }
}
