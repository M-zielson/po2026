module lab3 {
    requires javafx.controls;
    requires javafx.fxml;

    exports agh.po.symulatorgui to javafx.graphics;
    opens agh.po.symulatorgui to javafx.fxml;
}
