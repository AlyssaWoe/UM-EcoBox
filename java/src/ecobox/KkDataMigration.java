package ecobox;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

/** Retires pilot identifiers without losing the original data or active loans. */
final class KkDataMigration {
    private KkDataMigration() { }

    static void reconcile(EcoBoxManager manager) {
        Path backup = Path.of("migration_backup_v32");
        try {
            Files.createDirectories(backup);
            String[] files = {"users.txt", "containers.txt", "locations.txt", "colleges.txt", "records.txt", "borrow_email_outbox.txt"};
            for (String name : files) {
                Path source = Path.of(name), destination = backup.resolve(name);
                if (Files.isRegularFile(source) && !Files.exists(destination)) Files.copy(source, destination);
            }
        } catch (IOException e) { throw new IllegalStateException("Cannot back up KK records; upgrade stopped.", e); }

        String[] before = new String[EcoBoxManager.MAX_CONTAINERS];
        String[] after = new String[EcoBoxManager.MAX_CONTAINERS];
        String[] assignedHub = new String[EcoBoxManager.MAX_CONTAINERS];
        int mapped = manager.getContainerCount();
        StringBuilder mapping = new StringBuilder();
        for (int i = 0; i < mapped; i++) {
            Container box = manager.getContainer(i);
            before[i] = box.getContainerId();
            LocationNode hub = participating(manager, box.getHubLocId());
            assignedHub[i] = hub.getLocId();
            if (before[i].startsWith("WS-")) {
                box.rename(nextCode(manager, hub));
                mapping.append(before[i]).append(" -> ").append(box.getContainerId()).append('\n');
            }
            after[i] = box.getContainerId();
        }
        for (int i = 0; i < manager.getRecordCount(); i++) {
            BorrowRecord record = manager.getRecord(i);
            LocationNode oldHub = manager.findLocationById(record.getBorrowLocId());
            boolean oldLocation = oldHub == null || !oldHub.isParticipating();
            int index = -1;
            for (int j = 0; j < mapped; j++) if (before[j].equals(record.getContainerId())) { index = j; break; }
            if (index < 0 && record.getContainerId().startsWith("WS-")) {
                if (manager.getContainerCount() >= EcoBoxManager.MAX_CONTAINERS) throw new IllegalStateException("No capacity to migrate a legacy container.");
                LocationNode hub = participating(manager, record.getBorrowLocId());
                index = mapped++;
                before[index] = record.getContainerId(); after[index] = nextCode(manager, hub); assignedHub[index] = hub.getLocId();
                manager.addContainer(new Container(after[index], record.isOpen() ? Container.STATUS_IN_USE : Container.STATUS_WITHDRAWN, 0, hub.getLocId()));
                mapping.append(before[index]).append(" -> ").append(after[index]).append('\n');
            }
            String box = index >= 0 ? after[index] : record.getContainerId();
            String origin = oldLocation ? (index >= 0 ? assignedHub[index] : EcoBoxManager.HUB_LOCATION_ID) : record.getBorrowLocId();
            LocationNode returnedAt = manager.findLocationById(record.getReturnLocId());
            String destination = returnedAt != null && !returnedAt.isParticipating() ? origin : record.getReturnLocId();
            // Historical pilot rows stay available for replay detection/audit but
            // do not inflate current KK transactions, history or impact totals.
            if (oldLocation && !record.isOpen()) record.archiveLegacy();
            record.migrateReferences(box, origin, destination);
        }
        for (int i = 0; i < manager.getUserCount(); i++) if (manager.getUser(i) instanceof Student) {
            Student student = (Student) manager.getUser(i);
            // Only restore the published sample identities, not real legacy users.
            if ("UNASSIGNED".equals(student.getKkCode())) {
                if ("U002".equals(student.getUserId()) && "u2305678@siswa.um.edu.my".equals(student.getEmail())) student.setKkCode("KK9");
                if ("U003".equals(student.getUserId()) && "u2309999@siswa.um.edu.my".equals(student.getEmail())) student.setKkCode("KK13");
            }
            int points = 0;
            for (int r = 0; r < manager.getRecordCount(); r++) {
                BorrowRecord record = manager.getRecord(r);
                if (student.getUserId().equals(record.getUserId()) && record.isOnTimeReturn()) points += EcoBoxManager.POINTS_PER_RETURN;
            }
            student.reconcileImpact(points, manager.countStudentReturns(student.getUserId()));
        }
        for (int i = 0; i < manager.getContainerCount(); i++) {
            Container box = manager.getContainer(i);
            int cycles = 0; boolean inUse = false;
            for (int r = 0; r < manager.getRecordCount(); r++) if (box.getContainerId().equals(manager.getRecord(r).getContainerId())) {
                if (manager.getRecord(r).isCompletedReturn()) cycles++;
                if (manager.getRecord(r).isOpen()) inUse = true;
            }
            box.reconcileCycles(cycles);
            if (inUse) box.setStatus(Container.STATUS_IN_USE);
            else if (Container.STATUS_IN_USE.equals(box.getStatus())) box.setStatus(Container.STATUS_AVAILABLE);
        }
        try {
            Path manifest = backup.resolve("container-code-mapping.txt");
            if (mapping.length() > 0 && !Files.exists(manifest)) Files.writeString(manifest, mapping.toString());
        } catch (IOException e) { throw new IllegalStateException("Cannot save KK migration mapping.", e); }
        manager.retainKkHubs();
        manager.save();
    }

    private static LocationNode participating(EcoBoxManager manager, String id) {
        LocationNode hub = manager.findLocationById(id);
        return hub != null && hub.isParticipating() ? hub : manager.findLocationById(EcoBoxManager.HUB_LOCATION_ID);
    }

    private static String nextCode(EcoBoxManager manager, LocationNode hub) {
        int number = 1;
        String code;
        do { code = hub.getZone() + "-" + (number < 10 ? "0" : "") + number++; } while (manager.findContainerById(code) != null);
        return code;
    }
}
