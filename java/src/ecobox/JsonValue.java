package ecobox;

/**
 * Minimal JSON reader for AI and Google Maps replies. External JSON libraries
 * and java.util collections are not allowed in this course, so objects keep
 * their keys and values in two parallel arrays with a counter, and arrays keep
 * their items in one array with a counter.
 *
 * Parsing never throws: malformed input gives a NULL value, which callers
 * treat as "no data".
 */
public class JsonValue {
    public static final int NULL = 0;
    public static final int BOOL = 1;
    public static final int NUMBER = 2;
    public static final int STRING = 3;
    public static final int ARRAY = 4;
    public static final int OBJECT = 5;

    private static final JsonValue MISSING = new JsonValue(NULL);
    private static final int MAX_DEPTH = 40;

    private final int type;
    private String text = "";
    private double number;
    private boolean bool;
    private String[] keys = new String[0];
    private JsonValue[] items = new JsonValue[0];
    private int count;

    private JsonValue(int type) {
        this.type = type;
    }

    // ---------------------------------------------------------------- reading

    public static JsonValue parse(String json) {
        if (json == null) {
            return MISSING;
        }
        int[] pos = {0};
        try {
            JsonValue value = readValue(json, pos, 0);
            skipSpace(json, pos);
            return value == null || pos[0] != json.length() ? MISSING : value;
        } catch (RuntimeException e) {
            return MISSING;
        }
    }

    public int getType() {
        return type;
    }

    public boolean isNull() {
        return type == NULL;
    }

    public boolean isObject() {
        return type == OBJECT;
    }

    public boolean isArray() {
        return type == ARRAY;
    }

    public int size() {
        return (type == ARRAY || type == OBJECT) ? count : 0;
    }

    /** Item i of an array (or value i of an object), never null. */
    public JsonValue at(int index) {
        if (index < 0 || index >= size()) {
            return MISSING;
        }
        return items[index];
    }

    /** Key i of an object. */
    public String keyAt(int index) {
        if (type != OBJECT || index < 0 || index >= count) {
            return "";
        }
        return keys[index];
    }

    /** Field of an object, never null. */
    public JsonValue get(String key) {
        if (type != OBJECT) {
            return MISSING;
        }
        for (int i = 0; i < count; i++) {
            if (keys[i].equals(key)) {
                return items[i];
            }
        }
        return MISSING;
    }

    public boolean has(String key) {
        return !get(key).isNull();
    }

    public String asString(String fallback) {
        if (type == STRING) {
            return text;
        }
        if (type == NUMBER) {
            return number == Math.rint(number) ? String.valueOf((long) number) : String.valueOf(number);
        }
        if (type == BOOL) {
            return String.valueOf(bool);
        }
        return fallback;
    }

    public double asDouble(double fallback) {
        if (type == NUMBER) {
            return number;
        }
        if (type == STRING) {
            try {
                return Double.parseDouble(text.trim());
            } catch (NumberFormatException e) {
                return fallback;
            }
        }
        return fallback;
    }

    public boolean asBool(boolean fallback) {
        if (type == BOOL) {
            return bool;
        }
        if (type == STRING) {
            return "true".equalsIgnoreCase(text);
        }
        return fallback;
    }

    public String getString(String key, String fallback) {
        return get(key).asString(fallback);
    }

    // ---------------------------------------------------------------- parser

    private static JsonValue readValue(String s, int[] pos, int depth) {
        if (depth > MAX_DEPTH) {
            return null;
        }
        skipSpace(s, pos);
        if (pos[0] >= s.length()) {
            return null;
        }
        char c = s.charAt(pos[0]);
        if (c == '{') {
            return readObject(s, pos, depth);
        }
        if (c == '[') {
            return readArray(s, pos, depth);
        }
        if (c == '"') {
            JsonValue v = new JsonValue(STRING);
            v.text = readString(s, pos);
            return v;
        }
        if (s.startsWith("true", pos[0])) {
            pos[0] += 4;
            JsonValue v = new JsonValue(BOOL);
            v.bool = true;
            return v;
        }
        if (s.startsWith("false", pos[0])) {
            pos[0] += 5;
            return new JsonValue(BOOL);
        }
        if (s.startsWith("null", pos[0])) {
            pos[0] += 4;
            return new JsonValue(NULL);
        }
        int start = pos[0];
        while (pos[0] < s.length() && "+-0123456789.eE".indexOf(s.charAt(pos[0])) >= 0) {
            pos[0]++;
        }
        if (start == pos[0]) {
            return null;
        }
        JsonValue v = new JsonValue(NUMBER);
        try {
            v.number = Double.parseDouble(s.substring(start, pos[0]));
        } catch (NumberFormatException e) {
            return null;
        }
        return v;
    }

    private static JsonValue readObject(String s, int[] pos, int depth) {
        JsonValue obj = new JsonValue(OBJECT);
        pos[0]++; // {
        skipSpace(s, pos);
        if (pos[0] < s.length() && s.charAt(pos[0]) == '}') {
            pos[0]++;
            return obj;
        }
        while (pos[0] < s.length()) {
            skipSpace(s, pos);
            if (s.charAt(pos[0]) != '"') {
                return null;
            }
            String key = readString(s, pos);
            skipSpace(s, pos);
            if (pos[0] >= s.length() || s.charAt(pos[0]) != ':') {
                return null;
            }
            pos[0]++;
            JsonValue value = readValue(s, pos, depth + 1);
            if (value == null) {
                return null;
            }
            obj.add(key, value);
            skipSpace(s, pos);
            if (pos[0] >= s.length()) {
                return null;
            }
            char c = s.charAt(pos[0]++);
            if (c == '}') {
                return obj;
            }
            if (c != ',') {
                return null;
            }
        }
        return null;
    }

    private static JsonValue readArray(String s, int[] pos, int depth) {
        JsonValue arr = new JsonValue(ARRAY);
        pos[0]++; // [
        skipSpace(s, pos);
        if (pos[0] < s.length() && s.charAt(pos[0]) == ']') {
            pos[0]++;
            return arr;
        }
        while (pos[0] < s.length()) {
            JsonValue value = readValue(s, pos, depth + 1);
            if (value == null) {
                return null;
            }
            arr.add(null, value);
            skipSpace(s, pos);
            if (pos[0] >= s.length()) {
                return null;
            }
            char c = s.charAt(pos[0]++);
            if (c == ']') {
                return arr;
            }
            if (c != ',') {
                return null;
            }
        }
        return null;
    }

    private static String readString(String s, int[] pos) {
        StringBuilder sb = new StringBuilder();
        pos[0]++; // opening quote
        while (pos[0] < s.length()) {
            char c = s.charAt(pos[0]++);
            if (c == '"') {
                return sb.toString();
            }
            if (c != '\\') {
                sb.append(c);
                continue;
            }
            if (pos[0] >= s.length()) {
                break;
            }
            char e = s.charAt(pos[0]++);
            switch (e) {
                case 'n':
                    sb.append('\n');
                    break;
                case 't':
                    sb.append('\t');
                    break;
                case 'r':
                    sb.append('\r');
                    break;
                case 'b':
                    sb.append('\b');
                    break;
                case 'f':
                    sb.append('\f');
                    break;
                case 'u':
                    if (pos[0] + 4 <= s.length()) {
                        try {
                            sb.append((char) Integer.parseInt(s.substring(pos[0], pos[0] + 4), 16));
                        } catch (NumberFormatException ex) {
                            sb.append('?');
                        }
                        pos[0] += 4;
                    }
                    break;
                default:
                    sb.append(e);
                    break;
            }
        }
        return sb.toString();
    }

    private static void skipSpace(String s, int[] pos) {
        while (pos[0] < s.length() && Character.isWhitespace(s.charAt(pos[0]))) {
            pos[0]++;
        }
    }

    /** Appends to the parallel arrays, doubling them when full. */
    private void add(String key, JsonValue value) {
        if (count == items.length) {
            int bigger = items.length == 0 ? 4 : items.length * 2;
            JsonValue[] newItems = new JsonValue[bigger];
            String[] newKeys = new String[bigger];
            for (int i = 0; i < count; i++) {
                newItems[i] = items[i];
                newKeys[i] = keys[i];
            }
            items = newItems;
            keys = newKeys;
        }
        items[count] = value;
        keys[count] = key == null ? "" : key;
        count++;
    }
}
