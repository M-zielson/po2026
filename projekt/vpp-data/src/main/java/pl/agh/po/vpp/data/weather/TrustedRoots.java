package pl.agh.po.vpp.data.weather;

import javax.net.ssl.SSLContext;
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
 * <p>Po co: serwer PSE ({@code api.raporty.pse.pl}) ma certyfikat od „Certum Trusted Root CA” (2018),
 * którego nie ma w {@code cacerts} JDK 25 – choć jest w magazynach systemów (macOS, Windows, Linux).
 * Bez tego Java odrzuca połączenie ({@code PKIX path building failed}). Dodatkowy certyfikat ufamy tylko
 * w kliencie HTTP dla PSE; domyślne zaufanie całej JVM się nie zmienia.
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
            TrustManagerFactory factory = TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm());
            factory.init(trusted);
            SSLContext context = SSLContext.getInstance("TLS");
            context.init(null, factory.getTrustManagers(), null);
            return context;
        } catch (GeneralSecurityException | IOException e) {
            throw new IllegalStateException("Nie udało się przygotować zaufanych certyfikatów TLS", e);
        }
    }

    /** Menedżer zaufania z domyślnymi certyfikatami głównymi JDK ({@code cacerts}). */
    static X509TrustManager jdkRoots() throws GeneralSecurityException {
        TrustManagerFactory factory = TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm());
        factory.init((KeyStore) null);
        return Arrays.stream(factory.getTrustManagers())
                .filter(X509TrustManager.class::isInstance).map(X509TrustManager.class::cast)
                .findFirst().orElseThrow(() -> new IllegalStateException("Brak domyślnego menedżera zaufania JDK"));
    }
}
