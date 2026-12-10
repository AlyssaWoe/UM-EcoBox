package ecobox;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.Base64;

/**
 * The connection between the web GUI and the Java backend.
 *
 * Uses only the JDK built-in HttpServer. Every request is answered by calling
 * EcoBoxManager, so all business rules, data storage and file I/O stay in
 * Java; the browser only displays results and sends user input.
 *
 * The same server also hosts the built website (ai-studio-app/dist), so one
 * Java process is the whole application: http://localhost:8080
 *
 * Each request runs on its own thread. Normal routes run while holding the
 * manager lock, one at a time, so the console menu and the web GUI can safely
 * share the same arrays. The Ask EcoBox stream (/api/agent/chat) does not hold
 * the lock while it writes; its tools take the lock only for each data read,
 * so other pages, and the Stop button, keep working during a long reply.
 */
public class WebServerBridge {
    /** One API route. It may throw any EcoBoxException; dispatch() turns it into JSON. */
    private interface Route {
        void handle(HttpExchange exchange) throws IOException, EcoBoxException;
    }


    private final EcoBoxManager manager;
    private final SessionStore sessions = new SessionStore();
    private final EcoBoxAgent agent;
    private final int port;
    private final String webRoot;
    private HttpServer server;
    /**
     * Body of the request being handled. Requests are handled one at a time
     * (synchronized dispatch), so one field is enough.
     */
    private String currentBody = "";

    public WebServerBridge(EcoBoxManager manager, int port) {
        this.manager = manager;
        this.port = port;
        String configured = FileStorageManager.readConfigValue("WEB_ROOT");
        this.webRoot = configured.isEmpty() ? "../ai-studio-app/dist" : configured;
        this.agent = new EcoBoxAgent(manager);
    }

    public int getPort() {
        return port;
    }

    /** True when the built website exists, so http://localhost:port shows the GUI. */
    public boolean hasWebsite() {
        return new File(webRoot, "index.html").isFile();
    }

    public void start() throws IOException {
        server = HttpServer.create(new InetSocketAddress(RuntimeEnv.value("BIND_ADDRESS", "127.0.0.1"), port), 0);
        // Public
        route("/api/health", this::handleHealth);
        route("/api/config", this::handleConfig);
        route("/api/stats", this::handleStats);
        route("/api/locations", this::handleLocations);
        route("/api/colleges", this::handleColleges);
        route("/api/college-activity", this::handleCollegeActivity);
        route("/api/league", this::handleLeague);
        route("/api/map-data", this::handleMapData);
        // Accounts
        route("/api/auth/login", this::handleLogin);
        route("/api/auth/register", this::handleRegister);
        route("/api/auth/logout", this::handleLogout);
        route("/api/me", this::handleMe);
        route("/api/me/college", this::handleStudentCollege);
        route("/api/me/preferences", this::handlePreferences);
        route("/api/me/profile", this::handleProfile);
        route("/api/borrow/calendar", this::handleCalendar);
        // Student
        route("/api/borrow", this::handleBorrow);
        route("/api/return", this::handleReturn);
        route("/api/assistant", this::handleAssistant);
        // Ask EcoBox agent
        server.createContext("/api/agent/chat", this::handleAgentChat);
        route("/api/agent/stop", this::handleAgentStop);
        route("/api/agent/sessions", this::handleAgentSessions);
        route("/api/agent/session", this::handleAgentSession);
        route("/api/agent/session/delete", this::handleAgentSessionDelete);
        route("/api/agent/notes", this::handleAgentNotes);
        route("/api/agent/notes/delete", this::handleAgentNoteDelete);
        // Admin
        route("/api/admin/overview", this::handleAdminOverview);
        route("/api/admin/hub-stock", this::handleHubStock);
        route("/api/admin/sweep", this::handleSweep);
        route("/api/admin/unblock", this::handleUnblock);
        route("/api/admin/reminders", this::handleReminders);
        route("/api/admin/reminders/send", this::handleReminderSend);
        route("/api/admin/reminders/send-stacked", this::handleReminderSendStacked);
        route("/api/admin/report/esg", this::handleEsgReport);
        route("/api/admin/summary", this::handleSummary);
        route("/api/admin/return-photos", this::handleReturnPhotos);
        route("/api/admin/return-photo", this::handleReturnPhotoFile);
        // Unknown API paths and the website itself
        server.createContext("/api", exchange -> {
            sendJson(exchange, 404, errorJson("NOT_FOUND", "Unknown API route."));
        });
        server.createContext("/", this::handleStatic);
        // One thread per request (a lambda for java.util.concurrent.Executor; no collection classes involved).
        server.setExecutor(task -> {
            Thread worker = new Thread(task, "ecobox-web");
            worker.setDaemon(true);
            worker.start();
        });
        server.start();
    }

    public void stop() {
        if (server != null) {
            server.stop(0);
        }
    }

    private void route(String path, Route handler) {
        server.createContext(path, exchange -> dispatch(exchange, handler));
    }

    /**
     * Runs one route. Any EcoBoxException is caught here and its overridden
     * getHttpStatus()/getCode() decide the reply, so each route only has to
     * throw the right exception.
     */
    private void dispatch(HttpExchange exchange, Route handler) throws IOException {
        try {
            if ("OPTIONS".equalsIgnoreCase(exchange.getRequestMethod())) {
                exchange.getResponseHeaders().set("Allow", "GET, POST, OPTIONS");
                exchange.sendResponseHeaders(204, -1);
                exchange.close();
                return;
            }
            synchronized (manager) {
                currentBody = readBody(exchange);
                try {
                    handler.handle(exchange);
                } finally {
                    currentBody = "";
                }
            }
        } catch (EcoBoxException e) {
            sendJson(exchange, e.getHttpStatus(), errorJson(e.getCode(), e.getMessage()));
        } catch (RuntimeException e) {
            System.out.println("[web] " + exchange.getRequestURI().getPath() + " failed: " + e);
            sendJson(exchange, 500, errorJson("SERVER_ERROR", "Something went wrong on the server. Please try again."));
        }
    }

    // ------------------------------------------------------------- public

    private void handleHealth(HttpExchange exchange) throws IOException {
        sendJson(exchange, 200, "{\"ok\":true,\"service\":\"UM EcoBox Java backend\","
                + Json.field("port", port) + "}");
    }

    private void handleConfig(HttpExchange exchange) throws IOException {
        StringBuilder sb = new StringBuilder("{\"ok\":true,");
        sb.append(Json.field("mapsApiKey", FileStorageManager.readConfigValue("MAPS_API_KEY"))).append(',');
        sb.append(Json.field("externalServicesMode", RuntimeEnv.mock() ? "mock" : "live")).append(',');
        sb.append(Json.field("visionModel", RuntimeEnv.value("GEMINI_MODEL", "gemini-3.5-flash-lite"))).append(',');
        sb.append(Json.field("aiConfigured", manager.getAiHelper().isConfigured())).append(',');
        sb.append(Json.field("googleRoutes", agent.hasGoogleRoutes())).append(',');
        sb.append(Json.field("routeProvider", agent.routeProvider())).append(',');
        sb.append(Json.field("picPhone", manager.getPicContact())).append(',');
        sb.append(Json.field("emailConfigured", manager.getMailHelper().isConfigured())).append(',');
        sb.append(Json.field("hubName", EcoBoxManager.HUB_LOCATION_NAME)).append(',');
        sb.append(Json.field("hubLocId", EcoBoxManager.HUB_LOCATION_ID)).append(',');
        sb.append(Json.field("hubZone", EcoBoxManager.HUB_ZONE)).append(',');
        sb.append(Json.field("hubLat", EcoBoxManager.HUB_LATITUDE)).append(',');
        sb.append(Json.field("hubLng", EcoBoxManager.HUB_LONGITUDE)).append(',');
        sb.append(Json.field("whatsappUrl", manager.getPicWhatsAppUrl())).append(',');
        sb.append(Json.quote("reminderDays")).append(':').append(intArrayJson(EcoBoxManager.REMINDER_DAYS)).append(',');
        sb.append(Json.quote("warningDays")).append(':').append(intArrayJson(EcoBoxManager.WARNING_DAYS)).append(',');
        sb.append(Json.field("finalWarningDay", EcoBoxManager.FINAL_WARNING_DAY)).append(',');
        sb.append("\"rules\":{")
                .append(Json.field("borrowHours", EcoBoxManager.BORROW_HOURS)).append(',')
                .append(Json.field("blockHours", EcoBoxManager.BLOCK_AFTER_HOURS)).append(',')
                .append(Json.field("pointsPerReturn", EcoBoxManager.POINTS_PER_RETURN)).append(',')
                .append(Json.field("gramsPerCycle", EcoBoxManager.GRAMS_PER_CYCLE)).append(',')
                .append(Json.field("depositRm", EcoBoxManager.DEPOSIT_RM)).append(',')
                .append(Json.field("studentEmailDomain", EcoBoxManager.STUDENT_EMAIL_DOMAIN))
                .append("},\"tiers\":[");
        for (int i = 0; i < Student.TIER_NAMES.length; i++) {
            if (i > 0) {
                sb.append(',');
            }
            sb.append('{').append(Json.field("name", Student.TIER_NAMES[i])).append(',')
                    .append(Json.field("points", Student.TIER_POINTS[i])).append('}');
        }
        sb.append("]}");
        sendJson(exchange, 200, sb.toString());
    }

    private void handleStats(HttpExchange exchange) throws IOException {
        manager.checkOverdueAccounts();
        sendJson(exchange, 200, "{\"ok\":true,\"stats\":" + statsJson() + "}");
    }

    private void handleLocations(HttpExchange exchange) throws IOException {
        sendJson(exchange, 200, "{\"ok\":true,\"locations\":" + locationsJson(exchange) + "}");
    }

    private void handleColleges(HttpExchange exchange) throws IOException {
        sendJson(exchange, 200, "{\"ok\":true,\"colleges\":" + collegesJson() + "}");
    }

    private void handleCollegeActivity(HttpExchange exchange) throws IOException {
        manager.checkOverdueAccounts();
        sendJson(exchange, 200, "{\"ok\":true,\"colleges\":" + collegeActivityJson() + "}");
    }

    private void handleLeague(HttpExchange exchange) throws IOException {
        sendJson(exchange, 200, "{\"ok\":true,\"league\":" + leagueJson() + "}");
    }

    private void handleMapData(HttpExchange exchange) throws IOException {
        sendJson(exchange, 200, manager.buildMapDataJson());
    }

    // ------------------------------------------------------------ accounts

    private void handleLogin(HttpExchange exchange) throws IOException, EcoBoxException {
        requirePost(exchange);
        User user = manager.login(param(exchange, "email"), param(exchange, "password"));
        manager.checkOverdueAccounts();
        String token = sessions.create(user.getUserId());
        sendJson(exchange, 200, "{\"ok\":true," + Json.field("token", token)
                + ",\"user\":" + userJson(user) + "}");
    }

    private void handleRegister(HttpExchange exchange) throws IOException, EcoBoxException {
        requirePost(exchange);
        Student student = manager.registerStudent(param(exchange, "name"), param(exchange, "email"),
                param(exchange, "kkCode"), param(exchange, "password"));
        String token = sessions.create(student.getUserId());
        sendJson(exchange, 200, "{\"ok\":true," + Json.field("token", token)
                + ",\"user\":" + userJson(student) + "}");
    }

    private void handleLogout(HttpExchange exchange) throws IOException, EcoBoxException {
        requirePost(exchange);
        sessions.remove(bearerToken(exchange));
        sendJson(exchange, 200, "{\"ok\":true}");
    }

    /** Notification settings belong to the authenticated account and persist across restarts. */
    private void handlePreferences(HttpExchange exchange) throws IOException, EcoBoxException {
        User user = requireUser(exchange);
        if ("POST".equalsIgnoreCase(exchange.getRequestMethod())) {
            String value = param(exchange, "emailUpdates");
            if (!("true".equals(value) || "false".equals(value))) throw new InvalidInputException("Choose whether daily email reminders are enabled.");
            manager.getPreferences().setReminders(user.getUserId(), Boolean.parseBoolean(value));
        } else if (!"GET".equalsIgnoreCase(exchange.getRequestMethod())) {
            throw new InvalidInputException("Use GET or POST for notification preferences.");
        }
        sendJson(exchange, 200, "{\"ok\":true," + Json.field("emailUpdates", manager.getPreferences().remindersEnabled(user.getUserId())) + "}");
    }

    /** Full profile belongs to the authenticated account, including its text-encoded photo. */
    private void handleProfile(HttpExchange exchange) throws IOException, EcoBoxException {
        User user = requireUser(exchange);
        if ("POST".equalsIgnoreCase(exchange.getRequestMethod())) {
            String emailUpdates = param(exchange, "emailUpdates");
            if (!("true".equals(emailUpdates) || "false".equals(emailUpdates))) throw new InvalidInputException("Invalid email preference.");
            manager.getStorage().saveProfile(user, param(exchange, "displayName"), param(exchange, "photoDataUrl"),
                    param(exchange, "productUpdates"), param(exchange, "publicImpact"), param(exchange, "compactView"));
            manager.getPreferences().setReminders(user.getUserId(), Boolean.parseBoolean(emailUpdates));
        } else if (!"GET".equalsIgnoreCase(exchange.getRequestMethod())) {
            throw new InvalidInputException("Use GET or POST for profile settings.");
        }
        sendJson(exchange, 200, manager.getStorage().profileJson(user));
    }

    private void handleMe(HttpExchange exchange) throws IOException, EcoBoxException {
        manager.checkOverdueAccounts();
        User user = requireUser(exchange);
        sendJson(exchange, 200, "{\"ok\":true,\"user\":" + userJson(user) + "}");
    }


    /** Students may correct a migrated or changed residential college. */
    private void handleStudentCollege(HttpExchange exchange) throws IOException, EcoBoxException {
        requirePost(exchange); Student student = requireStudent(exchange);
        manager.updateStudentCollege(student, param(exchange, "kkCode"));
        sendJson(exchange, 200, "{\"ok\":true,\"user\":" + userJson(student) + "}");
    }

    /** Calendar downloads never expose another student's loan or require a Google key. */
    private void handleCalendar(HttpExchange exchange) throws IOException, EcoBoxException {
        User user = requireUser(exchange); BorrowRecord record = null;
        String id = param(exchange, "id");
        for (int i = 0; i < manager.getRecordCount(); i++) if (manager.getRecord(i).getRecordId().equals(id)) record = manager.getRecord(i);
        if (record == null || (!(user instanceof Admin) && !record.getUserId().equals(user.getUserId()))) {
            throw new InvalidLoginException("This calendar event is not available to your account.");
        }
        exchange.getResponseHeaders().set("Content-Disposition", "attachment; filename=ecobox-due.ics");
        sendText(exchange, 200, "text/calendar; charset=UTF-8", CalendarHelper.ics(record));
    }

    /** Only the committee can adjust physical available inventory. */
    private void handleHubStock(HttpExchange exchange) throws IOException, EcoBoxException {
        requirePost(exchange); Admin admin = requireAdmin(exchange);
        String raw = param(exchange, "stock");
        if (!raw.matches("[0-9]{1,3}")) throw new InvalidInputException("Enter a whole stock number from 0 to 100.");
        manager.setHubStock(admin.getEmail(), param(exchange, "locId"), Integer.parseInt(raw));
        sendJson(exchange, 200, "{\"ok\":true,\"locations\":" + locationsJson(exchange) + "}");
    }

    // ------------------------------------------------------------- student

    private void handleBorrow(HttpExchange exchange) throws IOException, EcoBoxException {
        requirePost(exchange);
        Student student = requireStudent(exchange);
        BorrowRecord record = manager.borrow(student.getEmail(),
                param(exchange, "containerId"), param(exchange, "locId"));
        sendJson(exchange, 200, "{\"ok\":true,\"record\":" + recordJson(record)
                + ",\"user\":" + userJson(student) + "}");
    }

    private void handleReturn(HttpExchange exchange) throws IOException, EcoBoxException {
        requirePost(exchange);
        Student student = requireStudent(exchange);
        manager.checkOverdueAccounts();
        if (!student.canBorrow()) throw new AccountBlockedException("Return this container through the committee to reactivate borrowing.");
        BorrowRecord open = manager.findOpenRecordForUser(student.getUserId());
        if (open == null) throw new InvalidInputException("You have no container to return.");
        LocationNode hub = manager.findLocationById(param(exchange, "locId"));
        if (hub == null || !hub.isParticipating()) throw new InvalidInputException("Choose a participating KK return hub.");
        byte[] photo = decodeReturnPhoto(param(exchange, "photo"));
        int before = student.getRewardPoints();
        EcoBoxManager.ReturnReceipt receipt = manager.returnContainer(student.getEmail(), param(exchange, "containerId"), hub.getLocId(), photo);
        BorrowRecord record = receipt.record;
        String verification = receipt.verification;
        sendJson(exchange, 200, "{\"ok\":true,\"record\":" + recordJson(record) + ",\"verification\":" + verification + ","
                + Json.field("pointsEarned", student.getRewardPoints() - before) + "," + Json.field("onTime", record.isOnTimeReturn())
                + ",\"user\":" + userJson(student) + "}");
    }

    /** Decodes the compressed JPEG the return page sends as a data URL. */
    private static byte[] decodeReturnPhoto(String dataUrl) throws InvalidReturnPhotoException {
        String prefix = "data:image/jpeg;base64,";
        if (!dataUrl.startsWith(prefix)) {
            throw new InvalidReturnPhotoException("The photo could not be read. Take it again.");
        }
        if (dataUrl.length() > 4_000_000) {
            throw new InvalidReturnPhotoException("That photo is too large. Take a normal camera photo.");
        }
        try {
            byte[] bytes = Base64.getDecoder().decode(dataUrl.substring(prefix.length()));
            if (bytes.length == 0 || bytes.length > 3_000_000) {
                throw new InvalidReturnPhotoException("That photo is too large. Take a normal camera photo.");
            }
            return bytes;
        } catch (IllegalArgumentException e) {
            throw new InvalidReturnPhotoException("The photo could not be read. Take it again.");
        }
    }

    /** Newest returned boxes that have an uploaded photo, for the committee gallery. */
    private void handleReturnPhotos(HttpExchange exchange) throws IOException, EcoBoxException {
        requireAdmin(exchange);
        StringBuilder sb = new StringBuilder("{\"ok\":true,\"photos\":[");
        int shown = 0;
        for (int i = manager.getRecordCount() - 1; i >= 0 && shown < 24; i--) {
            BorrowRecord record = manager.getRecord(i);
            if (!BorrowRecord.STATUS_RETURNED.equals(record.getStatus())
                    || !FileStorageManager.hasReturnPhoto(record.getRecordId())) {
                continue;
            }
            User user = manager.findUserById(record.getUserId());
            if (shown > 0) {
                sb.append(',');
            }
            sb.append('{')
                    .append(Json.field("recordId", record.getRecordId())).append(',')
                    .append(Json.field("containerId", record.getContainerId())).append(',')
                    .append(Json.field("studentName", user == null ? record.getUserId() : user.getName())).append(',')
                    .append(Json.field("studentEmail", user == null ? "" : user.getEmail())).append(',')
                    .append(Json.field("returnedAt", record.getReturnTime())).append(',')
                    .append(Json.field("returnLocId", record.getReturnLocId()))
                    .append('}');
            shown++;
        }
        sb.append("]}");
        sendJson(exchange, 200, sb.toString());
    }

    /** Streams one return photo; only the committee session may read it. */
    private void handleReturnPhotoFile(HttpExchange exchange) throws IOException, EcoBoxException {
        requireAdmin(exchange);
        File file = FileStorageManager.returnPhotoFile(param(exchange, "id"));
        if (file == null || !file.isFile()) {
            throw new InvalidInputException("That return photo is no longer available.");
        }
        byte[] bytes = readFile(file);
        exchange.getResponseHeaders().set("Content-Type", "image/jpeg");
        exchange.getResponseHeaders().set("Cache-Control", "no-store");
        exchange.getResponseHeaders().set("X-Content-Type-Options", "nosniff");
        exchange.sendResponseHeaders(200, bytes.length);
        try (OutputStream out = exchange.getResponseBody()) {
            out.write(bytes);
        }
    }

    /**
     * Grounded assistant. Tries the online AI first; if AIHelper throws
     * AIServiceException the Java rule-based answer is used instead, and the
     * reply says which one answered.
     */
    private void handleAssistant(HttpExchange exchange) throws IOException, EcoBoxException {
        requirePost(exchange);
        User user = optionalUser(exchange);
        String question = param(exchange, "question");
        double lat = parseDouble(param(exchange, "lat"));
        double lng = parseDouble(param(exchange, "lng"));
        boolean hasLocation = !Double.isNaN(lat) && !Double.isNaN(lng);
        if (hasLocation && EcoBoxManager.distanceMeters(lat, lng, 3.1209, 101.6538) > 5000) {
            // Far away from UM: distances would be meaningless, so ignore them.
            hasLocation = false;
        }
        String reply;
        String source;
        String note = "";
        try {
            reply = manager.askAssistant(user, question, lat, lng, hasLocation);
            source = "ai";
        } catch (AIServiceException e) {
            reply = manager.answerOffline(user, question, lat, lng, hasLocation);
            source = "offline";
            note = e.getMessage();
        }
        sendJson(exchange, 200, "{\"ok\":true," + Json.field("reply", reply) + ","
                + Json.field("source", source) + "," + Json.field("note", note) + ","
                + Json.field("usedLocation", hasLocation) + "}");
    }

    // ---------------------------------------------------------- Ask EcoBox

    /**
     * Streams one agent reply as NDJSON (one JSON event per line). The browser
     * sends only the session id and the new message; Java rebuilds the context
     * from the TXT memory. Runs outside the manager lock (see class comment).
     */
    private void handleAgentChat(HttpExchange exchange) throws IOException {
        try {
            if (!"POST".equalsIgnoreCase(exchange.getRequestMethod())) {
                sendJson(exchange, 400, errorJson("INVALID_INPUT", "Use POST for this action."));
                return;
            }
            String body = readBody(exchange);
            User user;
            synchronized (manager) {
                user = optionalUser(exchange);
            }
            if (user == null) {
                sendJson(exchange, 401, errorJson("INVALID_LOGIN", "Your session has ended. Please log in again."));
                return;
            }
            String sessionId = valueOr(findParam(body, "sessionId"));
            String message = valueOr(findParam(body, "message"));
            boolean regenerate = "1".equals(findParam(body, "regenerate"));
            double lat = parseDouble(valueOr(findParam(body, "lat")));
            double lng = parseDouble(valueOr(findParam(body, "lng")));
            boolean hasGps = !Double.isNaN(lat) && !Double.isNaN(lng)
                    && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
            exchange.getResponseHeaders().set("Content-Type", "application/x-ndjson; charset=UTF-8");
            exchange.getResponseHeaders().set("Cache-Control", "no-store");
            exchange.getResponseHeaders().set("X-Accel-Buffering", "no");
            exchange.getResponseHeaders().set("X-Content-Type-Options", "nosniff");
            exchange.sendResponseHeaders(200, 0); // chunked: events are flushed as they happen
            AgentSink sink = new AgentSink(exchange.getResponseBody());
            agent.chat(user, sessionId, message, regenerate, hasGps, lat, lng, sink);
        } catch (RuntimeException e) {
            System.out.println("[agent] chat failed: " + e);
        } finally {
            exchange.close();
        }
    }

    private void handleAgentStop(HttpExchange exchange) throws IOException, EcoBoxException {
        requirePost(exchange);
        User user = requireUser(exchange);
        ChatSession session = requireChatSession(user, param(exchange, "sessionId"));
        boolean stopped = agent.getGuard().stop(session.getSessionId());
        sendJson(exchange, 200, "{\"ok\":true," + Json.field("stopped", stopped) + "}");
    }

    private void handleAgentSessions(HttpExchange exchange) throws IOException, EcoBoxException {
        User user = requireUser(exchange);
        ChatSession[] list = agent.getMemory().listSessions(user.getUserId());
        StringBuilder sb = new StringBuilder("{\"ok\":true,\"sessions\":[");
        for (int i = 0; i < list.length; i++) {
            sb.append(i > 0 ? "," : "").append('{')
                    .append(Json.field("sessionId", list[i].getSessionId())).append(',')
                    .append(Json.field("title", list[i].getTitle())).append(',')
                    .append(Json.field("updatedAt", list[i].getUpdatedAt())).append('}');
        }
        sendJson(exchange, 200, sb.append("]}").toString());
    }

    /** One conversation with its live messages and their tool cards. */
    private void handleAgentSession(HttpExchange exchange) throws IOException, EcoBoxException {
        User user = requireUser(exchange);
        ChatSession session = requireChatSession(user, param(exchange, "id"));
        ChatMessage[] list = agent.getMemory().liveMessages(session.getSessionId());
        StringBuilder sb = new StringBuilder("{\"ok\":true,\"session\":{");
        sb.append(Json.field("sessionId", session.getSessionId())).append(',')
                .append(Json.field("title", session.getTitle())).append(',')
                .append(Json.field("compressed", session.getSummarizedCount())).append("},\"messages\":[");
        for (int i = 0; i < list.length; i++) {
            ChatMessage m = list[i];
            sb.append(i > 0 ? "," : "").append('{')
                    .append(Json.field("messageId", m.getMessageId())).append(',')
                    .append(Json.field("role", m.getRole())).append(',')
                    .append(Json.field("status", m.getStatus())).append(',')
                    .append(Json.field("time", m.getTime())).append(',')
                    .append(Json.field("content", m.getContent())).append(',')
                    .append("\"tools\":").append(m.getCardsJson()).append('}');
        }
        sendJson(exchange, 200, sb.append("]}").toString());
    }

    private void handleAgentSessionDelete(HttpExchange exchange) throws IOException, EcoBoxException {
        requirePost(exchange);
        User user = requireUser(exchange);
        ChatSession session = requireChatSession(user, param(exchange, "id"));
        agent.getGuard().stop(session.getSessionId());
        agent.getMemory().deleteSession(session.getSessionId(), user.getUserId());
        sendJson(exchange, 200, "{\"ok\":true}");
    }

    private void handleAgentNotes(HttpExchange exchange) throws IOException, EcoBoxException {
        User user = requireUser(exchange);
        MemoryNote[] notes = agent.getMemory().notesFor(user.getUserId());
        StringBuilder sb = new StringBuilder("{\"ok\":true,\"notes\":[");
        for (int i = 0; i < notes.length; i++) {
            sb.append(i > 0 ? "," : "").append('{')
                    .append(Json.field("noteId", notes[i].getNoteId())).append(',')
                    .append(Json.field("kind", notes[i].getKind())).append(',')
                    .append(Json.field("text", notes[i].getText())).append(',')
                    .append(Json.field("time", notes[i].getTime())).append('}');
        }
        sendJson(exchange, 200, sb.append("]}").toString());
    }

    private void handleAgentNoteDelete(HttpExchange exchange) throws IOException, EcoBoxException {
        requirePost(exchange);
        User user = requireUser(exchange);
        if (!agent.getMemory().deleteNote(param(exchange, "noteId"), user.getUserId())) {
            throw new InvalidInputException("That note doesn't exist.");
        }
        sendJson(exchange, 200, "{\"ok\":true}");
    }

    /** The conversation, only if it belongs to this user (otherwise it simply "doesn't exist"). */
    private ChatSession requireChatSession(User user, String sessionId) throws InvalidInputException {
        ChatSession session = agent.getMemory().findSession(sessionId, user.getUserId());
        if (session == null) {
            throw new InvalidInputException("That conversation doesn't exist.");
        }
        return session;
    }

    private static String valueOr(String value) {
        return value == null ? "" : value;
    }

    // --------------------------------------------------------------- admin

    private void handleAdminOverview(HttpExchange exchange) throws IOException, EcoBoxException {
        requireAdmin(exchange);
        manager.checkOverdueAccounts();
        long now = EcoBoxManager.nowSeconds();
        StringBuilder sb = new StringBuilder("{\"ok\":true,\"stats\":").append(statsJson());
        sb.append(",\"open\":[");
        BorrowRecord[] open = manager.getOpenRecords();
        for (int i = 0; i < open.length; i++) {
            if (i > 0) {
                sb.append(',');
            }
            BorrowRecord r = open[i];
            User u = manager.findUserById(r.getUserId());
            sb.append("{\"record\":").append(recordJson(r)).append(',')
                    .append(Json.field("studentName", u == null ? r.getUserId() : u.getName())).append(',')
                    .append(Json.field("studentEmail", u == null ? "" : u.getEmail())).append(',')
                    .append(Json.field("hoursOut", (now - r.getBorrowTime()) / 3600.0))
                    .append('}');
        }
        sb.append("],\"blocked\":[");
        Student[] blocked = manager.getBlockedStudents();
        for (int i = 0; i < blocked.length; i++) {
            if (i > 0) {
                sb.append(',');
            }
            BorrowRecord r = manager.findOpenRecordForUser(blocked[i].getUserId());
            sb.append("{\"student\":").append(studentJson(blocked[i])).append(",\"record\":")
                    .append(r == null ? "null" : recordJson(r)).append('}');
        }
        sb.append("],\"locations\":").append(locationsJson(exchange));
        sb.append(",\"league\":").append(leagueJson());
        sb.append(",\"students\":[");
        boolean first = true;
        for (int i = 0; i < manager.getUserCount(); i++) {
            User u = manager.getUser(i);
            if (u instanceof Student) {
                if (!first) {
                    sb.append(',');
                }
                first = false;
                sb.append(studentJson((Student) u));
            }
        }
        sb.append("]}");
        sendJson(exchange, 200, sb.toString());
    }

    private void handleSweep(HttpExchange exchange) throws IOException, EcoBoxException {
        requirePost(exchange);
        requireAdmin(exchange);
        int blocked = manager.checkOverdueAccounts();
        sendJson(exchange, 200, "{\"ok\":true," + Json.field("blocked", blocked) + "}");
    }

    private void handleUnblock(HttpExchange exchange) throws IOException, EcoBoxException {
        requirePost(exchange);
        Admin admin = requireAdmin(exchange);
        BorrowRecord record = manager.unblockStudent(admin.getEmail(), param(exchange, "studentEmail"), param(exchange, "locId"));
        sendJson(exchange, 200, "{\"ok\":true,\"record\":"
                + (record == null ? "null" : recordJson(record)) + "}");
    }

    /**
     * Reminder queue for the admin panel: every reminder or warning that is due
     * now and was not emailed yet (day 1-3 reminders, a warning every day from 4 to 10).
     */
    private void handleReminders(HttpExchange exchange) throws IOException, EcoBoxException {
        requireAdmin(exchange);
        Reminder[] queue = manager.buildReminderQueue();
        StringBuilder sb = new StringBuilder("{\"ok\":true,");
        sb.append(Json.field("emailConfigured", manager.getMailHelper().isConfigured())).append(',');
        sb.append(Json.quote("reminderDays")).append(':').append(intArrayJson(EcoBoxManager.REMINDER_DAYS)).append(',');
        sb.append(Json.quote("warningDays")).append(':').append(intArrayJson(EcoBoxManager.WARNING_DAYS)).append(',');
        sb.append(Json.field("finalWarningDay", EcoBoxManager.FINAL_WARNING_DAY)).append(',');
        sb.append(Json.field("hubName", EcoBoxManager.HUB_LOCATION_NAME)).append(',');
        sb.append(Json.field("whatsappUrl", manager.getPicWhatsAppUrl())).append(',');
        sb.append("\"reminders\":[");
        for (int i = 0; i < queue.length; i++) {
            if (i > 0) {
                sb.append(',');
            }
            sb.append(reminderJson(queue[i]));
        }
        sendJson(exchange, 200, sb.append("]}").toString());
    }

    /**
     * Sends one queued reminder with the Java MailHelper, or (mode=mark)
     * records one the admin already sent from their own mail app.
     */
    private void handleReminderSend(HttpExchange exchange) throws IOException, EcoBoxException {
        requirePost(exchange);
        Admin admin = requireAdmin(exchange);
        String recordId = param(exchange, "recordId");
        int loanDay = (int) parseLong(param(exchange, "loanDay"));
        String mode = param(exchange, "mode");
        Reminder reminder;
        String delivery;
        if ("mark".equalsIgnoreCase(mode)) {
            reminder = manager.markReminderHandled(admin.getEmail(), recordId, loanDay);
            delivery = "marked";
        } else {
            reminder = manager.sendReminderEmail(admin.getEmail(), recordId, loanDay);
            delivery = "sent";
        }
        sendJson(exchange, 200, "{\"ok\":true," + Json.field("delivery", delivery)
                + ",\"reminder\":" + reminderJson(reminder) + "}");
    }

    /**
     * Sends one email for a student who has more than one due reminder; the
     * reminders are stacked so the student gets a single message.
     */
    private void handleReminderSendStacked(HttpExchange exchange) throws IOException, EcoBoxException {
        requirePost(exchange);
        Admin admin = requireAdmin(exchange);
        Reminder[] group = manager.sendStackedReminderEmail(admin.getEmail(), param(exchange, "email"));
        sendJson(exchange, 200, "{\"ok\":true," + Json.field("delivery", "sent")
                + ",\"count\":" + group.length
                + ",\"email\":" + Json.quote(group[0].getEmail()) + "}");
    }

    private void handleEsgReport(HttpExchange exchange) throws IOException, EcoBoxException {
        requirePost(exchange);
        requireAdmin(exchange);
        String content = manager.exportEsgReport();
        manager.exportMapData();
        sendJson(exchange, 200, "{\"ok\":true,\"file\":\"esg_report.txt\","
                + Json.field("content", content) + "}");
    }

    /** AI summary; when AIServiceException is thrown the Java summary is used. */
    private void handleSummary(HttpExchange exchange) throws IOException, EcoBoxException {
        requirePost(exchange);
        requireAdmin(exchange);
        String reply;
        String source;
        String note = "";
        try {
            reply = manager.askSustainabilitySummary();
            source = "ai";
        } catch (AIServiceException e) {
            reply = manager.summaryOffline();
            source = "offline";
            note = e.getMessage();
        }
        sendJson(exchange, 200, "{\"ok\":true," + Json.field("reply", reply) + ","
                + Json.field("source", source) + "," + Json.field("note", note) + "}");
    }

    // ------------------------------------------------------------- website

    /**
     * Serves the built React site. Unknown paths fall back to index.html so
     * deep links like /student work after a refresh.
     */
    private void handleStatic(HttpExchange exchange) throws IOException {
        String path = exchange.getRequestURI().getPath();
        if (path == null || path.isEmpty() || "/".equals(path)) {
            path = "/index.html";
        }
        if (path.contains("..") || path.indexOf('\\') >= 0) {
            sendText(exchange, 400, "text/plain; charset=UTF-8", "Bad path");
            return;
        }
        File file = new File(webRoot, path.substring(1));
        boolean spaFallback = false;
        if (!file.isFile()) {
            file = new File(webRoot, "index.html");
            spaFallback = true;
        }
        if (!file.isFile()) {
            sendText(exchange, 200, "text/html; charset=UTF-8",
                    "<!doctype html><meta charset=utf-8><title>UM EcoBox</title>"
                    + "<body style=\"font-family:system-ui;padding:40px\">"
                    + "<h1>UM EcoBox Java backend is running</h1>"
                    + "<p>The website has not been built yet. In <code>ai-studio-app</code> run "
                    + "<code>npm install</code> then <code>npm run build</code>, and refresh.</p>"
                    + "<p>API check: <a href=\"/api/health\">/api/health</a></p></body>");
            return;
        }
        byte[] bytes = readFile(file);
        String name = file.getName();
        exchange.getResponseHeaders().set("Content-Type", contentType(name));
        exchange.getResponseHeaders().set("X-Content-Type-Options", "nosniff");
        exchange.getResponseHeaders().set("Referrer-Policy", "strict-origin-when-cross-origin");
        if (!spaFallback && path.startsWith("/assets/")) {
            exchange.getResponseHeaders().set("Cache-Control", "public, max-age=31536000, immutable");
        } else {
            exchange.getResponseHeaders().set("Cache-Control", "no-cache");
        }
        exchange.sendResponseHeaders(200, bytes.length);
        try (OutputStream out = exchange.getResponseBody()) {
            out.write(bytes);
        }
    }

    private static String contentType(String name) {
        String lower = name.toLowerCase();
        if (lower.endsWith(".html")) {
            return "text/html; charset=UTF-8";
        } else if (lower.endsWith(".js") || lower.endsWith(".mjs")) {
            return "text/javascript; charset=UTF-8";
        } else if (lower.endsWith(".css")) {
            return "text/css; charset=UTF-8";
        } else if (lower.endsWith(".svg")) {
            return "image/svg+xml";
        } else if (lower.endsWith(".png")) {
            return "image/png";
        } else if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) {
            return "image/jpeg";
        } else if (lower.endsWith(".webp")) {
            return "image/webp";
        } else if (lower.endsWith(".ico")) {
            return "image/x-icon";
        } else if (lower.endsWith(".json") || lower.endsWith(".webmanifest")) {
            return "application/json; charset=UTF-8";
        } else if (lower.endsWith(".woff2")) {
            return "font/woff2";
        } else if (lower.endsWith(".txt")) {
            return "text/plain; charset=UTF-8";
        }
        return "application/octet-stream";
    }

    // ------------------------------------------------------- authentication

    private static String bearerToken(HttpExchange exchange) {
        String header = exchange.getRequestHeaders().getFirst("Authorization");
        if (header != null && header.startsWith("Bearer ")) {
            return header.substring(7).trim();
        }
        return "";
    }

    private User optionalUser(HttpExchange exchange) {
        String userId = sessions.findUserId(bearerToken(exchange));
        return userId == null ? null : manager.findUserById(userId);
    }

    private User requireUser(HttpExchange exchange) throws InvalidLoginException {
        User user = optionalUser(exchange);
        if (user == null) {
            throw new InvalidLoginException("Your session has ended. Please log in again.");
        }
        return user;
    }

    private Student requireStudent(HttpExchange exchange) throws InvalidLoginException, InvalidInputException {
        User user = requireUser(exchange);
        if (!(user instanceof Student)) {
            throw new InvalidInputException("Only student accounts can borrow or return boxes.");
        }
        return (Student) user;
    }

    private Admin requireAdmin(HttpExchange exchange) throws InvalidLoginException {
        User user = requireUser(exchange);
        if (!(user instanceof Admin)) {
            throw new InvalidLoginException("This page is for the EcoBox committee only.");
        }
        return (Admin) user;
    }

    // -------------------------------------------------------- JSON builders

    private String statsJson() {
        int cycles = manager.countCompletedCycles();
        int onTime = manager.countOnTimeReturns();
        return "{"
                + Json.field("boxesTotal", manager.countActiveContainers()) + ","
                + Json.field("boxesAvailable", manager.countAvailableContainers()) + ","
                + Json.field("boxesOut", manager.getOpenRecords().length) + ","
                + Json.field("boxesOverdue", manager.countOverdueRecords()) + ","
                + Json.field("stockAtStalls", manager.countStockAtStalls()) + ","
                + Json.field("stalls", manager.getLocationCount()) + ","
                + Json.field("cycles", cycles) + ","
                + Json.field("onTimeReturns", onTime) + ","
                + Json.field("onTimeRate", cycles == 0 ? 0 : Math.round(onTime * 100.0 / cycles)) + ","
                + Json.field("plasticG", manager.countTotalPlasticG()) + ","
                + Json.field("students", manager.countStudents()) + ","
                + Json.field("blocked", manager.countByStatus(Student.STATUS_BLOCKED))
                + "}";
    }

    /** Stalls, nearest first with walking estimates when lat/lng are given. */
    private String locationsJson(HttpExchange exchange) {
        double lat = parseDouble(param(exchange, "lat"));
        double lng = parseDouble(param(exchange, "lng"));
        boolean hasLocation = !Double.isNaN(lat) && !Double.isNaN(lng);
        LocationNode[] list;
        if (hasLocation) {
            list = manager.getLocationsByDistance(lat, lng);
        } else {
            list = new LocationNode[manager.getLocationCount()];
            for (int i = 0; i < list.length; i++) {
                list[i] = manager.getLocation(i);
            }
        }
        int[] returnsHere = new int[list.length];
        for (int i = 0; i < list.length; i++) {
            for (int r = 0; r < manager.getRecordCount(); r++) {
                BorrowRecord rec = manager.getRecord(r);
                if (rec.isCompletedReturn()
                        && (rec.getReturnLocId().equalsIgnoreCase(list[i].getLocId())
                        || (BorrowRecord.STATUS_OVERDUE_RESOLVED.equals(rec.getStatus()) && rec.getReturnLocId().startsWith("PIC-")
                        && rec.getBorrowLocId().equalsIgnoreCase(list[i].getLocId())))) {
                    returnsHere[i]++;
                }
            }
        }
        StringBuilder sb = new StringBuilder("[");
        for (int i = 0; i < list.length; i++) {
            LocationNode l = list[i];
            if (i > 0) {
                sb.append(',');
            }
            sb.append('{')
                    .append(Json.field("locId", l.getLocId())).append(',')
                    .append(Json.field("name", l.getName())).append(',')
                    .append(Json.field("zone", l.getZone())).append(',')
                    .append(Json.field("lat", l.getLatitude())).append(',')
                    .append(Json.field("lng", l.getLongitude())).append(',')
                    .append(Json.field("stock", l.getAvailableStock())).append(',')
                    .append(Json.field("openHours", l.getOpenHours())).append(',')
                    .append(Json.field("returns", returnsHere[i]));
            if (hasLocation) {
                int walkM = EcoBoxManager.walkingMeters(EcoBoxManager.distanceMeters(
                        lat, lng, l.getLatitude(), l.getLongitude()));
                sb.append(',').append(Json.field("walkMeters", walkM))
                        .append(',').append(Json.field("walkMinutes", EcoBoxManager.walkingMinutes(walkM)));
            }
            sb.append('}');
        }
        return sb.append(']').toString();
    }

    /** Every college on the map with its pilot borrowed/returned counts and crown rank. */
    private String collegesJson() { return collegeActivityJson(); }

    /** Every kkCode on the map, with counts grouped from the records by the student's kkCode. */
    private String collegeActivityJson() {
        int n = CampusPlaces.collegeCount();
        int[] borrowed = new int[n];
        int[] returned = new int[n];
        int[] members = new int[n];
        manager.buildKkActivity(borrowed, returned, members);
        int[] ranks = manager.kkRanks(borrowed, returned);
        StringBuilder sb = new StringBuilder("[");
        for (int i = 0; i < n; i++) {
            if (sb.length() > 1) {
                sb.append(',');
            }
            sb.append('{')
                    .append(Json.field("code", CampusPlaces.collegeShort(i))).append(',')
                    .append(Json.field("short", CampusPlaces.collegeShort(i))).append(',')
                    .append(Json.field("name", CampusPlaces.collegeName(i))).append(',')
                    .append(Json.field("lat", CampusPlaces.collegeLat(i))).append(',')
                    .append(Json.field("lng", CampusPlaces.collegeLng(i))).append(',')
                    .append(Json.field("borrowed", borrowed[i])).append(',')
                    .append(Json.field("returned", returned[i])).append(',')
                    .append(Json.field("members", members[i])).append(',')
                    .append(Json.field("hub", !"KK9".equals(CampusPlaces.collegeShort(i)) && !"KK13".equals(CampusPlaces.collegeShort(i)))).append(',')
                    .append(Json.field("rank", ranks[i]))
                    .append('}');
        }
        return sb.append(']').toString();
    }

    private String leagueJson() {
        String[] names = new String[EcoBoxManager.MAX_USERS];
        int[] returns = new int[EcoBoxManager.MAX_USERS];
        int[] members = new int[EcoBoxManager.MAX_USERS];
        int count = manager.buildKkLeague(names, returns, members);
        StringBuilder sb = new StringBuilder("[");
        for (int i = 0; i < count; i++) {
            if (i > 0) {
                sb.append(',');
            }
            sb.append('{')
                    .append(Json.field("rank", i + 1)).append(',')
                    .append(Json.field("kkCode", names[i])).append(',')
                    .append(Json.field("returns", returns[i])).append(',')
                    .append(Json.field("plasticG", returns[i] * EcoBoxManager.GRAMS_PER_CYCLE)).append(',')
                    .append(Json.field("members", members[i]))
                    .append('}');
        }
        return sb.append(']').toString();
    }

    /** Full profile for the signed-in user; students also get box, impact and history. */
    private String userJson(User user) {
        StringBuilder sb = new StringBuilder("{");
        sb.append(Json.field("role", user.getRole())).append(',')
                .append(Json.field("homePath", user.getHomePath())).append(',')
                .append(Json.field("userId", user.getUserId())).append(',')
                .append(Json.field("name", user.getName())).append(',')
                .append(Json.field("email", user.getEmail())).append(',')
                .append(Json.field("kkCode", user.getKkCode())).append(',')
                .append(Json.field("canBorrow", user.canBorrow()));
        if (user instanceof Student) {
            Student s = (Student) user;
            sb.append(',').append(Json.field("points", s.getRewardPoints()))
                    .append(',').append(Json.field("plasticG", s.getPlasticSavedG()))
                    .append(',').append(Json.field("cycles", s.getTotalCycles()))
                    .append(',').append(Json.field("returnCount", manager.countStudentReturns(s.getUserId())))
                    .append(',').append(Json.field("borrowCount", manager.countStudentBorrows(s.getUserId())))
                    .append(',').append(Json.field("status", s.getStatus()))
                    .append(',').append(Json.field("tier", s.getTierName()))
                    .append(',').append(Json.field("tierIndex", s.getTierIndex()))
                    .append(',').append(Json.field("pointsToNextTier", s.getPointsToNextTier()))
                    .append(',').append(Json.field("streak", manager.countOnTimeStreak(s.getUserId())))
                    .append(',').append(Json.field("kkRank", manager.getKkRank(s)))
                    .append(',').append(Json.field("picPhone", manager.getPicContact()));
            BorrowRecord open = manager.findOpenRecordForUser(s.getUserId());
            sb.append(",\"openRecord\":").append(open == null ? "null" : recordJson(open));
            sb.append(",\"history\":[");
            BorrowRecord[] mine = manager.getStudentRecords(s.getUserId());
            int shown = 0;
            for (int i = 0; i < mine.length && shown < 20; i++) {
                if (mine[i].isOpen() || mine[i].isArchived()) {
                    continue;
                }
                if (shown > 0) {
                    sb.append(',');
                }
                sb.append(recordJson(mine[i]));
                shown++;
            }
            sb.append(']');
        } else if (user instanceof Admin) {
            Admin a = (Admin) user;
            sb.append(',').append(Json.field("adminRole", a.getAdminRole()))
                    .append(',').append(Json.field("phone", a.getPhoneContact()));
        }
        return sb.append('}').toString();
    }

    private String recordJson(BorrowRecord r) {
        LocationNode from = manager.findLocationById(r.getBorrowLocId());
        LocationNode to = manager.findLocationById(r.getReturnLocId());
        String toName = to != null ? to.getName()
                : (r.getReturnLocId().startsWith("PIC-") ? "Returned to PIC" : "");
        return "{"
                + Json.field("recordId", r.getRecordId()) + ","
                + Json.field("userId", r.getUserId()) + ","
                + Json.field("containerId", r.getContainerId()) + ","
                + Json.field("borrowLocId", r.getBorrowLocId()) + ","
                + Json.field("borrowLocName", from == null ? r.getBorrowLocId() : from.getName()) + ","
                + Json.field("returnLocId", r.getReturnLocId()) + ","
                + Json.field("returnLocName", toName) + ","
                + Json.field("borrowTime", r.getBorrowTime()) + ","
                + Json.field("dueTime", r.getDueTime()) + ","
                + Json.field("dueLabel", CalendarHelper.dueLabel(r.getDueTime())) + ","
                + Json.field("googleCalendarUrl", CalendarHelper.googleUrl(r)) + ","
                + Json.field("emailStatus", manager.getBorrowEmails().status(r.getRecordId())) + ","
                + Json.field("blockTime", r.getBorrowTime() + EcoBoxManager.BLOCK_AFTER_HOURS * 3600L) + ","
                + Json.field("returnTime", r.getReturnTime()) + ","
                + Json.field("onTime", r.isOnTimeReturn()) + ","
                + Json.field("status", r.getStatus())
                + "}";
    }

    private static String studentJson(Student s) {
        return "{"
                + Json.field("userId", s.getUserId()) + ","
                + Json.field("name", s.getName()) + ","
                + Json.field("email", s.getEmail()) + ","
                + Json.field("kkCode", s.getKkCode()) + ","
                + Json.field("points", s.getRewardPoints()) + ","
                + Json.field("plasticG", s.getPlasticSavedG()) + ","
                + Json.field("cycles", s.getTotalCycles()) + ","
                + Json.field("status", s.getStatus())
                + "}";
    }

    private static String reminderJson(Reminder r) {
        return "{"
                + Json.field("recordId", r.getRecordId()) + ","
                + Json.field("userId", r.getUserId()) + ","
                + Json.field("studentName", r.getStudentName()) + ","
                + Json.field("email", r.getEmail()) + ","
                + Json.field("containerId", r.getContainerId()) + ","
                + Json.field("loanDay", r.getLoanDay()) + ","
                + Json.field("kind", r.getKind()) + ","
                + Json.field("subject", r.getSubject()) + ","
                + Json.field("body", r.getBody()) + ","
                + Json.field("scheduledAt", java.time.Instant.ofEpochSecond(r.getScheduledAt()).toString()) + ","
                + Json.field("overdueDays", r.getOverdueDays())
                + "}";
    }

    private static String intArrayJson(int[] values) {
        StringBuilder sb = new StringBuilder("[");
        for (int i = 0; i < values.length; i++) {
            if (i > 0) {
                sb.append(',');
            }
            sb.append(values[i]);
        }
        return sb.append(']').toString();
    }

    private static String errorJson(String code, String message) {
        return "{\"ok\":false,\"code\":" + Json.quote(code)
                + ",\"error\":" + Json.quote(message) + "}";
    }

    // ------------------------------------------------------------- helpers

    private static void requirePost(HttpExchange exchange) throws InvalidInputException {
        if (!"POST".equalsIgnoreCase(exchange.getRequestMethod())) {
            throw new InvalidInputException("Use POST for this action.");
        }
    }

    /**
     * Reads a form field from the POST body (application/x-www-form-urlencoded)
     * or, if absent, from the query string.
     */
    private String param(HttpExchange exchange, String key) {
        String value = findParam(currentBody, key);
        if (value == null) {
            value = findParam(exchange.getRequestURI().getRawQuery(), key);
        }
        return value == null ? "" : value;
    }

    private static String findParam(String encoded, String key) {
        if (encoded == null || encoded.isEmpty()) {
            return null;
        }
        String[] parts = encoded.split("&");
        for (int i = 0; i < parts.length; i++) {
            int eq = parts[i].indexOf('=');
            if (eq <= 0) {
                continue;
            }
            if (parts[i].substring(0, eq).equals(key)) {
                return URLDecoder.decode(parts[i].substring(eq + 1), StandardCharsets.UTF_8);
            }
        }
        return null;
    }

    /** Reads the POST body (max 4 MB, enough for a compressed return photo). */
    private static String readBody(HttpExchange exchange) {
        if (!"POST".equalsIgnoreCase(exchange.getRequestMethod())) {
            return "";
        }
        try {
            InputStream in = exchange.getRequestBody();
            ByteArrayOutputStream buffer = new ByteArrayOutputStream();
            byte[] chunk = new byte[2048];
            int read;
            while ((read = in.read(chunk)) != -1 && buffer.size() < 4_194_304) {
                buffer.write(chunk, 0, read);
            }
            return new String(buffer.toByteArray(), StandardCharsets.UTF_8);
        } catch (IOException e) {
            return "";
        }
    }

    private static double parseDouble(String text) {
        if (text == null || text.trim().isEmpty()) {
            return Double.NaN;
        }
        try {
            return Double.parseDouble(text.trim());
        } catch (NumberFormatException e) {
            return Double.NaN;
        }
    }

    private static long parseLong(String text) {
        if (text == null || text.trim().isEmpty()) {
            return 0L;
        }
        try {
            return Long.parseLong(text.trim());
        } catch (NumberFormatException e) {
            return 0L;
        }
    }

    private static boolean isHex64(String text) {
        if (text.length() != 64) {
            return false;
        }
        for (int i = 0; i < text.length(); i++) {
            char c = Character.toLowerCase(text.charAt(i));
            if (!((c >= '0' && c <= '9') || (c >= 'a' && c <= 'f'))) {
                return false;
            }
        }
        return true;
    }

    private static byte[] readFile(File file) throws IOException {
        try (InputStream in = new FileInputStream(file)) {
            ByteArrayOutputStream buffer = new ByteArrayOutputStream();
            byte[] chunk = new byte[8192];
            int read;
            while ((read = in.read(chunk)) != -1) {
                buffer.write(chunk, 0, read);
            }
            return buffer.toByteArray();
        }
    }

    private static void sendText(HttpExchange exchange, int status, String type, String body) throws IOException {
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().set("Content-Type", type);
        exchange.sendResponseHeaders(status, bytes.length);
        try (OutputStream out = exchange.getResponseBody()) {
            out.write(bytes);
        }
    }

    private static void sendJson(HttpExchange exchange, int status, String body) throws IOException {
        exchange.getResponseHeaders().set("Cache-Control", "no-store");
        exchange.getResponseHeaders().set("X-Content-Type-Options", "nosniff");
        sendText(exchange, status, "application/json; charset=UTF-8", body);
    }
}
