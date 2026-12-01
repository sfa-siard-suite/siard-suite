// Aggregates the remote web app's two modules (backend, frontend), so CI and the README can use
// :siard-web:remote:check and :siard-web:remote:e2eTest (remote web app design D5).

tasks.register("check") {
    description = "Runs all checks of the remote web app's backend and frontend."
    group = "verification"
    dependsOn(
        ":siard-web:remote:backend:check",
        ":siard-web:remote:frontend:check"
    )
}

tasks.register("e2eTest") {
    description = "Runs the Playwright smoke test of the remote web app against the packaged backend."
    group = "verification"
    dependsOn(":siard-web:remote:frontend:e2eTest")
}
