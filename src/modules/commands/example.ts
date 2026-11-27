import type { BotCommand } from "../../types/handler.types";

export default {
  enabled: true,
  name: "example",
  description: "An example command.",
  options: [],
  autocomplete(_interaction) {},
  run: (_client, _interaction, _options) => {},
} satisfies BotCommand;
