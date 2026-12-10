package ecobox;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;

/** Calendar events use the exact saved due instant; no Calendar API key is needed. */
public final class CalendarHelper {
    private static final DateTimeFormatter UTC = DateTimeFormatter.ofPattern("yyyyMMdd'T'HHmmss'Z'").withZone(ZoneOffset.UTC);
    private CalendarHelper() { }

    public static String dueLabel(long due) {
        return DateTimeFormatter.ofPattern("d MMM yyyy, h:mm:ss a 'MYT (UTC+08:00)'", java.util.Locale.ENGLISH)
                .withZone(ZoneId.of("Asia/Kuala_Lumpur")).format(Instant.ofEpochSecond(due));
    }

    public static String googleUrl(BorrowRecord r) {
        return "https://calendar.google.com/calendar/render?action=TEMPLATE&text=" + encode("Return EcoBox " + r.getContainerId())
                + "&dates=" + UTC.format(Instant.ofEpochSecond(r.getDueTime())) + "/" + UTC.format(Instant.ofEpochSecond(r.getDueTime() + 900))
                + "&details=" + encode("Return your container to any participating KK hub by this exact deadline. Collect your RM5 deposit at the counter.")
                + "&location=" + encode("Any participating Universiti Malaya KK EcoBox hub") + "&ctz=Asia%2FKuala_Lumpur";
    }

    /** RFC 5545 text with CRLF and UTF-8 lines folded at 75 octets. */
    public static String ics(BorrowRecord r) {
        String[] lines = {"BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//RePACK//UM EcoBox//EN", "CALSCALE:GREGORIAN", "BEGIN:VEVENT",
                "UID:" + r.getRecordId() + "-" + r.getBorrowTime() + "@repack.ecobox.local",
                "DTSTAMP:" + UTC.format(Instant.ofEpochSecond(r.getBorrowTime())),
                "DTSTART:" + UTC.format(Instant.ofEpochSecond(r.getDueTime())),
                "DTEND:" + UTC.format(Instant.ofEpochSecond(r.getDueTime() + 900)),
                "SUMMARY:" + escape("Return EcoBox " + r.getContainerId()),
                "DESCRIPTION:" + escape("Return to any participating KK hub. Exact deadline: " + dueLabel(r.getDueTime())),
                "LOCATION:Any participating Universiti Malaya KK EcoBox hub", "BEGIN:VALARM", "TRIGGER:-PT1H", "ACTION:DISPLAY",
                "DESCRIPTION:EcoBox return due in one hour", "END:VALARM", "END:VEVENT", "END:VCALENDAR"};
        StringBuilder result = new StringBuilder();
        for (int i = 0; i < lines.length; i++) {
            int octets = 0;
            for (int pos = 0; pos < lines[i].length();) {
                int cp = lines[i].codePointAt(pos);
                String ch = new String(Character.toChars(cp));
                int size = ch.getBytes(StandardCharsets.UTF_8).length;
                if (octets + size > 75) { result.append("\r\n "); octets = 1; }
                result.append(ch); octets += size; pos += Character.charCount(cp);
            }
            result.append("\r\n");
        }
        return result.toString();
    }

    private static String encode(String s) { return URLEncoder.encode(s, StandardCharsets.UTF_8); }
    private static String escape(String s) { return s.replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,").replace("\n", "\\n"); }
}
