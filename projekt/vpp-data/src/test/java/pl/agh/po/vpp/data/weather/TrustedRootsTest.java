package pl.agh.po.vpp.data.weather;

import org.junit.jupiter.api.Test;

import javax.net.ssl.TrustManagerFactory;
import javax.net.ssl.X509TrustManager;
import java.security.KeyStore;
import java.security.cert.X509Certificate;
import java.util.Arrays;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class TrustedRootsTest {

    private static final String CERTUM = "CN=Certum Trusted Root CA";

    private static List<String> subjects(X509Certificate[] certificates) {
        return Arrays.stream(certificates).map(c -> c.getSubjectX500Principal().getName()).toList();
    }

    @Test
    void jdkNieMaCertyfikatuGlownegoPse() throws Exception {
        // gdyby przyszły JDK go dodał, ten test podpowie, że TrustedRoots nie jest już potrzebne
        assertThat(subjects(TrustedRoots.jdkRoots().getAcceptedIssuers())).noneMatch(s -> s.contains(CERTUM));
    }

    @Test
    void certyfikatZZasobowJestPrawidlowymCertyfikatemGlownymCertum() throws Exception {
        var context = TrustedRoots.withJdkRootsAnd("/tls/certum-trusted-root-ca.pem");

        assertThat(context.getProtocol()).isEqualTo("TLS");
        // ten sam magazyn, który dostaje kontekst: JDK + Certum
        KeyStore store = KeyStore.getInstance(KeyStore.getDefaultType());
        store.load(null, null);
        var factory = TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm());
        var certificate = (X509Certificate) java.security.cert.CertificateFactory.getInstance("X.509")
                .generateCertificate(TrustedRootsTest.class.getResourceAsStream("/tls/certum-trusted-root-ca.pem"));
        store.setCertificateEntry("certum", certificate);
        factory.init(store);
        var manager = (X509TrustManager) factory.getTrustManagers()[0];
        assertThat(subjects(manager.getAcceptedIssuers())).anyMatch(s -> s.contains(CERTUM));
        assertThat(certificate.getSubjectX500Principal()).isEqualTo(certificate.getIssuerX500Principal());
        certificate.checkValidity();
    }

    @Test
    void brakZasobuToBladProgramu() {
        assertThatThrownBy(() -> TrustedRoots.withJdkRootsAnd("/tls/nie-ma.pem"))
                .isInstanceOf(IllegalStateException.class).hasMessageContaining("nie-ma.pem");
    }
}
