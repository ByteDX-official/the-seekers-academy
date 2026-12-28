package __ACADEMY_PACKAGE__;

/** Decisions that do not depend on Android services. */
final class UpdatePolicy {
    private UpdatePolicy() {}

    static boolean newer(long installed, long released) {
        return released > installed;
    }

    static boolean mandatory(long installed, long minimum, long released, boolean policy,
                             boolean recentlyAvailable, boolean verified, boolean online) {
        return policy && installed < minimum && minimum <= released
                && newer(installed, released) && recentlyAvailable && verified && online;
    }

    static boolean allowedDownload(boolean manual, boolean automatic, boolean wifiOnly,
                                   boolean wifi, boolean online, boolean cellularConsent) {
        return online && (manual ? wifi || cellularConsent : automatic && (!wifiOnly || wifi));
    }

    static boolean matches(long expectedCode, long archiveCode, String expectedId, String archiveId,
                           String installedSigner, String declaredSigner, String archiveSigner) {
        return expectedCode == archiveCode && expectedId.equals(archiveId) && installedSigner != null
                && installedSigner.equals(declaredSigner) && installedSigner.equals(archiveSigner);
    }

    static boolean fileMatches(long expectedSize, long actualSize, String expectedHash, String actualHash) {
        return expectedSize == actualSize && expectedHash.equals(actualHash);
    }
}
