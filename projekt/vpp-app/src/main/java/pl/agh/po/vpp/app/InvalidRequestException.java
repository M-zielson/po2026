package pl.agh.po.vpp.app;

import java.util.List;

/**
 * Zapytanie o symulację ma błędne ustawienia – wszystkie znalezione problemy naraz, żeby operator
 * mógł poprawić je za jednym razem. Serwer zamienia go na odpowiedź 400 z listą {@code problems}.
 */
public class InvalidRequestException extends RuntimeException {

    private final String summary;
    private final transient List<RequestProblem> problems;

    /**
     * @param summary  krótki opis całości, np. „Niepoprawne ustawienia operatora (2 problemy)”
     * @param problems co najmniej jeden problem
     */
    public InvalidRequestException(String summary, List<RequestProblem> problems) {
        super(summary + ": " + String.join("; ", problems.stream().map(RequestProblem::describe).toList()));
        if (problems.isEmpty()) {
            throw new IllegalArgumentException("Wyjątek walidacji bez problemów");
        }
        this.summary = summary;
        this.problems = List.copyOf(problems);
    }

    public String summary() {
        return summary;
    }

    public List<RequestProblem> problems() {
        return problems;
    }

    /** Polska odmiana: 1 problem, 2–4 problemy, 5 problemów, 22 problemy, 25 problemów. */
    static String countProblems(int count) {
        int lastTwo = count % 100;
        int last = count % 10;
        String word = count == 1 ? "problem"
                : last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14) ? "problemy" : "problemów";
        return count + " " + word;
    }
}
