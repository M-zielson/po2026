package agh.po.symulator;

import org.junit.Test;

import static org.junit.Assert.*;

public class SilnikTest {
    @Test
    public void poczatkowoJestWylaczony() {
        Silnik silnik = new Silnik();
        assertEquals(0, silnik.getObroty());
        assertEquals(6000, silnik.getMaxObroty());
        assertFalse(silnik.czyUruchomiony());
    }

    @Test
    public void wlaczaIWylaczaSilnik() {
        Silnik silnik = new Silnik();
        silnik.wlacz();
        assertEquals(800, silnik.getObroty());
        assertTrue(silnik.czyUruchomiony());
        silnik.wylacz();
        silnik.wylacz();
        assertEquals(0, silnik.getObroty());
        assertFalse(silnik.czyUruchomiony());
        silnik.wlacz();
        assertEquals(800, silnik.getObroty());
    }

    @Test
    public void zachowujeDotychczasoweMetodyUruchamiania() {
        Silnik silnik = new Silnik();
        silnik.uruchom();
        assertTrue(silnik.czyUruchomiony());
        silnik.zatrzymaj();
        assertFalse(silnik.czyUruchomiony());
    }

    @Test
    public void regulujeObrotyOPodanaWartosc() {
        Silnik silnik = new Silnik();
        silnik.wlacz();
        silnik.zwiekszObroty(1200);
        assertEquals(2000, silnik.getObroty());
        silnik.zmniejszObroty(500);
        assertEquals(1500, silnik.getObroty());
        silnik.wlacz();
        assertEquals(1500, silnik.getObroty());
        silnik.zwiekszObroty(0);
        silnik.zmniejszObroty(0);
        assertEquals(1500, silnik.getObroty());
    }

    @Test
    public void domyslnyKrokWynosiStoObrotow() {
        Silnik silnik = new Silnik();
        silnik.wlacz();
        silnik.zwiekszObroty();
        assertEquals(900, silnik.getObroty());
        silnik.zmniejszObroty();
        assertEquals(800, silnik.getObroty());
    }

    @Test
    public void ograniczaObrotyDoMaksimumBezPrzepelnienia() {
        Silnik silnik = new Silnik("Audi", "1.8", 7000);
        silnik.wlacz();
        silnik.zwiekszObroty(6200);
        assertEquals(7000, silnik.getObroty());
        silnik.zwiekszObroty(Integer.MAX_VALUE);
        assertEquals(7000, silnik.getObroty());
        assertEquals(7000, silnik.getMaxObroty());
    }

    @Test
    public void rozruchRespektujeNiskiLimitObrotow() {
        Silnik silnik = new Silnik("Test", "Test", 500);
        silnik.wlacz();
        assertEquals(500, silnik.getObroty());
    }

    @Test
    public void obrotyNieSpadajaPonizejZera() {
        Silnik silnik = new Silnik();
        silnik.wlacz();
        silnik.zmniejszObroty(800);
        assertEquals(0, silnik.getObroty());
        assertFalse(silnik.czyUruchomiony());
        silnik.wlacz();
        silnik.zmniejszObroty(Integer.MAX_VALUE);
        assertEquals(0, silnik.getObroty());
        assertFalse(silnik.czyUruchomiony());
    }

    @Test
    public void regulacjaNieUruchamiaWylaczonegoSilnika() {
        Silnik silnik = new Silnik();
        silnik.zwiekszObroty(1000);
        silnik.zmniejszObroty(100);
        assertEquals(0, silnik.getObroty());
        assertFalse(silnik.czyUruchomiony());
    }

    @Test
    public void odrzucaUjemneZmianyBezZmianyObrotow() {
        Silnik silnik = new Silnik();
        silnik.wlacz();
        assertThrows(IllegalArgumentException.class, () -> silnik.zwiekszObroty(-1));
        assertThrows(IllegalArgumentException.class, () -> silnik.zmniejszObroty(-1));
        assertEquals(800, silnik.getObroty());
    }

    @Test
    public void poWylaczeniuIgnorujeGazIRozpoczynaOdObrotowRozruchowych() {
        Silnik silnik = new Silnik();
        silnik.wlacz();
        silnik.zwiekszObroty(2200);
        assertEquals(3000, silnik.getObroty());

        silnik.wylacz();
        silnik.zwiekszObroty(1000);
        assertEquals(0, silnik.getObroty());
        assertFalse(silnik.czyUruchomiony());

        silnik.wlacz();
        assertEquals(800, silnik.getObroty());
        assertTrue(silnik.czyUruchomiony());
    }

    @Test
    public void wymagaDodatniegoLimituObrotow() {
        assertThrows(IllegalArgumentException.class, () -> new Silnik("Test", "Test", 0));
        assertThrows(IllegalArgumentException.class, () -> new Silnik("Test", "Test", -1));
    }
}
