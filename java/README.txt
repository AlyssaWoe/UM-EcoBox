SOURCE-ONLY GITHUB PACKAGE
Build the frontend with npm ci and npm run build:java before the console/IDE GUI.
The root start-ecobox.bat builds a missing frontend automatically.
Private config.txt is not included; create it from config.example.txt.

UM EcoBox Java backend

JDK 17+; no external Java libraries. Run ../start-ecobox.bat for the GUI, or run.bat for
Scanner console and web GUI together. See ../updated-txt/SETUP-MULTI-KK.txt for the current setup,
plain-array/text-file schemas, migration and environment variables. The former faculty
field is now kkCode. Existing unknown residences are marked UNASSIGNED until the student
selects a KK in Profile. Default external services are explicitly mocked for local use.

Compile: javac --release 17 -encoding UTF-8 -d out src/ecobox/*.java
Run: java -cp out ecobox.MainApp --web
Test from project root: python tests/run_workflow_tests.py

ASSIGNMENT REVIEW
Read ../updated-txt/REQUIREMENT-REVIEW-v49.txt for the latest adjustments review
and ../updated-txt/REQUIREMENT-REVIEW-v46.txt for the earlier full audit.
All AI requests, including image checks and streaming chat, pass through
AIHelper.ask(String). The streaming overload supplies request-local callbacks.
AIServiceException is handled by the console and GUI with clear fallback messages.

ASSIGNMENT AI CONFIGURATION
Run Java with this java folder as its working directory. Create private config.txt
from config.example.txt, or add the following lines to an existing config.txt:
  GEMINI_API_KEY=your_gemini_api_key
  EXTERNAL_SERVICES_MODE=live
Replace only the placeholder with your own Gemini key. AIHelper automatically reads
GEMINI_API_KEY through FileStorageManager.readConfigValue(). No source-code edit is needed.
Non-empty process environment / ignored .env values override config.txt for deployment.
If an existing ../.env sets EXTERNAL_SERVICES_MODE=mock, remove that override or set it
to live to use the assignment config. Gmail credentials remain environment-only.
Without a usable key or internet, Java throws/catches AIServiceException and keeps the
offline assistant and other application features usable. A failed real image check
does not approve a return. EXTERNAL_SERVICES_MODE=mock is a separate simulation mode.
Real AI replies, including streamed replies and image decisions, go to ai_log.txt.
config.txt and .env are ignored. Never include real keys in GitHub or a submitted ZIP:
submit config.example.txt and let the evaluator create their own private config.txt.

JAVA-CONNECTED GUI FOR ASSESSMENT
From ../ai-studio-app run npm install if dependencies are missing, then npm run build:java.
From this java folder compile and run using the commands above. Open the local URL
printed by Java (normally http://localhost:8765). Java serves the React build and /api.
The java build refuses browser Demo fallback, including when Java is unreachable.
Registration, login, borrowing, returns, profiles and committee operations use Java APIs.
Assistant and image requests reach AIHelper.ask(String); no JavaScript Gemini proxy
is used by the Java-connected application. The ordinary npm run build preserves the
separate Vercel Demo, including its existing serverless image check. It is not the
Java-backed assignment demonstration. No Vercel deployment is required for assessment.

PROFILE TEXT STORAGE
GET/POST /api/me/profile requires login and only accesses the authenticated account.
profile_settings.txt uses UTF-8 TxtCodec-escaped pipe-separated fields:
  userId|displayName|photoDataUrl|productUpdates|publicImpact|compactView
The photo is base64 text (JPG/PNG/WEBP/GIF, at most 1.5 MB before encoding).
Backslash, pipe and newline escaping follows TxtCodec, as with existing chat files.
Email reminder preferences remain in student_preferences.txt (userId|emailUpdates).
FileStorageManager reloads profiles at Java startup. The GUI refreshes its display
cache from Java; old browser-only profiles are imported once when no Java profile exists.
Both Student and Admin accounts retain the same profile interface and avatar behavior.

IDE SETUP
In NetBeans, create a Java project with existing sources and select java/src as
the source folder. Select ecobox.MainApp as the main class and JDK 17 or newer.
Set the run working directory to this java folder so the existing .txt files
and ../ai-studio-app/dist are found. No external Java JAR dependencies are needed.
The command-line build and Scanner roles are tested; an IDE-specific UI run
has not been performed on this laptop.
