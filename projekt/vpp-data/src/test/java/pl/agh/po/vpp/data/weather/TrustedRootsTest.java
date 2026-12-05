package pl.agh.po.vpp.data.weather;

import org.junit.jupiter.api.Test;

import java.io.InputStream;
import java.security.MessageDigest;
import java.security.cert.CertificateFactory;
import java.security.cert.X509Certificate;
import java.util.Arrays;
import java.util.HexFormat;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Testy nie zakładają, co jest w {@code cacerts}: Temurin (CI) ma certyfikat Certum, Oracle JDK nie.
 * Sprawdzamy, że po dołożeniu Certum zaufani są wszyscy wystawcy JDK i Certum – na każdej dystrybucji.
 */
class TrustedRootsTest {

    private static final String CERTUM_RESOURCE = "/tls/certum-trusted-root-ca.pem";
    /** Odcisk SHA-256 certyfikatu „Certum Trusted Root CA” – ten sam, który podaje serwer PSE. */
    private static final String CERTUM_SHA256 = "FE7696573855773E37A95E7AD4D9CC96C30157C15D31765BA9B15704E1AE78FD";

    private static List<X509Certificate> issuers(javax.net.ssl.X509TrustManager manager) {
        return Arrays.asList(manager.getAcceptedIssuers());
    }

    private static X509Certificate certum() throws Exception {
        try (InputStream in = TrustedRootsTest.class.getResourceAsStream(CERTUM_RESOURCE)) {
            return (X509Certificate) CertificateFactory.getInstance("X.509").generateCertificate(in);
        }
    }

    @Test
    void certyfikatZZasobowToPublicznyCertyfikatGlownyCertum() throws Exception {
        X509Certificate certum = certum();

        assertThat(certum.getSubjectX500Principal().getName()).contains("CN=Certum Trusted Root CA");
        assertThat(certum.getSubjectX500Principal()).isEqualTo(certum.getIssuerX500Principal()); // główny
        assertThat(HexFormat.of().withUpperCase().formatHex(
                MessageDigest.getInstance("SHA-256").digest(certum.getEncoded()))).isEqualTo(CERTUM_SHA256);
        certum.checkValidity();
    }

    @Test
    void ufamyWystawcomJdkICertum() throws Exception {
        List<X509Certificate> trusted = issuers(TrustedRoots.trustManager(CERTUM_RESOURCE));

        assertThat(trusted).contains(certum());
        assertThat(trusted).containsAll(issuers(TrustedRoots.jdkRoots()));
        assertThat(TrustedRoots.withJdkRootsAnd(CERTUM_RESOURCE).getProtocol()).isEqualTo("TLS");
    }

    @Test
    void brakZasobuToBladProgramu() {
        assertThatThrownBy(() -> TrustedRoots.withJdkRootsAnd("/tls/nie-ma.pem"))
                .isInstanceOf(IllegalStateException.class).hasMessageContaining("nie-ma.pem");
    }
}
