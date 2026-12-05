package pl.agh.po.vpp.data.weather;

import javax.net.ssl.SSLContext;
import javax.net.ssl.TrustManager;
import javax.net.ssl.TrustManagerFactory;
import javax.net.ssl.X509TrustManager;
import java.io.IOException;
import java.io.InputStream;
import java.security.GeneralSecurityException;
import java.security.KeyStore;
import java.security.cert.CertificateFactory;
import java.security.cert.X509Certificate;
import java.util.Arrays;

/**
 * Kontekst TLS, który ufa certyfikatom głównym JDK <b>i</b> dodatkowym certyfikatom z zasobów programu.
 *
 * <p>Po co: serwer PSE ({@code api.raporty.pse.pl}) ma certyfikat od „Certum Trusted Root CA” (2018).
 * Zawartość {@code cacerts} zależy od dystrybucji JDK: Temurin (lista Mozilli, CI) go ma, a Oracle JDK 25
 * nie – wtedy Java odrzuca połączenie ({@code PKIX path building failed}). Dokładamy go zawsze, więc PSE
 * działa na każdej dystrybucji; gdy JDK już go ma, nic się nie zmienia. Dodatkowemu certyfikatowi ufamy
 * tylko w kliencie HTTP dla PSE; domyślne zaufanie całej JVM się nie zmienia.
 */
public final class TrustedRoots {

    private TrustedRoots() {
    }

    /**
     * @param resources ścieżki certyfikatów PEM w zasobach programu, np. {@code /tls/certum-trusted-root-ca.pem}
     * @throws IllegalStateException brak zasobu albo niepoprawny certyfikat (błąd programu, nie danych)
     */
    public static SSLContext withJdkRootsAnd(String... resources) {
        try {
            SSLContext context = SSLContext.getInstance("TLS");
            context.init(null, new TrustManager[]{trustManager(resources)}, null);
            return context;
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("Nie udało się przygotować kontekstu TLS", e);
        }
    }

    /** Menedżer zaufania z certyfikatami głównymi JDK i certyfikatami z podanych zasobów. */
    static X509TrustManager trustManager(String... resources) {
        try {
            KeyStore trusted = KeyStore.getInstance(KeyStore.getDefaultType());
            trusted.load(null, null);
            int index = 0;
            for (X509Certificate root : jdkRoots().getAcceptedIssuers()) {
                trusted.setCertificateEntry("jdk-" + index++, root);
            }
            CertificateFactory certificates = CertificateFactory.getInstance("X.509");
            for (String resource : resources) {
                try (InputStream in = TrustedRoots.class.getResourceAsStream(resource)) {
                    if (in == null) {
                        throw new IllegalStateException("Brak certyfikatu w zasobach: " + resource);
                    }
                    trusted.setCertificateEntry("extra-" + resource, certificates.generateCertificate(in));
                }
            }
            return x509(trusted);
        } catch (GeneralSecurityException | IOException e) {
            throw new IllegalStateException("Nie udało się przygotować zaufanych certyfikatów TLS", e);
        }
    }

    /** Menedżer zaufania z domyślnymi certyfikatami głównymi JDK ({@code cacerts}). */
    static X509TrustManager jdkRoots() throws GeneralSecurityException {
        return x509(null);
    }

    /** @param store magazyn zaufanych certyfikatów; null = domyślny JDK */
    private static X509TrustManager x509(KeyStore store) throws GeneralSecurityException {
        TrustManagerFactory factory = TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm());
        factory.init(store);
        return Arrays.stream(factory.getTrustManagers())
                .filter(X509TrustManager.class::isInstance).map(X509TrustManager.class::cast)
                .findFirst().orElseThrow(() -> new IllegalStateException("Brak domyślnego menedżera zaufania JDK"));
    }
}
