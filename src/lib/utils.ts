interface LoggerOptions {
  message: string;
  level: "info" | "warn" | "error";
}

export function Logger(options: LoggerOptions) {
  const { message, level } = options;

  switch (level) {
    case "info":
      console.log(`[INFO] ${message}`);
      break;
    case "warn":
      console.warn(`[WARN] ${message}`);
      break;
    case "error":
      console.error(`[ERROR] ${message}`);
      break;
  }
}
