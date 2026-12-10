package ecobox;

import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.io.OutputStreamWriter;
import java.io.Writer;
import java.net.HttpURLConnection;
import java.net.InetSocketAddress;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.ZoneOffset;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Base64;
import javax.net.ssl.SSLSocket;
import javax.net.ssl.SSLSocketFactory;

/**
 * Sends one plain-text email either through Gmail SMTP (app password) or the
 * Resend HTTP API, using only JDK classes (no mail library, no JSON library).
 *
 * Gmail SMTP credentials live only in the backend environment or ignored .env:
 *   GMAIL_USER=your-address@gmail.com
 *   SMTP_HOST=smtp.gmail.com     (optional)
 *   SMTP_PORT=465                (optional)
 *   EMAIL_FROM=your-address@gmail.com   (optional; defaults to SMTP_USER)
 *   GMAIL_APP_PASSWORD=your-app-password
 * No credential is read from config.txt or smtp.local.txt. Mock mode saves mail locally.
 *
 * Resend stays available as a fallback:
 *   RESEND_API_KEY=re_xxxxxxxx
 *   EMAIL_FROM=UM EcoBox &lt;no-reply@your-verified-domain&gt;
 *
 * When nothing is configured, isConfigured() is false and the web GUI falls
 * back to a mailto: draft, so reminders still work during evaluation.
 */
public class MailHelper {
    private static final String DEFAULT_ENDPOINT = "https://api.resend.com/emails";
    private static final String DEFAULT_SMTP_HOST = "smtp.gmail.com";
    private static final int DEFAULT_SMTP_PORT = 465;

    public boolean isConfigured() {
        return RuntimeEnv.mock() || smtpConfigured() || resendConfigured();
    }

    /** Sends the message; any failure becomes a MailServiceException. */
    public void send(String to, String subject, String text) throws MailServiceException {
        if (to == null || to.trim().isEmpty()) {
            throw new MailServiceException("This student has no email address on file.");
        }
        String recipient = to.trim();
        if (!recipient.matches("[^\\s<>@]+@[^\\s<>@]+\\.[^\\s<>@]+") || subject.contains("\r") || subject.contains("\n")) {
            throw new MailServiceException("Invalid email recipient or subject.");
        }
        if (RuntimeEnv.mock()) {
            try {
                java.nio.file.Path dir = java.nio.file.Path.of("mail_outbox");
                java.nio.file.Files.createDirectories(dir);
                String id = User.hashPassword(recipient, subject + text).substring(0, 24);
                java.nio.file.Files.writeString(dir.resolve(id + ".txt"), "MOCK EMAIL - not sent\nTo: " + recipient + "\nSubject: " + subject + "\n\n" + text, StandardCharsets.UTF_8);
                return;
            } catch (IOException e) { throw new MailServiceException("Could not save mock email."); }
        }
        String body = text;
        String allowTo = FileStorageManager.readConfigValue("EMAIL_ALLOW_TO").trim();
        if (!allowTo.isEmpty() && !recipient.equalsIgnoreCase(allowTo)) {
            body = "Demo copy - original recipient: " + recipient + "\n\n" + text;
            recipient = allowTo;
        }
        if (smtpConfigured()) {
            sendSmtp(recipient, subject, body);
            return;
        }
        sendResend(recipient, subject, body);
    }

    /* ------------------------------------------------------------ Gmail SMTP */

    private static boolean smtpConfigured() {
        return !smtpUser().isEmpty() && !smtpPassword().isEmpty();
    }

    private static boolean resendConfigured() {
        return !FileStorageManager.readSecret("RESEND_API_KEY").isEmpty()
                && !FileStorageManager.readConfigValue("EMAIL_FROM").isEmpty();
    }

    private static String smtpUser() {
        String user = RuntimeEnv.get("GMAIL_USER");
        if (user.isEmpty()) {
            user = RuntimeEnv.get("SMTP_USER");
        }
        if (user.isEmpty()) {
            String from = RuntimeEnv.get("EMAIL_FROM");
            int lt = from.indexOf('<');
            int gt = from.indexOf('>');
            if (lt >= 0 && gt > lt) {
                user = from.substring(lt + 1, gt).trim();
            } else if (from.contains("@")) {
                user = from.trim();
            }
        }
        return user;
    }

    private static String smtpPassword() {
        String password = FileStorageManager.readSecret("SMTP_APP_PASSWORD");
        if (password.isEmpty()) {
            password = FileStorageManager.readSecret("GMAIL_APP_PASSWORD");
        }
        return password.startsWith("your_") ? "" : password.replace(" ", "");
    }

    private void sendSmtp(String to, String subject, String text) throws MailServiceException {
        String user = smtpUser();
        String password = smtpPassword();
        String host = FileStorageManager.readConfigValue("SMTP_HOST");
        if (host.isEmpty()) {
            host = DEFAULT_SMTP_HOST;
        }
        int port = DEFAULT_SMTP_PORT;
        String portText = FileStorageManager.readConfigValue("SMTP_PORT");
        if (!portText.isEmpty()) {
            try {
                port = Integer.parseInt(portText);
            } catch (NumberFormatException e) {
                port = DEFAULT_SMTP_PORT;
            }
        }
        String fromHeader = FileStorageManager.readConfigValue("EMAIL_FROM");
        if (fromHeader.isEmpty()) {
            fromHeader = "UM EcoBox <" + user + ">";
        }
        String message = buildMessage(fromHeader, to, subject, text);

        SSLSocketFactory factory = (SSLSocketFactory) SSLSocketFactory.getDefault();
        try (SSLSocket socket = (SSLSocket) factory.createSocket()) {
            javax.net.ssl.SSLParameters tls = socket.getSSLParameters();
            tls.setEndpointIdentificationAlgorithm("HTTPS");
            socket.setSSLParameters(tls);
            socket.connect(new InetSocketAddress(host, port), 10000);
            socket.setSoTimeout(15000);
            socket.startHandshake();
            BufferedReader in = new BufferedReader(new InputStreamReader(socket.getInputStream(), StandardCharsets.UTF_8));
            Writer out = new OutputStreamWriter(socket.getOutputStream(), StandardCharsets.UTF_8);

            expect(in, "greeting", 220);
            say(out, "EHLO um-ecobox.local");
            expect(in, "EHLO", 250);
            say(out, "AUTH LOGIN");
            expect(in, "AUTH LOGIN", 334);
            say(out, Base64.getEncoder().encodeToString(user.getBytes(StandardCharsets.UTF_8)));
            expect(in, "username", 334);
            say(out, Base64.getEncoder().encodeToString(password.getBytes(StandardCharsets.UTF_8)));
            expect(in, "app password", 235);
            say(out, "MAIL FROM:<" + user + ">");
            expect(in, "MAIL FROM", 250);
            say(out, "RCPT TO:<" + to + ">");
            expect(in, "RCPT TO", 250, 251);
            say(out, "DATA");
            expect(in, "DATA", 354);
            out.write(message);
            out.write("\r\n.\r\n");
            out.flush();
            expect(in, "message body", 250);
            say(out, "QUIT");
        } catch (MailServiceException e) {
            throw e;
        } catch (IOException e) {
            throw new MailServiceException("Could not reach Gmail SMTP: " + e.getMessage());
        }
    }

    private static void say(Writer out, String line) throws IOException {
        out.write(line);
        out.write("\r\n");
        out.flush();
    }

    /** Reads one (possibly multi-line) SMTP reply and checks its status code. */
    private static void expect(BufferedReader in, String stage, int... allowed) throws IOException, MailServiceException {
        String last = null;
        while (true) {
            String line = in.readLine();
            if (line == null) {
                throw new MailServiceException("Gmail closed the connection during " + stage + ".");
            }
            last = line;
            if (line.length() < 4 || line.charAt(3) == ' ') {
                break;
            }
        }
        int code = parseCode(last);
        for (int wanted : allowed) {
            if (code == wanted) {
                return;
            }
        }
        throw new MailServiceException("Gmail rejected " + stage + " (" + code + "). Check SMTP_USER and the 16-character app password: "
                + shorten(last));
    }

    private static int parseCode(String line) {
        if (line == null || line.length() < 3) {
            return 0;
        }
        try {
            return Integer.parseInt(line.substring(0, 3));
        } catch (NumberFormatException e) {
            return 0;
        }
    }

    private static String buildMessage(String fromHeader, String to, String subject, String text) {
        String encodedSubject = "=?UTF-8?B?"
                + Base64.getEncoder().encodeToString(subject.getBytes(StandardCharsets.UTF_8)) + "?=";
        String encodedBody = wrap(Base64.getEncoder().encodeToString(text.getBytes(StandardCharsets.UTF_8)), 76);
        String date = DateTimeFormatter.RFC_1123_DATE_TIME.format(ZonedDateTime.now(ZoneOffset.UTC));
        return "From: " + fromHeader + "\r\n"
                + "To: " + to + "\r\n"
                + "Subject: " + encodedSubject + "\r\n"
                + "Date: " + date + "\r\n"
                + "MIME-Version: 1.0\r\n"
                + "Content-Type: text/plain; charset=UTF-8\r\n"
                + "Content-Transfer-Encoding: base64\r\n"
                + "\r\n"
                + encodedBody;
    }

    private static String wrap(String text, int width) {
        StringBuilder wrapped = new StringBuilder(text.length() + text.length() / width * 2);
        for (int i = 0; i < text.length(); i += width) {
            if (i > 0) {
                wrapped.append("\r\n");
            }
            wrapped.append(text, i, Math.min(text.length(), i + width));
        }
        return wrapped.toString();
    }

    /* --------------------------------------------------------------- Resend */

    private void sendResend(String to, String subject, String text) throws MailServiceException {
        String key = FileStorageManager.readSecret("RESEND_API_KEY");
        String from = FileStorageManager.readConfigValue("EMAIL_FROM");
        if (key.isEmpty() || from.isEmpty()) {
            throw new MailServiceException(
                    "Email is not configured yet. Add SMTP_USER + SMTP_APP_PASSWORD (Gmail) or RESEND_API_KEY + EMAIL_FROM to the backend environment.");
        }
        String endpoint = FileStorageManager.readConfigValue("MAIL_API_URL");
        if (endpoint.isEmpty()) {
            endpoint = DEFAULT_ENDPOINT;
        }
        String payload = "{\"from\":" + Json.quote(from)
                + ",\"to\":[" + Json.quote(to) + "]"
                + ",\"subject\":" + Json.quote(subject)
                + ",\"text\":" + Json.quote(text) + "}";

        HttpURLConnection connection = null;
        try {
            connection = (HttpURLConnection) URI.create(endpoint).toURL().openConnection();
            connection.setRequestMethod("POST");
            connection.setConnectTimeout(8000);
            connection.setReadTimeout(12000);
            connection.setDoOutput(true);
            connection.setRequestProperty("Content-Type", "application/json; charset=UTF-8");
            connection.setRequestProperty("Authorization", "Bearer " + key);
            try (OutputStream out = connection.getOutputStream()) {
                out.write(payload.getBytes(StandardCharsets.UTF_8));
            }
            int status = connection.getResponseCode();
            if (status < 200 || status >= 300) {
                String detail = readText(connection.getErrorStream());
                throw new MailServiceException("The email service rejected the message (HTTP " + status + ")"
                        + (detail.isEmpty() ? "." : ": " + shorten(detail)));
            }
        } catch (IOException e) {
            throw new MailServiceException("Could not reach the email service: " + e.getMessage());
        } finally {
            if (connection != null) {
                connection.disconnect();
            }
        }
    }

    private static String readText(InputStream in) {
        if (in == null) {
            return "";
        }
        try (InputStream stream = in) {
            ByteArrayOutputStream buffer = new ByteArrayOutputStream();
            byte[] chunk = new byte[1024];
            int read;
            while ((read = stream.read(chunk)) != -1 && buffer.size() < 4096) {
                buffer.write(chunk, 0, read);
            }
            return new String(buffer.toByteArray(), StandardCharsets.UTF_8).trim();
        } catch (IOException e) {
            return "";
        }
    }

    /** Keeps the error text short enough to show in the admin panel. */
    private static String shorten(String text) {
        String oneLine = text.replace('\n', ' ').replace('\r', ' ');
        return oneLine.length() > 160 ? oneLine.substring(0, 160) + "..." : oneLine;
    }
}
