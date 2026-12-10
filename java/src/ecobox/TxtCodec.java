package ecobox;

/**
 * Safe pipe-separated lines for free text. Chat messages can contain "|" and
 * new lines, so each field is escaped: \\ for a backslash, \p for a pipe and
 * \n for a new line. split() undoes it.
 */
public final class TxtCodec {
    private TxtCodec() {
    }

    public static String escape(String value) {
        if (value == null) {
            return "";
        }
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < value.length(); i++) {
            char c = value.charAt(i);
            if (c == '\\') {
                sb.append("\\\\");
            } else if (c == '|') {
                sb.append("\\p");
            } else if (c == '\n') {
                sb.append("\\n");
            } else if (c != '\r') {
                sb.append(c);
            }
        }
        return sb.toString();
    }

    public static String join(String[] fields) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < fields.length; i++) {
            if (i > 0) {
                sb.append('|');
            }
            sb.append(escape(fields[i]));
        }
        return sb.toString();
    }

    /** Splits on unescaped pipes and unescapes each field. */
    public static String[] split(String line) {
        int fields = 1;
        for (int i = 0; i < line.length(); i++) {
            char c = line.charAt(i);
            if (c == '\\') {
                i++;
            } else if (c == '|') {
                fields++;
            }
        }
        String[] out = new String[fields];
        int index = 0;
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < line.length(); i++) {
            char c = line.charAt(i);
            if (c == '\\' && i + 1 < line.length()) {
                char e = line.charAt(++i);
                sb.append(e == 'p' ? '|' : e == 'n' ? '\n' : e);
            } else if (c == '|') {
                out[index++] = sb.toString();
                sb.setLength(0);
            } else {
                sb.append(c);
            }
        }
        out[index] = sb.toString();
        return out;
    }

    public static long toLong(String text) {
        try {
            return Long.parseLong(text.trim());
        } catch (NumberFormatException e) {
            return 0;
        }
    }
}
