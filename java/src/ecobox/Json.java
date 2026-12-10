package ecobox;

/**
 * Tiny JSON text helper. The course forbids external JSON libraries, so all
 * escaping and parsing uses String methods (indexOf / substring) instead.
 */
public final class Json {
    private Json() {
    }

    /** Escapes a Java string so it can sit inside a JSON string literal. */
    public static String quote(String value) {
        if (value == null) {
            return "null";
        }
        StringBuilder sb = new StringBuilder();
        sb.append('"');
        for (int i = 0; i < value.length(); i++) {
            char c = value.charAt(i);
            switch (c) {
                case '"':
                    sb.append("\\\"");
                    break;
                case '\\':
                    sb.append("\\\\");
                    break;
                case '\n':
                    sb.append("\\n");
                    break;
                case '\r':
                    sb.append("\\r");
                    break;
                case '\t':
                    sb.append("\\t");
                    break;
                default:
                    if (c < 0x20) {
                        sb.append(String.format("\\u%04x", (int) c));
                    } else {
                        sb.append(c);
                    }
                    break;
            }
        }
        sb.append('"');
        return sb.toString();
    }

    public static String field(String name, String value) {
        return quote(name) + ":" + quote(value);
    }

    public static String field(String name, long value) {
        return quote(name) + ":" + value;
    }

    public static String field(String name, double value) {
        return quote(name) + ":" + value;
    }

    public static String field(String name, boolean value) {
        return quote(name) + ":" + value;
    }

    /** Reads a quoted JSON string that starts just after the opening quote. */
    public static String readString(String text, int startAfterQuote) {
        StringBuilder sb = new StringBuilder();
        boolean escaped = false;
        for (int i = startAfterQuote; i < text.length(); i++) {
            char c = text.charAt(i);
            if (escaped) {
                switch (c) {
                    case 'n':
                        sb.append('\n');
                        break;
                    case 't':
                        sb.append('\t');
                        break;
                    case 'r':
                        sb.append('\r');
                        break;
                    default:
                        sb.append(c);
                        break;
                }
                escaped = false;
            } else if (c == '\\') {
                escaped = true;
            } else if (c == '"') {
                return sb.toString();
            } else {
                sb.append(c);
            }
        }
        return null;
    }
}
