package agh.po.symulator;

import org.junit.Test;

import static org.junit.Assert.*;

public class SprzegloTest {
    @Test
    public void poczatkowoJestZwolnione() {
        assertFalse(new Sprzeglo().getStanSprzegla());
        assertFalse(new Sprzeglo("Sachs", "Standardowe").getStanSprzegla());
    }

    @Test
    public void moznaWielokrotnieWciskacIZwalniacSprzeglo() {
        Sprzeglo sprzeglo = new Sprzeglo();
        for (int i = 0; i < 3; i++) {
            sprzeglo.wcisnij();
            assertTrue(sprzeglo.getStanSprzegla());
            sprzeglo.zwolnij();
            assertFalse(sprzeglo.getStanSprzegla());
        }
    }

    @Test
    public void ponowienieTejSamejCzynnosciNiePrzelaczaStanu() {
        Sprzeglo sprzeglo = new Sprzeglo();
        sprzeglo.zwolnij();
        assertFalse(sprzeglo.getStanSprzegla());
        sprzeglo.wcisnij();
        sprzeglo.wcisnij();
        assertTrue(sprzeglo.getStanSprzegla());
        sprzeglo.zwolnij();
        sprzeglo.zwolnij();
        assertFalse(sprzeglo.getStanSprzegla());
    }
}
