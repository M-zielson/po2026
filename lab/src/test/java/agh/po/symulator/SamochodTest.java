package agh.po.symulator;

import org.junit.Test;

import static org.junit.Assert.*;

public class SamochodTest {
    @Test
    public void nieJedziePrzyWylaczonymSilnikuNawetNaBiegu() throws Exception {
        Samochod samochod = new Samochod();
        samochod.getSprzeglo().wcisnij();
        samochod.getSkrzynia().zwiekszBieg();
        samochod.getSprzeglo().zwolnij();
        IllegalStateException blad = assertThrows(IllegalStateException.class,
                () -> samochod.jedz(2, 5, new Pozycja(30, 40)));
        assertTrue(blad.getMessage().contains("wyłączonym silnikiem"));
        assertEquals(0, samochod.getPozycja().getX(), 0);
        assertEquals(0, samochod.getPozycja().getY(), 0);
        samochod.wlacz();
        samochod.jedz(2, 5, new Pozycja(30, 40));
        assertEquals(6, samochod.getPozycja().getX(), 1e-9);
        assertEquals(8, samochod.getPozycja().getY(), 1e-9);
    }

    @Test
    public void nieJedziePoSpadkuObrotowDoZera() throws Exception {
        Samochod samochod = new Samochod();
        samochod.wlacz();
        samochod.getSprzeglo().wcisnij();
        samochod.getSkrzynia().zwiekszBieg();
        samochod.getSprzeglo().zwolnij();
        samochod.jedz(2, 5, new Pozycja(30, 40));
        samochod.getSilnik().zmniejszObroty(800);
        assertEquals(0, samochod.getSilnik().getObroty());
        assertThrows(IllegalStateException.class, () -> samochod.jedz(2, 5, new Pozycja(30, 40)));
        assertEquals(6, samochod.getPozycja().getX(), 1e-9);
        assertEquals(8, samochod.getPozycja().getY(), 1e-9);
    }

    @Test
    public void jazdaNaLuzieJestNiedozwolonaINieZmieniaPozycji() {
        Samochod samochod = new Samochod();
        samochod.wlacz();
        IllegalStateException blad = assertThrows(IllegalStateException.class,
                () -> samochod.jedz(2, 5, new Pozycja(30, 40)));
        assertTrue(blad.getMessage().contains("luzie"));
        assertEquals(0, samochod.getPozycja().getX(), 0);
        assertEquals(0, samochod.getPozycja().getY(), 0);
    }

    @Test
    public void jazdaJestMozliwaPoWlaczeniuBiegu() throws Exception {
        Samochod samochod = new Samochod();
        samochod.wlacz();
        samochod.getSprzeglo().wcisnij();
        samochod.getSkrzynia().zwiekszBieg();
        samochod.getSprzeglo().zwolnij();
        samochod.jedz(2, 5, new Pozycja(30, 40));
        assertEquals(6, samochod.getPozycja().getX(), 1e-9);
        assertEquals(8, samochod.getPozycja().getY(), 1e-9);
        samochod.getSprzeglo().wcisnij();
        samochod.getSkrzynia().ustawLuz();
        assertThrows(IllegalStateException.class, () -> samochod.jedz(2, 5, new Pozycja(30, 40)));
        assertEquals(6, samochod.getPozycja().getX(), 1e-9);
        assertEquals(8, samochod.getPozycja().getY(), 1e-9);
    }

    @Test
    public void gazNieZwiekszaObrotowPrzyWcisnietymSprzegle() {
        Samochod samochod = new Samochod();
        samochod.wlacz();
        samochod.getSprzeglo().wcisnij();
        IllegalStateException blad = assertThrows(IllegalStateException.class, samochod::dodajGazu);
        assertTrue(blad.getMessage().contains("sprzęgle"));
        assertEquals(800, samochod.getSilnik().getObroty());
        samochod.getSprzeglo().zwolnij();
        samochod.dodajGazu();
        assertEquals(900, samochod.getSilnik().getObroty());
    }

    @Test
    public void sumujeCenyIWagiAktualnychCzesci() {
        Samochod samochod = new Samochod();
        samochod.getSilnik().setCena(1000.25);
        samochod.getSkrzynia().setCena(2000.50);
        samochod.getSprzeglo().setCena(300.75);
        samochod.getSilnik().setWaga(100.5);
        samochod.getSkrzynia().setWaga(50.25);
        samochod.getSprzeglo().setWaga(10);
        assertEquals(3301.5, samochod.getCena(), 0.001);
        assertEquals(160.75, samochod.getWaga(), 0.001);
        samochod.getSprzeglo().setCena(0);
        samochod.getSprzeglo().setWaga(0);
        assertEquals(3000.75, samochod.getCena(), 0.001);
        assertEquals(150.75, samochod.getWaga(), 0.001);
    }

    @Test
    public void laczySkrzynieZeSprzeglemSamochodu() throws Exception {
        Sprzeglo sprzeglo = new Sprzeglo();
        SkrzyniaBiegow skrzynia = new SkrzyniaBiegow();
        Samochod samochod = new Samochod(new Silnik(), skrzynia, sprzeglo, new Pozycja());
        assertSame(samochod.getSprzeglo(), skrzynia.getSprzeglo());
        assertThrows(Exception.class, skrzynia::zwiekszBieg);
        sprzeglo.wcisnij();
        skrzynia.zwiekszBieg();
        assertEquals(1, skrzynia.getAktualnyBieg());
    }

    @Test
    public void wylaczenieZatrzymujeSilnikIWrzucaLuzZachowujacStanSprzegla() throws Exception {
        for (boolean wcisniete : new boolean[]{false, true}) {
            Samochod samochod = new Samochod();
            assertSame(samochod.getSprzeglo(), samochod.getSkrzynia().getSprzeglo());
            samochod.wlacz();
            assertTrue(samochod.getSilnik().czyUruchomiony());
            samochod.getSprzeglo().wcisnij();
            samochod.getSkrzynia().zwiekszBieg();
            if (!wcisniete) {
                samochod.getSprzeglo().zwolnij();
            }
            samochod.wylacz();
            assertFalse(samochod.getSilnik().czyUruchomiony());
            assertEquals(0, samochod.getSilnik().getObroty());
            assertEquals(0, samochod.getSkrzynia().getAktualnyBieg());
            assertEquals(wcisniete, samochod.getSprzeglo().getStanSprzegla());
        }
    }
}
