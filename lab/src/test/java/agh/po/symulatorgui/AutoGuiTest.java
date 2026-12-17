package agh.po.symulatorgui;

import agh.po.symulator.*;
import org.junit.Test;
import static org.junit.Assert.*;

public class AutoGuiTest {
    @Test
    public void przykladyMajaRozneParametryIOsobneObiekty() throws Exception {
        var auta = AutoGui.przykladoweAuta();
        assertEquals(3, auta.size());
        var pierwsze = auta.get(0);
        var drugie = auta.get(1);
        assertNotSame(pierwsze.samochod(), drugie.samochod());
        assertNotSame(pierwsze.samochod().getSilnik(), drugie.samochod().getSilnik());
        assertNotSame(pierwsze.samochod().getSkrzynia(), drugie.samochod().getSkrzynia());
        assertNotSame(pierwsze.samochod().getSprzeglo(), drugie.samochod().getSprzeglo());
        assertNotSame(pierwsze.samochod().getPozycja(), drugie.samochod().getPozycja());
        assertNotEquals(pierwsze.samochod().getSilnik().getMaxObroty(), drugie.samochod().getSilnik().getMaxObroty());
        assertNotEquals(pierwsze.samochod().getCena(), drugie.samochod().getCena(), 0);
        assertNotEquals(pierwsze.samochod().getWaga(), drugie.samochod().getWaga(), 0);
        pierwsze.samochod().wlacz();
        pierwsze.samochod().getSprzeglo().wcisnij();
        pierwsze.samochod().getSkrzynia().zwiekszBieg();
        pierwsze.samochod().zwolnijSprzeglo();
        pierwsze.samochod().jedz(1, 10, pierwsze.cel());
        assertFalse(drugie.samochod().getSilnik().czyUruchomiony());
        assertFalse(drugie.samochod().getSprzeglo().getStanSprzegla());
        assertEquals(0, drugie.samochod().getSkrzynia().getAktualnyBieg());
        assertEquals(0, drugie.samochod().getPozycja().getX(), 0);
        assertEquals(0, drugie.samochod().getPozycja().getY(), 0);
    }

    @Test
    public void wymagaOpisuAuta() {
        Samochod auto = new Samochod();
        try {
            assertThrows(IllegalArgumentException.class, () -> new AutoGui("", "A4", "KR 1", new Pozycja(), auto));
        } finally {
            auto.interrupt();
        }
    }
}
