package pl.agh.po.vpp.app;

/**
 * Skąd naprawdę pochodzą ceny policzonej doby – panel i konsola pokazują to obok wyników.
 * Może się różnić od zamówionego źródła: gdy PSE nie ma notowań (np. dzień za dwa dni albo brak internetu
 * i dnia w cache), doba jest liczona na cenach syntetycznych, a {@code note} mówi dlaczego.
 *
 * @param origin rzeczywiste źródło cen
 * @param note   wyjaśnienie dla operatora (np. powód zapasu albo nazwa pliku); null = brak uwag
 */
public record PriceInfo(PriceOrigin origin, String note) {

    /** Rzeczywiste źródło cen doby. */
    public enum PriceOrigin {
        /** Rynkowa Cena Energii z PSE. */
        PSE_RCE,
        /** Ceny syntetyczne z seeda (zamówione albo jako zapas). */
        SYNTHETIC,
        /** Ceny z pliku podanego w {@code --prices-csv}. */
        CSV
    }

    public PriceInfo {
        if (origin == null) {
            throw new IllegalArgumentException("Brak źródła cen");
        }
    }

    /** Opis po polsku do konsoli, np. „rynkowe RCE (PSE)”. */
    public String describe() {
        String label = switch (origin) {
            case PSE_RCE -> "rynkowe RCE (PSE)";
            case SYNTHETIC -> "syntetyczne";
            case CSV -> "z pliku CSV";
        };
        return note == null ? label : label + " – " + note;
    }
}
