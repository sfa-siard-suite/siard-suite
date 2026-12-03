import { spawn } from "node:child_process";

/** The packaged remote backend as a separate process, in the production profile. */
export interface App {
  port: number;
  stop(): void;
}

const LISTENING = /Listening on: http:\/\/0\.0\.0\.0:(\d+)/;

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `${name} is not set; run the test via ./gradlew :siard-web:remote:e2eTest`,
    );
  }
  return value;
}

/** Starts the app built by quarkusBuild on a free port and waits until it listens. */
export async function startApp(): Promise<App> {
  const child = spawn(
    required("E2E_JAVA"),
    [
      ...required("E2E_JVM_ARGS").split("\n"),
      "-Dquarkus.http.port=0",
      "-jar",
      required("E2E_APP_JAR"),
    ],
    { stdio: ["ignore", "pipe", "pipe"] },
  );
  const stop = () => {
    if (child.exitCode === null && child.signalCode === null) {
      child.kill();
    }
  };

  let output = "";
  let timeout: NodeJS.Timeout | undefined;
  const listening = new Promise<number>((resolve, reject) => {
    const onData = (chunk: Buffer) => {
      output += chunk.toString();
      const match = LISTENING.exec(output);
      if (match) {
        resolve(Number(match[1]));
      }
    };
    child.stdout?.on("data", onData);
    child.stderr?.on("data", onData);
    child.once("exit", () =>
      reject(new Error(`app exited before listening:\n${output}`)),
    );
    timeout = setTimeout(
      () => reject(new Error(`app not listening within 30 s:\n${output}`)),
      30_000,
    );
  });

  try {
    return { port: await listening, stop };
  } catch (error) {
    stop();
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}
