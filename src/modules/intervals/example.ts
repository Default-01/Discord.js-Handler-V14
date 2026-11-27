import type { BotInterval } from "../../types/handler.types";

export default {
  enabled: true,
  name: "example",
  interval: 10000,

  run: async (_client) => {
    console.log("Example Interval");
  },
} satisfies BotInterval;
