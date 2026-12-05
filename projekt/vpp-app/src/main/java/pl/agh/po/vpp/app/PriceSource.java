package pl.agh.po.vpp.app;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;

import java.util.Arrays;
import java.util.Locale;
import java.util.stream.Collectors;

/** Skąd brać ceny energii (opcja {@code --prices}, pole {@code prices} w API). */
public enum PriceSource {
    /** Rynkowa Cena Energii (RCE) z PSE, z cache w plikach; gdy notowań brak – zapas syntetyczny. */
    PSE,
    /** Ceny syntetyczne z seeda: zawsze dostępne i powtarzalne. */
    SYNTHETIC;

    /** Nazwa w argumentach programu i w JSON API, np. {@code pse}. */
    @JsonValue
    public String optionValue() {
        return name().toLowerCase(Locale.ROOT);
    }

    /** @throws IllegalArgumentException dla nieznanej nazwy, z listą dozwolonych */
    @JsonCreator
    public static PriceSource fromOption(String value) {
        for (PriceSource source : values()) {
            if (source.optionValue().equals(value)) {
                return source;
            }
        }
        String allowed = Arrays.stream(values()).map(PriceSource::optionValue).collect(Collectors.joining(", "));
        throw new IllegalArgumentException("Nieznane źródło cen: " + value + " (dozwolone: " + allowed + ")");
    }
}
