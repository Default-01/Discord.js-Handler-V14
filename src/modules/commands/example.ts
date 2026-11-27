import type { BotCommand } from "../../types/handler.types";

export default {
  enabled: true,
  name: "example",
  description: "An example command.",
  options: [],
  autocomplete(interaction) {},
  run: (client, interaction, options) => {},
} satisfies BotCommand;
