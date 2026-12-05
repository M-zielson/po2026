package pl.agh.po.vpp.app;

import org.junit.jupiter.api.Test;
import pl.agh.po.vpp.domain.AssetOutage;
import pl.agh.po.vpp.domain.BatteryMode;
import pl.agh.po.vpp.domain.OperatorSettings;
import pl.agh.po.vpp.domain.StrategyType;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class SimulationRequestTest {

    private static final LocalDate DAY = LocalDate.of(2025, 6, 21);

    @Test
    void brakujacePolaDostajaWartosciDomyslne() {
        SimulationRequest request = new SimulationRequest(DAY, null, null, null, null, null, null, null);

        assertThat(request.weather()).isEqualTo(WeatherSource.OPENMETEO);
        assertThat(request.prices()).isEqualTo(PriceSource.PSE);
        assertThat(request.seed()).isEqualTo(42L);
        assertThat(request.outages()).isEmpty();
        assertThat(request.operatorSettings()).isEqualTo(OperatorSettings.defaults());
    }

    @Test
    void brakDatyToBlad() {
        assertThatThrownBy(() -> new SimulationRequest(null, null, null, null, null, null, null, null))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Brak daty");
    }

    @Test
    void ustawieniaOperatoraZZapytania() {
        AssetOutage outage = new AssetOutage("wind-1", LocalTime.of(14, 0), LocalTime.of(18, 0));
        SimulationRequest request = new SimulationRequest(DAY, WeatherSource.SYNTHETIC, 7L,
                StrategyType.PRICE_BASED, BatteryMode.HOLD_FOR_EVENING, List.of(outage), 20.0, PriceSource.SYNTHETIC);

        OperatorSettings settings = request.operatorSettings();

        assertThat(settings.strategy()).isEqualTo(StrategyType.PRICE_BASED);
        assertThat(settings.batteryMode()).isEqualTo(BatteryMode.HOLD_FOR_EVENING);
        assertThat(settings.outages()).containsExactly(outage);
        assertThat(settings.exportLimitKw()).isEqualTo(20.0);
        assertThat(settings.seed()).isEqualTo(7L);
        assertThat(request.prices()).isEqualTo(PriceSource.SYNTHETIC);
    }

    @Test
    void zrodloCenZNazwyOpcji() {
        assertThat(PriceSource.fromOption("pse")).isEqualTo(PriceSource.PSE);
        assertThat(PriceSource.SYNTHETIC.optionValue()).isEqualTo("synthetic");
        assertThatThrownBy(() -> PriceSource.fromOption("tge"))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("dozwolone: pse, synthetic");
    }

    @Test
    void zlecenieTrybuKonsolowego() {
        SimulationRequest request = SimulationRequest.of(DAY, WeatherSource.SYNTHETIC, 5);

        assertThat(request.date()).isEqualTo(DAY);
        assertThat(request.weather()).isEqualTo(WeatherSource.SYNTHETIC);
        assertThat(request.operatorSettings().seed()).isEqualTo(5L);
    }
}
