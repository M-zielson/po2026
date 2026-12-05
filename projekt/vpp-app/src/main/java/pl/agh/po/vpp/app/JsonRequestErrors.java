package pl.agh.po.vpp.app;

import com.fasterxml.jackson.core.JsonParseException;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonMappingException;
import com.fasterxml.jackson.databind.exc.InvalidFormatException;
import com.fasterxml.jackson.databind.exc.MismatchedInputException;
import com.fasterxml.jackson.databind.exc.UnrecognizedPropertyException;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.Arrays;
import java.util.Collection;
import java.util.List;
import java.util.Objects;
import java.util.stream.Collectors;

/**
 * Zamienia błąd odczytu JSON zapytania (Jackson) na {@link RequestProblem} po polsku, ze ścieżką pola –
 * zamiast komunikatu w rodzaju „Cannot deserialize value of type java.time.LocalTime…”.
 * Jackson przerywa na pierwszym błędzie, więc tu zawsze jest jeden problem.
 */
final class JsonRequestErrors {

    private JsonRequestErrors() {
    }

    static RequestProblem toProblem(JsonProcessingException e) {
        String field = e instanceof JsonMappingException mapping ? path(mapping.getPath()) : "";
        if (e instanceof UnrecognizedPropertyException unknown) {
            return new RequestProblem(field, "Nieznane pole „" + unknown.getPropertyName() + "” – dozwolone: "
                    + known(unknown.getKnownPropertyIds()));
        }
        // Własna walidacja rekordów i źródeł danych (np. „Brak daty symulacji”, „Nieznane źródło cen”) –
        // jej komunikaty są już po polsku. NumberFormatException to też IllegalArgumentException, ale po angielsku.
        for (Throwable cause = e.getCause(); cause != null; cause = cause.getCause()) {
            if (cause instanceof IllegalArgumentException && !(cause instanceof NumberFormatException)) {
                return new RequestProblem(field, cause.getMessage());
            }
        }
        if (e instanceof MismatchedInputException mismatch && mismatch.getTargetType() != null) {
            String given = e instanceof InvalidFormatException format && format.getValue() != null
                    ? "„" + format.getValue() + "” – " : "";
            return new RequestProblem(field, given + expected(mismatch.getTargetType()));
        }
        if (e instanceof JsonParseException parse && parse.getLocation() != null) {
            return new RequestProblem("", "Treść zapytania nie jest poprawnym JSON-em (wiersz "
                    + parse.getLocation().getLineNr() + ", kolumna " + parse.getLocation().getColumnNr() + ")");
        }
        return new RequestProblem(field, e.getOriginalMessage());
    }

    /** Czego oczekiwaliśmy w polu danego typu. */
    static String expected(Class<?> type) {
        if (type.isEnum()) {
            return "dozwolone: " + Arrays.stream(type.getEnumConstants()).map(Object::toString)
                    .collect(Collectors.joining(", "));
        }
        if (type == LocalDate.class) {
            return "oczekiwano daty w formacie RRRR-MM-DD, np. 2025-06-21";
        }
        if (type == LocalTime.class) {
            return "oczekiwano godziny w formacie GG:MM, np. 14:00";
        }
        if (type == Long.class || type == long.class || type == Integer.class || type == int.class) {
            return "oczekiwano liczby całkowitej";
        }
        if (type == Double.class || type == double.class) {
            return "oczekiwano liczby";
        }
        if (Collection.class.isAssignableFrom(type)) {
            return "oczekiwano listy [...]";
        }
        if (type == String.class) {
            return "oczekiwano tekstu";
        }
        return "oczekiwano obiektu {...}";
    }

    /** Ścieżka pola jak w JSON, np. {@code outages[0].from}. */
    static String path(List<JsonMappingException.Reference> references) {
        var path = new StringBuilder();
        for (JsonMappingException.Reference reference : references) {
            if (reference.getFieldName() != null) {
                if (!path.isEmpty()) {
                    path.append('.');
                }
                path.append(reference.getFieldName());
            } else if (reference.getIndex() >= 0) {
                path.append('[').append(reference.getIndex()).append(']');
            }
        }
        return path.toString();
    }

    private static String known(Collection<Object> ids) {
        if (ids == null || ids.isEmpty()) {
            return "brak";
        }
        return ids.stream().filter(Objects::nonNull).map(Object::toString).sorted().collect(Collectors.joining(", "));
    }
}
