package agh.po.symulator;

import java.util.concurrent.CountDownLatch;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.Test;

import static org.junit.Assert.*;

public class JazdaWTleTest {
    @Test
    public void powiadamiaOAkcjachTylkoZapisanychSluchaczy() throws Exception {
        Samochod auto = new Samochod();
        try {
            AtomicInteger aktualizacje = new AtomicInteger();
            SamochodListener listener = aktualizacje::incrementAndGet;
            auto.addListener(listener);
            auto.wlacz();
            auto.wcisnijSprzeglo();
            auto.zwiekszBieg();
            auto.zwolnijSprzeglo();
            auto.dodajGazu();
            auto.ujmijGazu();
            auto.wylacz();
            assertEquals(7, aktualizacje.get());

            auto.removeListener(listener);
            auto.wlacz();
            assertEquals(7, aktualizacje.get());
        } finally {
            auto.interrupt();
        }
    }

    @Test
    public void watekJedzieKrokamiZmieniajacKursIZatrzymujeSieWCelu() throws Exception {
        Samochod auto = new Samochod();
        try {
            assertTrue(auto.isDaemon());
            assertTrue(auto.isAlive());
            CountDownLatch pierwszyKrok = new CountDownLatch(1);
            CountDownLatch dotarl = new CountDownLatch(1);
            Pozycja drugiCel = new Pozycja(0, 5);
            AtomicInteger kroki = new AtomicInteger();
            auto.addListener(() -> {
                if (Thread.currentThread() == auto) {
                    kroki.incrementAndGet();
                    pierwszyKrok.countDown();
                    if (auto.getAktualnaPozycja().rowna(drugiCel)) {
                        dotarl.countDown();
                    }
                }
            });
            auto.wlacz();
            auto.wcisnijSprzeglo();
            auto.zwiekszBieg();
            auto.zwolnijSprzeglo();
            auto.jedzDo(new Pozycja(10_000, 0));
            assertTrue("Wątek nie wykonał pierwszego kroku", pierwszyKrok.await(3, TimeUnit.SECONDS));
            Pozycja poKroku = auto.getAktualnaPozycja();
            assertTrue(poKroku.getX() > 0 && poKroku.getX() < 10_000);
            assertEquals(0, poKroku.getY(), 0);
            assertFalse(auto.czyZwroconyWLewo());

            auto.jedzDo(drugiCel);
            assertTrue("Wątek nie dotarł do nowego celu", dotarl.await(3, TimeUnit.SECONDS));
            assertEquals(0, auto.getAktualnaPozycja().getX(), 0);
            assertEquals(5, auto.getAktualnaPozycja().getY(), 0);
            assertTrue(auto.czyZwroconyWLewo());
            int naMecie = kroki.get();
            Thread.sleep(250);
            assertEquals(naMecie, kroki.get());
            assertTrue(auto.isAlive());
        } finally {
            auto.interrupt();
            auto.join(1000);
        }
        assertFalse(auto.isAlive());
    }

    @Test
    public void napedStoiNaLuziePrzyWcisnietymSprzegleIPrzyWylaczonymSilniku() throws Exception {
        Samochod auto = new Samochod();
        try {
            auto.jedzDo(new Pozycja(1000, 0));
            sprawdzPostoj(auto);
            auto.wlacz();
            sprawdzPostoj(auto);
            auto.wcisnijSprzeglo();
            auto.zwiekszBieg();
            sprawdzPostoj(auto);
            auto.zwolnijSprzeglo();
            synchronized (auto) {
                double naPierwszym = auto.getPredkosc();
                assertTrue(naPierwszym > 0);
                auto.dodajGazu();
                assertTrue(auto.getPredkosc() > naPierwszym);
                double przedZmianaBiegu = auto.getPredkosc();
                auto.wcisnijSprzeglo();
                auto.zwiekszBieg();
                auto.zwolnijSprzeglo();
                assertTrue(auto.getPredkosc() > przedZmianaBiegu);
                auto.getSilnik().wylacz();
            }
            sprawdzPostoj(auto);
        } finally {
            auto.interrupt();
        }
    }

    @Test
    public void sprzegloPodczasRuchuZwalniaAutoDoZera() throws Exception {
        Samochod auto = new Samochod(new Silnik("Test", "Test", 30),
                new SkrzyniaBiegow(), new Sprzeglo(), new Pozycja());
        record Krok(double x, int obroty) {}
        var kroki = new LinkedBlockingQueue<Krok>();
        try {
            auto.addListener(() -> {
                if (Thread.currentThread() == auto) {
                    kroki.add(new Krok(auto.getAktualnaPozycja().getX(), auto.getSilnik().getObroty()));
                }
            });
            auto.wlacz();
            auto.wcisnijSprzeglo();
            auto.zwiekszBieg();
            auto.zwolnijSprzeglo();
            auto.jedzDo(new Pozycja(1000, 0));
            assertNotNull(kroki.poll(3, TimeUnit.SECONDS));

            double pozycjaPrzyWcisnieciu;
            synchronized (auto) {
                pozycjaPrzyWcisnieciu = auto.getAktualnaPozycja().getX();
                auto.wcisnijSprzeglo();
                auto.zwiekszBieg();
                assertEquals(30 / 25.0, auto.getPredkosc(), 1e-9);
                kroki.clear();
            }

            Krok pierwszy = kroki.poll(3, TimeUnit.SECONDS);
            Krok drugi = kroki.poll(3, TimeUnit.SECONDS);
            Krok ostatni = kroki.poll(3, TimeUnit.SECONDS);
            assertNotNull(pierwszy);
            assertNotNull(drugi);
            assertNotNull(ostatni);
            assertEquals(20, pierwszy.obroty());
            assertEquals(10, drugi.obroty());
            assertEquals(0, ostatni.obroty());
            assertTrue(pierwszy.x() > pozycjaPrzyWcisnieciu);
            assertTrue(drugi.x() - pierwszy.x() < pierwszy.x() - pozycjaPrzyWcisnieciu);
            assertTrue(ostatni.x() > drugi.x());
            sprawdzPostoj(auto);
        } finally {
            auto.interrupt();
        }
    }

    private void sprawdzPostoj(Samochod auto) throws InterruptedException {
        assertEquals(0, auto.getPredkosc(), 0);
        Pozycja przed = auto.getAktualnaPozycja();
        Thread.sleep(250);
        assertTrue(przed.rowna(auto.getAktualnaPozycja()));
    }

    @Test
    public void kazdyWyborSilnikaTworzyOsobnyEgzemplarz() {
        Silnik pierwszy = RodzajSilnika.BENZYNOWY.utworz("Fiat");
        Silnik drugi = RodzajSilnika.BENZYNOWY.utworz("Fiat");
        Silnik diesel = RodzajSilnika.DIESEL.utworz("Audi");
        pierwszy.wlacz();
        assertFalse(drugi.czyUruchomiony());
        assertNotEquals(pierwszy.getMaxObroty(), diesel.getMaxObroty());
        assertNotEquals(pierwszy.getWaga(), diesel.getWaga(), 0);
        assertNotEquals(pierwszy.getCena(), diesel.getCena(), 0);
    }
}
