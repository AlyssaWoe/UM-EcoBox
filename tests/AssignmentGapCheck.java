package ecobox;

import java.nio.file.Files;
import java.nio.file.Path;

/** Isolated assignment checks: only placeholder keys and a local HTTP test provider. */
public final class AssignmentGapCheck {
    private static void check(boolean condition, String label) {
        if (!condition) throw new AssertionError(label);
        System.out.println("PASS: " + label);
    }

    private static final class CountingAI extends AIHelper {
        int calls;
        CountingAI(FileStorageManager storage) { super(storage); }
        @Override public String ask(String prompt) throws AIServiceException { calls++; return super.ask(prompt); }
    }

    public static void main(String[] args) throws Exception {
        String config = "GEMINI_API_KEY=assignment-test-key\nEXTERNAL_SERVICES_MODE=live\nAUTO_EMAIL=off\n";
        String environment = "AI_API_URL=" + args[0] + "\nAI_MODEL=fixture\n";
        Files.writeString(Path.of("config.txt"), config);
        Files.writeString(Path.of(".env"), environment);
        EcoBoxManager manager = new EcoBoxManager();
        CountingAI ai = new CountingAI(new FileStorageManager(manager));
        check("assignment-test-key".equals(ai.getApiKey()) && ai.isConfigured(), "config.txt alone supplies the AI key and live mode");
        check("Fixture AI reply".equals(ai.ask("plain")), "Java String ask uses HttpURLConnection and parses the provider reply");
        AIHelper.Turn turn = ai.ask("[{\"role\":\"user\",\"content\":\"stream\"}]", null, new AIHelper.Listener() {
            public boolean onText(String text) { return true; }
            public boolean isCancelled() { return false; }
        });
        check(ai.calls == 2 && "Fixture streamed reply".equals(turn.text.toString()), "Streaming AI also passes through String ask");
        String log = Files.readString(Path.of("ai_log.txt"));
        check(log.contains("Fixture AI reply") && log.contains("Fixture streamed reply"), "Text and streamed replies are saved in ai_log.txt");
        boolean failed = false;
        try { ai.ask("fail"); } catch (AIServiceException expected) { failed = true; }
        check(failed, "Provider HTTP failures throw AIServiceException");
        Files.writeString(Path.of("config.txt"), "EXTERNAL_SERVICES_MODE=live\n");
        failed = false;
        try { new AIHelper(new FileStorageManager(manager)).ask("missing key"); } catch (AIServiceException expected) { failed = true; }
        check(failed, "Missing config key throws AIServiceException");
        Files.writeString(Path.of("config.txt"), config);
        Files.writeString(Path.of(".env"), environment + "GEMINI_API_KEY=deployment-test-key\n");
        check("deployment-test-key".equals(new AIHelper(new FileStorageManager(manager)).getApiKey()), "Deployment environment override remains supported");
        Files.writeString(Path.of(".env"), "AI_API_URL=http://127.0.0.1:1/unreachable\n");
        failed = false;
        try { new AIHelper(new FileStorageManager(manager)).ask("network failure"); } catch (AIServiceException expected) { failed = true; }
        check(failed, "An unreachable provider throws AIServiceException");
        Files.writeString(Path.of("config.txt"), config.replace("=live", "=mock"));
        CountingAI photoAi = new CountingAI(new FileStorageManager(manager));
        java.awt.image.BufferedImage image = new java.awt.image.BufferedImage(20, 20, java.awt.image.BufferedImage.TYPE_INT_RGB);
        java.io.ByteArrayOutputStream bytes = new java.io.ByteArrayOutputStream();
        javax.imageio.ImageIO.write(image, "jpg", bytes);
        ReturnPhotoCheck.check(photoAi, bytes.toByteArray());
        check(photoAi.calls == 1 && Files.readString(Path.of("ai_log.txt")).contains("container photo check - mock"), "Java photo checks route through String ask (explicit mock image fixture)");
        Files.writeString(Path.of("config.txt"), config);
        Files.writeString(Path.of(".env"), environment);
    }
}
