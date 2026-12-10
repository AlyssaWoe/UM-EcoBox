package ecobox;

/**
 * Keyword matching used for knowledge search and memory recall. Text is
 * lower-cased and split into words of three or more letters; common words are
 * ignored. The score is the number of query words found in the text (with
 * simple prefix matching so "returning" matches "return").
 */
public final class TextMatch {
    private static final String[] STOP_WORDS = {
        "the", "and", "for", "you", "your", "are", "can", "how", "what", "where", "when", "with",
        "this", "that", "have", "has", "was", "will", "would", "should", "could", "there", "about",
        "from", "into", "out", "get", "got", "any", "all", "not", "but", "my", "me", "is", "do", "does",
        "please", "tell", "want", "need", "know", "now", "just", "one", "some", "which", "who", "why",
        "box", "boxes", "ecobox", "happens", "happen"
    };

    private TextMatch() {
    }

    public static String[] words(String text) {
        if (text == null) {
            return new String[0];
        }
        String[] raw = text.toLowerCase().split("[^a-z0-9]+");
        String[] out = new String[raw.length];
        int count = 0;
        for (int i = 0; i < raw.length; i++) {
            String w = raw[i];
            if (w.length() < 3 || isStopWord(w)) {
                continue;
            }
            boolean duplicate = false;
            for (int k = 0; k < count; k++) {
                if (out[k].equals(w)) {
                    duplicate = true;
                    break;
                }
            }
            if (!duplicate) {
                out[count++] = w;
            }
        }
        String[] trimmed = new String[count];
        for (int i = 0; i < count; i++) {
            trimmed[i] = out[i];
        }
        return trimmed;
    }

    /** How many query words appear in the text. */
    public static int score(String[] queryWords, String text) {
        String[] textWords = words(text);
        int score = 0;
        for (int q = 0; q < queryWords.length; q++) {
            for (int t = 0; t < textWords.length; t++) {
                if (sameStem(queryWords[q], textWords[t])) {
                    score++;
                    break;
                }
            }
        }
        return score;
    }

    private static boolean sameStem(String a, String b) {
        if (a.equals(b)) {
            return true;
        }
        int shorter = Math.min(a.length(), b.length());
        int common = 0;
        while (common < shorter && a.charAt(common) == b.charAt(common)) {
            common++;
        }
        // "lose"/"lost", "return"/"returning", "block"/"blocked"
        return common >= Math.max(3, shorter - 1) && Math.abs(a.length() - b.length()) <= 4;
    }

    private static boolean isStopWord(String w) {
        for (int i = 0; i < STOP_WORDS.length; i++) {
            if (STOP_WORDS[i].equals(w)) {
                return true;
            }
        }
        return false;
    }

    /**
     * True when any phrase appears in the (lower-cased) text starting at a word
     * boundary, so "any box" does not match inside "many boxes".
     */
    public static boolean containsAny(String lowerText, String[] phrases) {
        for (int i = 0; i < phrases.length; i++) {
            int at = lowerText.indexOf(phrases[i]);
            while (at >= 0) {
                boolean boundary = at == 0 || !Character.isLetterOrDigit(lowerText.charAt(at - 1))
                        || !Character.isLetterOrDigit(phrases[i].charAt(0));
                if (boundary) {
                    return true;
                }
                at = lowerText.indexOf(phrases[i], at + 1);
            }
        }
        return false;
    }
}
