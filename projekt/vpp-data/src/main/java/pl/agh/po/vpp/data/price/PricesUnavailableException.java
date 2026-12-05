package pl.agh.po.vpp.data.price;

/**
 * Brak prawdziwych cen dla doby: dzień sprzed notowań, za daleko w przyszłości, brak internetu
 * albo niepełna odpowiedź. Serwis aplikacji przechodzi wtedy na ceny syntetyczne.
 */
public class PricesUnavailableException extends RuntimeException {

    public PricesUnavailableException(String message) {
        super(message);
    }

    public PricesUnavailableException(String message, Throwable cause) {
        super(message, cause);
    }
}
