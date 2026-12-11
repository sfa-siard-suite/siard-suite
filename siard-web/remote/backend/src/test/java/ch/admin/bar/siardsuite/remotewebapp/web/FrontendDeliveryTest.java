package ch.admin.bar.siardsuite.remotewebapp.web;

import io.quarkus.test.junit.QuarkusTest;
import org.junit.jupiter.api.Test;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.equalTo;

/** Spec requirement "Start screen", scenario "Unknown asset and reload of a client route". */
@QuarkusTest
class FrontendDeliveryTest {

    @Test
    void unknownAssetAndReloadOfAClientRoute() {
        String startPage = given().get("/").then().statusCode(200)
                .body(containsString("<div id=\"root\">")).extract().asString();

        given().get("/no-such-asset.js").then().statusCode(404);
        given().get("/some/client/route").then().statusCode(200).body(equalTo(startPage));
    }
}
