package agh.po.symulator;

import org.junit.Test;

import static org.junit.Assert.*;

public class SamochodTest {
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
